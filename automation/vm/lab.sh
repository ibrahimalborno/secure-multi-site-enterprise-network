#!/bin/bash
# Build or remove the whole lab. Usage: lab.sh up | down
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
down(){
 local unit n
 for unit in dns relay web mail file sensor; do
  systemctl stop "lab-$unit" 2>/dev/null || true
 done
 for n in $(ip netns list | awk '{print $1}' | grep -E '^(HQ|BR1|BR2)-|^client' || true); do
  ip netns pids "$n" | xargs -r kill 2>/dev/null || true
 done
 sleep 2
 for n in $(ip netns list | awk '{print $1}' | grep -E '^(HQ|BR1|BR2)-|^client' || true); do
  ip netns pids "$n" | xargs -r kill -9 2>/dev/null || true
  ip netns del "$n"
 done
 rm -rf /run/HQ-FW1 /run/HQ-FW2 /run/multisite-services /run/frr/HQ-R1 /run/frr/HQ-CORE1
}
case ${1:-} in
 up)
  install -d -o frr -g frr /run/frr
  bash "$here/hq-core.sh"
  bash "$here/hq-access.sh"
  bash "$here/hq-services.sh"
  ;;
 down) down ;;
 *) echo "Usage: lab.sh up | down"; exit 2 ;;
esac
