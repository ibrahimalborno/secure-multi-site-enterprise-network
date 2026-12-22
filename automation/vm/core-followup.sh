#!/bin/bash
set -ex
date -u
ip netns exec HQ-R1 vtysh -N HQ-R1 -c 'show ip route ospf'
ip -n HQ-R1 route
ip netns exec HQ-FW1 python3 -c 'import socket,time
s=socket.socket();s.bind(("10.10.40.1",18080));s.listen(1);s.settimeout(8);c,a=s.accept();time.sleep(6)' &
pid=$!
sleep 1
ip netns exec HQ-CORE1 python3 -c 'import socket,time
s=socket.create_connection(("10.10.40.1",18080),3);time.sleep(4)' &
sleep 2
for n in HQ-FW1 HQ-FW2; do
 ip netns exec "$n" conntrackd -C "/run/$n/ct.conf" -i
 ip netns exec "$n" conntrackd -C "/run/$n/ct.conf" -s
done
wait "$pid"
