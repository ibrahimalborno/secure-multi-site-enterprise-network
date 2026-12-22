# Simulated attack from the Guest network, inside this VM only. check.sh runs this file.
g=client99
ip netns del $g 2>/dev/null
ip netns add $g
ip link add test99 netns HQ-ACC1 type veth peer name data netns $g
ip -n HQ-ACC1 link set test99 master br99 up
ip -n $g link set lo up
ip -n $g link set data up
ip -n $g addr add 10.10.99.250/24 dev data
ip -n $g route add default via 10.10.99.1
sensor=$d/sensor/fast.log
corelog=/var/log/multisite/HQ-CORE1.log
a=$(wc -l <"$sensor"); b=$(wc -l <"$corelog"); c=$(drops HQ-CORE1 guest_drop)
log A1 in_ns $g nmap -n -Pn -sS -T4 --max-retries 1 -p 1-1024 10.10.20.10 10.10.20.20 10.10.30.1 10.10.50.10
r=$?
grep -E '^[0-9]+/tcp +open' "$out/A1.log" >"$out/open.txt"
[ "$(cat "$out/open.txt" | awk '{print $1}')" = 53/tcp ] || r=1
rm -f "$out/open.txt"
verdict A1 $r
sleep 3
{ echo "New Suricata alerts on HQ-MON1"; tail -n "+$((a+1))" "$sensor" | grep 'Guest network port scan'; } >"$out/A2.log"
grep -q 'port scan' <(tail -n +2 "$out/A2.log"); verdict A2 $?
{ echo "guest_drop on HQ-CORE1: $c before, $(drops HQ-CORE1 guest_drop) after"
 echo "New blocked lines from HQ-CORE1 on HQ-MON1: $(tail -n "+$((b+1))" "$corelog" | grep -c 'guest-drop')"
 tail -n "+$((b+1))" "$corelog" | grep -m 5 'guest-drop'; } >"$out/A3.log"
grep -q 'guest-drop ' "$out/A3.log"; verdict A3 $?
ip netns del $g
