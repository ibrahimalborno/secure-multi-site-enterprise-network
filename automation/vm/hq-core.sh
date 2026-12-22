#!/bin/bash
set -euxo pipefail
# Build the routed uplink and VLANs in configs/hq-core1.cfg.
here=$(cd "$(dirname "$0")" && pwd)
r=HQ-R1
c=HQ-CORE1
for n in $r $c HQ-FW1 HQ-FW2; do
 ip netns add "$n"
 ip -n "$n" link set lo up
 ip netns exec "$n" sysctl -qw net.ipv4.ip_forward=1
done
wire(){
 ip link add "$2" netns "$1" type veth peer name "$4" netns "$3"
 ip -n "$1" link set "$2" up
 ip -n "$3" link set "$4" up
}
wire $r core $c edge
ip -n $r addr add 10.255.1.1/30 dev core
ip -n $c addr add 10.255.1.2/30 dev edge
for v in 10 20 30 40 50 99; do
 ip -n $c link add br$v type bridge
 ip -n $c link set br$v up
 if [ "$v" != 50 ]; then
  g=1
  if [ "$v" = 40 ]; then g=2; fi
  ip -n $c addr add 10.10.$v.$g/24 dev br$v
 fi
done
wire HQ-FW1 sync HQ-FW2 sync
for i in 1 2; do
 n=HQ-FW$i
 wire $c in$i $n inside
 wire $c dmz$i $n dmz
 ip -n $c link set in$i master br40
 ip -n $c link set dmz$i master br50
 ip -n $n addr add 10.10.40.$((i+2))/24 dev inside
 ip -n $n addr add 10.10.50.$((i+1))/24 dev dmz
 ip -n $n addr add 10.255.1.$((i+4))/30 dev sync
 ip -n $n route add default via 10.10.40.2
 ip netns exec $n nft -f "$here/hq-fw.nft"
 ip netns exec $n sysctl -qw net.netfilter.nf_conntrack_tcp_be_liberal=1
done
ip -n $c route add 10.10.50.0/24 via 10.10.40.1
ip netns exec $c nft -f "$here/hq-core1.nft"
ip netns exec $r nft -f "$here/hq-r1.nft"
for n in $r $c; do
 d=/etc/frr/$n
 install -d -o frr -g frr /run/frr/$n "$d"
 touch "$d/zebra.conf"
 id=1.1.1.1
 iface=core
 if [ "$n" = "$c" ]; then id=4.4.4.4; iface=edge; fi
 cat > "$d/ospfd.conf" <<EOF
interface $iface
 ip ospf network point-to-point
!
router ospf
 ospf router-id $id
 passive-interface default
 no passive-interface $iface
 network 10.255.1.0/30 area 0
EOF
 if [ "$n" = "$r" ]; then
  # The branch tunnels are added later by branch.sh.
  for b in 1 2; do
   sed -i "1i interface tunnel$b\n ip ospf network point-to-point\n!" "$d/ospfd.conf"
   echo " no passive-interface tunnel$b" >> "$d/ospfd.conf"
   echo " network 10.255.0.$((b*4-4))/30 area 0" >> "$d/ospfd.conf"
  done
 fi
 if [ "$n" = "$c" ]; then
  echo ' redistribute kernel' >> "$d/ospfd.conf"
  for v in 10 20 30 40 99; do echo " network 10.10.$v.0/24 area 0" >> "$d/ospfd.conf"; done
 fi
 for daemon in zebra ospfd; do
  ip netns exec "$n" /usr/lib/frr/$daemon -N "$n" -d -f "$d/$daemon.conf"
 done
done
for i in 1 2; do
 n=HQ-FW$i
 d=/run/$n
 mkdir "$d"
 cat > "$d/keep.conf" <<EOF
vrrp_instance LAB {
 state BACKUP
 interface inside
 virtual_router_id 40
 priority $((160-i*20))
 advert_int 1
 track_interface {
  dmz
 }
 virtual_ipaddress {
  10.10.40.1/24 dev inside
  10.10.50.1/24 dev dmz
 }
}
EOF
 bash "$here/keep.sh" "$n"
 cat > "$d/ct.conf" <<EOF
Sync {
 Mode FTFW {
  DisableExternalCache On
 }
 UDP {
  IPv4_address 10.255.1.$((i+4))
  IPv4_Destination_Address 10.255.1.$((7-i))
  Port 3780
  Interface sync
 }
}
General {
 LockFile $d/ct.lock
 UNIX {
  Path $d/ct.sock
 }
 Filter From Userspace {
  Protocol Accept {
   TCP
  }
 }
}
EOF
 ip netns exec "$n" conntrackd -C "$d/ct.conf" -d
done
