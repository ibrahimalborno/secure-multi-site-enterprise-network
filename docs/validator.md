# Design validator

`scripts/validate_design.py` reads the IP plan and all 21 device configs and checks that they agree. It needs Python 3 and nothing else.

Run it from the repo folder:

```
python scripts/validate_design.py
```

It exits with 1 if a check fails.

## What it checks

- Every device in the plan has a config with the same hostname, and no config is left over.
- VLAN IDs and names match in both directions.
- No two subnets overlap.
- Every VLAN has a gateway, and the device that owns it has that address.
- OSPF network statements cover the planned subnets and nothing else.
- Both ends of each VPN tunnel name each other, and their addresses match.
- Host addresses fit their VLAN and no address repeats.
- Each link uses ports that exist, and both ends carry the same VLANs.
- DHCP scopes fit their subnets and leave out fixed addresses. DNS records point at real devices.
- The two firewalls name each other and share the same virtual addresses.

It does not check the access rules. I test those in the lab.

## What it writes

- `docs/validation-report.md` has each result. Checks that need the running network come from the [verification plan](verification-plan.md) and stay pending until I record a result there.
- `site/data/network-data.json` has the design data for the app.
- `site/data/configs/` has a copy of each config for the app to show.

I never edit those by hand. I change the plan or a config and run the script again.
