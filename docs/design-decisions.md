# Design decisions

## VLANs by role

I separated Users (10), Servers (20) and Management (30) at each site so I can set different access rules for each group. HQ also has Transit (40) between the core and the firewalls, DMZ (50) for the web and mail servers, and Guest (99). Neither branch has a guest subnet in the plan.

## Inter-VLAN routing

HQ-CORE1 owns the .1 gateway for Users, Servers, Management and Guest at HQ. The firewall pair owns the DMZ gateway and the Transit address that leads to it. At each branch the router owns the .1 gateways on subinterfaces. My first draft left this open between the router and pfSense. I settled it this way so each gateway has one owner.

## Where the access rules run

Traffic between HQ VLANs crosses HQ-CORE1, so the VLAN rules run there. The firewall pair filters traffic to and from the DMZ. The branches have no firewall of their own in the device list, so the branch router applies the branch rules.

## DHCP and DNS

HQ-DC1 serves DNS for lab.local and DHCP for the four HQ client scopes. HQ-CORE1 relays DHCP for the VLANs the server is not in. The branch test PCs use static addresses and point at HQ-DC1 for DNS. My first draft had pfSense doing this at each site. One server is easier to check.

## File sharing

HQ-FILE1 shares files over SMB on TCP 445. The share is read-only. HQ Users and the branch Users VLANs can reach it. I opened 445 to this one host and left it closed everywhere else.

## Firewall high availability

HQ-FW1 is the primary and HQ-FW2 is the secondary. They share a virtual address on Transit and one on DMZ, and both move together. A separate link carries connection state so open sessions should survive a failover.

## VPNs back to HQ

Each branch has its own IPsec tunnel to HQ, and OSPF runs over each tunnel. Traffic between the two branches goes through HQ.

## IP plan

I use the second octet for the site (10 for HQ, 20 for BR1 and 30 for BR2) and the third for the VLAN in each /24. Tunnel links use 10.255.0.0/30 and 10.255.0.4/30. The core uplink uses 10.255.1.0/30 and the firewall sync link uses 10.255.1.4/30. The full plan is in [ip-plan.json](../architecture/ip-plan.json).

## Linux build

I have no Cisco or pfSense images, and the budget is zero. I build the same design in one Ubuntu VM. Each device is a network namespace. FRRouting does OSPF, strongSwan does IPsec, Linux bridges do the VLANs, nftables does the filtering and keepalived does the firewall pair. The Cisco style configs stay as the design source.

## Monitoring

HQ-MON1 runs Suricata on a mirror port, so it sees a copy of the traffic and cannot slow anything down. I left Wazuh out of this build. Its manager alone needs about 8 GB of memory, and I keep the whole VM at 4 GB.

## Left out

BGP with two ISPs and the AWS site are goals in the README. I did not write configs for them. HQ-R1 has no internet next hop yet, so internet access is not part of the tests.
