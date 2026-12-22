#!/bin/bash
# Build one branch from configs/brN-*.cfg. Usage: branch.sh 1 | 2
set -euxo pipefail
here=$(cd "$(dirname "$0")" && pwd)
b=$1
site=$((10+b*10))
other=$((50-site))
r=BR$b-R1
sw=BR$b-SW1
wan_hq=198.51.100.$((b*4-3))
wan_br=198.51.100.$((b*4-2))
tun_hq=10.255.0.$((b*4-3))
tun_br=10.255.0.$((b*4-2))
wire(){
 ip link add "$2" netns "$1" type veth peer name "$4" netns "$3"
 ip -n "$1" link set "$2" up
 ip -n "$3" link set "$4" up
}
for n in $r $sw BR$b-PC1 BR$b-PC2 BR$b-PC3; do
 ip netns add "$n"
 ip -n "$n" link set lo up
done
ip netns exec $r sysctl -qw net.ipv4.ip_forward=1

# WAN link and the route-based tunnel on top of it
wire HQ-R1 wan$b $r wan$b
ip -n HQ-R1 addr add $wan_hq/30 dev wan$b
ip -n $r addr add $wan_br/30 dev wan$b
for n in HQ-R1 $r; do
 ip -n "$n" link add tunnel$b type xfrm dev wan$b if_id $b
 ip -n "$n" link set tunnel$b mtu 1400 up
done
ip -n HQ-R1 addr add $tun_hq/30 dev tunnel$b
ip -n $r addr add $tun_br/30 dev tunnel$b

# One trunk to the switch, one test PC in each VLAN
wire $r lan $sw trunk
i=0
for v in 10 20 30; do
 i=$((i+1))
 ip -n $r link add link lan name v$v type vlan id $v
 ip -n $r addr add 10.$site.$v.1/24 dev v$v
 ip -n $r link set v$v up
 ip -n $sw link add br$v type bridge
 ip -n $sw link set br$v up
 ip -n $sw link add link trunk name trunk.$v type vlan id $v
 ip -n $sw link set trunk.$v master br$v
 ip -n $sw link set trunk.$v up
 wire $sw port$i BR$b-PC$i data
 ip -n $sw link set port$i master br$v
 ip -n BR$b-PC$i addr add 10.$site.$v.10/24 dev data
 ip -n BR$b-PC$i route add default via 10.$site.$v.1
done
d=/run/multisite-services
sed -e "s/@SITE@/$site/g" -e "s/@OTHER@/$other/g" -e "s/@WAN@/wan$b/g" -e "s/@PEER@/$wan_hq/g" \
 -e "s/@TUNNEL@/tunnel$b/g" "$here/branch.nft" >"$d/$r.nft"
ip netns exec $r nft -f "$d/$r.nft"

c=/etc/frr/$r
install -d -o frr -g frr /run/frr/$r "$c"
touch "$c/zebra.conf"
cat >"$c/ospfd.conf" <<EOF
interface tunnel$b
 ip ospf network point-to-point
!
router ospf
 ospf router-id $((b+1)).$((b+1)).$((b+1)).$((b+1))
 passive-interface default
 no passive-interface tunnel$b
 network 10.255.0.$((b*4-4))/30 area 0
 network 10.$site.10.0/24 area 0
 network 10.$site.20.0/24 area 0
 network 10.$site.30.0/24 area 0
EOF
for daemon in zebra ospfd; do
 ip netns exec $r /usr/lib/frr/$daemon -N $r -d -f "$c/$daemon.conf"
done
