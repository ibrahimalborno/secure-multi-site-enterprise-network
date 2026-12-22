#!/bin/bash
set -euxo pipefail
date -u
for n in HQ-R1 HQ-CORE1; do
 ip netns exec "$n" vtysh -N "$n" -c 'show ip ospf neighbor'
 ip -n "$n" route
done
for n in HQ-FW1 HQ-FW2; do
 ip -n "$n" -br addr
 ip netns exec "$n" conntrackd -C "/run/$n/ct.conf" -s
done
ip netns exec HQ-CORE1 ping -c 3 10.10.40.1
