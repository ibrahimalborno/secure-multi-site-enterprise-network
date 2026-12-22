# Validation report

`scripts/validate_design.py` writes this file. Pass means the design is consistent on paper. It does not mean the network ran.

Design checks: 11 pass, 0 fail. Live checks: 0 recorded, 35 pending.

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
| C1 | Core uplink answers | Pending -- needs the live build |
| C2 | OSPF between HQ-R1 and HQ-CORE1 | Pending -- needs the live build |
| C3 | HQ-R1 learns every HQ subnet | Pending -- needs the live build |
| C4 | Only one firewall holds the virtual addresses | Pending -- needs the live build |
| C5 | Firewall pair in sync | Pending -- needs the live build |
| C6 | Failover | Pending -- needs the live build |
| C7 | Recovery after failover | Pending -- needs the live build |
| H1 | Every HQ device exists | Pending -- needs the live build |
| H2 | Every HQ host reaches its gateway | Pending -- needs the live build |
| H3 | DHCP leases for all four HQ scopes | Pending -- needs the live build |
| H4 | DNS answers from HQ Users | Pending -- needs the live build |
| H5 | Users reach the DMZ web server | Pending -- needs the live build |
| H6 | Users reach the DMZ mail server | Pending -- needs the live build |
| H7 | Users open the file share | Pending -- needs the live build |
| H8 | The file share is read-only | Pending -- needs the live build |
| H9 | Users cannot reach Management | Pending -- needs the live build |
| H10 | Servers cannot start connections to Users | Pending -- needs the live build |
| H11 | Guest gets DNS but no internal access | Pending -- needs the live build |
| H12 | DMZ cannot start connections inward | Pending -- needs the live build |
| H13 | DMZ port outside the rules is closed | Pending -- needs the live build |
| H14 | Monitoring host sees mirrored traffic | Pending -- needs the live build |
| H15 | HQ comes back after a restart | Pending -- needs the live build |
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
