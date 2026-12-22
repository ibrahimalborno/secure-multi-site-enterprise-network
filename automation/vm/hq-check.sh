#!/bin/bash
# Run the HQ checks from docs/verification-plan.md and save every output.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=/var/lib/multisite/results/$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$out"
s=/var/lib/multisite
d=/run/multisite-services
in_ns(){ ip netns exec "$@"; }
# log NAME COMMAND... saves the command, the time and the output.
log(){ local f="$out/$1.log"; shift; { echo "\$ $*"; date -u; "$@"; local rc=$?; echo "exit=$rc"; return $rc; } >>"$f" 2>&1; }
verdict(){ if [ "$2" = 0 ]; then echo "$1 pass"; else echo "$1 FAIL"; fi | tee -a "$out/summary.txt"; }
drops(){ in_ns "$1" nft -j list counter inet policy "$2" | python3 -c 'import json,sys;print(next(x["counter"]["packets"] for x in json.load(sys.stdin)["nftables"] if "counter" in x))'; }
blocked(){ # ID CLIENT HOST PORT FIREWALL COUNTER
 local a b
 a=$(drops "$5" "$6")
 log "$1" in_ns "$2" python3 "$here/probe.py" "$3" "$4" || return 1
 b=$(drops "$5" "$6")
 echo "$6 on $5: $a before, $b after" >>"$out/$1.log"
 [ "$b" -gt "$a" ]
}
vips(){ ip -n "$1" -br addr | grep -oE '10\.10\.(40|50)\.1/' | wc -l; }
wait_vips(){ local i; for i in $(seq 20); do [ "$(vips "$1")" = 2 ] && [ "$(vips "$2")" = 0 ] && return 0; sleep 1; done; return 1; }

for i in $(seq 60); do
 [ "$(ip -n HQ-R1 route | grep -c 'via 10.255.1.2')" -ge 6 ] && break
 sleep 1
done
wait_vips HQ-FW1 HQ-FW2

log C1 in_ns HQ-R1 ping -c 3 10.255.1.2; verdict C1 $?
log C2 in_ns HQ-R1 vtysh -N HQ-R1 -c 'show ip ospf neighbor'
grep -qE '4\.4\.4\.4.*Full' "$out/C2.log"; verdict C2 $?
log C3 ip -n HQ-R1 route
[ "$(grep -cE '^10\.10\.(10|20|30|40|50|99)\.0/24.* via 10\.255\.1\.2' "$out/C3.log")" = 6 ]; verdict C3 $?
log C4 ip -n HQ-FW1 -br addr; log C4 ip -n HQ-FW2 -br addr
wait_vips HQ-FW1 HQ-FW2; verdict C4 $?

log H1 ip netns list
[ "$(ip netns list | grep -c '^HQ-')" = 11 ]; verdict H1 $?
r=0
for n in HQ-DC1 HQ-FILE1 HQ-MON1 HQ-WEB1 HQ-MAIL1; do
 log H2 in_ns "$n" ping -c 3 "$(ip -n "$n" route show default | awk '{print $3}')" || r=1
done
verdict H2 $r

# One DHCP client in each HQ client VLAN.
r=0
for v in 10 20 30 99; do
 c=client$v
 ip netns del "$c" 2>/dev/null
 ip netns add "$c"
 ip link add "test$v" netns HQ-ACC1 type veth peer name data netns "$c"
 ip -n HQ-ACC1 link set "test$v" master "br$v" up
 ip -n "$c" link set lo up
 ip -n "$c" link set data up
 log H3 in_ns "$c" timeout 40 udhcpc -i data -n -q -t 8 -T 3 -s "$here/client-dhcp.sh" || r=1
 ip -n "$c" -4 -br addr show data | grep -q "10\.10\.$v\." || r=1
done
verdict H3 $r
u=client10

log H4 in_ns $u dig +time=3 +tries=2 @10.10.20.10 web.lab.local A
web=$(in_ns $u dig +short +time=3 @10.10.20.10 web.lab.local A)
[ "$web" = 10.10.50.10 ]; verdict H4 $?
get=(curl --noproxy '*' --max-time 8 --cacert "$s/web.crt" --resolve "web.lab.local:443:$web" -sS -w '\nstatus %{http_code}\n' https://web.lab.local/)
log H5 in_ns $u "${get[@]}" && grep -q '^status 200' "$out/H5.log"; verdict H5 $?
log H6 in_ns $u python3 -c 'import smtplib; s=smtplib.SMTP("10.10.50.20",25,timeout=5); print(s.ehlo()); s.quit()' && grep -q '(250' "$out/H6.log"; verdict H6 $?

t=$(mktemp -d); echo test > "$t/test.txt"
log H7 in_ns $u smbclient -N //10.10.20.20/share -c "get readme.txt $t/got.txt" && log H7 cmp "$t/got.txt" "$s/share/readme.txt"; verdict H7 $?
log H8 in_ns $u smbclient -N //10.10.20.20/share -c "put $t/test.txt test.txt"
grep -q NT_STATUS_ACCESS_DENIED "$out/H8.log" && [ ! -e "$s/share/test.txt" ]; verdict H8 $?
rm -rf "$t"

blocked H9 $u 10.10.30.1 22 HQ-CORE1 users_drop; verdict H9 $?
user_ip=$(ip -n $u -4 -br addr show data | awk '{print $3}' | cut -d/ -f1)
blocked H10 HQ-FILE1 "$user_ip" 445 HQ-CORE1 servers_drop; verdict H10 $?
r=0
log H11 in_ns client99 dig +short +time=3 @10.10.20.10 web.lab.local A && grep -q '^10.10.50.10' "$out/H11.log" || r=1
for target in "10.10.20.10 443" "10.10.20.20 445" "10.10.30.1 22" "10.10.50.10 443" "$user_ip 445"; do
 blocked H11 client99 $target HQ-CORE1 guest_drop || r=1
done
verdict H11 $r
blocked H12 HQ-WEB1 10.10.20.10 53 HQ-FW1 dmz_drop; verdict H12 $?
log H13 in_ns $u python3 "$here/probe.py" 10.10.50.10 22; verdict H13 $?

before=$(grep -c 'HQ mirror echo' "$d/sensor/fast.log" 2>/dev/null || true)
log H14 in_ns $u ping -c 3 10.10.20.10
sleep 3
log H14 tail -n 5 "$d/sensor/fast.log"
after=$(grep -c 'HQ mirror echo' "$d/sensor/fast.log" 2>/dev/null || true)
echo "alerts: ${before:-0} before, ${after:-0} after" >>"$out/H14.log"
[ $(( ${after:-0} - ${before:-0} )) -ge 3 ]; verdict H14 $?

# Failover with one SMTP session held open.
flag=$(mktemp -u)
in_ns $u python3 "$here/failover.py" "$flag" >"$out/C6-session.log" 2>&1 &
session=$!
for i in $(seq 20); do [ -e "$flag" ] && break; sleep 0.5; done
r=0
for n in HQ-FW1 HQ-FW2; do
 log C5 in_ns $n conntrack -L -p tcp --dport 25
done
[ "$(grep -c 'ESTABLISHED.*dport=25' "$out/C5.log")" = 2 ]; verdict C5 $?
kill "$(cat /run/HQ-FW1/main.pid)"
wait_vips HQ-FW2 HQ-FW1 || r=1
log C6 ip -n HQ-FW1 -br addr; log C6 ip -n HQ-FW2 -br addr
log C6 in_ns $u "${get[@]}" || r=1
wait $session || r=1
grep -q '^after 250' "$out/C6-session.log" || r=1
rm -f "$flag"
verdict C6 $r
in_ns HQ-FW1 keepalived -P -p /run/HQ-FW1/main.pid -r /run/HQ-FW1/vrrp.pid -f /run/HQ-FW1/keep.conf
wait_vips HQ-FW1 HQ-FW2; r=$?
log C7 ip -n HQ-FW1 -br addr; log C7 ip -n HQ-FW2 -br addr
log C7 in_ns $u "${get[@]}" || r=1
verdict C7 $r

for v in 10 20 30 99; do ip netns del "client$v"; done
in_ns HQ-CORE1 nft list ruleset >"$out/HQ-CORE1-rules.txt"
in_ns HQ-FW1 nft list ruleset >"$out/HQ-FW1-rules.txt"
{ uptime -s; free -m; systemctl list-units --no-pager 'lab-*' multisite-lab; } >"$out/vm.txt" 2>&1
chmod -R a+rX /var/lib/multisite/results
echo "Saved in $out"
! grep -q FAIL "$out/summary.txt"
