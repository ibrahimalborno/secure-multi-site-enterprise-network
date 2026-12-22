#!/bin/bash
# Build or remove the whole lab. Usage: lab.sh up | down
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
down(){
 local unit n
 # Do not wait here. During a VM shutdown systemd would wait for this script at the same time.
 systemctl stop --no-block 'lab-*' 2>/dev/null || true
 for n in $(seq 20); do
  systemctl list-units --no-legend --state=active 'lab-*' | grep . >/dev/null || break
  sleep 0.5
 done
 for n in $(ip netns list | awk '{print $1}' | grep -E '^(HQ|BR1|BR2)-|^client' || true); do
  ip netns pids "$n" | xargs -r kill 2>/dev/null || true
 done
 sleep 2
 for n in $(ip netns list | awk '{print $1}' | grep -E '^(HQ|BR1|BR2)-|^client' || true); do
  ip netns pids "$n" | xargs -r kill -9 2>/dev/null || true
  ip netns del "$n"
 done
 rm -rf /run/HQ-FW1 /run/HQ-FW2 /run/multisite-services /run/frr/HQ-R1 /run/frr/HQ-CORE1 /run/frr/BR1-R1 /run/frr/BR2-R1 /var/log/multisite /var/log/multisite-devices
}
case ${1:-} in
 up)
  rm -rf /var/log/multisite /var/log/multisite-devices
  install -d -o frr -g frr /run/frr
  bash "$here/hq-core.sh"
  bash "$here/hq-access.sh"
  bash "$here/hq-services.sh"
  bash "$here/branch.sh" 1
  bash "$here/branch.sh" 2
  bash "$here/ike.sh" up
  bash "$here/logging.sh"
  ;;
 down)
  # At shutdown the namespaces disappear with the kernel. Removing them one by one has frozen this VM for minutes.
  [ "$(systemctl is-system-running 2>/dev/null)" = stopping ] || down
  ;;
 *) echo "Usage: lab.sh up | down"; exit 2 ;;
esac
