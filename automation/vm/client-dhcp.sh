#!/bin/sh
# udhcpc calls this with the lease details.
if [ "$1" = bound ]; then
 ip addr add "$ip/$mask" dev "$interface"
 ip route add default via "${router%% *}"
 echo "address $ip/$mask gateway $router dns $dns"
fi
