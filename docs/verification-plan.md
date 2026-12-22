# Verification plan

I will run these checks alongside the [full checklist](../testing/verification-checklist.md). I will replace bracketed targets with actual host addresses and use the client commands below on compatible test hosts. I will record each site, date, command and observed output, including failures.

## DHCP leases

At each site, on a client in each enabled scope, I will run `ipconfig /renew` then `ipconfig /all`. I expect a current lease in the correct VLAN /24, the agreed gateway and DNS addresses, and a matching client and address in the DHCP lease table.

Result — [FILL FROM RUN]

## Inter-VLAN routing

From Users at each site I will run `curl -I https://[LOCAL_SERVER_NAME]/` against a known HTTPS service in Servers and `ping [LOCAL_MANAGEMENT_IP]`. I expect an HTTP response across VLANs and no Management replies, with a matching pfSense block log. I will check the server address and confirm both targets are reachable locally first.

Result — [FILL FROM RUN]

## IPsec tunnels

On HQ and both branches I will run `show crypto ikev2 sa` and `show crypto ipsec sa` before and after the branch pings. I expect an established IKEv2 association per peer, inbound and outbound IPsec associations and rising encrypt and decrypt counters on both ends of each link.

Result — [FILL FROM RUN]

## OSPF neighbors

After IPsec, I will run `show ip ospf neighbor` and `show ip route ospf` on all three routers. I expect FULL for 2.2.2.2 on HQ Tunnel0 and 3.3.3.3 on HQ Tunnel1, FULL for 1.1.1.1 on each branch Tunnel0 and remote VLAN routes via the tunnels.

Result — [FILL FROM RUN]

## BR1 to HQ

From BR1 Users I will run `ping [HQ_SERVER_IP]` to a host in 10.10.20.0/24. I expect replies from that host and ESP on the WAN capture without clear ping traffic.

Result — [FILL FROM RUN]

## BR2 to HQ

From BR2 Users I will run `ping [HQ_SERVER_IP]` to the same HQ Servers host. I expect replies from that host and ESP on the BR2 WAN capture without clear ping traffic.

Result — [FILL FROM RUN]
