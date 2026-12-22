#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
bash -n hq-core.sh
install -m 0750 -o root -g root hq-core.sh /usr/local/sbin/multisite-core
cat >/etc/systemd/system/multisite-core.service <<'UNIT'
[Unit]
Description=Restore isolated HQ core lab namespaces
After=network.target
ConditionPathExists=!/run/netns/HQ-R1

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStartPre=/usr/bin/install -d -o frr -g frr /run/frr
ExecStart=/bin/bash /usr/local/sbin/multisite-core
TimeoutStartSec=120

[Install]
WantedBy=multi-user.target
UNIT
systemd-analyze verify /etc/systemd/system/multisite-core.service
systemctl daemon-reload
systemctl enable multisite-core
systemctl is-enabled multisite-core
sha256sum /usr/local/sbin/multisite-core
