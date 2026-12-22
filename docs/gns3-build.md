# VM lab build

I created a separate VirtualBox machine named `Multisite-Ubuntu-Lab`. I left the existing Ubuntu VM and GNS3 projects alone. I use [the IP plan](../architecture/ip-plan.json) for the network inside this guest.

## Installation

I selected Ubuntu Server 24.04.5 LTS for x86-64. I attached a separate installer settings disk that asks for interactive account creation and requests OpenSSH Server. I put no account password on that disk.

I configured NAT and forwarded TCP port 22222 on Windows loopback to guest port 22. After my first console login I will check `systemctl is-active ssh` and compare the guest host key fingerprint with the SSH prompt. I will use `ssh -p 22222 USER@127.0.0.1` with my guest username. I keep credentials outside this repository.

## Build order

I will run the network inside the guest. I will keep the VM management interface separate from the lab bridges. The IOS and pfSense drafts describe the intended network. I cannot load those files directly into Linux.

1. I will start HQ-R1, HQ-CORE1, HQ-FW1 and HQ-FW2. I will check core routing, the FRRouting adjacency and the keepalived virtual addresses. I will check firewall state replication separately from address ownership.
2. I will add HQ-ACC1, HQ-ACC2, HQ-DC1, HQ-FILE1, HQ-WEB1, HQ-MAIL1 and HQ-MON1. I will check VLAN membership, inter-VLAN policy, DHCP, DNS, the file service, the DMZ and mirrored traffic.
3. I will add BR1-R1, BR1-SW1 and BR1-PC1 through BR1-PC3. I will check the strongSwan tunnel, OSPF routes and the path from each PC to HQ.
4. I will add BR2-R1, BR2-SW1 and BR2-PC1 through BR2-PC3. I will repeat the branch checks and confirm that both tunnels and the HQ routes coexist.

I will save each command and its observed output under `evidence/` and link it from the [verification plan](verification-plan.md). I will keep failed attempts and give any later attempt a new filename. Earlier GNS3 preflight records do not describe the VM network.

## How to run it

The scripts are in [automation/vm](../automation/vm/). `install-lab.sh` does all of this in one go:

1. It installs the free packages and checks the rule files.
2. It removes the old build and installs the new one so it starts with the VM.
3. It starts the lab and runs `check.sh`, which saves the output of every check.
4. If every check passes, it restarts the VM and runs the checks once more. This shows whether anything still needs a manual step.

`lab.sh up` builds the lab and `lab.sh down` removes it.

## Run record, first version

This is the log of my first version. Some of its scripts are gone because `install-lab.sh` replaced them. The network stages start further down.

I attached the Ubuntu Server 24.04.5 ISO after its SHA-256 matched the [Ubuntu release checksums](https://releases.ubuntu.com/24.04/SHA256SUMS). I set the initial allocation to 4 virtual CPUs, 3 GiB of RAM and a 64 GiB dynamically allocated disk. I left the guest powered off while waiting for enough host memory.

After I shut down the older Ubuntu VM, Windows reported 7,094 MiB available. I increased the new guest to 4 GiB and kept 4 virtual CPUs, leaving roughly 3 GiB of available memory for Windows at startup. I started the VM from the installer ISO. I have not checked the installed system yet.

The first installer boot stalled at “Loading essential drivers” before disk installation. I retried with 2 virtual CPUs, VBoxSVGA and the one-time kernel option `nomodeset`. The installer reached Profile configuration. I stopped there for manual account creation and first login. The current allocation is 4 GiB of RAM, 2 virtual CPUs and 64 GiB of dynamic disk.

I confirmed that Ubuntu booted from /dev/sda2 and that OpenSSH accepted a temporary restricted key through the loopback port forward. I corrected an expired key timestamp after the first attempt failed. The guest reported 3.4 GiB available before the lab build. I recorded both attempts in evidence/guest-ssh-01.txt and evidence/guest-ssh-02.txt. The routing and HA packages were available from Ubuntu but were not installed at this point.

## HQ core session

On 22 December 2026 I installed FRRouting, keepalived, conntrackd, nftables, tcpdump and conntrack inside Ubuntu. I transferred [the scripts](../automation/vm/) over SSH and ran them with sudo in the guest console. I disabled the guest-wide FRRouting, keepalived and conntrackd services before starting isolated instances. I used Linux bridges and network namespaces. These namespaces disappear at reboot. I have not configured automatic restoration.

I ran core-packages.sh, hq-core.sh, check-core.sh, core-followup.sh and sync-kernel.sh in order. I recorded the [observations](verification-plan.md) and kept [the output](../evidence/hq-01/). FRRouting warned that the optional per-instance vtysh.conf files were absent. Both CLI queries returned output. The initial route check failed and the second reading showed all six routes.

I used the draft server ports for provisional inside-to-DMZ allowances. The firewall document does not specify a complete source matrix. I have not verified these policies or applied the Guest ACL to an access path. The edge next hop remains open. The earlier IOS and pfSense files are still drafts.

I stopped before Stage 2. The [Wazuh manager requirements](https://documentation.wazuh.com/current/installation-guide/wazuh-manager/index.html) list 8 GB and four cores minimum for the manager alone. My VM has 4 GiB and two virtual CPUs. I did not replace the manager with an agent.

## Recovery before resizing

I enabled multisite-core.service using install-restore.sh. I checked the service definition and matched the installed script hash to the script used for Stage 1. I took the VirtualBox snapshot HQ-core-before-resize. The service is meant to recreate the four namespaces on a fresh boot. It does not preserve TCP sessions. I have not yet verified recovery after reboot.

## Local resize and restart

I closed Opera through its Quit command and checked that no Opera process remained. Windows reported 9,973 MiB available before I shut the lab down and 14,110 MiB after shutdown. I set VirtualBox to 10 GiB and six vCPUs to leave Windows about 3.8 GiB of headroom. I detached the two optical disks and kept the ISO files.

The first boot stalled at the driver screen. I reset this VM and used the one-time GRUB option `nomodeset`. Ubuntu reported six CPUs and 9,944 MiB usable. The startup service exited successfully and all four namespaces returned. I recorded [the SSH output](../evidence/recovery-01.txt). The last line shows that the SSH session does not have cached sudo authorization.

## Stage 2 access

I added HQ-ACC1 and HQ-ACC2 as VLAN-aware access paths using separate Linux bridges and tagged trunk subinterfaces. I attached five host namespaces and mirrored both directions of the HQ-ACC1 trunk to HQ-MON1. I installed dnsmasq-base, python3-aiosmtpd, udhcpc and Suricata. I disabled the guest-wide Suricata service to keep the sensor on the lab mirror. I saved the [access results](../evidence/hq-access-01/). The current boot service restores Stage 1 only.

## VM crash and resize

I took a snapshot named before-finish-hq while the VM was running. Ubuntu crashed with a kernel panic when it resumed, so the running HQ services were lost. I set the VM back to 4 GiB and 2 virtual CPUs before starting it again.

The next boot stalled at “Loading essential drivers” even with `nomodeset`. It started when I also turned off the raid6_pq, raid456 and btrfs drivers. That is one successful boot, so I am not certain they were the cause. `install-lab.sh` makes the setting permanent. The HQ core service was active after the restart.

## HQ finished

The first two install attempts stopped before they changed the running lab. I had named a rule table `policy`, which is a reserved word in nftables. Then the file share test failed because its folders did not exist yet. I fixed both and ran `install-lab.sh` again.

All 21 checks passed, and the VM restarted by itself with the new boot setting. HQ came back with no manual steps and all 21 checks passed again. I saved the output [before](../evidence/hq-02/) and [after](../evidence/hq-03/) the restart. The open mail session kept working when the standby firewall took over.

I found a mistake after that run. The check script started keepalived on HQ-FW1 again inside its own job, and systemd stopped it when the job ended. HQ-FW2 then held the virtual addresses alone. The checks passed while they ran, but the pair had no spare afterwards. I changed the scripts so keepalived runs as its own service.

## Branches, tunnels and logging

I added both branches, the two IPsec tunnels and rsyslog in one install. The first try failed every check because the lab service was already marked as running, so systemd did not build anything. I changed the installer to restart the service. The second try passed all 38 checks, then passed them again after the VM restarted. HQ-FW1 stayed active after the checks this time.

The shutdown took about five minutes. I first blamed my stop script, but the VirtualBox log shows the whole VM was frozen for 285 of those seconds, from 19:39:50 to 19:44:35 UTC. The stop step was then cut off as timed out, and the old logs were not cleared. I made the stop script safer anyway. I have not run that change in the VM yet.

## Failure and attack tests

I cut the Branch 1 WAN link and scanned HQ from Guest. After the restart, HQ-R1 dropped Branch 1 37 seconds after the cut. The first reply came 12 seconds after I restored the link, with no manual steps. Branch 2 kept working. The scan found only DNS on HQ-DC1, Suricata raised an alert, and the core switch blocked the rest.

## VM freezes

The VM froze nine times between 19:29 and 20:56 UTC, for one to six minutes each. The four longest came while the lab was being stopped or removed. I made the shutdown skip most of that work, but the next one froze too. A tap of the Shift key then woke the VM at once, so I think it misses its own wake-up timer. I have not proven that. None of the passing runs overlap a freeze.
