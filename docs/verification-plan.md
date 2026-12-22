# Verification plan

## Ubuntu VM — Stage 1, 22 December 2026 UTC

I kept the [raw command logs](../evidence/hq-01/) from the current VM session. The following checks cover HQ only.

| Check and command | Expected | Result |
|---|---|---|
| Core uplink · `ip netns exec HQ-R1 ping -c 3 10.255.1.2` | Three replies | [Pass, 3/3](../evidence/hq-01/uplink.log) |
| Both peers · `vtysh -N NAME -c 'show ip ospf neighbor'` in each namespace | Full with the opposite router ID | Pass, [HQ-R1](../evidence/hq-01/HQ-R1-ospf.log) and [HQ-CORE1](../evidence/hq-01/HQ-CORE1-ospf.log) |
| Edge routes · `vtysh -N HQ-R1 -c 'show ip route ospf'` and `ip -n HQ-R1 route` | Six HQ /24 routes via 10.255.1.2 | [Fail at 15:08:20](../evidence/hq-01/HQ-R1-ospf.log), uplink only. [Pass at 15:08:46](../evidence/hq-01/core-followup.log), all six routes after convergence. No configuration change. |
| Address ownership · `ip -n NAME -br addr` | Only the primary owns 10.10.40.1 and 10.10.50.1 | Pass, [primary](../evidence/hq-01/HQ-FW1-vip.log) and [standby](../evidence/hq-01/HQ-FW2-vip.log) |
| Sync link · `ip netns exec HQ-FW1 ping -c 3 10.255.1.6` | Three replies | [Pass, 3/3](../evidence/hq-01/sync-link.log) |
| Transit VIP · `ip netns exec HQ-CORE1 ping -c 3 10.10.40.1` | Three replies | [Pass, 3/3](../evidence/hq-01/vip-path.log) |
| TCP state · `conntrack -L -p tcp --dport 18081` on each firewall | Same established flow | [Pass](../evidence/hq-01/sync-kernel.log). I tested a temporary listener on the primary VIP. The earlier [cache check](../evidence/hq-01/core-followup.log) was inconclusive on the standby. |

I did not test failover, session survival or forwarded DMZ traffic. The original cross-site checks below remain pending. Their IOS commands apply to the original drafts.

## Original verification checklist

I will run these checks alongside the [full checklist](../testing/verification-checklist.md). I will replace bracketed targets with actual host addresses and use the client commands below on compatible test hosts. I will record each site, date, command and observed output, including failures.

## DHCP leases

I ran `udhcpc -i data -n -q -t 3 -T 3 -s /bin/true` on temporary clients in the four HQ scopes. I checked each address against the server lease table. I did not apply client routes or DNS settings. The branch PCs have static addresses.

Result — Pass for lease acquisition. HQ-DC1 issued [10.10.10.165](../evidence/hq-services-01/lease10.log), [10.10.20.142](../evidence/hq-services-01/lease20.log), [10.10.30.167](../evidence/hq-services-01/lease30.log) and [10.10.99.113](../evidence/hq-services-01/lease99.log). All four appear in the [lease table](../evidence/hq-services-01/leases.log).

## Inter-VLAN routing

From Users at each site I will run `curl -I https://[LOCAL_SERVER_NAME]/` against a known HTTPS service in Servers and `ping [LOCAL_MANAGEMENT_IP]`. I expect an HTTP response across VLANs and no Management replies, with a matching pfSense block log. I will check the server address and confirm both targets are reachable locally first.

Result — [FILL FROM RUN]

## IPsec tunnels

On HQ and both branches I will run `show crypto ikev2 sa` and `show crypto ipsec sa` before and after the branch pings. I expect an established IKEv2 association per peer, inbound and outbound IPsec associations and rising encrypt and decrypt counters on both ends of each link.

Result — [FILL FROM RUN]

## OSPF neighbors

After IPsec, I will run `show ip ospf neighbor` and `show ip route ospf` on all three routers. I expect FULL for 2.2.2.2 on HQ Tunnel0 and 3.3.3.3 on HQ Tunnel1, FULL for 1.1.1.1 on each branch Tunnel0 and remote VLAN routes via the tunnels.

Result — [FILL FROM RUN]

## BR1 to HQ

From BR1 Users I will run `ping [HQ_SERVER_IP]` to a host in 10.10.20.0/24. I expect replies from that host and ESP on the WAN capture without clear ping traffic.

Result — [FILL FROM RUN]

## BR2 to HQ

From BR2 Users I will run `ping [HQ_SERVER_IP]` to the same HQ Servers host. I expect replies from that host and ESP on the BR2 WAN capture without clear ping traffic.

Result — [FILL FROM RUN]


## Recovery check after resizing

I ran [the recovery check](../automation/vm/recovery-check.sh) at 15:36:50 UTC. [Pass for the checks below](../evidence/hq-01/recovery-ssh-02.log). Both neighbors were Full, HQ-R1 had all six HQ routes through 10.255.1.2, only HQ-FW1 held both virtual addresses, and the transit address returned three of three replies. Both replication daemons reported traffic without send or receive errors. I did not repeat the TCP replication or failover test in this check.

## Stage 2 — HQ access, 22 December 2026 UTC

I ran [the access step](../automation/vm/access-step.sh) after recovery. I saved the [original logs](../evidence/hq-access-01/).

| Check | Expected | Observed |
|---|---|---|
| `ip netns list` | Eleven HQ devices | [Pass, 11](../evidence/hq-access-01/inventory.log) |
| `ip -n HQ-ACC1 -d link` | 802.1Q tags 10, 20, 30 and 99 | [Pass](../evidence/hq-access-01/HQ-ACC1-links.log) |
| `ip -n HQ-ACC2 -d link` | Tags 50 and 30 | [Pass](../evidence/hq-access-01/HQ-ACC2-links.log) |
| `ping -c 3` to each host's gateway | Three replies per host | Pass, 3/3 each for [DC1](../evidence/hq-access-01/HQ-DC1-gateway.log), [FILE1](../evidence/hq-access-01/HQ-FILE1-gateway.log), [MON1](../evidence/hq-access-01/HQ-MON1-gateway.log), [WEB1](../evidence/hq-access-01/HQ-WEB1-gateway.log) and [MAIL1](../evidence/hq-access-01/HQ-MAIL1-gateway.log) |
| `ping -I 10.10.10.1 -c 3 10.10.20.10` from the core | Three replies | [Pass, 3/3](../evidence/hq-access-01/core-to-dns.log). This used a core address, not a client. |
| `tcpdump -nn -e -i mirror -c 2` with the ICMP filter on HQ-MON1 | Tagged request and reply | [Pass, both on VLAN 20](../evidence/hq-access-01/capture.log) |


## HQ services — 22 December 2026 UTC

| Check | Expected | Observed |
|---|---|---|
| DNS from HQ-FILE1 with `dig @10.10.20.10 web.lab.local A` and the same query for mail.lab.local | Both planned DMZ addresses | Pass, [web 10.10.50.10](../evidence/hq-services-01/web-dns.log) and [mail 10.10.50.20](../evidence/hq-services-01/mail-dns.log) |
| HTTPS from HQ-FILE1 using curl with the lab certificate and pinned address | HTTP 200 | [Pass, 200](../evidence/hq-services-01/https.log) |
| SMTP from HQ-FILE1 using Python smtplib EHLO to 10.10.50.20 port 25 | Code 250 | [Pass, 250](../evidence/hq-services-01/smtp.log). This listener discards messages. |
| `ping -c 3 10.10.20.10` from HQ-CORE1 and inspect Suricata fast.log | Three replies and mirrored ICMP alerts | Pass, [three replies](../evidence/hq-services-01/sensor-ping.log) and [three alerts](../evidence/hq-services-01/alerts.log) from the lab rule. |
