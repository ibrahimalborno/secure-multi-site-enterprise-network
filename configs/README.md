Draft written Nov 28, 2026. Not loaded, not verified.

# Config set

I wrote these configs from the design draft dated Nov 27, 2026.
Nothing in this folder has been loaded into GNS3. Nothing has
been tested. I will load and check them in the build sessions.

## Working assumption

This set assumes pfSense does inter-VLAN routing and firewall
policy at each site. The routers run OSPF and are the IPsec
tunnel endpoints.

That assumption came from the design draft. The GNS3 check may
show a different topology in the project as it exists now. If
it does, this set may need rework before I load anything.

Second assumption: DNS and DHCP sit on the site pfSense. That
was the leaning in the draft, but the draft left the choice
open. I wrote the configs and rules around pfSense for now and
marked the choice here so I remember to confirm it in session.

## What is here

- `hq-router.cfg` - HQ router. VLANs 10, 20, 30, and 99.
  OSPF router ID 1.1.1.1. Tunnel endpoints to BR1 and BR2.
  Originates the default route.
- `br1-router.cfg` - Branch 1 router. VLANs 10, 20, and 30.
  OSPF router ID 2.2.2.2. Tunnel endpoint to HQ.
- `br2-router.cfg` - Branch 2 router. VLANs 10, 20, and 30.
  OSPF router ID 3.3.3.3. Tunnel endpoint to HQ.
  No guest VLAN 99 at BR2. The addressing table has no BR2
  guest network, so I did not add one.
- `pfsense-rules.md` - The pfSense rule set as tables, the
  aliases the rules use, the NAT note, and the WAN allowances
  for IPsec.

Guest VLAN 99 is at HQ only in this set. BR1 has no guest
VLAN in the table either. The draft said branch guest was
optional and open, so I followed the table as written.

## Addressing in short

Site numbers: HQ is 10, BR1 is 20, BR2 is 30.
The second octet is the site. The third octet is the VLAN.

- VLAN 10 Users
- VLAN 20 Servers
- VLAN 30 Management
- VLAN 99 Guest, HQ only in this set

Tunnel transit networks:

- HQ to BR1: 10.255.0.0/30
- HQ to BR2: 10.255.0.4/30

## IPsec approach

I picked VTI tunnels and used that on all three routers.
IKEv2, AES-256, SHA-256, DH group 14 for phase 1.
Phase 2 uses AES-256, SHA-256, and PFS group 14.
The config files hold placeholder text where the pre-shared
key goes. Real keys stay outside this repo.

## Load order

For the Dec 2 session:

1. Check the GNS3 project opens and match it against the
   assumption above. Stop and rework if the topology differs.
2. Load the VLAN and interface parts first. Check trunks and
   gateways before any routing goes on.
3. Load OSPF. Check neighbors and routes.
4. Load the pfSense rules. Check the rule order after loading.
5. Confirm the DNS and DHCP choice before turning scopes on.

For the Dec 7 session:

1. Load the IPsec parts on HQ, then BR1, then BR2.
2. Bring up one tunnel at a time. HQ to BR1 first.
3. Run OSPF over the tunnels and check routes again.
4. Work through `../testing/verification-checklist.md` in
   order and record what I actually see.

## Not in this set

- No BGP or dual ISP config. The draft left that for after
  OSPF and the tunnels work.
- No pfSense HA pair config. One firewall per site first.
- No AWS site. The draft left AWS out on purpose for the
  first build.
- No DNS or DHCP server config file. The pfSense choice is
  an assumption above, and the scopes still need writing in
  session once the choice is confirmed.
