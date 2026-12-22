#!/bin/bash
# IPsec for the three routers. Each router runs its own private copy of strongSwan.
# Usage: ike.sh up | sas ROUTER
set -euo pipefail
keys=/var/lib/multisite/keys
sc=/etc/strongswan.d/multisite
sw=/etc/swanctl/multisite
ctl(){ # The file has to be read inside the router's own mount and network namespace.
 local pid
 pid=$(systemctl show -p MainPID --value "lab-ike-$1")
 shift
 nsenter -t "$pid" -m -n swanctl "$@" 2>&1 | cat
}
conn(){ # NAME LOCAL REMOTE IF_ID START_ACTION DPD_ACTION
 cat <<EOF
connections {
 $1 {
  version = 2
  local_addrs = $2
  remote_addrs = $3
  proposals = aes256-sha256-modp2048
  dpd_delay = 10s
  keyingtries = 0
  if_id_in = $4
  if_id_out = $4
  local {
   auth = psk
   id = $2
  }
  remote {
   auth = psk
   id = $3
  }
  children {
   $1 {
    local_ts = 0.0.0.0/0
    remote_ts = 0.0.0.0/0
    esp_proposals = aes256-sha256-modp2048
    start_action = $5
    dpd_action = $6
   }
  }
 }
}
secrets {
 ike-$1 {
  id-1 = $2
  id-2 = $3
  secret = "$(cat "$keys/$4")"
 }
}
EOF
}
start(){
 local n=$1
 cat >"$sc/$n.conf" <<EOF
charon-systemd {
 load_modular = yes
 install_routes = no
 # Notice a dead peer in about 25 seconds plus the 10 second check interval.
 retransmit_timeout = 2.0
 retransmit_tries = 3
 plugins {
  include /etc/strongswan.d/charon/*.conf
 }
 filelog {
  lab {
   path = /var/log/multisite-devices/$n/ike.log
   time_format = %b %e %T
   default = 1
   flush_line = yes
  }
 }
}
EOF
 install -d "/var/log/multisite-devices/$n"
 systemd-run --quiet --collect --unit="lab-ike-$n" --service-type=exec \
  --property="NetworkNamespacePath=/run/netns/$n" --property=TemporaryFileSystem=/run \
  --setenv="STRONGSWAN_CONF=$sc/$n.conf" /usr/sbin/charon-systemd
 local i reply
 for i in $(seq 20); do
  reply=$(ctl "$n" --load-all --noprompt --file "$sw/$n.conf" || true)
  if [[ $reply == *'successfully loaded'* ]]; then return 0; fi
  sleep 0.5
 done
 echo "strongSwan did not start on $n: $reply"
 return 1
}
case ${1:-} in
 up)
  install -d "$sc"
  install -d -m 700 "$keys" "$sw"
  for b in 1 2; do
   [ -s "$keys/$b" ] || (umask 077; openssl rand -hex 32 >"$keys/$b")
  done
  umask 077
  { conn br1 198.51.100.1 198.51.100.2 1 none clear; conn br2 198.51.100.5 198.51.100.6 2 none clear; } >"$sw/HQ-R1.conf"
  conn hq 198.51.100.2 198.51.100.1 1 start restart >"$sw/BR1-R1.conf"
  conn hq 198.51.100.6 198.51.100.5 2 start restart >"$sw/BR2-R1.conf"
  umask 022
  for n in HQ-R1 BR1-R1 BR2-R1; do start $n; done
  ;;
 sas) ctl "$2" --list-sas ;;
 *) echo 'Usage: ike.sh up | sas ROUTER'; exit 2 ;;
esac
