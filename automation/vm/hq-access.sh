#!/bin/bash
set -euxo pipefail
# Use the access port assignments in configs/hq-acc1.cfg and hq-acc2.cfg.
core=HQ-CORE1
wire(){
 ip link add "$2" netns "$1" type veth peer name "$4" netns "$3"
 ip -n "$1" link set "$2" up
 ip -n "$3" link set "$4" up
}
for n in HQ-ACC1 HQ-ACC2 HQ-WEB1 HQ-MAIL1 HQ-DC1 HQ-FILE1 HQ-MON1; do
 ip netns add "$n"
 ip -n "$n" link set lo up
done
for i in 1 2; do
 a=HQ-ACC$i
 wire $core acc$i $a trunk
 vlans='10 20 30 99'
 if [ "$i" = 2 ]; then vlans='50 30'; fi
 for v in $vlans; do
  ip -n "$a" link add br$v type bridge
  ip -n "$a" link set br$v up
  for p in "$core:acc$i" "$a:trunk"; do
   n=${p%:*}
   dev=${p#*:}
   ip -n "$n" link add link "$dev" name "$dev.$v" type vlan id "$v"
   ip -n "$n" link set "$dev.$v" master "br$v"
   ip -n "$n" link set "$dev.$v" up
  done
 done
done
host(){
 wire "$1" "$2" "$3" data
 ip -n "$1" link set "$2" master "br$4"
 ip -n "$3" addr add "10.10.$4.$5/24" dev data
 ip -n "$3" route add default via "10.10.$4.1"
}
host HQ-ACC1 port1 HQ-DC1 20 10
host HQ-ACC1 port2 HQ-FILE1 20 20
host HQ-ACC1 port3 HQ-MON1 20 30
host HQ-ACC2 port1 HQ-WEB1 50 10
host HQ-ACC2 port2 HQ-MAIL1 50 20
wire HQ-ACC1 port7 HQ-MON1 mirror
ip -n HQ-MON1 link set mirror promisc on
ip netns exec HQ-ACC1 tc qdisc add dev trunk clsact
for dir in ingress egress; do
 ip netns exec HQ-ACC1 tc filter add dev trunk "$dir" matchall action mirred egress mirror dev port7
done
