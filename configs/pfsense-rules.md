Draft written Nov 28, 2026. Not loaded in pfSense. The lab runs these rules
in nftables, and the ones covered by the verification plan passed on Dec 22, 2026.

# pfSense rules

I wrote this rule set from the pfSense notes in the design
draft dated Nov 27, 2026. I have not entered these rules in
pfSense. I have not tested them.

pfSense reads rules top to bottom on each interface. First
match wins. The order column below is the order I plan to
enter them, and the order is part of the design.

## Where these rules run

HQ-CORE1 routes between the HQ VLANs, so it applies the Users,
Servers, Management and Guest tables. The Cisco form is in the
access lists in `hq-core1.cfg`. HQ-FW1 and HQ-FW2 apply the DMZ
table. The branches have no firewall in the device list, so each
branch router applies that site's tables. DNS sits on HQ-DC1.

These tables are written for one site and apply at HQ, BR1 and
BR2 with that site's own addresses. Guest rules apply at HQ
only. Transit and DMZ exist at HQ only.

## Aliases the rules depend on

Create these aliases before entering any rule. The rules
below use these names and nothing else.

| Alias | Type | Contents |
|---|---|---|
| NET_USERS_SITE | Network | The site VLAN 10 network. HQ 10.10.10.0/24, BR1 10.20.10.0/24, BR2 10.30.10.0/24 |
| NET_SERVERS_SITE | Network | The site VLAN 20 network. HQ 10.10.20.0/24, BR1 10.20.20.0/24, BR2 10.30.20.0/24 |
| NET_MGMT_SITE | Network | The site VLAN 30 network. HQ 10.10.30.0/24, BR1 10.20.30.0/24, BR2 10.30.30.0/24 |
| NET_GUEST_HQ | Network | 10.10.99.0/24, HQ only |
| HOST_DNS | Host | HQ-DC1, 10.10.20.10 |
| HOST_FILE | Host | HQ-FILE1, 10.10.20.20 |
| HOST_WEB | Host | HQ-WEB1, 10.10.50.10 |
| HOST_MAIL | Host | HQ-MAIL1, 10.10.50.20 |
| NET_SERVERS_OTHER | Network | The Servers networks at the other two sites |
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
| 3 | Pass | NET_MGMT_SITE | HOST_DNS | ICMP echo | No |
| 4 | Block | Any | Any | Any | Yes |

Note: no rule on any other interface in this set opens the
device management addresses. Management access starts from
VLAN 30 only. That is the management plane point from the
design draft.

## Users interface (VLAN 10)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | NET_USERS_SITE | HOST_DNS | PORTS_DNS | No |
| 2 | Pass | NET_USERS_SITE | HOST_DNS | ICMP echo | No |
| 3 | Pass | NET_USERS_SITE | HQ Servers | 443 | No |
| 4 | Pass | NET_USERS_SITE | HOST_FILE | 445 | No |
| 5 | Pass | NET_USERS_SITE | HOST_WEB | 443 | No |
| 6 | Pass | NET_USERS_SITE | HOST_MAIL | 25 | No |
| 7 | Pass | NET_USERS_SITE | NET_SERVERS_OTHER | Any | No |
| 8 | Block | NET_USERS_SITE | NET_PRIVATE_ALL | Any | Yes |
| 9 | Pass | NET_USERS_SITE | Any, not NET_PRIVATE_ALL | PORTS_WEB | No |
| 10 | Block | Any | Any | Any | Yes |

Notes:

- Rule 7 used to allow every network at the other sites. That
  let Users reach the branch Management networks. I narrowed it
  to the Servers networks.
- Traffic from a branch to HQ is filtered again when it reaches
  HQ-CORE1, with rules 1 to 6 only.
- I opened 445 to HQ-FILE1 because the file share now exists.

## Servers interface (VLAN 20)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Block | NET_SERVERS_SITE | NET_USERS_SITE | Any | Yes |
| 2 | Block | NET_SERVERS_SITE | NET_MGMT_SITE | Any | Yes |
| 3 | Pass | NET_SERVERS_SITE | HOST_WEB, HOST_MAIL | 443, 25 | No |
| 4 | Pass | NET_SERVERS_SITE | HOST_DNS | PORTS_DNS, ICMP echo | No |
| 5 | Block | NET_SERVERS_SITE | NET_PRIVATE_ALL | Any | Yes |
| 6 | Pass | NET_SERVERS_SITE | Any, not NET_PRIVATE_ALL | PORTS_WEB | Yes |
| 7 | Block | Any | Any | Any | Yes |

Notes:

- Replies to connections that Users started are stateful.
  pfSense passes return traffic on the state, so this table
  needs no reply rules. The draft said the same.
- Rule 1 blocks servers starting new connections to Users.
  If a real service needs to reach Users, I will add one
  narrow pass rule above rule 1 for that service only.
- Rule 6 is internet access for updates only. I set log to
  Yes at first so I can see what the servers ask for, the
  same as the draft said.

## Guest interface (VLAN 99, HQ only)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | NET_GUEST_HQ | HOST_DNS | PORTS_DNS | No |
| 2 | Block | NET_GUEST_HQ | NET_PRIVATE_ALL | Any | Yes |
| 3 | Pass | NET_GUEST_HQ | Any, not NET_PRIVATE_ALL | PORTS_WEB | No |
| 4 | Block | Any | Any | Any | Yes |

Note: blocking 10.0.0.0/8 in rule 2 covers every site
network in this plan, since all of them are 10.x networks.
The wider private list in the alias covers the rest.

## DMZ interface (VLAN 50, HQ firewall pair)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | Users at all sites, HQ Servers | HOST_WEB | 443 | No |
| 2 | Pass | Users at all sites, HQ Servers | HOST_MAIL | 25 | No |
| 3 | Block | DMZ | Any | Any | Yes |
| 4 | Block | Any | Any | Any | Yes |

Note: the DMZ servers never start a connection into the network.
Replies to allowed connections pass on the state.

## Transit and firewall link (HQ-CORE1)

| Order | Action | Source | Destination | Port | Log |
|---|---|---|---|---|---|
| 1 | Pass | HQ-R1, BR1-R1, BR2-R1, HQ-FW1, HQ-FW2 | HQ-MON1, 10.10.20.30 | UDP 514 | No |
| 2 | Pass | Users at BR1 and BR2 | HQ services in Users rules 1 to 6 | As listed there | No |
| 3 | Pass | BR1 and BR2 | HOST_DNS | PORTS_DNS, ICMP echo | No |
| 4 | Block | Any | Any | Any | Yes |

Note: rule 1 lets the devices send their logs to HQ-MON1.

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
