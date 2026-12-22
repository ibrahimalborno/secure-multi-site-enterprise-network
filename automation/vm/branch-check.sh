# Branch checks from docs/verification-plan.md. check.sh runs this file.
branch_checks(){ # BRANCH ID_LETTER
 local b=$1 x=$2 r=0 n i site=$((10+$1*10)) wan=wan$1 rid cap
 rid="1\.1\.1\.1"
 for i in $(seq 60); do
  in_ns BR$b-R1 vtysh -N BR$b-R1 -c 'show ip ospf neighbor' 2>/dev/null | grep -E "$rid.*Full" >/dev/null && break
  sleep 1
 done
 for n in HQ-R1 BR$b-R1; do
  log ${x}1 bash "$here/ike.sh" sas $n
  bash "$here/ike.sh" sas $n | grep -A12 -E "198\.51\.100\.$((b*4-2))" | grep INSTALLED >/dev/null || r=1
 done
 [ "$(grep -c ESTABLISHED "$out/${x}1.log")" -ge 2 ] || r=1
 verdict ${x}1 $r
 log ${x}2 in_ns BR$b-R1 vtysh -N BR$b-R1 -c 'show ip ospf neighbor'
 log ${x}2 ip -n BR$b-R1 route
 grep -qE "$rid.*Full" "$out/${x}2.log"; verdict ${x}2 $?

 # Capture the WAN link while the test PCs ping HQ.
 cap=$(mktemp)
 in_ns BR$b-R1 timeout 20 tcpdump -nn -l -i $wan 2>&1 | cat >"$cap" &
 sleep 2
 r=0
 for i in 1 2 3; do log ${x}3 in_ns BR$b-PC$i ping -c 3 10.10.20.10 || r=1; done
 [ "$(grep -c '3 received' "$out/${x}3.log")" = 3 ] || r=1
 verdict ${x}3 $r
 sleep 1
 pkill -INT -f "tcpdump -nn -l -i $wan" ; wait $! 2>/dev/null
 { echo "\$ tcpdump -nn -l -i $wan on BR$b-R1"; cat "$cap"; } >"$out/${x}4.log"; rm -f "$cap"
 # Any private address or readable IPv4 ping here means the tunnel leaks. IPv6 link-local messages between the routers are normal.
 [ "$(grep -c 'ESP(' "$out/${x}4.log")" -ge 18 ] && ! grep -qE ' IP .*(ICMP|[ >]10\.[0-9]+\.)' "$out/${x}4.log"; verdict ${x}4 $?

 r=0
 local t; t=$(mktemp -d)
 log ${x}5 in_ns BR$b-PC1 dig +short +time=3 @10.10.20.10 web.lab.local A && grep -q '^10.10.50.10' "$out/${x}5.log" || r=1
 log ${x}5 in_ns BR$b-PC1 "${get[@]}" && grep -q '^status 200' "$out/${x}5.log" || r=1
 log ${x}5 in_ns BR$b-PC1 smbclient -N //10.10.20.20/share -c "get readme.txt $t/got.txt" || r=1
 log ${x}5 cmp "$t/got.txt" "$s/share/readme.txt" || r=1
 rm -rf "$t"
 verdict ${x}5 $r
 r=0
 blocked ${x}6 BR$b-PC1 10.$site.30.1 22 BR$b-R1 users_drop || r=1
 blocked ${x}6 BR$b-PC1 10.10.30.1 22 BR$b-R1 users_drop || r=1
 verdict ${x}6 $r
}
branch_checks 1 B
branch_checks 2 D
log D7 in_ns HQ-R1 vtysh -N HQ-R1 -c 'show ip ospf neighbor'
grep -qE '2\.2\.2\.2.*Full' "$out/D7.log" && grep -qE '3\.3\.3\.3.*Full' "$out/D7.log"; verdict D7 $?
