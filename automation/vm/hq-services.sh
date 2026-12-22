#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
out=$(mktemp -d /var/tmp/hq-services.XXXXXXXX)
echo "$out"
trap 'chown -R "$SUDO_USER" "$out"' EXIT
d=/run/multisite-services
mkdir -m 755 "$d"
install -m 644 hq-dc1.conf hq-relay.conf "$d/"
cd "$d"
record(){
 local name=$1
 shift
 (set -x; date -u; "$@") >"$out/$name.log" 2>&1
}
start(){
 local n=$1 unit=$2
 shift 2
 systemd-run --unit="lab-$unit" --property="NetworkNamespacePath=/run/netns/$n" --property="WorkingDirectory=$d" --service-type=exec "$@"
}
start HQ-DC1 dns /usr/sbin/dnsmasq -k --conf-file="$d/hq-dc1.conf"
start HQ-CORE1 relay /usr/sbin/dnsmasq -k --conf-file="$d/hq-relay.conf"
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=web.lab.local -addext subjectAltName=DNS:web.lab.local -out web.crt -keyout web.key
chmod 600 web.key
start HQ-WEB1 web /usr/bin/openssl s_server -accept 10.10.50.10:443 -cert web.crt -key web.key -www -quiet
start HQ-MAIL1 mail /usr/bin/python3 -m aiosmtpd -n -l 10.10.50.20:25 -c aiosmtpd.handlers.Sink
echo 'alert icmp any any -> 10.10.20.10 any (msg:"HQ mirror echo"; itype:8; sid:1000001; rev:1;)' > mirror.rules
mkdir sensor
start HQ-MON1 sensor /usr/bin/suricata -c /etc/suricata/suricata.yaml --pcap=mirror --runmode=single -S "$d/mirror.rules" -l "$d/sensor"
sleep 6
for unit in dns relay web mail sensor; do
 record "$unit-status" systemctl status --no-pager "lab-$unit" || echo "$unit failed"
done
for host in web mail; do
 record "$host-dns" ip netns exec HQ-FILE1 dig +time=3 +tries=1 @10.10.20.10 "$host.lab.local" A || echo "DNS check failed"
done
record https ip netns exec HQ-FILE1 curl --noproxy '*' --connect-timeout 4 --max-time 8 --cacert web.crt --resolve web.lab.local:443:10.10.50.10 -sS -o /dev/null -w '%{http_code}\n' https://web.lab.local/ || echo "HTTPS failed"
record smtp ip netns exec HQ-FILE1 python3 -c 'import smtplib
with smtplib.SMTP("10.10.50.20",25,timeout=4) as s: print(s.ehlo())' || echo "SMTP failed"
record sensor-ping ip netns exec HQ-CORE1 ping -c 3 10.10.20.10 || echo "ping failed"
sleep 2
record alerts cat sensor/fast.log || echo 'No alert log'
for v in 10 20 30 99; do
 ns=probe$v
 ip netns add "$ns"
 ip link add "test$v" netns HQ-ACC1 type veth peer name data netns "$ns"
 ip -n HQ-ACC1 link set "test$v" master "br$v"
 ip -n HQ-ACC1 link set "test$v" up
 ip -n "$ns" link set lo up
 ip -n "$ns" link set data up
 record "lease$v" ip netns exec "$ns" timeout 15 udhcpc -i data -n -q -t 3 -T 3 -s /bin/true || echo "Check lease $v"
 ip netns del "$ns"
done
record leases cat /var/lib/misc/hq-dc1.leases || echo 'No lease file'
echo 'Service checks finished'
