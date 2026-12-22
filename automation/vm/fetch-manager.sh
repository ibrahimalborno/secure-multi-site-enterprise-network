#!/bin/bash
set -euo pipefail
cd "$HOME/lab"
mkdir manager-download
cd manager-download
base=https://packages.wazuh.com/4.x/apt
curl -fsSL https://packages.wazuh.com/key/GPG-KEY-WAZUH | gpg --dearmor > signing.gpg
test "$(gpg --show-keys --with-colons signing.gpg | awk -F: '/^fpr:/{print $10;exit}')" = 0DCFCA5547B19D2A6099506096B3EE5F29111145
for f in Release Release.gpg main/binary-amd64/Packages.gz; do
 curl -fsSL "$base/dists/stable/$f" -o "$(basename "$f")"
done
gpgv --keyring "$PWD/signing.gpg" Release.gpg Release
hash=$(awk 'length($1)==64 && $3=="main/binary-amd64/Packages.gz"{print $1}' Release)
echo "$hash  Packages.gz" | sha256sum -c -
gzip -dc Packages.gz | awk 'BEGIN{RS=""} /^Package: wazuh-manager\n/ && !found {print;found=1}' > package.txt
grep -E '^(Filename|SHA256|Version|Depends):' package.txt
path=$(awk '/^Filename:/{print $2}' package.txt)
curl -fsSL "$base/$path" -o manager.deb
awk '/^SHA256:/{print $2"  manager.deb"}' package.txt | sha256sum -c -
dpkg-deb -f manager.deb Package Version
