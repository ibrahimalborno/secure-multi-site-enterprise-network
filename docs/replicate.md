# Replicate this build

It costs nothing. You need a computer with about 4 GB of memory to spare.

1. Install VirtualBox and create a VM with 4 GB of memory, 2 CPUs and a 30 GB dynamic disk.
2. Install Ubuntu Server 24.04 in the VM and create your own user account.
3. Copy the `automation/vm` folder from this repo into the VM.
4. Run `sudo bash install-lab.sh` in that folder. It installs the free packages and builds every device in stage order.
5. Wait for the checks to finish. If they all pass, the VM restarts once and runs them again.
6. Read the saved output in `/var/lib/multisite/results` and compare it with the verification plan.
7. If you change the design, run `python scripts/validate_design.py` before you build it again.

A config stays a draft until its device passes its checks in the lab.
