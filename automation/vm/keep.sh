#!/bin/bash
# Start keepalived on one firewall as its own service and keep its messages in the device log folder.
set -euo pipefail
n=$1
d=/run/$n
install -d "/var/log/multisite-devices/$n"
systemd-run --quiet --collect --unit="lab-vrrp-$n" --service-type=exec --property="NetworkNamespacePath=/run/netns/$n" \
 --property="StandardOutput=append:/var/log/multisite-devices/$n/keepalived.log" \
 --property="StandardError=append:/var/log/multisite-devices/$n/keepalived.log" \
 /usr/sbin/keepalived -P -n -l -G -p "$d/main.pid" -r "$d/vrrp.pid" -f "$d/keep.conf"
