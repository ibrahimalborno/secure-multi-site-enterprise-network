# Verification plan

These are the checks for all 21 devices. I run them in stage order inside the lab VM. `[FILL FROM RUN]` means I have not run that check yet. A result only goes in after I have saved the real output under `evidence/`.

Commands run as root in the VM. `ip netns exec NAME` runs a command on that device.

I ran the full set twice on 22 December 2026: [before a VM restart](../evidence/lab-08/) and [after it](../evidence/lab-09/). All 44 checks passed both times, and H15 is the restart itself. The Result column links to the second run.

## Stage 1: HQ core

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| C1 | Core uplink answers | `ip netns exec HQ-R1 ping -c 3 10.255.1.2` | 3 of 3 replies | Pass, [log](../evidence/lab-09/C1.log) |
| C2 | OSPF between HQ-R1 and HQ-CORE1 | `ip netns exec HQ-R1 vtysh -N HQ-R1 -c 'show ip ospf neighbor'` | 4.4.4.4 in Full state | Pass, [log](../evidence/lab-09/C2.log) |
| C3 | HQ-R1 learns every HQ subnet | `ip -n HQ-R1 route` | Six HQ /24 routes via 10.255.1.2 | Pass, [log](../evidence/lab-09/C3.log) |
| C4 | Only one firewall holds the virtual addresses | `ip -n HQ-FW1 -br addr` and the same on HQ-FW2 | 10.10.40.1 and 10.10.50.1 on HQ-FW1 only | Pass, [log](../evidence/lab-09/C4.log) |
| C5 | Firewall pair in sync | `ip netns exec HQ-FW2 conntrack -L -p tcp --dport 25` during an open mail session | The same session listed on both firewalls | Pass, [log](../evidence/lab-09/C5.log) |
| C6 | Failover | Stop keepalived on HQ-FW1, then fetch the web page from HQ Users | Both virtual addresses move to HQ-FW2 and the page still loads | Pass, [log](../evidence/lab-09/C6.log) |
| C7 | Recovery after failover | Start keepalived on HQ-FW1 again | Both virtual addresses return to HQ-FW1 | Pass, [log](../evidence/lab-09/C7.log) |

## Stage 2: HQ access and services

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| H1 | Every HQ device exists | `ip netns list` | 11 HQ names | Pass, [log](../evidence/lab-09/H1.log) |
| H2 | Every HQ host reaches its gateway | `ip netns exec HQ-DC1 ping -c 3 10.10.20.1` and the same on the other hosts | 3 of 3 replies each | Pass, [log](../evidence/lab-09/H2.log) |
| H3 | DHCP leases for all four HQ scopes | `udhcpc -i data -n -q` on a temporary client in VLANs 10, 20, 30 and 99 | One lease from each scope | Pass, [log](../evidence/lab-09/H3.log) |
| H4 | DNS answers from HQ Users | `dig @10.10.20.10 web.lab.local A` | 10.10.50.10 | Pass, [log](../evidence/lab-09/H4.log) |
| H5 | Users reach the DMZ web server | `curl https://web.lab.local/` from HQ Users | HTTP 200 | Pass, [log](../evidence/lab-09/H5.log) |
| H6 | Users reach the DMZ mail server | SMTP EHLO to 10.10.50.20 port 25 from HQ Users | Code 250 | Pass, [log](../evidence/lab-09/H6.log) |
| H7 | Users open the file share | `smbclient -N //10.10.20.20/share -c 'get readme.txt'` from HQ Users | The file arrives and matches the original | Pass, [log](../evidence/lab-09/H7.log) |
| H8 | The file share is read-only | `smbclient -N //10.10.20.20/share -c 'put test.txt'` from HQ Users | Access denied | Pass, [log](../evidence/lab-09/H8.log) |
| H9 | Users cannot reach Management | TCP 22 to 10.10.30.1 from HQ Users | Timed out, drop counter rises | Pass, [log](../evidence/lab-09/H9.log) |
| H10 | Servers cannot start connections to Users | TCP to a Users client from HQ-FILE1 | Timed out, drop counter rises | Pass, [log](../evidence/lab-09/H10.log) |
| H11 | Guest gets DNS but no internal access | `dig @10.10.20.10`, then TCP 443, 445 and 22 to HQ addresses from Guest | DNS answers, every other attempt times out | Pass, [log](../evidence/lab-09/H11.log) |
| H12 | DMZ cannot start connections inward | TCP to 10.10.20.10 port 53 from HQ-WEB1 | Timed out, drop counter rises | Pass, [log](../evidence/lab-09/H12.log) |
| H13 | DMZ port outside the rules is closed | TCP 22 to 10.10.50.10 from HQ Users | Timed out | Pass, [log](../evidence/lab-09/H13.log) |
| H14 | Monitoring host sees mirrored traffic | Ping 10.10.20.10 from HQ Users, then read the Suricata `fast.log` on HQ-MON1 | At least one alert for each ping | Pass, [log](../evidence/lab-09/H14.log) |
| H15 | HQ comes back after a restart | Restart the VM, then repeat C2, C4, H1 and H5 | Same results with no manual steps | Pass, [logs](../evidence/lab-09/). The VM restarted and all 44 other checks passed again. |

## Stage 3: Branch 1

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| B1 | IPsec tunnel to HQ | `swanctl --list-sas` for HQ-R1 and BR1-R1 | One established IKEv2 association and one installed child on each side | Pass, [log](../evidence/lab-09/B1.log) |
| B2 | OSPF over the tunnel | `ip netns exec BR1-R1 vtysh -N BR1-R1 -c 'show ip ospf neighbor'` | 1.1.1.1 in Full state | Pass, [log](../evidence/lab-09/B2.log) |
| B3 | Every BR1 test PC reaches HQ | `ip netns exec BR1-PC1 ping -c 3 10.10.20.10` and the same on PC2 and PC3 | 3 of 3 replies each | Pass, [log](../evidence/lab-09/B3.log) |
| B4 | WAN traffic is encrypted | `tcpdump -nn` on the BR1 WAN link during B3 | ESP packets, no readable ping | Pass, [log](../evidence/lab-09/B4.log) |
| B5 | BR1 Users use the HQ services | DNS, HTTPS and the file share from BR1-PC1 | All three work | Pass, [log](../evidence/lab-09/B5.log) |
| B6 | BR1 Users cannot reach Management | TCP 22 to 10.20.30.1 and 10.10.30.1 from BR1-PC1 | Both time out | Pass, [log](../evidence/lab-09/B6.log) |

## Stage 4: Branch 2

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| D1 | IPsec tunnel to HQ | `swanctl --list-sas` for HQ-R1 and BR2-R1 | One established IKEv2 association and one installed child on each side | Pass, [log](../evidence/lab-09/D1.log) |
| D2 | OSPF over the tunnel | `ip netns exec BR2-R1 vtysh -N BR2-R1 -c 'show ip ospf neighbor'` | 1.1.1.1 in Full state | Pass, [log](../evidence/lab-09/D2.log) |
| D3 | Every BR2 test PC reaches HQ | `ip netns exec BR2-PC1 ping -c 3 10.10.20.10` and the same on PC2 and PC3 | 3 of 3 replies each | Pass, [log](../evidence/lab-09/D3.log) |
| D4 | WAN traffic is encrypted | `tcpdump -nn` on the BR2 WAN link during D3 | ESP packets, no readable ping | Pass, [log](../evidence/lab-09/D4.log) |
| D5 | BR2 Users use the HQ services | DNS, HTTPS and the file share from BR2-PC1 | All three work | Pass, [log](../evidence/lab-09/D5.log) |
| D6 | BR2 Users cannot reach Management | TCP 22 to 10.30.30.1 and 10.10.30.1 from BR2-PC1 | Both time out | Pass, [log](../evidence/lab-09/D6.log) |
| D7 | Both tunnels stay up together | Repeat B2 while D2 passes | HQ-R1 shows 2.2.2.2 and 3.3.3.3 in Full state | Pass, [log](../evidence/lab-09/D7.log) |

## Central logging

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| L1 | Every routing, firewall and monitoring device logs to HQ-MON1 | `ls -l /var/log/multisite` in the VM | One file with content for HQ-R1, HQ-CORE1, HQ-FW1, HQ-FW2, BR1-R1, BR2-R1 and HQ-MON1 | Pass, [log](../evidence/lab-09/L1.log) |
| L2 | Blocked traffic is logged | `grep users-drop` in the HQ-CORE1, BR1-R1 and BR2-R1 files | The blocked attempts from H9, B6 and D6 | Pass, [log](../evidence/lab-09/L2.log) |
| L3 | Firewall failover is logged | `grep -i 'master state'` in the HQ-FW1 and HQ-FW2 files | A state change on each firewall | Pass, [log](../evidence/lab-09/L3.log) |
| L4 | Tunnel events are logged | `grep established` in the BR1-R1 and BR2-R1 files | A tunnel established message from each branch | Pass, [log](../evidence/lab-09/L4.log) |

## Tunnel failure

I cut the Branch 1 WAN link by dropping every packet on it at both ends, then restored it.

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| F1 | HQ notices the cut and Branch 2 keeps working | Drop all packets on `wan1`, watch OSPF and IPsec on HQ-R1, ping HQ from BR2-PC1 | HQ-R1 loses BR1-R1 and gives up on the tunnel, 3 of 3 replies from BR2 | Pass, [log](../evidence/lab-09/F1.log) |
| F2 | The tunnel recovers by itself | Restore the link and time the first reply to BR1-PC1 | Replies return and OSPF is Full with no manual steps | Pass, [log](../evidence/lab-09/F2.log) |
| F3 | The failure is in the central log | `grep` for the failure and recovery in the HQ-R1 file on HQ-MON1 | Both events are there | Pass, [log](../evidence/lab-09/F3.log) |

## Simulated attack

This runs inside the VM only.

| ID | Check | Command | Good output | Result |
|---|---|---|---|---|
| A1 | A scan from Guest finds only DNS | `nmap -sS -p 1-1024` from Guest to four HQ addresses | Port 53 on HQ-DC1 is the only open port | Pass, [log](../evidence/lab-09/A1.log) |
| A2 | Suricata sees the scan | Read `fast.log` on HQ-MON1 | A Guest network port scan alert | Pass, [log](../evidence/lab-09/A2.log) |
| A3 | The scan is blocked and logged | Read the drop counter on HQ-CORE1 and its file on HQ-MON1 | The counter rises and the blocked attempts are listed | Pass, [log](../evidence/lab-09/A3.log) |

## Earlier runs, 22 December 2026 UTC

Two runs came before those with the failure and attack tests added. In the [first](../evidence/lab-06/), D4 failed because my check counted a normal IPv6 message on the link as readable traffic, and F2 hung because it could not stop its own ping. In the [second](../evidence/lab-07/), F2 failed because ping quit at the first network error. I fixed the checks, not the network. The first full set of 38 checks passed in [lab-04](../evidence/lab-04/) and [lab-05](../evidence/lab-05/).

An install at 19:30 failed [every check](../evidence/lab-03/summary.txt). The installer had removed the old lab and did not build the new one, so there was nothing to test. The HQ-only runs before that are in [hq-02](../evidence/hq-02/) and [hq-03](../evidence/hq-03/).

I ran a first version of the HQ build before I added the access rules and the file share. These results are from that version. The tables above are for the current version.

| What I checked | Result |
|---|---|
| Uplink, OSPF, routes, virtual addresses, sync link | Pass, [logs](../evidence/hq-01/). The first route reading at 15:08:20 failed because it showed only the uplink. A second reading 26 seconds later showed all six routes with no change in between. |
| Connection state on both firewalls | [Pass](../evidence/hq-01/sync-kernel.log), with a temporary listener on the primary virtual address. An [earlier check](../evidence/hq-01/core-followup.log) was inconclusive on the standby. |
| Core recovery after a VM restart | [Pass](../evidence/hq-01/recovery-ssh-02.log), HQ core only |
| Access switches, gateways, mirror port | Pass, [logs](../evidence/hq-access-01/) |
| DHCP in four scopes, DNS, HTTPS, SMTP, Suricata alerts | Pass, [logs](../evidence/hq-services-01/). I tested HTTPS and SMTP from HQ-FILE1. The mail listener discards messages. |
