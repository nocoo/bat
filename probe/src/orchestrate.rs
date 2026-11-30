use std::collections::HashMap;
use std::time::Duration;

use crate::collectors;
use crate::collectors::cpu::CpuJiffies;
use crate::collectors::network::NetCounters;
use crate::payload::{
    ConntrackMetrics, CpuMetrics, DiskIoMetric, DiskMetric, IdentityPayload, MemMetrics,
    MetricsPayload, NetMetric, NetstatMetrics, PsiMetrics, PublicIps, SnmpMetrics, SoftnetMetrics,
    SwapMetrics, TcpMetrics, Tier2DetectedSoftware, Tier2DiscoveredWebsite, Tier2DiskDeep,
    Tier2Docker, Tier2DockerContainer, Tier2DockerImages, Tier2FailedService, Tier2LargeFile,
    Tier2ListeningPort, Tier2Payload, Tier2Ports, Tier2Security, Tier2Software, Tier2Systemd,
    Tier2TopDir, Tier2Websites, TopProcess,
};

/// IP family of a public address literal.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IpFamily {
    V4,
    V6,
}

/// Classify an address literal by parsing it as an IP address.
pub fn classify_ip_literal(literal: &str) -> Option<IpFamily> {
    match literal.trim().parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V4(_)) => Some(IpFamily::V4),
        Ok(std::net::IpAddr::V6(_)) => Some(IpFamily::V6),
        Err(_) => None,
    }
}

/// Preferred public address: IPv4 first, IPv6 as fallback.
pub fn preferred_public_ip(ips: &PublicIps) -> Option<String> {
    ips.v4.clone().or_else(|| ips.v6.clone())
}

/// Compute CPU usage delta from optional previous and current jiffies.
pub fn compute_cpu_delta(prev: Option<&CpuJiffies>, curr: Option<&CpuJiffies>) -> (f64, f64, f64) {
    match (prev, curr) {
        (Some(p), Some(c)) => collectors::cpu::compute_cpu_usage(p, c),
        _ => (0.0, 0.0, 0.0),
    }
}

/// Compute network metrics delta from optional previous and current counters.
pub fn compute_net_delta(
    prev: Option<&HashMap<String, NetCounters>>,
    curr: Option<&HashMap<String, NetCounters>>,
    elapsed: Duration,
) -> Vec<NetMetric> {
    match (prev, curr) {
        (Some(p), Some(c)) => {
            convert_net_infos(collectors::network::compute_net_metrics(p, c, elapsed))
        }
        _ => vec![],
    }
}

/// Build a [`MetricsPayload`] from collected system values.
#[allow(clippy::too_many_arguments)]
pub fn build_metrics_payload(
    probe_version: &str,
    host_id: &str,
    timestamp: u64,
    interval: u32,
    cpu_count: u32,
    usage: (f64, f64, f64),
    loadavg: (f64, f64, f64),
    mem: MemMetrics,
    swap: SwapMetrics,
    disk: Vec<DiskMetric>,
    net: Vec<NetMetric>,
    uptime_seconds: u64,
    psi: Option<PsiMetrics>,
    disk_io: Option<Vec<DiskIoMetric>>,
    tcp: Option<TcpMetrics>,
    snmp: Option<SnmpMetrics>,
    netstat: Option<NetstatMetrics>,
    softnet: Option<SoftnetMetrics>,
    conntrack: Option<ConntrackMetrics>,
    top_processes: Option<Vec<TopProcess>>,
) -> MetricsPayload {
    MetricsPayload {
        probe_version: probe_version.to_string(),
        host_id: host_id.to_string(),
        timestamp,
        interval,
        cpu: CpuMetrics {
            load1: loadavg.0,
            load5: loadavg.1,
            load15: loadavg.2,
            usage_pct: usage.0,
            iowait_pct: usage.1,
            steal_pct: usage.2,
            count: cpu_count,
        },
        mem,
        swap,
        disk,
        net,
        uptime_seconds,
        psi,
        disk_io,
        tcp,
        snmp,
        netstat,
        softnet,
        conntrack,
        top_processes,
    }
}

/// Convert collector disk infos to payload disk metrics.
pub fn convert_disk_infos(infos: Vec<collectors::disk::DiskInfo>) -> Vec<DiskMetric> {
    infos
        .into_iter()
        .map(|d| DiskMetric {
            mount: d.mount,
            device: d.device,
            fs_type: d.fs_type,
            total_bytes: d.total_bytes,
            avail_bytes: d.avail_bytes,
            used_pct: d.used_pct,
            inodes_used_pct: d.inodes_used_pct,
        })
        .collect()
}

/// Convert collector net infos to payload net metrics.
pub fn convert_net_infos(infos: Vec<collectors::network::NetInfo>) -> Vec<NetMetric> {
    infos
        .into_iter()
        .map(|n| NetMetric {
            iface: n.iface,
            rx_bytes_rate: n.rx_bytes_rate,
            tx_bytes_rate: n.tx_bytes_rate,
            rx_errors: n.rx_errors,
            tx_errors: n.tx_errors,
        })
        .collect()
}

/// Convert collector PSI data to payload PSI metrics.
pub const fn convert_psi(data: &collectors::psi::PsiData) -> PsiMetrics {
    PsiMetrics {
        cpu_some_avg60: data.cpu.some.avg60,
        mem_some_avg60: data.memory.some.avg60,
        io_some_avg60: data.io.some.avg60,
    }
}

/// Compute disk I/O metrics from previous and current counter samples.
pub fn compute_disk_io_delta(
    prev: Option<&[collectors::disk_io::DiskIoCounters]>,
    curr: Option<&[collectors::disk_io::DiskIoCounters]>,
    elapsed: Duration,
) -> Option<Vec<DiskIoMetric>> {
    let (Some(prev), Some(curr)) = (prev, curr) else {
        return None;
    };

    let elapsed_secs = elapsed.as_secs_f64();
    if elapsed_secs <= 0.0 {
        return Some(vec![]);
    }
    let elapsed_ms = elapsed.as_millis() as f64;

    let mut metrics = Vec::new();

    for curr_dev in curr {
        if let Some(prev_dev) = prev.iter().find(|d| d.device == curr_dev.device) {
            let reads_delta = curr_dev
                .reads_completed
                .saturating_sub(prev_dev.reads_completed);
            let writes_delta = curr_dev
                .writes_completed
                .saturating_sub(prev_dev.writes_completed);
            let io_ms_delta = curr_dev.io_ms.saturating_sub(prev_dev.io_ms);

            let io_util_pct = if elapsed_ms > 0.0 {
                (io_ms_delta as f64 / elapsed_ms * 100.0).min(100.0)
            } else {
                0.0
            };

            let read_ms_delta = curr_dev.read_ms.saturating_sub(prev_dev.read_ms);
            let write_ms_delta = curr_dev.write_ms.saturating_sub(prev_dev.write_ms);
            let read_await = if reads_delta > 0 {
                Some(read_ms_delta as f64 / reads_delta as f64)
            } else {
                Some(0.0)
            };
            let write_await = if writes_delta > 0 {
                Some(write_ms_delta as f64 / writes_delta as f64)
            } else {
                Some(0.0)
            };

            metrics.push(DiskIoMetric {
                device: curr_dev.device.clone(),
                read_iops: reads_delta as f64 / elapsed_secs,
                write_iops: writes_delta as f64 / elapsed_secs,
                io_util_pct,
                read_await_ms: read_await,
                write_await_ms: write_await,
            });
        }
    }

    Some(metrics)
}

/// Convert collector TCP state to payload TCP metrics.
pub const fn convert_tcp(state: &collectors::tcp::TcpState) -> TcpMetrics {
    TcpMetrics {
        established: state.established,
        time_wait: state.time_wait,
        orphan: state.orphan,
    }
}

/// Compute SNMP counter deltas/rates from two samples.
pub fn compute_snmp_delta(
    prev: Option<&collectors::snmp::SnmpCounters>,
    curr: Option<&collectors::snmp::SnmpCounters>,
    elapsed: Duration,
) -> Option<SnmpMetrics> {
    let (Some(p), Some(c)) = (prev, curr) else {
        return None;
    };
    let secs = elapsed.as_secs_f64();
    if secs <= 0.0 {
        return None;
    }
    Some(SnmpMetrics {
        retrans_segs_sec: Some(c.retrans_segs.saturating_sub(p.retrans_segs) as f64 / secs),
    })
}

/// Compute netstat counter deltas from two samples.
pub const fn compute_netstat_delta(
    prev: Option<&collectors::netstat::NetstatCounters>,
    curr: Option<&collectors::netstat::NetstatCounters>,
) -> Option<NetstatMetrics> {
    let (Some(p), Some(c)) = (prev, curr) else {
        return None;
    };
    Some(NetstatMetrics {
        listen_drops_delta: Some(c.listen_drops.saturating_sub(p.listen_drops)),
    })
}

/// Compute softnet counter deltas from two samples.
pub const fn compute_softnet_delta(
    prev: Option<&collectors::softnet::SoftnetCounters>,
    curr: Option<&collectors::softnet::SoftnetCounters>,
) -> Option<SoftnetMetrics> {
    let (Some(p), Some(c)) = (prev, curr) else {
        return None;
    };
    Some(SoftnetMetrics {
        dropped_delta: Some(c.dropped.saturating_sub(p.dropped)),
    })
}

/// Convert conntrack state to payload metrics.
pub const fn convert_conntrack(state: &collectors::conntrack::ConntrackState) -> ConntrackMetrics {
    ConntrackMetrics {
        count: state.count,
        max: state.max,
    }
}

/// Convert a collector `ProcessSnapshot` to a payload `TopProcess`.
pub fn convert_top_process(snap: &collectors::top_processes::ProcessSnapshot) -> TopProcess {
    TopProcess {
        pid: snap.pid,
        name: snap.name.clone(),
        cmd: snap.cmd.clone(),
        state: snap.state.clone(),
        ppid: snap.ppid,
        user: snap.user.clone(),
        cpu_pct: snap.cpu_pct,
        mem_rss: snap.mem_rss,
        mem_pct: snap.mem_pct,
        mem_virt: snap.mem_virt,
        num_threads: snap.num_threads,
        uptime: snap.uptime_secs,
        majflt_rate: snap.majflt_rate,
        io_read_rate: snap.io_read_rate,
        io_write_rate: snap.io_write_rate,
        processor: snap.processor,
    }
}

/// Convert a list of process snapshots to payload format.
pub fn convert_top_processes(
    snapshots: &[collectors::top_processes::ProcessSnapshot],
) -> Vec<TopProcess> {
    snapshots.iter().map(convert_top_process).collect()
}

/// Compute OOM kill delta from previous and current cumulative counters.
///
/// Returns `None` if either sample is missing. Returns `Some(0)` when
/// both are present but no new kills occurred.
pub const fn compute_oom_delta(prev: Option<u64>, curr: Option<u64>) -> Option<u64> {
    match (prev, curr) {
        (Some(p), Some(c)) => Some(c.saturating_sub(p)),
        _ => None,
    }
}

/// Compute boot time from current epoch seconds and uptime seconds.
pub const fn compute_boot_time(now_secs: u64, uptime_secs: u64) -> u64 {
    now_secs.saturating_sub(uptime_secs)
}

/// Vmstat rate fields computed from two samples.
#[derive(Debug, Clone, Default)]
#[allow(clippy::struct_field_names)]
pub struct VmstatRates {
    pub swap_in_sec: Option<f64>,
    pub swap_out_sec: Option<f64>,
}

/// Compute vmstat rates from previous and current [`VmstatCounters`].
pub fn compute_vmstat_rates(
    prev: Option<&collectors::memory::VmstatCounters>,
    curr: Option<&collectors::memory::VmstatCounters>,
    elapsed: Duration,
) -> VmstatRates {
    match (prev, curr) {
        (Some(p), Some(c)) => {
            let secs = elapsed.as_secs_f64();
            if secs <= 0.0 {
                return VmstatRates::default();
            }
            VmstatRates {
                swap_in_sec: Some(c.pswpin.saturating_sub(p.pswpin) as f64 / secs),
                swap_out_sec: Some(c.pswpout.saturating_sub(p.pswpout) as f64 / secs),
            }
        }
        _ => VmstatRates::default(),
    }
}

/// Build memory and swap metrics from an optional [`MemInfo`], defaulting to zero.
pub fn build_mem_swap_metrics(
    mem_info: Option<&collectors::memory::MemInfo>,
    oom_kills_delta: Option<u64>,
    vmstat_rates: &VmstatRates,
) -> (MemMetrics, SwapMetrics) {
    mem_info.map_or(
        (
            MemMetrics {
                total_bytes: 0,
                available_bytes: 0,
                used_pct: 0.0,
                oom_kills_delta: None,
                committed_as: None,
                commit_limit: None,
                hw_corrupted: None,
                swap_in_sec: None,
                swap_out_sec: None,
            },
            SwapMetrics {
                total_bytes: 0,
                used_bytes: 0,
                used_pct: 0.0,
            },
        ),
        |info| {
            (
                MemMetrics {
                    total_bytes: info.mem_total,
                    available_bytes: info.mem_available,
                    used_pct: info.mem_used_pct,
                    oom_kills_delta,
                    committed_as: info.committed_as,
                    commit_limit: info.commit_limit,
                    hw_corrupted: info.hw_corrupted,
                    swap_in_sec: vmstat_rates.swap_in_sec,
                    swap_out_sec: vmstat_rates.swap_out_sec,
                },
                SwapMetrics {
                    total_bytes: info.swap_total,
                    used_bytes: info.swap_used,
                    used_pct: info.swap_used_pct,
                },
            )
        },
    )
}

/// Build an [`IdentityPayload`] from collected system values.
use crate::collectors::inventory::{BlockDevice, NetInterface};

#[allow(clippy::too_many_arguments)]
pub fn build_identity_payload(
    probe_version: &str,
    host_id: &str,
    hostname: &str,
    os: &str,
    kernel: &str,
    arch: &str,
    cpu_model: &str,
    uptime_seconds: u64,
    boot_time: u64,
    cpu_logical: Option<u32>,
    cpu_physical: Option<u32>,
    mem_total_bytes: Option<u64>,
    swap_total_bytes: Option<u64>,
    virtualization: Option<String>,
    net_interfaces: Option<Vec<NetInterface>>,
    disks: Option<Vec<BlockDevice>>,
    boot_mode: Option<String>,
    public_ips: PublicIps,
) -> IdentityPayload {
    IdentityPayload {
        probe_version: probe_version.to_string(),
        host_id: host_id.to_string(),
        hostname: hostname.to_string(),
        os: os.to_string(),
        kernel: kernel.to_string(),
        arch: arch.to_string(),
        cpu_model: cpu_model.to_string(),
        uptime_seconds,
        boot_time,
        cpu_logical,
        cpu_physical,
        mem_total_bytes,
        swap_total_bytes,
        virtualization,
        net_interfaces,
        disks,
        boot_mode,
        public_ip: preferred_public_ip(&public_ips),
        public_ip_v4: public_ips.v4,
        public_ip_v6: public_ips.v6,
    }
}

// --- Tier 2 conversion functions ---

use crate::collectors::tier2::disk_deep::DiskDeepScanInfo;
use crate::collectors::tier2::docker::DockerStatusInfo;
use crate::collectors::tier2::ports::ListeningPort;
use crate::collectors::tier2::security::SecurityPostureInfo;
use crate::collectors::tier2::software::SoftwareDiscoveryInfo;
use crate::collectors::tier2::systemd::SystemdServicesInfo;
use crate::collectors::tier2::websites::WebsiteDiscoveryData;

/// Convert collector ports to payload ports.
pub fn convert_ports(ports: Vec<ListeningPort>) -> Tier2Ports {
    Tier2Ports {
        listening: ports
            .into_iter()
            .map(|p| Tier2ListeningPort {
                port: p.port,
                bind: p.bind,
                protocol: p.protocol,
                pid: p.pid,
                process: p.process,
            })
            .collect(),
    }
}

/// Convert collector systemd to payload systemd.
pub fn convert_systemd(info: SystemdServicesInfo) -> Tier2Systemd {
    Tier2Systemd {
        failed_count: info.failed_count,
        failed: info
            .failed
            .into_iter()
            .map(|s| Tier2FailedService {
                unit: s.unit,
                load_state: s.load_state,
                active_state: s.active_state,
                sub_state: s.sub_state,
                description: s.description,
            })
            .collect(),
    }
}

/// Convert collector security to payload security.
pub fn convert_security(info: SecurityPostureInfo) -> Tier2Security {
    Tier2Security {
        ssh_password_auth: info.ssh_password_auth,
        ssh_root_login: info.ssh_root_login,
        ssh_failed_logins_7d: info.ssh_failed_logins_7d,
        firewall_active: info.firewall_active,
        firewall_default_policy: info.firewall_default_policy,
        fail2ban_active: info.fail2ban_active,
        fail2ban_banned_count: info.fail2ban_banned_count,
        unattended_upgrades_active: info.unattended_upgrades_active,
    }
}

/// Convert collector docker to payload docker.
pub fn convert_docker(info: DockerStatusInfo) -> Tier2Docker {
    Tier2Docker {
        installed: info.installed,
        version: info.version,
        containers: info
            .containers
            .into_iter()
            .map(|c| Tier2DockerContainer {
                id: c.id,
                name: c.name,
                image: c.image,
                status: c.status,
                state: c.state,
                cpu_pct: c.cpu_pct,
                mem_bytes: c.mem_bytes,
                restart_count: c.restart_count,
                started_at: c.started_at,
            })
            .collect(),
        images: info.images.map(|i| Tier2DockerImages {
            total_count: i.total_count,
            total_bytes: i.total_bytes,
            reclaimable_bytes: i.reclaimable_bytes,
        }),
    }
}

/// Convert collector disk deep to payload disk deep.
pub fn convert_disk_deep(info: DiskDeepScanInfo) -> Tier2DiskDeep {
    Tier2DiskDeep {
        top_dirs: info
            .top_dirs
            .into_iter()
            .map(|d| Tier2TopDir {
                path: d.path,
                size_bytes: d.size_bytes,
            })
            .collect(),
        journal_bytes: info.journal_bytes,
        large_files: info
            .large_files
            .into_iter()
            .map(|f| Tier2LargeFile {
                path: f.path,
                size_bytes: f.size_bytes,
            })
            .collect(),
    }
}

/// Convert collector software discovery to payload software.
pub fn convert_software(info: SoftwareDiscoveryInfo) -> Tier2Software {
    Tier2Software {
        detected: info
            .detected
            .into_iter()
            .map(|s| Tier2DetectedSoftware {
                id: s.id,
                name: s.name,
                category: s.category,
                version: s.version,
                source: s.source,
                running: s.running,
                listening_ports: s.listening_ports,
            })
            .collect(),
        scan_duration_ms: info.scan_duration_ms,
        version_duration_ms: info.version_duration_ms,
    }
}

/// Convert collector website discovery data to payload websites.
pub fn convert_websites(data: WebsiteDiscoveryData) -> Tier2Websites {
    Tier2Websites {
        sites: data
            .sites
            .into_iter()
            .map(|s| Tier2DiscoveredWebsite {
                domain: s.domain,
                web_server: s.web_server,
                ssl: s.ssl,
            })
            .collect(),
    }
}

/// Build a [`Tier2Payload`] from collected tier 2 data.
#[allow(clippy::too_many_arguments)]
pub fn build_tier2_payload(
    probe_version: &str,
    host_id: &str,
    timestamp: u64,
    ports: Option<Tier2Ports>,
    systemd: Option<Tier2Systemd>,
    security: Option<Tier2Security>,
    docker: Option<Tier2Docker>,
    disk_deep: Option<Tier2DiskDeep>,
    software: Option<Tier2Software>,
    websites: Option<Tier2Websites>,
    timezone: Option<String>,
    dns_resolvers: Option<Vec<String>>,
    dns_search: Option<Vec<String>>,
) -> Tier2Payload {
    Tier2Payload {
        probe_version: probe_version.to_string(),
        host_id: host_id.to_string(),
        timestamp,
        ports,
        systemd,
        security,
        docker,
        disk_deep,
        software,
        websites,
        timezone,
        dns_resolvers,
        dns_search,
    }
}

#[cfg(test)]
#[allow(clippy::float_cmp)]
mod tests {
    use super::*;

    #[test]
    fn build_identity_payload_normal() {
        let p = build_identity_payload(
            "0.2.0",
            "host-1",
            "myserver",
            "Ubuntu 22.04",
            "5.15.0",
            "x86_64",
            "Intel Xeon",
            86400,
            1_700_000_000,
            Some(8),
            Some(4),
            Some(8_388_608_000),
            Some(2_147_483_648),
            Some("kvm".to_string()),
            Some(vec![]),
            Some(vec![]),
            Some("uefi".to_string()),
            PublicIps {
                v4: Some("203.0.113.1".to_string()),
                v6: Some("2001:db8::2".to_string()),
            },
        );
        assert_eq!(p.probe_version, "0.2.0");
        assert_eq!(p.host_id, "host-1");
        assert_eq!(p.hostname, "myserver");
        assert_eq!(p.os, "Ubuntu 22.04");
        assert_eq!(p.kernel, "5.15.0");
        assert_eq!(p.arch, "x86_64");
        assert_eq!(p.cpu_model, "Intel Xeon");
        assert_eq!(p.uptime_seconds, 86400);
        assert_eq!(p.boot_time, 1_700_000_000);
        assert_eq!(p.cpu_logical, Some(8));
        assert_eq!(p.cpu_physical, Some(4));
        assert_eq!(p.mem_total_bytes, Some(8_388_608_000));
        assert_eq!(p.swap_total_bytes, Some(2_147_483_648));
        assert_eq!(p.virtualization, Some("kvm".to_string()));
        assert!(p.net_interfaces.unwrap().is_empty());
        assert!(p.disks.unwrap().is_empty());
        assert_eq!(p.boot_mode, Some("uefi".to_string()));
        assert_eq!(p.public_ip, Some("203.0.113.1".to_string()));
        assert_eq!(p.public_ip_v4, Some("203.0.113.1".to_string()));
        assert_eq!(p.public_ip_v6, Some("2001:db8::2".to_string()));
    }

    #[test]
    fn build_identity_payload_empty_fields() {
        let p = build_identity_payload(
            "",
            "",
            "",
            "",
            "",
            "",
            "",
            0,
            0,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            PublicIps::default(),
        );
        assert_eq!(p.host_id, "");
        assert_eq!(p.hostname, "");
        assert_eq!(p.uptime_seconds, 0);
        assert_eq!(p.boot_time, 0);
        assert_eq!(p.cpu_logical, None);
        assert_eq!(p.cpu_physical, None);
        assert_eq!(p.mem_total_bytes, None);
        assert_eq!(p.swap_total_bytes, None);
        assert_eq!(p.virtualization, None);
        assert_eq!(p.net_interfaces, None);
        assert_eq!(p.disks, None);
        assert_eq!(p.boot_mode, None);
        assert_eq!(p.public_ip, None);
        assert_eq!(p.public_ip_v4, None);
        assert_eq!(p.public_ip_v6, None);
    }

    #[test]
    fn classify_ip_literal_families() {
        assert_eq!(classify_ip_literal("203.0.113.1"), Some(IpFamily::V4));
        assert_eq!(classify_ip_literal("2001:db8::2"), Some(IpFamily::V6));
        assert_eq!(classify_ip_literal("::1"), Some(IpFamily::V6));
        assert_eq!(classify_ip_literal(" 203.0.113.1 "), Some(IpFamily::V4));
        assert_eq!(classify_ip_literal("not-an-ip"), None);
        assert_eq!(classify_ip_literal(""), None);
        assert_eq!(classify_ip_literal("999.1.1.1"), None);
    }

    #[test]
    fn preferred_public_ip_prefers_v4() {
        let ips = PublicIps {
            v4: Some("203.0.113.1".to_string()),
            v6: Some("2001:db8::2".to_string()),
        };
        assert_eq!(preferred_public_ip(&ips), Some("203.0.113.1".to_string()));
    }

    #[test]
    fn preferred_public_ip_falls_back_to_v6() {
        let ips = PublicIps {
            v4: None,
            v6: Some("2001:db8::2".to_string()),
        };
        assert_eq!(preferred_public_ip(&ips), Some("2001:db8::2".to_string()));
    }

    #[test]
    fn preferred_public_ip_without_any_family() {
        assert_eq!(preferred_public_ip(&PublicIps::default()), None);
    }

    #[test]
    fn public_ips_merge_keeps_a_family_the_refresh_lost() {
        // Double stack observed, then the IPv4 echo path fails and only IPv6 is
        // re-observed: the cached IPv4 must survive, and the preferred address
        // must stay the stored IPv4.
        let mut cached = PublicIps {
            v4: Some("203.0.113.1".to_string()),
            v6: Some("2001:db8::2".to_string()),
        };
        cached.merge(PublicIps {
            v4: None,
            v6: Some("2001:db8::9".to_string()),
        });

        assert_eq!(
            cached,
            PublicIps {
                v4: Some("203.0.113.1".to_string()),
                v6: Some("2001:db8::9".to_string()),
            }
        );
        assert_eq!(
            preferred_public_ip(&cached),
            Some("203.0.113.1".to_string())
        );
    }

    #[test]
    fn public_ips_merge_updates_only_the_family_it_observed() {
        let mut cached = PublicIps {
            v4: Some("203.0.113.1".to_string()),
            v6: Some("2001:db8::2".to_string()),
        };
        cached.merge(PublicIps {
            v4: Some("203.0.113.5".to_string()),
            v6: None,
        });

        assert_eq!(cached.v4, Some("203.0.113.5".to_string()));
        assert_eq!(cached.v6, Some("2001:db8::2".to_string()));
    }

    #[test]
    fn public_ips_merge_of_nothing_is_a_no_op() {
        let mut cached = PublicIps {
            v4: Some("203.0.113.1".to_string()),
            v6: None,
        };
        let before = cached.clone();
        cached.merge(PublicIps::default());
        assert_eq!(cached, before);
    }

    #[test]
    fn build_mem_swap_metrics_with_some() {
        use collectors::memory::MemInfo;

        let info = MemInfo {
            mem_total: 4_000_000,
            mem_available: 2_000_000,
            mem_used_pct: 50.0,
            swap_total: 1_000_000,
            swap_free: 500_000,
            swap_used: 500_000,
            swap_used_pct: 50.0,
            committed_as: None,
            commit_limit: None,
            hw_corrupted: None,
        };
        let (mem, swap) = build_mem_swap_metrics(Some(&info), Some(5), &VmstatRates::default());
        assert_eq!(mem.total_bytes, 4_000_000);
        assert_eq!(mem.available_bytes, 2_000_000);
        assert_eq!(mem.oom_kills_delta, Some(5));
        assert_eq!(swap.total_bytes, 1_000_000);
        assert_eq!(swap.used_bytes, 500_000);
    }

    #[test]
    fn build_mem_swap_metrics_with_none() {
        let (mem, swap) = build_mem_swap_metrics(None, None, &VmstatRates::default());
        assert_eq!(mem.total_bytes, 0);
        assert_eq!(mem.available_bytes, 0);
        assert_eq!(swap.total_bytes, 0);
        assert_eq!(swap.used_bytes, 0);
    }

    #[test]
    fn build_metrics_payload_normal() {
        let mem = MemMetrics {
            total_bytes: 4_000_000,
            available_bytes: 2_000_000,
            used_pct: 50.0,
            oom_kills_delta: None,
            committed_as: None,
            commit_limit: None,
            hw_corrupted: None,
            swap_in_sec: None,
            swap_out_sec: None,
        };
        let swap = SwapMetrics {
            total_bytes: 1_000_000,
            used_bytes: 500_000,
            used_pct: 50.0,
        };
        let disk = vec![DiskMetric {
            mount: "/".into(),
            device: "/dev/vda1".into(),
            fs_type: "ext4".into(),
            total_bytes: 100,
            avail_bytes: 50,
            used_pct: 50.0,
            inodes_used_pct: None,
        }];
        let net = vec![NetMetric {
            iface: "eth0".into(),
            rx_bytes_rate: 100.0,
            tx_bytes_rate: 200.0,
            rx_errors: 0,
            tx_errors: 0,
        }];
        let p = build_metrics_payload(
            "0.2.0",
            "host-1",
            1_700_000_000,
            30,
            4,
            (12.5, 1.2, 0.0),
            (0.5, 0.3, 0.2),
            mem,
            swap,
            disk,
            net,
            86400,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
        );
        assert_eq!(p.host_id, "host-1");
        assert_eq!(p.timestamp, 1_700_000_000);
        assert_eq!(p.interval, 30);
        assert_eq!(p.cpu.count, 4);
        assert_eq!(p.cpu.usage_pct, 12.5);
        assert_eq!(p.cpu.load1, 0.5);
        assert_eq!(p.disk.len(), 1);
        assert_eq!(p.net.len(), 1);
        assert_eq!(p.uptime_seconds, 86400);
    }

    #[test]
    fn build_metrics_payload_empty_collections() {
        let mem = MemMetrics {
            total_bytes: 0,
            available_bytes: 0,
            used_pct: 0.0,
            oom_kills_delta: None,
            committed_as: None,
            commit_limit: None,
            hw_corrupted: None,
            swap_in_sec: None,
            swap_out_sec: None,
        };
        let swap = SwapMetrics {
            total_bytes: 0,
            used_bytes: 0,
            used_pct: 0.0,
        };
        let p = build_metrics_payload(
            "0.2.0",
            "h",
            0,
            30,
            1,
            (0.0, 0.0, 0.0),
            (0.0, 0.0, 0.0),
            mem,
            swap,
            vec![],
            vec![],
            0,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
        );
        assert!(p.disk.is_empty());
        assert!(p.net.is_empty());
    }

    #[test]
    fn convert_disk_infos_normal() {
        use collectors::disk::DiskInfo;
        let infos = vec![DiskInfo {
            mount: "/data".into(),
            device: "/dev/vdb1".into(),
            fs_type: "xfs".into(),
            total_bytes: 1000,
            avail_bytes: 400,
            used_pct: 60.0,
            inodes_used_pct: None,
        }];
        let metrics = convert_disk_infos(infos);
        assert_eq!(metrics.len(), 1);
        assert_eq!(metrics[0].mount, "/data");
        assert_eq!(metrics[0].device, "/dev/vdb1");
        assert_eq!(metrics[0].fs_type, "xfs");
        assert_eq!(metrics[0].total_bytes, 1000);
    }

    #[test]
    fn convert_disk_infos_empty() {
        let metrics = convert_disk_infos(vec![]);
        assert!(metrics.is_empty());
    }

    #[test]
    fn convert_net_infos_normal() {
        use collectors::network::NetInfo;
        let infos = vec![NetInfo {
            iface: "eth0".into(),
            rx_bytes_rate: 100.0,
            tx_bytes_rate: 200.0,
            rx_errors: 1,
            tx_errors: 2,
        }];
        let metrics = convert_net_infos(infos);
        assert_eq!(metrics.len(), 1);
        assert_eq!(metrics[0].iface, "eth0");
        assert_eq!(metrics[0].rx_bytes_rate, 100.0);
    }

    #[test]
    fn convert_net_infos_empty() {
        let metrics = convert_net_infos(vec![]);
        assert!(metrics.is_empty());
    }

    #[test]
    fn compute_boot_time_normal() {
        assert_eq!(compute_boot_time(1_700_000_000, 86400), 1_699_913_600);
    }

    #[test]
    fn compute_boot_time_uptime_exceeds_now() {
        // saturating_sub should clamp to 0
        assert_eq!(compute_boot_time(100, 200), 0);
    }

    #[test]
    fn compute_boot_time_zero_uptime() {
        assert_eq!(compute_boot_time(1_700_000_000, 0), 1_700_000_000);
    }

    #[test]
    fn compute_cpu_delta_with_both() {
        let prev = CpuJiffies {
            user: 10000,
            nice: 200,
            system: 3000,
            idle: 40000,
            ..Default::default()
        };
        let curr = CpuJiffies {
            user: 11000,
            nice: 200,
            system: 3500,
            idle: 45000,
            ..Default::default()
        };
        let (usage, _, _) = compute_cpu_delta(Some(&prev), Some(&curr));
        assert!(usage > 0.0);
    }

    #[test]
    fn compute_cpu_delta_missing_prev() {
        let curr = CpuJiffies {
            user: 11000,
            ..Default::default()
        };
        let (usage, iowait, steal) = compute_cpu_delta(None, Some(&curr));
        assert_eq!(usage, 0.0);
        assert_eq!(iowait, 0.0);
        assert_eq!(steal, 0.0);
    }

    #[test]
    fn compute_cpu_delta_missing_curr() {
        let prev = CpuJiffies {
            user: 10000,
            ..Default::default()
        };
        let (usage, iowait, steal) = compute_cpu_delta(Some(&prev), None);
        assert_eq!(usage, 0.0);
        assert_eq!(iowait, 0.0);
        assert_eq!(steal, 0.0);
    }

    #[test]
    fn compute_cpu_delta_both_none() {
        let (usage, iowait, steal) = compute_cpu_delta(None, None);
        assert_eq!(usage, 0.0);
        assert_eq!(iowait, 0.0);
        assert_eq!(steal, 0.0);
    }

    #[test]
    fn compute_net_delta_with_both() {
        use collectors::network::NetCounters;
        let mut prev = HashMap::new();
        prev.insert(
            "eth0".to_string(),
            NetCounters {
                rx_bytes: 1000,
                tx_bytes: 2000,
                ..Default::default()
            },
        );
        let mut curr = HashMap::new();
        curr.insert(
            "eth0".to_string(),
            NetCounters {
                rx_bytes: 4000,
                tx_bytes: 5000,
                ..Default::default()
            },
        );
        let metrics = compute_net_delta(Some(&prev), Some(&curr), Duration::from_secs(30));
        assert_eq!(metrics.len(), 1);
        assert_eq!(metrics[0].iface, "eth0");
    }

    #[test]
    fn compute_net_delta_missing_prev() {
        use collectors::network::NetCounters;
        let mut curr = HashMap::new();
        curr.insert("eth0".to_string(), NetCounters::default());
        let metrics = compute_net_delta(None, Some(&curr), Duration::from_secs(30));
        assert!(metrics.is_empty());
    }

    #[test]
    fn compute_net_delta_both_none() {
        let metrics = compute_net_delta(None, None, Duration::from_secs(30));
        assert!(metrics.is_empty());
    }

    // --- Tier 2 conversion tests ---

    #[test]
    fn convert_ports_normal() {
        let ports = vec![ListeningPort {
            port: 22,
            bind: "0.0.0.0".into(),
            protocol: "tcp".into(),
            pid: Some(1234),
            process: Some("sshd".into()),
        }];
        let result = convert_ports(ports);
        assert_eq!(result.listening.len(), 1);
        assert_eq!(result.listening[0].port, 22);
        assert_eq!(result.listening[0].bind, "0.0.0.0");
        assert_eq!(result.listening[0].process, Some("sshd".into()));
    }

    #[test]
    fn convert_ports_empty() {
        let result = convert_ports(vec![]);
        assert!(result.listening.is_empty());
    }

    #[test]
    fn convert_systemd_normal() {
        use collectors::tier2::systemd::FailedService;
        let info = SystemdServicesInfo {
            failed_count: 1,
            failed: vec![FailedService {
                unit: "nginx.service".into(),
                load_state: "loaded".into(),
                active_state: "failed".into(),
                sub_state: "failed".into(),
                description: "The nginx HTTP server".into(),
            }],
        };
        let result = convert_systemd(info);
        assert_eq!(result.failed_count, 1);
        assert_eq!(result.failed.len(), 1);
        assert_eq!(result.failed[0].unit, "nginx.service");
        assert_eq!(result.failed[0].description, "The nginx HTTP server");
    }

    #[test]
    fn convert_security_normal() {
        let info = SecurityPostureInfo {
            ssh_password_auth: Some(false),
            ssh_root_login: Some("no".into()),
            ssh_failed_logins_7d: Some(42),
            firewall_active: Some(true),
            firewall_default_policy: Some("deny".into()),
            fail2ban_active: Some(true),
            fail2ban_banned_count: Some(3),
            unattended_upgrades_active: Some(true),
        };
        let result = convert_security(info);
        assert_eq!(result.ssh_password_auth, Some(false));
        assert_eq!(result.ssh_root_login, Some("no".into()));
        assert_eq!(result.ssh_failed_logins_7d, Some(42));
        assert_eq!(result.firewall_active, Some(true));
        assert_eq!(result.fail2ban_banned_count, Some(3));
    }

    #[test]
    fn convert_docker_normal() {
        use collectors::tier2::docker::{DockerContainer, DockerImagesInfo};
        let info = DockerStatusInfo {
            installed: true,
            version: Some("24.0.5".into()),
            containers: vec![DockerContainer {
                id: "abc123".into(),
                name: "web".into(),
                image: "nginx:latest".into(),
                status: "Up 2 hours".into(),
                state: "running".into(),
                cpu_pct: Some(1.5),
                mem_bytes: Some(50_000_000),
                restart_count: 0,
                started_at: Some(1_700_000_000),
            }],
            images: Some(DockerImagesInfo {
                total_count: 5,
                total_bytes: 1_000_000_000,
                reclaimable_bytes: 200_000_000,
            }),
        };
        let result = convert_docker(info);
        assert!(result.installed);
        assert_eq!(result.version, Some("24.0.5".into()));
        assert_eq!(result.containers.len(), 1);
        assert_eq!(result.containers[0].name, "web");
        assert_eq!(result.containers[0].restart_count, 0);
        let imgs = result.images.unwrap();
        assert_eq!(imgs.total_count, 5);
        assert_eq!(imgs.reclaimable_bytes, 200_000_000);
    }

    #[test]
    fn convert_docker_no_images() {
        let info = DockerStatusInfo {
            installed: true,
            version: None,
            containers: vec![],
            images: None,
        };
        let result = convert_docker(info);
        assert!(result.images.is_none());
    }

    #[test]
    fn convert_disk_deep_normal() {
        use collectors::tier2::disk_deep::{LargeFile, TopDir};
        let info = DiskDeepScanInfo {
            top_dirs: vec![TopDir {
                path: "/var/log".into(),
                size_bytes: 500_000_000,
            }],
            journal_bytes: Some(100_000_000),
            large_files: vec![LargeFile {
                path: "/var/log/syslog".into(),
                size_bytes: 50_000_000,
            }],
        };
        let result = convert_disk_deep(info);
        assert_eq!(result.top_dirs.len(), 1);
        assert_eq!(result.top_dirs[0].path, "/var/log");
        assert_eq!(result.journal_bytes, Some(100_000_000));
        assert_eq!(result.large_files.len(), 1);
        assert_eq!(result.large_files[0].size_bytes, 50_000_000);
    }

    #[test]
    fn build_tier2_payload_normal() {
        let payload = build_tier2_payload(
            "0.2.0",
            "host-1",
            1_700_000_000,
            Some(convert_ports(vec![])),
            None,
            None,
            None,
            None,
            None,
            None,
            Some("UTC".to_string()),
            Some(vec!["1.1.1.1".to_string()]),
            Some(vec![]),
        );
        assert_eq!(payload.probe_version, "0.2.0");
        assert_eq!(payload.host_id, "host-1");
        assert_eq!(payload.timestamp, 1_700_000_000);
        assert!(payload.ports.is_some());
        assert!(payload.software.is_none());
        assert!(payload.websites.is_none());
        assert_eq!(payload.timezone, Some("UTC".to_string()));
        assert_eq!(payload.dns_resolvers, Some(vec!["1.1.1.1".to_string()]));
        assert_eq!(payload.dns_search, Some(vec![]));
    }

    #[test]
    fn net_delta_different_elapsed_produces_different_rates() {
        use collectors::network::NetCounters;

        let mut prev = HashMap::new();
        prev.insert(
            "eth0".to_string(),
            NetCounters {
                rx_bytes: 1000,
                tx_bytes: 2000,
                ..Default::default()
            },
        );
        let mut curr = HashMap::new();
        curr.insert(
            "eth0".to_string(),
            NetCounters {
                rx_bytes: 4000,
                tx_bytes: 5000,
                ..Default::default()
            },
        );

        // Same delta (3000 bytes), different elapsed → different rates
        let m30 = compute_net_delta(Some(&prev), Some(&curr), Duration::from_secs(30));
        let m60 = compute_net_delta(Some(&prev), Some(&curr), Duration::from_secs(60));
        let m90 = compute_net_delta(Some(&prev), Some(&curr), Duration::from_secs(90));

        assert_eq!(m30.len(), 1);
        assert_eq!(m60.len(), 1);
        assert_eq!(m90.len(), 1);

        // 3000/30 = 100, 3000/60 = 50, 3000/90 ≈ 33.3
        assert!(m30[0].rx_bytes_rate > m60[0].rx_bytes_rate);
        assert!(m60[0].rx_bytes_rate > m90[0].rx_bytes_rate);
        assert!((m30[0].rx_bytes_rate - 100.0).abs() < f64::EPSILON);
        assert!((m60[0].rx_bytes_rate - 50.0).abs() < f64::EPSILON);
    }

    #[test]
    fn convert_psi_maps_all_fields() {
        use collectors::psi::{PsiData, PsiLine, PsiResource};

        let data = PsiData {
            cpu: PsiResource {
                some: PsiLine { avg60: 2.13 },
            },
            memory: PsiResource {
                some: PsiLine { avg60: 0.5 },
            },
            io: PsiResource {
                some: PsiLine { avg60: 0.01 },
            },
        };

        let psi = convert_psi(&data);
        assert!((psi.cpu_some_avg60 - 2.13).abs() < f64::EPSILON);
        assert!((psi.mem_some_avg60 - 0.5).abs() < f64::EPSILON);
        assert!((psi.io_some_avg60 - 0.01).abs() < f64::EPSILON);
    }

    #[test]
    fn build_metrics_payload_with_psi() {
        let mem = MemMetrics {
            total_bytes: 0,
            available_bytes: 0,
            used_pct: 0.0,
            oom_kills_delta: None,
            committed_as: None,
            commit_limit: None,
            hw_corrupted: None,
            swap_in_sec: None,
            swap_out_sec: None,
        };
        let swap = SwapMetrics {
            total_bytes: 0,
            used_bytes: 0,
            used_pct: 0.0,
        };
        let psi = Some(PsiMetrics {
            cpu_some_avg60: 3.0,
            mem_some_avg60: 0.5,
            io_some_avg60: 0.1,
        });
        let p = build_metrics_payload(
            "0.3.0",
            "h",
            0,
            30,
            1,
            (0.0, 0.0, 0.0),
            (0.0, 0.0, 0.0),
            mem,
            swap,
            vec![],
            vec![],
            0,
            psi,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
        );
        assert!(p.psi.is_some());
        assert!((p.psi.unwrap().cpu_some_avg60 - 3.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_oom_delta_normal() {
        assert_eq!(compute_oom_delta(Some(5), Some(8)), Some(3));
    }

    #[test]
    fn compute_oom_delta_no_change() {
        assert_eq!(compute_oom_delta(Some(5), Some(5)), Some(0));
    }

    #[test]
    fn compute_oom_delta_missing_prev() {
        assert!(compute_oom_delta(None, Some(3)).is_none());
    }

    #[test]
    fn compute_oom_delta_missing_curr() {
        assert!(compute_oom_delta(Some(3), None).is_none());
    }

    #[test]
    fn compute_oom_delta_both_none() {
        assert!(compute_oom_delta(None, None).is_none());
    }

    #[test]
    fn compute_oom_delta_counter_reset() {
        // Counter reset: curr < prev → saturating_sub returns 0
        assert_eq!(compute_oom_delta(Some(10), Some(3)), Some(0));
    }

    #[test]
    fn compute_disk_io_delta_both_none() {
        assert!(compute_disk_io_delta(None, None, Duration::from_secs(30)).is_none());
    }

    #[test]
    fn compute_disk_io_delta_missing_prev() {
        use collectors::disk_io::DiskIoCounters;
        let curr = vec![DiskIoCounters {
            device: "sda".into(),
            ..Default::default()
        }];
        assert!(compute_disk_io_delta(None, Some(&curr), Duration::from_secs(30)).is_none());
    }

    #[test]
    fn compute_disk_io_delta_normal() {
        use collectors::disk_io::DiskIoCounters;
        let prev = vec![DiskIoCounters {
            device: "sda".into(),
            reads_completed: 1000,
            writes_completed: 5000,
            io_ms: 5000,
            read_ms: 1000,
            write_ms: 2000,
        }];
        let curr = vec![DiskIoCounters {
            device: "sda".into(),
            reads_completed: 1300,
            writes_completed: 5600,
            io_ms: 8000,
            read_ms: 4000,
            write_ms: 8000,
        }];
        let result =
            compute_disk_io_delta(Some(&prev), Some(&curr), Duration::from_secs(30)).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].device, "sda");
        assert!((result[0].read_iops - 10.0).abs() < f64::EPSILON);
        assert!((result[0].write_iops - 20.0).abs() < f64::EPSILON);
        assert!((result[0].io_util_pct - 10.0).abs() < 0.1);
        assert!((result[0].read_await_ms.unwrap() - 10.0).abs() < f64::EPSILON);
        assert!((result[0].write_await_ms.unwrap() - 10.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_disk_io_delta_new_device_ignored() {
        use collectors::disk_io::DiskIoCounters;
        let prev = vec![DiskIoCounters {
            device: "sda".into(),
            ..Default::default()
        }];
        let curr = vec![
            DiskIoCounters {
                device: "sda".into(),
                reads_completed: 100,
                ..Default::default()
            },
            DiskIoCounters {
                device: "sdb".into(),
                reads_completed: 50,
                ..Default::default()
            },
        ];
        let result =
            compute_disk_io_delta(Some(&prev), Some(&curr), Duration::from_secs(30)).unwrap();
        // sdb not in prev → not in result
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].device, "sda");
    }

    #[test]
    fn compute_disk_io_delta_util_capped_at_100() {
        use collectors::disk_io::DiskIoCounters;
        let prev = vec![DiskIoCounters {
            device: "sda".into(),
            io_ms: 0,
            ..Default::default()
        }];
        let curr = vec![DiskIoCounters {
            device: "sda".into(),
            io_ms: 60000, // 60s of I/O in 30s = 200% → should cap at 100%
            ..Default::default()
        }];
        let result =
            compute_disk_io_delta(Some(&prev), Some(&curr), Duration::from_secs(30)).unwrap();
        assert!((result[0].io_util_pct - 100.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_disk_io_delta_zero_elapsed() {
        use collectors::disk_io::DiskIoCounters;
        let prev = vec![DiskIoCounters {
            device: "sda".into(),
            reads_completed: 100,
            ..Default::default()
        }];
        let curr = vec![DiskIoCounters {
            device: "sda".into(),
            reads_completed: 200,
            ..Default::default()
        }];
        let result =
            compute_disk_io_delta(Some(&prev), Some(&curr), Duration::from_secs(0)).unwrap();
        assert!(result.is_empty());
    }

    // --- Converter function tests ---

    #[test]
    fn convert_tcp_maps_all_fields() {
        use collectors::tcp::TcpState;
        let state = TcpState {
            established: 42,
            time_wait: 10,
            orphan: 3,
        };
        let m = convert_tcp(&state);
        assert_eq!(m.established, 42);
        assert_eq!(m.time_wait, 10);
        assert_eq!(m.orphan, 3);
    }

    #[test]
    fn convert_conntrack_maps_all_fields() {
        use collectors::conntrack::ConntrackState;
        let state = ConntrackState {
            count: 1500,
            max: 65536,
        };
        let m = convert_conntrack(&state);
        assert_eq!(m.count, 1500);
        assert_eq!(m.max, 65536);
    }

    // --- Delta/rate function tests ---

    #[test]
    fn compute_snmp_delta_normal() {
        use collectors::snmp::SnmpCounters;
        let prev = SnmpCounters { retrans_segs: 100 };
        let curr = SnmpCounters { retrans_segs: 400 };
        let m = compute_snmp_delta(Some(&prev), Some(&curr), Duration::from_secs(30)).unwrap();
        assert!((m.retrans_segs_sec.unwrap() - 10.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_snmp_delta_none_when_missing() {
        use collectors::snmp::SnmpCounters;
        assert!(
            compute_snmp_delta(
                None,
                Some(&SnmpCounters::default()),
                Duration::from_secs(30)
            )
            .is_none()
        );
        assert!(
            compute_snmp_delta(
                Some(&SnmpCounters::default()),
                None,
                Duration::from_secs(30)
            )
            .is_none()
        );
        assert!(compute_snmp_delta(None, None, Duration::from_secs(30)).is_none());
    }

    #[test]
    fn compute_snmp_delta_zero_elapsed() {
        use collectors::snmp::SnmpCounters;
        let c = SnmpCounters::default();
        assert!(compute_snmp_delta(Some(&c), Some(&c), Duration::from_secs(0)).is_none());
    }

    #[test]
    fn compute_netstat_delta_normal() {
        use collectors::netstat::NetstatCounters;
        let prev = NetstatCounters { listen_drops: 5 };
        let curr = NetstatCounters { listen_drops: 7 };
        let m = compute_netstat_delta(Some(&prev), Some(&curr)).unwrap();
        assert_eq!(m.listen_drops_delta, Some(2));
    }

    #[test]
    fn compute_netstat_delta_none_when_missing() {
        use collectors::netstat::NetstatCounters;
        assert!(compute_netstat_delta(None, Some(&NetstatCounters::default())).is_none());
        assert!(compute_netstat_delta(Some(&NetstatCounters::default()), None).is_none());
        assert!(compute_netstat_delta(None, None).is_none());
    }

    #[test]
    fn compute_softnet_delta_normal() {
        use collectors::softnet::SoftnetCounters;
        let prev = SoftnetCounters { dropped: 5 };
        let curr = SoftnetCounters { dropped: 8 };
        let m = compute_softnet_delta(Some(&prev), Some(&curr)).unwrap();
        assert_eq!(m.dropped_delta, Some(3));
    }

    #[test]
    fn compute_softnet_delta_none_when_missing() {
        use collectors::softnet::SoftnetCounters;
        assert!(compute_softnet_delta(None, Some(&SoftnetCounters::default())).is_none());
        assert!(compute_softnet_delta(Some(&SoftnetCounters::default()), None).is_none());
        assert!(compute_softnet_delta(None, None).is_none());
    }

    #[test]
    fn compute_vmstat_rates_normal() {
        use collectors::memory::VmstatCounters;
        let prev = VmstatCounters {
            oom_kill: Some(0),
            pswpin: 100,
            pswpout: 200,
        };
        let curr = VmstatCounters {
            oom_kill: Some(1),
            pswpin: 400,
            pswpout: 800,
        };
        let r = compute_vmstat_rates(Some(&prev), Some(&curr), Duration::from_secs(30));
        assert!((r.swap_in_sec.unwrap() - 10.0).abs() < f64::EPSILON);
        assert!((r.swap_out_sec.unwrap() - 20.0).abs() < f64::EPSILON);
    }

    #[test]
    fn compute_vmstat_rates_default_when_missing() {
        use collectors::memory::VmstatCounters;
        let c = VmstatCounters::default();
        let r = compute_vmstat_rates(None, Some(&c), Duration::from_secs(30));
        assert!(r.swap_in_sec.is_none());
        assert!(r.swap_out_sec.is_none());

        let r2 = compute_vmstat_rates(Some(&c), None, Duration::from_secs(30));
        assert!(r2.swap_in_sec.is_none());

        let r3 = compute_vmstat_rates(None, None, Duration::from_secs(30));
        assert!(r3.swap_in_sec.is_none());
    }

    #[test]
    fn compute_vmstat_rates_zero_elapsed() {
        use collectors::memory::VmstatCounters;
        let c = VmstatCounters {
            pswpin: 100,
            ..Default::default()
        };
        let r = compute_vmstat_rates(Some(&c), Some(&c), Duration::from_secs(0));
        assert!(r.swap_in_sec.is_none());
        assert!(r.swap_out_sec.is_none());
    }

    // --- Top process converter tests ---

    fn make_test_snapshot() -> collectors::top_processes::ProcessSnapshot {
        collectors::top_processes::ProcessSnapshot {
            pid: 1234,
            name: "nginx".to_string(),
            cmd: "nginx: worker process".to_string(),
            state: "S".to_string(),
            ppid: 1,
            user: "www-data".to_string(),
            cpu_pct: Some(12.5),
            mem_rss: 50_000_000,
            mem_pct: 2.5,
            mem_virt: 200_000_000,
            num_threads: 4,
            uptime_secs: 86400,
            majflt_rate: Some(0.1),
            io_read_rate: Some(1024.0),
            io_write_rate: Some(512.0),
            processor: 2,
        }
    }

    #[test]
    fn convert_top_process_maps_all_fields() {
        let snap = make_test_snapshot();
        let tp = convert_top_process(&snap);
        assert_eq!(tp.pid, 1234);
        assert_eq!(tp.name, "nginx");
        assert_eq!(tp.cmd, "nginx: worker process");
        assert_eq!(tp.state, "S");
        assert_eq!(tp.ppid, 1);
        assert_eq!(tp.user, "www-data");
        assert!((tp.cpu_pct.unwrap() - 12.5).abs() < f64::EPSILON);
        assert_eq!(tp.mem_rss, 50_000_000);
        assert!((tp.mem_pct - 2.5).abs() < f64::EPSILON);
        assert_eq!(tp.mem_virt, 200_000_000);
        assert_eq!(tp.num_threads, 4);
        assert_eq!(tp.uptime, 86400);
        assert!((tp.majflt_rate.unwrap() - 0.1).abs() < f64::EPSILON);
        assert!((tp.io_read_rate.unwrap() - 1024.0).abs() < f64::EPSILON);
        assert!((tp.io_write_rate.unwrap() - 512.0).abs() < f64::EPSILON);
        assert_eq!(tp.processor, 2);
    }

    #[test]
    fn convert_top_processes_multiple() {
        let snap1 = make_test_snapshot();
        let mut snap2 = make_test_snapshot();
        snap2.pid = 5678;
        snap2.name = "redis-server".to_string();
        let result = convert_top_processes(&[snap1, snap2]);
        assert_eq!(result.len(), 2);
        assert_eq!(result[0].pid, 1234);
        assert_eq!(result[1].pid, 5678);
        assert_eq!(result[1].name, "redis-server");
    }

    #[test]
    fn convert_top_processes_empty() {
        let result = convert_top_processes(&[]);
        assert!(result.is_empty());
    }

    // --- Tier 2 converter tests ---

    #[test]
    fn convert_software_maps_all_fields() {
        use collectors::tier2::software::{DetectedSoftware, SoftwareDiscoveryInfo};
        let info = SoftwareDiscoveryInfo {
            detected: vec![
                DetectedSoftware {
                    id: "nginx".to_string(),
                    name: "Nginx".to_string(),
                    category: "web-server".to_string(),
                    version: Some("1.24.0".to_string()),
                    source: "dpkg".to_string(),
                    running: true,
                    listening_ports: vec![80, 443],
                },
                DetectedSoftware {
                    id: "redis".to_string(),
                    name: "Redis".to_string(),
                    category: "database".to_string(),
                    version: None,
                    source: "binary".to_string(),
                    running: false,
                    listening_ports: vec![],
                },
            ],
            scan_duration_ms: 150,
            version_duration_ms: 320,
        };
        let result = convert_software(info);
        assert_eq!(result.detected.len(), 2);
        assert_eq!(result.detected[0].id, "nginx");
        assert_eq!(result.detected[0].name, "Nginx");
        assert_eq!(result.detected[0].category, "web-server");
        assert_eq!(result.detected[0].version, Some("1.24.0".to_string()));
        assert_eq!(result.detected[0].source, "dpkg");
        assert!(result.detected[0].running);
        assert_eq!(result.detected[0].listening_ports, vec![80, 443]);
        assert_eq!(result.detected[1].id, "redis");
        assert_eq!(result.detected[1].version, None);
        assert!(!result.detected[1].running);
        assert!(result.detected[1].listening_ports.is_empty());
        assert_eq!(result.scan_duration_ms, 150);
        assert_eq!(result.version_duration_ms, 320);
    }

    #[test]
    fn convert_software_empty() {
        use collectors::tier2::software::SoftwareDiscoveryInfo;
        let info = SoftwareDiscoveryInfo {
            detected: vec![],
            scan_duration_ms: 0,
            version_duration_ms: 0,
        };
        let result = convert_software(info);
        assert!(result.detected.is_empty());
    }

    #[test]
    fn convert_websites_maps_all_fields() {
        use collectors::tier2::websites::{DiscoveredWebsite, WebsiteDiscoveryData};
        let data = WebsiteDiscoveryData {
            sites: vec![
                DiscoveredWebsite {
                    domain: "example.com".to_string(),
                    web_server: "nginx".to_string(),
                    ssl: true,
                },
                DiscoveredWebsite {
                    domain: "test.local".to_string(),
                    web_server: "apache".to_string(),
                    ssl: false,
                },
            ],
        };
        let result = convert_websites(data);
        assert_eq!(result.sites.len(), 2);
        assert_eq!(result.sites[0].domain, "example.com");
        assert_eq!(result.sites[0].web_server, "nginx");
        assert!(result.sites[0].ssl);
        assert_eq!(result.sites[1].domain, "test.local");
        assert_eq!(result.sites[1].web_server, "apache");
        assert!(!result.sites[1].ssl);
    }

    #[test]
    fn convert_websites_empty() {
        use collectors::tier2::websites::WebsiteDiscoveryData;
        let data = WebsiteDiscoveryData { sites: vec![] };
        let result = convert_websites(data);
        assert!(result.sites.is_empty());
    }
}
