HQ checks passed on Dec 22, 2026. The HQ router's VPN part and both branches are still drafts.

# Config set

I wrote these configs from the design draft dated Nov 27, 2026.
I extended the set later to cover the full device list. The files
describe each device in router and firewall syntax. The lab runs
Linux versions of the same devices from `automation/vm/`. A file
keeps its draft header until its device passes in the lab.

## How the design fits together

HQ-CORE1 routes between the HQ VLANs. HQ-FW1 and HQ-FW2 protect
the DMZ. The branch routers route their own VLANs. HQ-DC1 serves
DNS and DHCP. The reasons are in
[design-decisions.md](../docs/design-decisions.md).

## What is here

| Site | Files |
|---|---|
| HQ | `hq-router`, `hq-core1`, `hq-fw1`, `hq-fw2`, `hq-acc1`, `hq-acc2`, `hq-web1`, `hq-mail1`, `hq-dc1`, `hq-file1`, `hq-mon1` |
| BR1 | `br1-router`, `br1-sw1`, `br1-pc1`, `br1-pc2`, `br1-pc3` |
| BR2 | `br2-router`, `br2-sw1`, `br2-pc1`, `br2-pc2`, `br2-pc3` |

All files end in `.cfg`. There are 21. `pfsense-rules.md` holds the
access rules as tables, the NAT note and the WAN allowances.

## Addressing in short

Site numbers: HQ is 10, BR1 is 20, BR2 is 30.
The second octet is the site. The third octet is the VLAN.

- VLAN 10 Users
- VLAN 20 Servers
- VLAN 30 Management
- VLAN 40 Transit, HQ only
- VLAN 50 DMZ, HQ only
- VLAN 99 Guest, HQ only

Tunnel transit networks:

- HQ to BR1: 10.255.0.0/30
- HQ to BR2: 10.255.0.4/30

Other links:

- HQ-R1 to HQ-CORE1: 10.255.1.0/30
- HQ-FW1 to HQ-FW2 sync: 10.255.1.4/30

## IPsec approach

I picked VTI tunnels and used that on all three routers.
IKEv2, AES-256, SHA-256, DH group 14 for phase 1.
Phase 2 uses AES-256, SHA-256, and PFS group 14.
The config files hold placeholder text where the pre-shared
key goes. Real keys stay outside this repo.

## Load order

I build the design on Linux, so these files are not loaded as they
are. The build order is in [gns3-build.md](../docs/gns3-build.md)
and the checks are in
[verification-plan.md](../docs/verification-plan.md).

## Not in this set

- No BGP or dual ISP config.
- No AWS site.
- No internet next hop on HQ-R1. The placeholder is still there.
