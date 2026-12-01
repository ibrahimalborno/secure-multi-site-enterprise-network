Draft written Nov 28, 2026. Not loaded, not verified.

# Verification checklist

I will work through this list in order during the build
sessions. Each item says the command or test and what a pass
looks like. No box is checked yet. I check a box only when I
have run the step and seen the result myself, and I write
the date and what I saw next to it in my lab notes.

## Stage 1: VLANs and trunking

- [ ] On each switch, run `show vlan brief`.
  Pass: VLANs 10, 20, and 30 exist at every site, VLAN 99
  exists at HQ, and no access port sits on VLAN 1.
- [ ] On each switch, run `show interfaces trunk`.
  Pass: the trunk ports carry VLANs 10, 20, and 30, plus 99
  at HQ, and the trunk state is trunking.
- [ ] Put a test host in each VLAN and ping that VLAN's
  gateway address (the .1 address from the addressing table).
  Pass: every host reaches its own gateway.
- [ ] Ping a host in a different VLAN at the same site.
  Pass: the ping follows the pfSense policy for that pair of
  VLANs. Allowed pairs reply. Blocked pairs fail.
- [ ] Unused ports check. On each switch, run
  `show interfaces status`.
  Pass: every unused port shows disabled (shutdown) and sits
  in VLAN 99 or a dead VLAN, as the design draft called for.
  No unused port is up and waiting on VLAN 1.

## Stage 2: OSPF

- [ ] On each router, run `show ip ospf neighbor`.
  Pass: HQ shows both branch routers in FULL state over the
  tunnel interfaces. Each branch shows HQ in FULL state.
- [ ] On each router, run `show ip ospf interface brief`.
  Pass: the tunnel interfaces are up and in area 0, and the
  VLAN interfaces show as passive where the configs set them
  passive (Users, Servers, Management, and Guest at HQ).
- [ ] On BR1 and BR2, run `show ip route ospf`.
  Pass: the other sites' VLAN networks appear as OSPF routes
  learned through the tunnels, not as static routes.
- [ ] On BR1 and BR2, run `show ip route 0.0.0.0`.
  Pass: the default route points through HQ. The branches
  do not originate their own default.
- [ ] Check router IDs with `show ip ospf`.
  Pass: HQ reads 1.1.1.1, BR1 reads 2.2.2.2, BR2 reads
  3.3.3.3.

## Stage 3: IPsec

- [ ] On HQ and BR1, run `show crypto ikev2 sa`.
  Pass: the HQ to BR1 IKEv2 security association is up.
- [ ] On HQ and BR2, run `show crypto ikev2 sa`.
  Pass: the HQ to BR2 IKEv2 security association is up.
- [ ] On all three routers, run `show crypto ipsec sa`.
  Pass: phase 2 associations exist for both tunnels, and
  the encrypt and decrypt counters go up when test traffic
  crosses the tunnel.
- [ ] Ping test: from a host in BR1 VLAN 10, ping a host in
  HQ VLAN 20. Then the same from BR2 VLAN 10 to HQ VLAN 20.
  Pass: both pings reply.
- [ ] Capture check: run a Wireshark capture on the WAN link
  while the cross-site ping runs.
  Pass: the capture shows ESP traffic between the sites and
  no clear traffic for the ping. If I can read the ping in
  the clear, the tunnel is not doing its job and this stage
  fails.
- [ ] Guest check: from a host in HQ VLAN 99, try to reach a
  branch network.
  Pass: the attempt fails. Guest is not in the tunnel traffic
  selectors, so guest traffic stays local.

## Stage 4: pfSense policy

- [ ] From a host in Users (VLAN 10), look up a name with
  DNS and open an HTTPS page on a Servers (VLAN 20) host.
  Pass: both work. Those are the two server allows in the
  rule set.
- [ ] From a host in Users, try to open a device management
  page in Management (VLAN 30).
  Pass: the attempt is blocked, and a block entry shows in
  the pfSense filter log.
- [ ] From a host in Servers, try to start a new connection
  to a host in Users.
  Pass: the attempt is blocked and logged. Normal replies
  from Servers to Users still work, since those are stateful.
- [ ] From a host in Guest (VLAN 99, HQ), open a public web
  page, then try to reach any 10.x address at any site.
  Pass: the web page loads. The private address attempt is
  blocked and logged.
- [ ] From outside the WAN, try TCP 445 and TCP 23 to the
  site WAN address.
  Pass: both are blocked, and both show in the pfSense
  filter log. These two ports match the Suricata rules in
  the SOC project.
- [ ] On the pfSense WAN interface, check the rule order
  against `../configs/pfsense-rules.md`.
  Pass: UDP 500, UDP 4500, and ESP passes sit above the
  final block, and they name only the other sites as source.
- [ ] Check outbound NAT under Firewall, NAT, Outbound.
  Pass: the mode is automatic outbound NAT, and there are
  no port forwards listed.
