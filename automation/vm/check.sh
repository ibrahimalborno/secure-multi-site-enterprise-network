#!/bin/bash
# Run every check from docs/verification-plan.md and save the output.
cd "$(dirname "$0")" || exit 1
. ./check-lib.sh
. ./hq-check.sh
. ./branch-check.sh
. ./log-check.sh
. ./attack-check.sh
. ./failure-check.sh
in_ns HQ-CORE1 nft list ruleset >"$out/HQ-CORE1-rules.txt"
in_ns HQ-FW1 nft list ruleset >"$out/HQ-FW1-rules.txt"
in_ns BR1-R1 nft list ruleset >"$out/BR1-R1-rules.txt"
in_ns BR2-R1 nft list ruleset >"$out/BR2-R1-rules.txt"
{ uptime -s; free -m; systemctl list-units --no-pager 'lab-*' multisite-lab; } >"$out/vm.txt" 2>&1
chmod -R a+rX /var/lib/multisite/results
echo "Saved in $out"
! grep -q FAIL "$out/summary.txt"
