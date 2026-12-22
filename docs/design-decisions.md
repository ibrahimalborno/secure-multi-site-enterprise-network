# Design decisions

## VLANs by role

I separated Users (10), Servers (20) and Management (30) at each site so I can set different access rules for each group. I included Guest (99) only at HQ because neither branch has a guest subnet in the plan.

## Inter-VLAN routing

I plan to route between VLANs through one pfSense firewall per site so I can apply policy there. My router drafts also assign the .1 gateways to subinterfaces. I need to settle gateway ownership and adjust the interfaces and routes before loading anything.

## Local DHCP and DNS

I planned DHCP and DNS at each site. I assumed pfSense would provide both services, but I left the server choice open and the scopes unwritten.

## VPNs back to HQ

I chose a separate IPsec tunnel from each branch to HQ so I can run OSPF over each link. I left AWS out of the first draft to limit cost and complexity. I also deferred BGP, dual ISPs and firewall high availability.

## IP plan

I use the second octet for the site (10 for HQ, 20 for BR1 and 30 for BR2) and the third for the VLAN in each /24. I reserved 10.255.0.0/30 for HQ to BR1 and 10.255.0.4/30 for HQ to BR2.
