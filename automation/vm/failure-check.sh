# Tunnel failure test from docs/verification-plan.md. check.sh runs this file.
# It drops every packet on the Branch 1 WAN link, waits for both ends to notice, then restores it.
now(){ date +%s.%N; }
since(){ python3 -c 'import sys;print(round(float(sys.argv[2])-float(sys.argv[1]),1))' "$1" "$2"; }
note(){ echo "$(date -u +%H:%M:%S) $*" >>"$out/F1.log"; }
full(){ in_ns HQ-R1 vtysh -N HQ-R1 -c 'show ip ospf neighbor' 2>/dev/null | grep -E "$1.*Full" >/dev/null; }
until_ok(){ local i; for i in $(seq "$1"); do "${@:2}" && return 0; sleep 1; done; return 1; }
gone(){ ! full "$1"; }
hqlog=/var/log/multisite/HQ-R1.log
new_lines(){ tail -n "+$((start+1))" "$hqlog"; }
gave_up(){ new_lines | grep 'giving up after' >/dev/null; }
start=$(wc -l <"$hqlog")
pings=$(mktemp)
# Not in_ns here: a function in the background would ignore the stop signal below.
# Not -w either: with it, ping quits at the first network error.
ip netns exec BR1-PC1 ping -D -n -i 0.2 -c 2100 10.10.20.10 >"$pings" 2>&1 &
pinger=$!
sleep 3
for n in HQ-R1 BR1-R1; do
 in_ns $n nft -f - <<'RULES'
table inet cut {
 chain drop_wan1 {
  type filter hook prerouting priority raw; policy accept;
  iifname "wan1" drop
 }
}
RULES
done
t0=$(now); note 'Cut the Branch 1 WAN link'
r=0
until_ok 70 gone '2\.2\.2\.2' || r=1
t1=$(now); note "HQ-R1 dropped its OSPF neighbor BR1-R1 after $(since "$t0" "$t1") seconds"
until_ok 60 gave_up || r=1
note "HQ-R1 gave up on the Branch 1 tunnel, seen $(since "$t0" "$(now)") seconds after the cut"
full '3\.3\.3\.3' || r=1
log F1 in_ns BR2-PC1 ping -c 3 10.10.20.10 || r=1
verdict F1 $r
for n in HQ-R1 BR1-R1; do in_ns $n nft delete table inet cut; done
t2=$(now); note 'Restored the Branch 1 WAN link'
back(){ python3 - "$pings" "$t2" <<'PY'
import re, sys
times = [float(t) for t in re.findall(r"^\[([\d.]+)\] \d+ bytes from", open(sys.argv[1]).read(), re.M)]
after = [t for t in times if t > float(sys.argv[2])]
if not after:
    sys.exit(1)
before = max(t for t in times if t <= float(sys.argv[2]))
print(f"First reply {after[0]-float(sys.argv[2]):.1f} seconds after the link came back. No replies for {after[0]-before:.1f} seconds in total.")
PY
}
until_ok 150 back >/dev/null; r=$?
until_ok 60 full '2\.2\.2\.2' || r=1
kill -INT $pinger; wait $pinger 2>/dev/null
{ grep Cut "$out/F1.log"; echo "$(date -u +%H:%M:%S) $(back)"; tail -n 3 "$pings"; } >"$out/F2.log"
log F2 bash "$here/ike.sh" sas BR1-R1
grep -q INSTALLED "$out/F2.log" || r=1
verdict F2 $r
rm -f "$pings"
sleep 2
{ echo "New lines in $hqlog on HQ-MON1 during the test"; new_lines | grep -E 'retransmit|giving up|IKE_SA br1.*established'; } >"$out/F3.log"
grep -q 'giving up' "$out/F3.log" && grep -q 'established' "$out/F3.log"; verdict F3 $?
