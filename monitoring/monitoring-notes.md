Draft written Nov 28, 2026. Not loaded, not verified.

# Monitoring notes

Update, Dec 22, 2026: I build Suricata only. Wazuh stays a plan
because its manager needs more memory than the lab VM has.

These are notes on how Suricata and Wazuh would sit on this
network. Nothing here is running. I have not installed
either tool on this network, and I have not collected any
logs from it. I will settle the open points in the build
sessions.

## Placement

Suricata needs to see traffic, not just sit on a host.

- At each site, my first choice is a SPAN or mirror port on
  the site switch. The switch copies traffic from the trunk
  that carries VLANs 10, 20, and 30 to the port the Suricata
  sensor sits on. The sensor is passive in this setup. If
  the trunk fails or the sensor stops, user traffic still
  moves.
- Inline placement is the other option. Inline would let
  Suricata block traffic, not just report it. I am not
  starting inline. A wrong inline setup breaks the site,
  and I want the routing and tunnels working first. Inline
  is a later decision, per site, after the SPAN setup works.
- HQ gets a sensor first because HQ holds the server VLAN
  the other sites reach over the tunnels. Branch sensors
  come after, one site at a time, if the build time allows.
- Guest VLAN 99 traffic: I have not decided if the mirror
  includes VLAN 99. Guest is internet only by policy. I will
  decide in session and write the reason here.

Wazuh is the log side, not the traffic side.

- One Wazuh manager at HQ, in the Servers VLAN (10.10.20.0/24).
  That matches the SOC project setup, where the manager
  already sits at HQ in the plan.
- Agents or log forwarding from the site systems that can
  send logs. pfSense sends its logs by syslog. The routers
  send syslog if I turn it on in session. I have not written
  that config yet.

## Logs that go to the SOC project

The SOC project is the separate detection project in my
portfolio. These are the sources this network would send it:

- pfSense filter logs. This is the main firewall source.
  Blocked traffic between VLANs, the logged block rules on
  the WAN (SMB 445 and Telnet 23), and the server update
  rule all show up here. The rule set in
  `../configs/pfsense-rules.md` logs blocks on purpose so
  this feed stays readable.
- Suricata alerts from each sensor that gets built.
- Router syslog, if I enable it in session: OSPF neighbor
  changes and IPsec tunnel state changes are the two I care
  about, because a dropped tunnel is one of the failure
  tests in this project.
- Wazuh agent logs from hosts that run an agent.

I still need to note the exact pfSense log format and the
send target when I set logging up for real. The design
draft flagged that too. Until then, the format is an open
point, not a settled one.

## What still has to be decided in session

- SPAN or mirror support on the switches in the GNS3
  project as it exists now. If the virtual switches cannot
  mirror, the sensor placement changes.
- Whether the mirror covers VLAN 99 at HQ.
- Whether any site ever goes inline, and if so, which site
  first and what test runs before it stays inline.
- The Wazuh manager address in VLAN 20 and which systems
  send logs in the first build.
- The pfSense log format and syslog target.
- How much log volume the lab makes in a normal hour. I
  will look at real volume before I tune any rules.
