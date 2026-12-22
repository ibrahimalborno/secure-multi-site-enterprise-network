# Secure Multi-Site Enterprise Network

Secure Multi-Site Enterprise Network with High Availability, Hybrid Cloud,
Automation, Observability, and Live Security Demonstration

A simulated company network with Headquarters, Branch Office 1, Branch
Office 2, and an AWS environment. The design covers VLAN segmentation,
OSPF and BGP routing, firewall policy, site-to-site IPsec VPNs, high
availability, security monitoring and logging, Ansible automation, and a
live demonstration website.

> **Author:** Ibrahim Alborno, Computer Science student, University of
> Missouri–Kansas City (BS Computer Science, Dec 2025; MS Computer Science
> in progress).
>
> **Purpose:** Educational portfolio project. This repository documents the
> design of a simulated multi-site enterprise network, and will hold the
> configurations, monitoring setup, test results, and packet evidence as
> the network is built in a home-lab / virtualized environment.

---

## Status

Headquarters, both branch offices and both VPN tunnels run in a Linux lab
VM. On 22 December 2026 all 45 checks passed, including a full VM restart,
a cut VPN link and a scan from the Guest network.
The [verification plan](docs/verification-plan.md) links to the saved
output.

The site in `site/` shows the design and the saved results. AWS, dual ISPs
and internet access are still goals. The web and mail servers are small
test services, not full products.

---

## Overview

Small company networks usually grow one site at a time: a flat LAN at
headquarters, a branch connected over whatever link is available, and no
clear record of how traffic is supposed to move. This project designs the
network as one system instead. Three sites run the same segmented model,
routing is dynamic inside and at the edge, cross-site traffic is
encrypted, and every security control is paired with monitoring so its
effect can be seen in logs and packet captures, not just described.

The second half of the project is observability. A demo website reads the
state of the lab and presents it on a dashboard. A visitor can trigger a
controlled scenario, such as a dropped VPN tunnel or a port scan, and
watch the network react: the event, the traffic it generates, the
firewall or IDS response, the log entries, the status change, and the
recovery.

## Objectives

- Build a simulated company network with Headquarters, Branch Office 1,
  Branch Office 2, and an AWS environment.
- Segment each site with VLANs and a structured IP addressing plan.
- Run DNS and DHCP from the HQ server. The branch test PCs use static
  addresses.
- Run OSPF for internal routing between sites and segments.
- Run BGP at the edge with two ISPs.
- Enforce firewall zones and policies between segments and sites.
- Apply NAT/PAT for internet access at the edge.
- Connect the sites with site-to-site IPsec VPNs.
- Add high availability with redundant paths and tested failover.
- Monitor the network with Suricata. Wazuh and centralized logging are
  planned for later.
- Automate repeatable configuration work with Ansible.
- Connect AWS as a hybrid cloud site.
- Run deliberate failure tests and record how the network reacts and
  recovers.
- Run controlled attack simulations against the lab and document the
  results.
- Collect Wireshark packet evidence for routing, VPN, and security
  events.
- Present network state and test results on a live demo website.

## Tools & Technologies

| Category             | Tools / Technologies                                |
| -------------------- | --------------------------------------------------- |
| Routing              | OSPF (internal), BGP (edge, dual ISP)               |
| Firewall             | pfSense, HA pair, zones and policy                  |
| Switching / VLANs    | Managed switching / virtual switching, 802.1Q VLANs |
| Services             | DNS, DHCP, web, mail and file share at HQ           |
| VPN                  | Site-to-site IPsec                                  |
| Addressing           | IPv4 subnetting, NAT/PAT                            |
| Security monitoring  | Suricata (IDS). Wazuh is planned                    |
| Automation           | Ansible                                             |
| Cloud                | AWS (hybrid cloud site)                             |
| Verification         | Wireshark packet captures, Nmap scans               |
| Demo site            | Website on Vercel, dashboard, demo API              |
| Documentation        | Markdown, diagrams                                  |

## Architecture

I wrote the following VLANs into the draft configs.

| Site | VLANs |
| --- | --- |
| Headquarters (HQ) | 10 Users, 20 Servers, 30 Management, 40 Transit, 50 DMZ, 99 Guest |
| Branch Office 1 (BR1) | 10 Users, 20 Servers, 30 Management |
| Branch Office 2 (BR2) | 10 Users, 20 Servers, 30 Management |

The design has 21 devices, and each one has a file in `configs/`.

| Site | Devices |
| --- | --- |
| HQ (11) | HQ-R1 edge router, HQ-CORE1 core switch, HQ-FW1 and HQ-FW2 firewall pair, HQ-ACC1 and HQ-ACC2 access switches, HQ-WEB1, HQ-MAIL1, HQ-DC1, HQ-FILE1, HQ-MON1 |
| BR1 (5) | BR1-R1 router, BR1-SW1 switch, BR1-PC1, BR1-PC2 and BR1-PC3 test PCs |
| BR2 (5) | BR2-R1 router, BR2-SW1 switch, BR2-PC1, BR2-PC2 and BR2-PC3 test PCs |

[Validation report](docs/validation-report.md) · [Design decisions](docs/design-decisions.md) · [Verification plan](docs/verification-plan.md)

The diagram below shows the target architecture. Detailed design
documents will live in `architecture/`.

```
                          ISP 1          ISP 2
                             \            /
                              \          /
                               Edge router
                          (BGP with both ISPs)
                                  |
                          Firewall HA pair
                                  |
                    Core network: Headquarters
                (Users, Servers, Management VLANs)
                          /                 \
              IPsec VPN + OSPF           IPsec VPN + OSPF
                        /                       \
             Branch Office 1               Branch Office 2

   AWS: cloud site, connected to Headquarters by site-to-site VPN

   Monitoring: Suricata (Wazuh planned)
                    |
   Automation layer (Ansible) and demo API
                    |
   Demo website (Vercel)
```

*Target architecture.*

Headquarters holds the core network: user, server, and management
segments on separate VLANs behind a firewall high-availability pair. The
edge router speaks BGP to two ISPs so the loss of one provider does not
take the sites offline. Each branch connects back to Headquarters over a
site-to-site IPsec VPN, and OSPF runs across the tunnels so routes adjust
on their own when a path fails. AWS connects as a fourth site on the same
model. Suricata watches a copy of the traffic at HQ, and
its output feeds the automation layer and the demo API behind the
website.

## Live Demonstration

The demo website is part of the design, not an afterthought. It reads the
state of the lab through a demo API and presents it on a dashboard with
these pages:

- Overview
- Live Topology
- Routing
- VPN Status
- Firewall Events
- Security Testing
- Monitoring
- Failure Testing
- Cloud
- Automation
- Logs
- Packet Evidence

From the dashboard, a visitor can trigger controlled scenarios that run
against the lab:

- Port scan (Nmap)
- Unauthorized VLAN access attempt
- Repeated SSH login failures
- Dropped VPN tunnel
- Broken OSPF adjacency
- ISP failure
- Firewall rule issue

Each scenario follows the same chain on screen: the event is triggered,
the traffic is observed, the firewall or IDS reacts, log entries appear,
the affected status changes on the dashboard, and the network recovers or
is recovered. Packet captures from the run are attached as evidence.

## Security Considerations

- **Segmentation first:** VLANs and firewall zones keep user, server, and
  management traffic apart at every site.
- **Default deny:** traffic between zones and sites passes only where a
  policy allows it.
- **Encrypted site links:** cross-site traffic travels inside IPsec
  tunnels, not over the public internet in the clear.
- **Management plane protection:** device and firewall administration is
  reachable only from the management segment.
- **Redundancy on purpose:** dual ISPs, a firewall HA pair, and dynamic
  routing remove single points of failure at the edge.
- **Monitoring is built in:** Suricata records what it sees on
  the mirrored traffic, so policy claims can be checked against evidence.
- **Lab isolation:** attack simulations and failure tests run only
  against this lab environment and its own systems.
- **Sanitized sharing:** no real credentials, keys, or public IP
  addresses are committed to this repository.

## Repository Structure

```
secure-multisite-enterprise-network/
├── README.md
├── architecture/         (site layout, addressing plan, routing design)
├── docs/                 (decisions, verification plan, build notes)
├── scripts/              (design validator)
├── site/                 (web app for the design)
├── evidence/             (saved command output from the lab)
├── configs/              (device and firewall configurations)
├── automation/           (Ansible playbooks and related files)
├── monitoring/           (Suricata notes, Wazuh plan)
├── cloud/                (AWS site design and configuration)
├── packet-captures/      (Wireshark evidence from tests)
├── testing/              (test plans and results)
├── incident-scenarios/   (controlled attack and failure scenarios)
├── case-studies/         (written analysis of selected scenarios)
├── diagrams/             (architecture diagrams)
├── screenshots/          (sanitized screenshots)
└── demo/                 (demo website and demo API)
```

## Related Project

This project grows out of the smaller enterprise network lab at
[enterprise-network-cloud-security-lab](https://github.com/ibrahimalborno/enterprise-network-cloud-security-lab),
which covers two sites and a simpler AWS extension. This one is the full
build: three sites, high availability, and the live demo.
