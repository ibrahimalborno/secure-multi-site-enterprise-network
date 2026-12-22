#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
out=$(mktemp -d /var/tmp/hq-access.XXXXXXXX)
echo "$out"
trap 'chown -R "$SUDO_USER" "$out"' EXIT
record(){
 local name=$1
 shift
 (set -x; date -u; "$@") >"$out/$name.log" 2>&1
}
systemctl is-active --quiet multisite-core
record access bash hq-access.sh
record inventory ip netns list
for n in HQ-ACC1 HQ-ACC2; do
 record "$n-links" ip -n "$n" -d link
done
for n in HQ-DC1 HQ-FILE1 HQ-MON1 HQ-WEB1 HQ-MAIL1; do
 gw=$(ip -n "$n" route show default | awk '{print $3}')
 record "$n-gateway" ip netns exec "$n" ping -c 3 "$gw" || echo "$n gateway check failed"
done
record mirror ip netns exec HQ-ACC1 tc -s filter show dev trunk egress
record capture ip netns exec HQ-MON1 timeout 12 tcpdump -nn -e -i mirror -c 2 "icmp or (vlan and icmp)" &
cap=$!
sleep 1
record core-to-dns ip netns exec HQ-CORE1 ping -I 10.10.10.1 -c 3 10.10.20.10 || echo 'core source ping failed'
wait "$cap" || echo 'mirror capture failed'
export DEBIAN_FRONTEND=noninteractive
record packages apt-get install -y --no-install-recommends dnsmasq-base python3-aiosmtpd udhcpc suricata
systemctl disable --now suricata.service
echo "Access step complete"

