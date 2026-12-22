#!/bin/bash
# Start the HQ services, each inside its own device namespace.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
d=/run/multisite-services
s=/var/lib/multisite
install -d -m 755 "$d" "$d/ncalrpc" "$d/sensor" "$s" "$s/web" "$s/share"
install -d -m 755 "$s/smb"; install -d -m 700 "$s/smb/private"
install -m 644 "$here"/hq-*.conf "$d/"
if [ ! -s "$s/web.key" ]; then
 (umask 077; openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj /CN=web.lab.local \
  -addext subjectAltName=DNS:web.lab.local -out "$s/web.crt" -keyout "$s/web.key" 2>/dev/null)
 chmod 644 "$s/web.crt"
fi
echo '<!doctype html><title>web.lab.local</title><h1>HQ-WEB1</h1>' > "$s/web/index.html"
echo 'Shared file on HQ-FILE1.' > "$s/share/readme.txt"
echo 'alert icmp any any -> 10.10.20.10 any (msg:"HQ mirror echo"; itype:8; sid:1000001; rev:1;)' > "$d/mirror.rules"
echo 'alert tcp 10.10.99.0/24 any -> 10.10.0.0/16 any (msg:"Guest network port scan"; flags:S; threshold:type both, track by_src, count 20, seconds 10; sid:1000002; rev:1;)' >> "$d/mirror.rules"
start(){
 local n=$1 unit=$2
 shift 2
 systemd-run --quiet --collect --unit="lab-$unit" --property="NetworkNamespacePath=/run/netns/$n" \
  --property="WorkingDirectory=$d" --property=Restart=on-failure --service-type=exec "$@"
}
start HQ-DC1 dns /usr/sbin/dnsmasq -k --conf-file="$d/hq-dc1.conf"
start HQ-CORE1 relay /usr/sbin/dnsmasq -k --conf-file="$d/hq-relay.conf"
start HQ-WEB1 web /usr/bin/python3 "$here/web.py" 10.10.50.10 "$s/web" "$s/web.crt" "$s/web.key"
start HQ-MAIL1 mail /usr/bin/python3 -m aiosmtpd -n -l 10.10.50.20:25 -c aiosmtpd.handlers.Sink
start HQ-FILE1 file /usr/sbin/smbd --foreground --no-process-group --configfile="$d/hq-smb.conf"
start HQ-MON1 sensor /usr/bin/suricata -c /etc/suricata/suricata.yaml --pcap=mirror --runmode=single -S "$d/mirror.rules" -l "$d/sensor"
