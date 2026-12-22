#!/bin/bash
# Install the lab so it starts with the VM, build it, check it and restart once.
set -euo pipefail
cd "$(dirname "$0")"
lib=/usr/local/lib/multisite
echo '1. Installing packages'
export DEBIAN_FRONTEND=noninteractive
systemctl mask smbd nmbd winbind samba-ad-dc >/dev/null 2>&1 || true
apt-get install -y -q --no-install-recommends frr keepalived conntrackd conntrack nftables tcpdump \
 dnsmasq-base python3-aiosmtpd udhcpc suricata samba smbclient bind9-dnsutils \
 charon-systemd strongswan-swanctl ulogd2 rsyslog nmap >/var/tmp/multisite-packages.log 2>&1
for u in frr keepalived conntrackd suricata strongswan ulogd2; do systemctl disable --now "$u" >/dev/null 2>&1 || true; done
for f in *.sh; do bash -n "$f"; done
nft -c -f hq-core1.nft
nft -c -f hq-fw.nft
nft -c -f hq-r1.nft
sed -e 's/@SITE@/20/g; s/@OTHER@/30/g; s/@WAN@/wan1/g; s/@PEER@/198.51.100.1/g; s/@TUNNEL@/tunnel1/g' branch.nft | nft -c -f -
install -d /var/lib/multisite/smb/private /var/lib/multisite/share /run/multisite-services/ncalrpc
testparm -s hq-smb.conf >/dev/null 2>&1
echo '2. Removing the old build'
systemctl disable multisite-core >/dev/null 2>&1 || true
bash lab.sh down
systemctl stop multisite-core 2>/dev/null || true
rm -f /etc/systemd/system/multisite-core.service /usr/local/sbin/multisite-core
echo '3. Installing the new build'
rm -rf "$lib"
install -d "$lib" /var/lib/multisite/results
install -m 755 ./*.sh ./*.py "$lib/"
install -m 644 ./*.nft ./*.conf "$lib/"
cat >/etc/systemd/system/multisite-lab.service <<UNIT
[Unit]
Description=Multi-site network lab
After=network.target
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash $lib/lab.sh up
ExecStop=/bin/bash $lib/lab.sh down
TimeoutStartSec=180
[Install]
WantedBy=multi-user.target
UNIT
cat >/etc/systemd/system/multisite-check.service <<UNIT
[Unit]
Description=Check the lab once after a restart
After=multisite-lab.service
Requires=multisite-lab.service
ConditionPathExists=/var/lib/multisite/check-on-boot
[Service]
Type=oneshot
ExecStartPre=/bin/rm -f /var/lib/multisite/check-on-boot
ExecStart=/bin/bash $lib/check.sh
[Install]
WantedBy=multi-user.target
UNIT
# Loading the RAID drivers can hang this VM at boot. The lab does not use them.
opts='nomodeset module_blacklist=raid6_pq,raid456,btrfs'
if ! grep -q "$opts" /etc/default/grub; then
 sed -i "s/^GRUB_CMDLINE_LINUX_DEFAULT=.*/GRUB_CMDLINE_LINUX_DEFAULT=\"$opts\"/" /etc/default/grub
 grep -q "$opts" /etc/default/grub
 update-grub >/dev/null 2>&1
fi
systemctl daemon-reload
systemctl enable multisite-lab multisite-check >/dev/null 2>&1
echo '4. Starting the lab'
systemctl restart multisite-lab
sleep 8
echo '5. Checking'
if bash "$lib/check.sh"; then
 echo '6. Every check passed. Restarting the VM to test automatic startup.'
 touch /var/lib/multisite/check-on-boot
 systemctl reboot
else
 echo 'Some checks failed. The VM stays on so I can look at the saved output.'
fi
