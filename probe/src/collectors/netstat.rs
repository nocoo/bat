//! Extended TCP statistics from `/proc/net/netstat`.
//!
//! Same two-line format as `/proc/net/snmp` — parses the `TcpExt:` section.

/// Parsed counters from the `TcpExt:` section of `/proc/net/netstat`.
#[derive(Debug, Clone, Default)]
pub struct NetstatCounters {
    pub listen_drops: u64,
}

/// Parse `/proc/net/netstat` content.
pub fn parse_netstat(content: &str) -> Option<NetstatCounters> {
    let lines: Vec<&str> = content.lines().collect();
    let mut counters = NetstatCounters::default();
    let mut found = false;

    let mut i = 0;
    while i + 1 < lines.len() {
        let header = lines[i];
        let values = lines[i + 1];

        if header.starts_with("TcpExt:") && values.starts_with("TcpExt:") {
            let header_fields: Vec<&str> = header.split_whitespace().collect();
            let value_fields: Vec<&str> = values.split_whitespace().collect();

            for (name, val_str) in header_fields
                .iter()
                .skip(1)
                .zip(value_fields.iter().skip(1))
            {
                if *name == "ListenDrops"
                    && let Ok(val) = val_str.parse::<u64>()
                {
                    counters.listen_drops = val;
                }
            }
            found = true;
            i += 2;
        } else {
            i += 1;
        }
    }

    if found { Some(counters) } else { None }
}

/// Read netstat counters from a parameterized path (for testing).
pub fn read_netstat_from(path: &str) -> Option<NetstatCounters> {
    let content = std::fs::read_to_string(path).ok()?;
    parse_netstat(&content)
}

/// Read netstat counters from `/proc/net/netstat`.
#[cfg_attr(coverage_nightly, coverage(off))]
pub fn read_netstat() -> Option<NetstatCounters> {
    read_netstat_from("/proc/net/netstat")
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROC_NET_NETSTAT: &str = "\
TcpExt: SyncookiesSent SyncookiesRecv SyncookiesFailed EmbryonicRsts PruneCalled RcvPruned OfsPruned OutOfWindowIcmps LockDroppedIcmps ArpFilter TW TWRecycled TWKilled PAWSActive PAWSEstab DelayedACKs DelayedACKLocked DelayedACKLost ListenOverflows ListenDrops TCPHPHits TCPPureAcks TCPHPAcks TCPRenoRecovery TCPSackRecovery TCPSACKReneging TCPSACKReorder TCPRenoReorder TCPTSReorder TCPFullUndo TCPPartialUndo TCPDSACKUndo TCPLossUndo TCPLostRetransmit TCPRenoFailures TCPSackFailures TCPLossFailures TCPFastRetrans TCPSlowStartRetrans TCPTimeouts TCPLossProbes TCPLossProbeRecovery TCPRenoRecoveryFail TCPSackRecoveryFail TCPRcvCollapsed TCPBacklogCoalesce TCPAbortOnData TCPAbortOnClose TCPAbortOnMemory TCPAbortOnTimeout TCPAbortOnLinger TCPAbortFailed TCPMemoryPressures TCPMemoryPressuresChrono TCPSACKDiscard TCPDSACKIgnoredOld TCPDSACKIgnoredNoUndo TCPSpuriousRTOs TCPMD5NotFound TCPMD5Unexpected TCPMD5Failure TCPSackShifted TCPSackMerged TCPSackShiftFallback TCPBacklogDrop TCPMinTTLDrop TCPDeferAcceptDrop IPReversePathFilter TCPTimeWaitOverflow TCPReqQFullDoCookies TCPReqQFullDrop TCPRetransFail TCPRcvCoalesce TCPOFOQueue TCPOFOMerge TCPChallengeACK TCPSYNChallenge TCPFastOpenActive TCPFastOpenActiveFail TCPFastOpenPassive TCPFastOpenPassiveFail TCPFastOpenListenOverflow TCPFastOpenCookieReqd TCPFastOpenBlackhole TCPSpuriousRtxHostQueues TCPAutoCorking TCPFromZeroWindowAdv TCPToZeroWindowAdv TCPWantZeroWindowAdv TCPSynRetrans TCPOrigDataSent TCPHystartTrainDetect TCPHystartTrainCwnd TCPHystartDelayDetect TCPHystartDelayCwnd TCPACKSkippedSynRecv TCPACKSkippedPAWS TCPACKSkippedSeq TCPACKSkippedFinWait2 TCPACKSkippedTimeWait TCPACKSkippedChallenge TCPWinProbe TCPKeepAlive TCPMTUPFail TCPMTUPSuccess TCPDelivered TCPDeliveredCE TCPAckCompressed TCPZeroWindowDrop TCPRcvQDrop TCPWqueueTooBig TCPFastOpenPassiveAltKey
TcpExt: 5 0 0 0 0 0 0 0 0 0 100 0 0 0 0 500 0 10 42 38 1000 2000 3000 0 10 0 0 0 0 0 0 0 50 0 0 0 0 15 0 200 100 50 0 0 0 500 100 50 3 20 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 5000 99 5 0 0 0 0 0 0 0 0 0 10000 0 0 0 77 50000 0 0 0 0 0 0 0 0 0 0 0 1000 0 0 60000 0 0 0 0 0 0
IpExt: InNoRoutes InTruncatedPkts InMcastPkts OutMcastPkts InBcastPkts OutBcastPkts InOctets OutOctets InMcastOctets OutMcastOctets InBcastOctets OutBcastOctets InCsumErrors InNoECTPkts InECT1Pkts InECT0Pkts InCEPkts ReasmOverlaps
IpExt: 0 0 100 200 300 0 99999999 88888888 1000 2000 3000 0 0 123456 0 0 0 0
";

    #[test]
    fn parse_netstat_full() {
        let counters = parse_netstat(PROC_NET_NETSTAT).unwrap();
        assert_eq!(counters.listen_drops, 38);
    }

    #[test]
    fn parse_netstat_missing_tcpext() {
        let content = "\
IpExt: InNoRoutes InTruncatedPkts
IpExt: 0 0
";
        assert!(parse_netstat(content).is_none());
    }

    #[test]
    fn parse_netstat_partial_fields() {
        let content = "\
TcpExt: ListenDrops TCPTimeouts
TcpExt: 10 20
";
        let counters = parse_netstat(content).unwrap();
        assert_eq!(counters.listen_drops, 10);
    }

    #[test]
    fn parse_netstat_empty() {
        assert!(parse_netstat("").is_none());
    }

    #[test]
    fn read_netstat_from_tempfile() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("netstat");
        std::fs::write(&path, PROC_NET_NETSTAT).unwrap();
        let counters = read_netstat_from(path.to_str().unwrap()).unwrap();
        assert_eq!(counters.listen_drops, 38);
    }

    #[test]
    fn read_netstat_from_missing_file() {
        assert!(read_netstat_from("/nonexistent/netstat").is_none());
    }
}
