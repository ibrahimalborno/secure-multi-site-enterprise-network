Draft written Nov 28, 2026. Not loaded, not verified.

# Templates

This folder is empty on purpose for now.

The push playbook sends the `.cfg` files from `configs/` as
they are. I wrote those files by hand and want to load the
exact text I reviewed. Templates would add a step between
what I read and what the router gets.

If the three router configs start to drift later, I will
move the shared parts, like the IKEv2 proposal, into a Jinja
template here and note the change in this file.
