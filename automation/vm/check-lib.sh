#!/bin/bash
# Shared helpers for the check scripts. check.sh loads this first.
set -uo pipefail
here=$PWD
out=/var/lib/multisite/results/$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$out"
s=/var/lib/multisite
d=/run/multisite-services
in_ns(){ ip netns exec "$@"; }
# log NAME COMMAND... saves the command, the time and the output.
log(){ local f="$out/$1.log"; shift; { echo "\$ $*"; date -u; "$@"; local rc=$?; echo "exit=$rc"; return $rc; } >>"$f" 2>&1; }
verdict(){ if [ "$2" = 0 ]; then echo "$1 pass"; else echo "$1 FAIL"; fi | tee -a "$out/summary.txt"; }
drops(){ in_ns "$1" nft -j list counter inet lab "$2" | python3 -c 'import json,sys;print(next(x["counter"]["packets"] for x in json.load(sys.stdin)["nftables"] if "counter" in x))'; }
blocked(){ # ID CLIENT HOST PORT FIREWALL COUNTER
 local a b
 a=$(drops "$5" "$6")
 log "$1" in_ns "$2" python3 "$here/probe.py" "$3" "$4" || return 1
 b=$(drops "$5" "$6")
 echo "$6 on $5: $a before, $b after" >>"$out/$1.log"
 [ "$b" -gt "$a" ]
}
vips(){ ip -n "$1" -br addr | grep -oE '10\.10\.(40|50)\.1/' | wc -l; }
wait_vips(){ local i; for i in $(seq 20); do [ "$(vips "$1")" = 2 ] && [ "$(vips "$2")" = 0 ] && return 0; sleep 1; done; return 1; }

