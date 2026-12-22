#!/bin/bash
# Central logging. rsyslog on HQ-MON1 receives the logs from the routing and firewall devices.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
logs=/var/log/multisite-devices
u=/usr/lib/x86_64-linux-gnu/ulogd
install -d /etc/rsyslog.d/multisite /var/log/multisite
install -m 644 "$here/hq-mon1-rsyslog.conf" /etc/rsyslog.d/multisite/
systemd-run --quiet --collect --unit=lab-syslog --service-type=exec --property=NetworkNamespacePath=/run/netns/HQ-MON1 \
 /usr/sbin/rsyslogd -n -i NONE -f /etc/rsyslog.d/multisite/hq-mon1-rsyslog.conf
sleep 1
for n in HQ-R1 HQ-CORE1 HQ-FW1 HQ-FW2 BR1-R1 BR2-R1; do
 install -d "$logs/$n"
 cat >"/run/multisite-services/$n-ulogd.conf" <<EOF
[global]
logfile="/run/multisite-services/$n-ulogd.txt"
plugin="$u/ulogd_inppkt_NFLOG.so"
plugin="$u/ulogd_raw2packet_BASE.so"
plugin="$u/ulogd_filter_IFINDEX.so"
plugin="$u/ulogd_filter_IP2STR.so"
plugin="$u/ulogd_filter_PRINTPKT.so"
plugin="$u/ulogd_output_LOGEMU.so"
stack=log1:NFLOG,base1:BASE,ifi1:IFINDEX,ip2str1:IP2STR,print1:PRINTPKT,emu1:LOGEMU
[log1]
group=1
[emu1]
file="$logs/$n/blocked.log"
sync=1
EOF
 systemd-run --quiet --collect --unit="lab-drops-$n" --service-type=exec --property="NetworkNamespacePath=/run/netns/$n" \
  /usr/sbin/ulogd -c "/run/multisite-services/$n-ulogd.conf"
 systemd-run --quiet --collect --unit="lab-forward-$n" --service-type=exec --property="NetworkNamespacePath=/run/netns/$n" \
  /usr/bin/python3 "$here/forward.py" "$n" "$logs/$n"
done
systemd-run --quiet --collect --unit=lab-forward-HQ-MON1 --service-type=exec --property=NetworkNamespacePath=/run/netns/HQ-MON1 \
 /usr/bin/python3 "$here/forward.py" HQ-MON1 /run/multisite-services/sensor
