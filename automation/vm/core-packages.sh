set -ex
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y frr keepalived conntrackd nftables tcpdump
systemctl disable --now frr keepalived conntrackd
ip netns list
