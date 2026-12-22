# Validation report

`scripts/validate_design.py` writes this file. Pass means the design is consistent on paper. It does not mean the network ran.

Design checks: 11 pass, 0 fail. Live checks: 22 recorded, 17 pending.

## Design checks

| Check | Result | Detail |
|---|---|---|
| Every device has a config with the same name | Pass | 21 devices, 21 config files |
| The script can read every config line it needs | Pass | No unknown top-level lines |
| VLAN IDs and names match in both directions | Pass | 12 site VLANs match |
| No two subnets overlap | Pass | 18 subnets compared |
| Every VLAN has a gateway and its owner holds that address | Pass | 12 gateways found in the configs |
| OSPF network statements cover the planned subnets | Pass | 17 statements on 4 routers |
| VPN peers name each other and their addresses match | Pass | 2 tunnels |
| Host addresses fit their VLAN and none repeat | Pass | 38 addresses |
| Links use real ports with matching VLANs | Pass | 24 links |
| DHCP scopes and DNS records fit the plan | Pass | 4 scopes, 2 records |
| The firewall pair agrees on its peer and virtual addresses | Pass | HQ-FW1 and HQ-FW2 |

## Live checks

These come from the [verification plan](verification-plan.md).

| ID | Check | Result |
|---|---|---|
| C1 | Core uplink answers | Pass, [log](../evidence/hq-03/C1.log) |
| C2 | OSPF between HQ-R1 and HQ-CORE1 | Pass, [log](../evidence/hq-03/C2.log) |
| C3 | HQ-R1 learns every HQ subnet | Pass, [log](../evidence/hq-03/C3.log) |
| C4 | Only one firewall holds the virtual addresses | Pass, [log](../evidence/hq-03/C4.log) |
| C5 | Firewall pair in sync | Pass, [log](../evidence/hq-03/C5.log) |
| C6 | Failover | Pass, [log](../evidence/hq-03/C6.log) |
| C7 | Recovery after failover | Pass, [log](../evidence/hq-03/C7.log) |
| H1 | Every HQ device exists | Pass, [log](../evidence/hq-03/H1.log) |
| H2 | Every HQ host reaches its gateway | Pass, [log](../evidence/hq-03/H2.log) |
| H3 | DHCP leases for all four HQ scopes | Pass, [log](../evidence/hq-03/H3.log) |
| H4 | DNS answers from HQ Users | Pass, [log](../evidence/hq-03/H4.log) |
| H5 | Users reach the DMZ web server | Pass, [log](../evidence/hq-03/H5.log) |
| H6 | Users reach the DMZ mail server | Pass, [log](../evidence/hq-03/H6.log) |
| H7 | Users open the file share | Pass, [log](../evidence/hq-03/H7.log) |
| H8 | The file share is read-only | Pass, [log](../evidence/hq-03/H8.log) |
| H9 | Users cannot reach Management | Pass, [log](../evidence/hq-03/H9.log) |
| H10 | Servers cannot start connections to Users | Pass, [log](../evidence/hq-03/H10.log) |
| H11 | Guest gets DNS but no internal access | Pass, [log](../evidence/hq-03/H11.log) |
| H12 | DMZ cannot start connections inward | Pass, [log](../evidence/hq-03/H12.log) |
| H13 | DMZ port outside the rules is closed | Pass, [log](../evidence/hq-03/H13.log) |
| H14 | Monitoring host sees mirrored traffic | Pass, [log](../evidence/hq-03/H14.log) |
| H15 | HQ comes back after a restart | Pass, [logs](../evidence/hq-03/). The VM restarted and I ran all 21 checks again. |
| B1 | IPsec tunnel to HQ | Pending -- needs the live build |
| B2 | OSPF over the tunnel | Pending -- needs the live build |
| B3 | Every BR1 test PC reaches HQ | Pending -- needs the live build |
| B4 | WAN traffic is encrypted | Pending -- needs the live build |
| B5 | BR1 Users use the HQ services | Pending -- needs the live build |
| B6 | BR1 Users cannot reach Management | Pending -- needs the live build |
| D1 | IPsec tunnel to HQ | Pending -- needs the live build |
| D2 | OSPF over the tunnel | Pending -- needs the live build |
| D3 | Every BR2 test PC reaches HQ | Pending -- needs the live build |
| D4 | WAN traffic is encrypted | Pending -- needs the live build |
| D5 | BR2 Users use the HQ services | Pending -- needs the live build |
| D6 | BR2 Users cannot reach Management | Pending -- needs the live build |
| D7 | Both tunnels stay up together | Pending -- needs the live build |
| L1 | Every routing, firewall and monitoring device logs to HQ-MON1 | Pending -- needs the live build |
| L2 | Blocked traffic is logged | Pending -- needs the live build |
| L3 | Firewall failover is logged | Pending -- needs the live build |
| L4 | Tunnel events are logged | Pending -- needs the live build |
