#!/bin/bash
set -ex
date -u
apt-get install -y conntrack
ip netns exec HQ-FW1 python3 -c 'import socket,time
s=socket.socket();s.bind(("10.10.40.1",18081));s.listen(1);s.settimeout(8);c,a=s.accept();time.sleep(7)' &
pid=$!
sleep 1
ip netns exec HQ-CORE1 python3 -c 'import socket,time
s=socket.create_connection(("10.10.40.1",18081),3);time.sleep(6)' &
sleep 3
for n in HQ-FW1 HQ-FW2; do
 ip netns exec "$n" conntrack -L -p tcp --dport 18081
done
wait "$pid"
