#!/bin/bash
set -u
record(){
 local file="$HOME_LOG/$1.log"
 shift
 (set -x; date -u; "$@"; echo "exit=$?") > "$file" 2>&1
}
HOME_LOG=$(mktemp -d /tmp/labchecks.XXXXXX)
echo "$HOME_LOG"
for n in HQ-R1 HQ-CORE1; do
 record "$n-ospf" ip netns exec "$n" vtysh -N "$n" -c 'show ip ospf neighbor' -c 'show ip route ospf'
done
record uplink ip netns exec HQ-R1 ping -c 3 10.255.1.2
for n in HQ-FW1 HQ-FW2; do
 record "$n-vip" ip -n "$n" -br addr
 record "$n-sync" ip netns exec "$n" conntrackd -C "/run/$n/ct.conf" -s
done
record sync-link ip netns exec HQ-FW1 ping -c 3 10.255.1.6
record vip-path ip netns exec HQ-CORE1 ping -c 3 10.10.40.1
chown -R "$SUDO_USER" "$HOME_LOG"
