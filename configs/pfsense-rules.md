Draft written Nov 28, 2026. Not loaded, not verified.

# pfSense rules

I wrote this rule set from the pfSense notes in the design
draft dated Nov 27, 2026. I have not entered these rules in
pfSense. I have not tested them.

pfSense reads rules top to bottom on each interface. First
match wins. The order column below is the order I plan to
enter them, and the order is part of the design.

Assumption: DNS and DHCP sit on the site pfSense. That was
the leaning in the draft. The choice is not confirmed yet.
Rules 1 and 2 on the Users and Guest interfaces point DNS at
the site pfSense for that reason. If DNS moves to a server
in VLAN 20, those rules change.

This table is written for one site and applies at HQ, BR1,
and BR2 with that site's own addresses. Guest rules apply at
HQ only, because only HQ has VLAN 99 in the addressing plan.
Replace "site" in the alias names with HQ, BR1, or BR2 when
I enter the rules at each site.

## Aliases the rules depend on

Create these aliases before entering any rule. The rules
below use these names and nothing else.

| Alias | Type | Contents |
|---|---|---|
| NET_USERS_SITE | Network | The site VLAN 10 network. HQ 10.10.10.0/24, BR1 10.20.10.0/24, BR2 10.30.10.0/24 |
| NET_SERVERS_SITE | Network | The site VLAN 20 network. HQ 10.10.20.0/24, BR1 10.20.20.0/24, BR2 10.30.20.0/24 |
| NET_MGMT_SITE | Network | The site VLAN 30 network. HQ 10.10.30.0/24, BR1 10.20.30.0/24, BR2 10.30.30.0/24 |
| NET_GUEST_HQ | Network | 10.10.99.0/24, HQ only |
| NET_ALL_SITES | Network | 10.10.0.0/16, 10.20.0.0/16, 10.30.0.0/16 |
| NET_PRIVATE_ALL | Network | 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 |
| HOST_PFSENSE_SITE | Host | The site pfSense address in each VLAN it serves. Set in session, the interface addresses are not settled yet |
| HOSTS_DEVICE_MGMT_SITE | Hosts | Management addresses of the site router, switches, and pfSense. List them in session once the devices have addresses |
| PEER_BRANCH_WAN | Hosts | WAN addresses of the other sites' tunnel endpoints. Placeholder addresses in the router configs are from a documentation range, so set the real GNS3 values in session |
| PORTS_DNS | Port | 53 (UDP and TCP as two entries if pfSense needs them split) |
| PORTS_WEB | Ports | 80, 443 |
| PORTS_MGMT | Ports | 22, 443 |

## Management interface (VLAN 30)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | NET_MGMT_SITE | HOSTS_DEVICE_MGMT_SITE | PORTS_MGMT | No |
| 2 | Pass | NET_MGMT_SITE | HOST_PFSENSE_SITE | PORTS_MGMT | No |
| 3 | Block | Any | Any | Any | Yes |

Note: no rule on any other interface in this set opens the
device management addresses. Management access starts from
VLAN 30 only. That is the management plane point from the
design draft.

## Users interface (VLAN 10)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | NET_USERS_SITE | HOST_PFSENSE_SITE | PORTS_DNS | No |
| 2 | Pass | NET_USERS_SITE | NET_SERVERS_SITE | PORTS_DNS | No |
| 3 | Pass | NET_USERS_SITE | NET_SERVERS_SITE | 443 | No |
| 4 | Block | NET_USERS_SITE | NET_MGMT_SITE | Any | Yes |
| 5 | Block | NET_USERS_SITE | NET_GUEST_HQ | Any | No |
| 6 | Pass | NET_USERS_SITE | Any, not NET_PRIVATE_ALL | PORTS_WEB | No |
| 7 | Pass | NET_USERS_SITE | NET_ALL_SITES | Any | No |
| 8 | Block | Any | Any | Any | Yes |

Notes:

- Rule 5 applies at HQ only. The branches have no guest VLAN.
- Rule 7 covers user traffic to the other sites over the
  tunnels. I put it after the management block on purpose.
  If I find in session that it is too wide, I will narrow it
  to the server networks at the other sites and note why.
- The draft said start with DNS and HTTPS to Servers and add
  ports only as services exist. I kept the server allows to
  those two.

## Servers interface (VLAN 20)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Block | NET_SERVERS_SITE | NET_USERS_SITE | Any | Yes |
| 2 | Block | NET_SERVERS_SITE | NET_MGMT_SITE | Any | Yes |
| 3 | Pass | NET_SERVERS_SITE | Any, not NET_PRIVATE_ALL | PORTS_WEB | Yes |
| 4 | Block | Any | Any | Any | Yes |

Notes:

- Replies to connections that Users started are stateful.
  pfSense passes return traffic on the state, so this table
  needs no reply rules. The draft said the same.
- Rule 1 blocks servers starting new connections to Users.
  If a real service needs to reach Users, I will add one
  narrow pass rule above rule 1 for that service only.
- Rule 3 is internet access for updates only. I set log to
  Yes at first so I can see what the servers ask for, the
  same as the draft said.

## Guest interface (VLAN 99, HQ only)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | NET_GUEST_HQ | HOST_PFSENSE_SITE | PORTS_DNS | No |
| 2 | Block | NET_GUEST_HQ | NET_PRIVATE_ALL | Any | Yes |
| 3 | Pass | NET_GUEST_HQ | Any, not NET_PRIVATE_ALL | PORTS_WEB | No |
| 4 | Block | Any | Any | Any | Yes |

Note: blocking 10.0.0.0/8 in rule 2 covers every site
network in this plan, since all of them are 10.x networks.
The wider private list in the alias covers the rest.

## WAN interface

| Order | Action | Source | Destination | Port / protocol | Log |
|---|---|---|---|---|---|
| 1 | Pass | PEER_BRANCH_WAN | WAN address | UDP 500 | No |
| 2 | Pass | PEER_BRANCH_WAN | WAN address | UDP 4500 | No |
| 3 | Pass | PEER_BRANCH_WAN | WAN address | ESP (protocol, no port) | No |
| 4 | Block | Any | WAN address | TCP 445 | Yes |
| 5 | Block | Any | WAN address | TCP 23 | Yes |
| 6 | Block | Any | Any | Any | Yes |

Notes:

- Rules 1 to 3 are the IPsec allowances. The tunnels need
  UDP 500, UDP 4500, and ESP, and only from the other sites.
- Rules 4 and 5 match the Suricata rules in the SOC project.
  The draft picked SMB and Telnet for that reason, so the
  same attempt can be tested in both projects later.
- No other inbound pass rules. No port forwards.

## NAT note

Outbound NAT stays on automatic outbound NAT at each site.
That gives PAT for internet access from the site networks,
which is what the draft called for. No manual outbound NAT
rules and no port forwards in this design. If automatic NAT
hides a tunnel problem in session, I will check the NAT
state before I change any firewall rule.

## Logging note

I log the block rules and the server update rule. I do not
log the normal allows. The draft reason was simple: a log
full of normal traffic hides the blocks I want to see.
pfSense filter logs are one of the log sources the SOC
project collects. I will note the exact log format and send
target when I set logging up for real in session.
