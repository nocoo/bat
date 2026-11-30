/// Allowed real filesystem types for disk monitoring.
const REAL_FS_TYPES: &[&str] = &["ext4", "xfs", "btrfs", "zfs", "f2fs"];

fn is_docker_overlay_path(mount_point: &str) -> bool {
    mount_point.contains("/docker/rootfs/overlayfs/") || mount_point.contains("/docker/overlay2/")
}

/// A parsed mount entry from `/proc/mounts`.
#[derive(Debug, Clone)]
pub struct MountEntry {
    pub device: String,
    pub mount_point: String,
    pub fs_type: String,
}

/// Parse `/proc/mounts` and filter to real filesystems,
/// excluding Docker overlays, duplicate bind mounts per device,
/// and configured mount points / filesystem types.
pub fn parse_mounts(
    content: &str,
    exclude_mounts: &[String],
    exclude_fs_types: &[String],
) -> Vec<MountEntry> {
    let mut results: Vec<MountEntry> = Vec::new();
    let mut by_device: std::collections::HashMap<String, usize> = std::collections::HashMap::new();

    for line in content.lines() {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 3 {
            continue;
        }

        let device = fields[0];
        let mount_point = fields[1];
        let fs_type = fields[2];

        if !REAL_FS_TYPES.contains(&fs_type) {
            continue;
        }
        if is_docker_overlay_path(mount_point) {
            continue;
        }
        if exclude_fs_types.iter().any(|e| e == fs_type) {
            continue;
        }
        if exclude_mounts.iter().any(|e| e == mount_point) {
            continue;
        }

        let entry = MountEntry {
            device: device.to_string(),
            mount_point: mount_point.to_string(),
            fs_type: fs_type.to_string(),
        };

        if let Some(&idx) = by_device.get(device) {
            if entry.mount_point.len() < results[idx].mount_point.len() {
                results[idx] = entry;
            }
        } else {
            by_device.insert(device.to_string(), results.len());
            results.push(entry);
        }
    }

    results
}

/// Compute used bytes and usage percentage from total and available bytes.
///
/// Returns `(used_bytes, used_pct)`. Handles `total=0` (returns 0%)
/// and `avail > total` (clamps to 0 used via saturating subtraction).
pub fn compute_disk_usage(total_bytes: u64, avail_bytes: u64) -> (u64, f64) {
    let used = total_bytes.saturating_sub(avail_bytes);
    let pct = if total_bytes > 0 {
        used as f64 / total_bytes as f64 * 100.0
    } else {
        0.0
    };
    (used, pct)
}

/// Collect disk metrics for a list of mount entries using `statvfs()`.
///
/// This function calls the real `statvfs` syscall and cannot be unit tested
/// with fixture data. Use `parse_mounts` for testable filtering logic.
pub fn collect_disk(mounts: &[MountEntry]) -> Vec<DiskInfo> {
    let mut results = Vec::new();

    for mount in mounts {
        let path = std::ffi::CString::new(mount.mount_point.as_bytes()).ok();
        let Some(path) = path else { continue };

        if let Ok(stat) = nix::sys::statvfs::statvfs(&*path) {
            // Types vary by platform: u64 on Linux, u32 on macOS.
            // Use .into() for cross-platform compatibility.
            #[allow(clippy::useless_conversion)]
            let block_size: u64 = stat.block_size().into();
            #[allow(clippy::useless_conversion)]
            let total: u64 = stat.blocks().into();
            let total = total * block_size;
            #[allow(clippy::useless_conversion)]
            let avail: u64 = stat.blocks_available().into();
            let avail = avail * block_size;
            let (_used, used_pct) = compute_disk_usage(total, avail);

            #[allow(clippy::useless_conversion)]
            let inodes_total_val: u64 = stat.files().into();
            #[allow(clippy::useless_conversion)]
            let inodes_avail_val: u64 = stat.files_available().into();
            let inodes_used_pct = if inodes_total_val > 0 {
                let (_used, pct) = compute_inode_usage(inodes_total_val, inodes_avail_val);
                Some(pct)
            } else {
                None
            };

            results.push(DiskInfo {
                mount: mount.mount_point.clone(),
                device: mount.device.clone(),
                fs_type: mount.fs_type.clone(),
                total_bytes: total,
                avail_bytes: avail,
                used_pct,
                inodes_used_pct,
            });
        }
    }

    results
}

/// Disk capacity info for a single mount point.
#[derive(Debug)]
pub struct DiskInfo {
    pub mount: String,
    pub device: String,
    pub fs_type: String,
    pub total_bytes: u64,
    pub avail_bytes: u64,
    pub used_pct: f64,
    pub inodes_used_pct: Option<f64>,
}

/// Compute inode usage percentage from total and available counts.
///
/// Returns `(used, used_pct)`. Handles zero total (0%).
pub fn compute_inode_usage(total: u64, avail: u64) -> (u64, f64) {
    let used = total.saturating_sub(avail);
    let pct = if total > 0 {
        used as f64 / total as f64 * 100.0
    } else {
        0.0
    };
    (used, pct)
}

// ── Live reader (requires Linux /proc) ──────────────────────────────

/// Read mounts from a file, filter, and collect disk metrics via `statvfs` (parameterized for testing).
pub fn read_disk_metrics_from(
    mounts_path: &str,
    exclude_mounts: &[String],
    exclude_fs_types: &[String],
) -> Result<Vec<DiskInfo>, String> {
    let content =
        std::fs::read_to_string(mounts_path).map_err(|e| format!("read {mounts_path}: {e}"))?;
    let mounts = parse_mounts(&content, exclude_mounts, exclude_fs_types);
    Ok(collect_disk(&mounts))
}

/// Read `/proc/mounts`, filter, and collect disk metrics via `statvfs`.
pub fn read_disk_metrics(
    exclude_mounts: &[String],
    exclude_fs_types: &[String],
) -> Result<Vec<DiskInfo>, String> {
    read_disk_metrics_from("/proc/mounts", exclude_mounts, exclude_fs_types)
}

#[cfg(test)]
#[allow(clippy::float_cmp)]
mod tests {
    use super::*;

    const PROC_MOUNTS: &str = "\
sysfs /sys sysfs rw,nosuid,nodev,noexec,relatime 0 0
proc /proc proc rw,nosuid,nodev,noexec,relatime 0 0
udev /dev devtmpfs rw,nosuid,relatime 0 0
tmpfs /run tmpfs rw,nosuid,nodev,noexec,relatime 0 0
/dev/vda1 / ext4 rw,relatime 0 0
/dev/vda2 /boot/efi ext4 rw,relatime 0 0
/dev/sdb1 /data xfs rw,relatime 0 0
overlay /var/lib/docker/overlay2/abc/merged overlay rw,relatime 0 0
tmpfs /dev/shm tmpfs rw,nosuid,nodev 0 0
/dev/loop0 /snap/core20/123 squashfs ro,nodev,relatime 0 0
btrfs-pool /mnt/storage btrfs rw,relatime 0 0
";

    #[test]
    fn parse_mounts_keeps_real_fs() {
        let mounts = parse_mounts(PROC_MOUNTS, &[], &[]);
        let fs_types: Vec<&str> = mounts.iter().map(|m| m.fs_type.as_str()).collect();

        assert!(fs_types.contains(&"ext4"));
        assert!(fs_types.contains(&"xfs"));
        assert!(fs_types.contains(&"btrfs"));
        assert!(!fs_types.contains(&"overlay"));
        assert!(!fs_types.contains(&"tmpfs"));
        assert!(!fs_types.contains(&"sysfs"));
        assert!(!fs_types.contains(&"proc"));
        assert!(!fs_types.contains(&"devtmpfs"));
        assert!(!fs_types.contains(&"squashfs"));
    }

    #[test]
    fn parse_mounts_excludes_configured_mounts() {
        let exclude_mounts = vec!["/boot/efi".to_string()];
        let mounts = parse_mounts(PROC_MOUNTS, &exclude_mounts, &[]);
        let mount_points: Vec<&str> = mounts.iter().map(|m| m.mount_point.as_str()).collect();

        assert!(!mount_points.contains(&"/boot/efi"));
        assert!(mount_points.contains(&"/"));
        assert!(mount_points.contains(&"/data"));
    }

    #[test]
    fn parse_mounts_excludes_configured_fs_types() {
        let exclude_fs = vec!["btrfs".to_string()];
        let mounts = parse_mounts(PROC_MOUNTS, &[], &exclude_fs);
        let fs_types: Vec<&str> = mounts.iter().map(|m| m.fs_type.as_str()).collect();

        assert!(!fs_types.contains(&"btrfs"));
        assert!(fs_types.contains(&"ext4"));
    }

    #[test]
    fn parse_mounts_combined_excludes() {
        let exclude_mounts = vec!["/boot/efi".to_string(), "/snap/core20/123".to_string()];
        let exclude_fs = vec!["btrfs".to_string()];
        let mounts = parse_mounts(PROC_MOUNTS, &exclude_mounts, &exclude_fs);
        let mount_points: Vec<&str> = mounts.iter().map(|m| m.mount_point.as_str()).collect();

        assert!(mount_points.contains(&"/"));
        assert!(mount_points.contains(&"/data"));
        assert!(!mount_points.contains(&"/mnt/storage"));
        assert!(!mount_points.contains(&"/boot/efi"));
        assert!(!mounts.iter().any(|m| m.fs_type == "overlay"));
    }

    #[test]
    fn parse_mounts_empty_input() {
        let mounts = parse_mounts("", &[], &[]);
        assert!(mounts.is_empty());
    }

    #[test]
    fn parse_mounts_excludes_docker_overlay_and_deduplicates_bind_mounts() {
        let input = "\
/dev/vda1 /var/lib/docker/volumes/data ext4 rw 0 0
/dev/vda1 / ext4 rw 0 0
/dev/vda1 /data/docker/rootfs/overlayfs/abc ext4 rw 0 0
overlay /var/lib/docker/overlay2/abc/merged overlay rw 0 0
";
        let mounts = parse_mounts(input, &[], &[]);
        assert_eq!(mounts.len(), 1);
        assert_eq!(mounts[0].device, "/dev/vda1");
        assert_eq!(mounts[0].mount_point, "/");
    }

    #[test]
    fn parse_mounts_fields_correct() {
        let mounts = parse_mounts(PROC_MOUNTS, &[], &[]);
        let root = mounts.iter().find(|m| m.mount_point == "/").unwrap();
        assert_eq!(root.device, "/dev/vda1");
        assert_eq!(root.fs_type, "ext4");
    }

    #[test]
    fn compute_disk_usage_normal() {
        let (used, pct) = compute_disk_usage(1000, 400);
        assert_eq!(used, 600);
        assert!((pct - 60.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_disk_usage_zero_total() {
        let (used, pct) = compute_disk_usage(0, 0);
        assert_eq!(used, 0);
        assert_eq!(pct, 0.0);
    }

    #[test]
    fn compute_disk_usage_avail_exceeds_total() {
        // saturating_sub clamps to 0
        let (used, pct) = compute_disk_usage(100, 200);
        assert_eq!(used, 0);
        assert_eq!(pct, 0.0);
    }

    #[test]
    fn compute_disk_usage_full() {
        let (used, pct) = compute_disk_usage(1000, 0);
        assert_eq!(used, 1000);
        assert!((pct - 100.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_inode_usage_normal() {
        let (used, pct) = compute_inode_usage(10000, 3000);
        assert_eq!(used, 7000);
        assert!((pct - 70.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_inode_usage_zero_total() {
        let (used, pct) = compute_inode_usage(0, 0);
        assert_eq!(used, 0);
        assert_eq!(pct, 0.0);
    }

    #[test]
    fn compute_inode_usage_avail_exceeds_total() {
        let (used, pct) = compute_inode_usage(100, 200);
        assert_eq!(used, 0);
        assert_eq!(pct, 0.0);
    }

    #[test]
    fn parse_mounts_malformed_line_skipped() {
        // Line with fewer than 3 fields should be skipped
        let content = "/dev/vda1 /\n/dev/vda2 /data ext4 rw 0 0\n";
        let mounts = parse_mounts(content, &[], &[]);
        assert_eq!(mounts.len(), 1);
        assert_eq!(mounts[0].mount_point, "/data");
    }

    #[test]
    fn read_disk_metrics_from_tempfile() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("mounts");
        // Use a mount point that actually exists (tmp dir itself) so statvfs succeeds
        let mount_content = format!("/dev/test {} ext4 rw,relatime 0 0\n", dir.path().display());
        std::fs::write(&path, mount_content).unwrap();
        let metrics = read_disk_metrics_from(path.to_str().unwrap(), &[], &[]).unwrap();
        assert_eq!(metrics.len(), 1);
        assert!(metrics[0].total_bytes > 0);
    }

    #[test]
    fn read_disk_metrics_from_missing_file() {
        let result = read_disk_metrics_from("/nonexistent/mounts", &[], &[]);
        assert!(result.is_err());
    }

    #[test]
    fn collect_disk_real_tmp() {
        // /tmp is a real mount point on macOS and Linux, statvfs should succeed
        let mounts = vec![MountEntry {
            device: "/dev/test".into(),
            mount_point: "/tmp".into(),
            fs_type: "ext4".into(),
        }];
        let results = collect_disk(&mounts);
        assert_eq!(results.len(), 1);
        assert!(results[0].total_bytes > 0);
        assert_eq!(results[0].mount, "/tmp");
    }

    #[test]
    fn collect_disk_nonexistent_path() {
        // statvfs fails on nonexistent path → skipped
        let mounts = vec![MountEntry {
            device: "/dev/test".into(),
            mount_point: "/nonexistent/path/to/nowhere".into(),
            fs_type: "ext4".into(),
        }];
        let results = collect_disk(&mounts);
        assert!(results.is_empty());
    }

    #[test]
    fn collect_disk_null_byte_path() {
        // CString::new fails on null byte → continue (skipped)
        let mounts = vec![MountEntry {
            device: "/dev/test".into(),
            mount_point: "/tmp/\0invalid".into(),
            fs_type: "ext4".into(),
        }];
        let results = collect_disk(&mounts);
        assert!(results.is_empty());
    }
}
