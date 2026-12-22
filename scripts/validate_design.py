"""Check the device configs and the IP plan against each other.

Reads architecture/ip-plan.json, configs/*.cfg and docs/verification-plan.md.
Writes docs/validation-report.md, site/data/network-data.json and
site/data/configs/. Uses the standard library only.
"""
import ipaddress as ip
import json
import re
import shutil
import sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "architecture" / "ip-plan.json"
CHECKLIST = ROOT / "docs" / "verification-plan.md"
REPORT = ROOT / "docs" / "validation-report.md"
DATA = ROOT / "site" / "data"
BLANK = "[FILL FROM RUN]"


def parse_config(path):
    """Pull the facts I check out of one config file."""
    text = path.read_text(encoding="utf-8")
    cfg = dict(text=text, hostname=None, vlans={}, interfaces={}, ospf=[], router_id=None,
               peers={}, host={}, scopes={}, records={}, vips={}, sync_peer=None, unknown=[])
    mode = name = None
    known = ("no ", "ip domain", "crypto ", "line ", "end", "ip route", "ip routing",
             "ip access-list", "monitor session", "service ", "domain ", "capture ", "default ")
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("!"):
            continue
        word = line.split()
        if raw[0] != " ":
            mode = None
            if word[0] == "hostname":
                cfg["hostname"] = word[1]
            elif word[0] == "vlan":
                mode, name = "vlan", int(word[1])
                cfg["vlans"][name] = None
            elif word[0] == "interface":
                mode, name = "interface", word[1]
                cfg["interfaces"][name] = {}
            elif line.startswith("router ospf"):
                mode = "ospf"
            elif line.startswith("crypto ikev2 keyring"):
                mode = "keyring"
            # The host and firewall files use flat lines.
            elif word[0] == "vlan-id":
                cfg["host"]["vlan"] = int(word[1])
            elif word[0] == "address":
                cfg["host"]["address"] = word[1]
            elif word[0] == "gateway":
                cfg["host"]["gateway"] = word[1]
            elif word[0] == "ip" and re.match(r"\d", word[1]):
                cfg["host"].update(address=word[1], gateway=word[2])
            elif word[:2] == ["ip", "dns"]:
                cfg["host"]["dns"] = word[2]
            elif word[0] == "scope":
                cfg["scopes"][int(word[1])] = (word[2], word[3])
            elif word[0] == "record":
                cfg["records"][word[1]] = word[2]
            elif word[0] == "vip":
                cfg["vips"][int(word[1])] = word[2]
            elif word[0] == "peer":
                cfg["sync_peer"] = word[1]
            elif word[0] in ("inside", "dmz", "sync"):
                cfg["interfaces"][word[0]] = dict(address=word[1])
            elif not line.startswith(known):
                cfg["unknown"].append(line)
        elif mode == "vlan" and word[0] == "name":
            cfg["vlans"][name] = word[1]
        elif mode == "interface":
            port = cfg["interfaces"][name]
            if line.startswith("ip address"):
                port["address"] = str(ip.ip_interface(word[2] + "/" + word[3]))
            elif word[0] == "encapsulation":
                port["vlan"] = int(word[2])
            elif word[0] == "description":
                port["description"] = line[12:]
            elif line.startswith("switchport access vlan"):
                port["access"] = int(word[3])
            elif line.startswith("switchport trunk allowed vlan"):
                port["trunk"] = sorted(int(v) for v in word[4].split(","))
            elif line.startswith("tunnel source"):
                port["source"] = word[2]
            elif line.startswith("tunnel destination"):
                port["destination"] = word[2]
        elif mode == "ospf":
            if word[0] == "router-id":
                cfg["router_id"] = word[1]
            elif word[0] == "network":
                cfg["ospf"].append(str(ip.ip_network(word[1] + "/" + word[2])))
        elif mode == "keyring":
            if word[0] == "peer":
                name = word[1]
            elif word[0] == "address":
                cfg["peers"][name] = dict(address=word[1])
            elif word[0] == "pre-shared-key":
                cfg["peers"][name]["key"] = word[1]
    # Router subinterfaces carry the VLAN name in their description.
    for port in cfg["interfaces"].values():
        found = re.match(r"VLAN (\d+) (\w+),", port.get("description", ""))
        if found and port.get("vlan") == int(found[1]):
            cfg["vlans"][int(found[1])] = found[2]
    return cfg


def address_of(cfg, port):
    value = cfg["interfaces"].get(port, {}).get("address")
    return str(ip.ip_interface(value).ip) if value else None


class Report:
    def __init__(self):
        self.rows = []

    def add(self, title, problems, good):
        result = "Fail" if problems else "Pass"
        self.rows.append(dict(check=title, result=result, detail="; ".join(problems) or good))


def check_design(plan, configs, report):
    devices = {d["name"]: d for d in plan["devices"]}
    vlans = {(v["site"], v["id"]): v for v in plan["vlans"]}

    bad = [f"{d['name']}: hostname is {configs[d['name']]['hostname']}" for d in plan["devices"]
           if configs[d["name"]]["hostname"] != d["name"]]
    listed = {Path(d["config"]).name for d in plan["devices"]}
    bad += [f"{p.name} is not in the IP plan" for p in sorted((ROOT / "configs").glob("*.cfg"))
            if p.name not in listed]
    report.add("Every device has a config with the same name", bad,
               f"{len(devices)} devices, {len(listed)} config files")

    bad = [f"{n}: cannot read '{line}'" for n, c in configs.items() for line in c["unknown"]]
    report.add("The script can read every config line it needs", bad, "No unknown top-level lines")

    bad, used = [], set()
    for name, cfg in configs.items():
        site = devices[name]["site"]
        ids = dict(cfg["vlans"])
        if "vlan" in cfg["host"]:
            ids.setdefault(cfg["host"]["vlan"], None)
        for number, label in ids.items():
            entry = vlans.get((site, number))
            if not entry:
                bad.append(f"{name} has VLAN {number}, which is not in the plan for {site}")
                continue
            used.add((site, number))
            if label and label != entry["name"]:
                bad.append(f"{name} calls VLAN {number} {label}, the plan says {entry['name']}")
    bad += [f"{s} VLAN {n} is in the plan but in no config" for s, n in vlans if (s, n) not in used]
    report.add("VLAN IDs and names match in both directions", bad, f"{len(vlans)} site VLANs match")

    nets = [(f"{v['site']} VLAN {v['id']}", v["subnet"]) for v in plan["vlans"]]
    nets += [(n["name"], n["subnet"]) for n in plan["networks"]]
    bad = [f"{a} {x} overlaps {b} {y}" for (a, x), (b, y) in combinations(nets, 2)
           if ip.ip_network(x).overlaps(ip.ip_network(y))]
    report.add("No two subnets overlap", bad, f"{len(nets)} subnets compared")

    bad = []
    for (site, number), vlan in vlans.items():
        label = f"{site} VLAN {number}"
        gateway = vlan.get("gateway")
        if not gateway or ip.ip_address(gateway) not in ip.ip_network(vlan["subnet"]):
            bad.append(f"{label} has no gateway inside {vlan['subnet']}")
            continue
        for owner in vlan["owner"].split(" + "):
            cfg = configs[owner]
            found = {address_of(cfg, f"Vlan{number}"), cfg["vips"].get(number)}
            found |= {address_of(cfg, p) for p, v in cfg["interfaces"].items() if v.get("vlan") == number}
            if gateway not in found:
                bad.append(f"{owner} does not hold {gateway} for {label}")
    report.add("Every VLAN has a gateway and its owner holds that address", bad,
               f"{len(vlans)} gateways found in the configs")

    bad, planned = [], {}
    for item in plan["vlans"] + plan["networks"]:
        for router in item["ospf"]:
            planned.setdefault(router, set()).add(item["subnet"])
    for router, wanted in planned.items():
        have = set(configs[router]["ospf"])
        bad += [f"{router} does not advertise {n}" for n in sorted(wanted - have)]
        bad += [f"{router} advertises {n}, which the plan does not list" for n in sorted(have - wanted)]
    ids = [configs[r]["router_id"] for r in planned]
    if len(set(ids)) != len(ids) or None in ids:
        bad.append("Router IDs are missing or repeated")
    report.add("OSPF network statements cover the planned subnets", bad,
               f"{sum(map(len, planned.values()))} statements on {len(planned)} routers")

    bad, tunnels = [], []
    for name, cfg in configs.items():
        for peer, info in cfg["peers"].items():
            other = configs.get(peer)
            if not other or name not in other["peers"]:
                bad.append(f"{name} names {peer}, but {peer} does not name {name}")
                continue
            if info.get("key") != other["peers"][name].get("key"):
                bad.append(f"{name} and {peer} point to different keys")
            ends = []
            for me, them in ((cfg, other), (other, cfg)):
                far = me["peers"][them["hostname"]]["address"]
                port = next((p for p, v in me["interfaces"].items() if v.get("destination") == far), None)
                wan = me["interfaces"][port]["source"] if port else None
                ends.append(dict(device=me["hostname"], interface=port, far=far,
                                 wan=address_of(me, wan) if wan else None,
                                 address=me["interfaces"][port]["address"] if port else None))
            if None in (ends[0]["interface"], ends[1]["interface"]):
                bad.append(f"No tunnel interface between {name} and {peer}")
                continue
            if ends[0]["far"] != ends[1]["wan"] or ends[1]["far"] != ends[0]["wan"]:
                bad.append(f"WAN addresses of {name} and {peer} do not match")
            if ip.ip_interface(ends[0]["address"]).network != ip.ip_interface(ends[1]["address"]).network:
                bad.append(f"Tunnel addresses of {name} and {peer} are in different subnets")
            if name < peer:
                tunnels.append(ends)
    report.add("VPN peers name each other and their addresses match", bad, f"{len(tunnels)} tunnels")

    bad, seen = [], {}
    for name, cfg in configs.items():
        site = devices[name]["site"]
        for port, value in cfg["interfaces"].items():
            if value.get("address"):
                seen.setdefault(address_of(cfg, port), []).append(name)
        host = cfg["host"]
        if not host:
            continue
        address = ip.ip_interface(host["address"])
        seen.setdefault(str(address.ip), []).append(name)
        vlan = next((v for v in plan["vlans"] if v["site"] == site
                     and ip.ip_network(v["subnet"]) == address.network), None)
        if not vlan:
            bad.append(f"{name} {address} is in no {site} subnet")
            continue
        if host.get("vlan", vlan["id"]) != vlan["id"]:
            bad.append(f"{name} is on VLAN {host['vlan']} with a VLAN {vlan['id']} address")
        if host["gateway"] != vlan["gateway"]:
            bad.append(f"{name} uses gateway {host['gateway']}, the plan says {vlan['gateway']}")
        host["vlan"] = vlan["id"]
    bad += [f"{a} is used by {', '.join(n)}" for a, n in seen.items() if len(n) > 1]
    report.add("Host addresses fit their VLAN and none repeat", bad, f"{len(seen)} addresses")

    bad = []
    for link in plan["links"]:
        (a, pa), (b, pb) = link["ends"]
        for name, port in ((a, pa), (b, pb)):
            if configs[name]["interfaces"] and port not in configs[name]["interfaces"] and port != "mirror":
                if not configs[name]["host"]:
                    bad.append(f"{name} has no {port}")
        near, far = configs[a]["interfaces"].get(pa, {}), configs[b]
        if "access" in near and far["host"] and near["access"] != far["host"].get("vlan"):
            bad.append(f"{a} {pa} is VLAN {near['access']}, {b} needs VLAN {far['host'].get('vlan')}")
        remote = far["interfaces"].get(pb, {})
        if "trunk" in near and "trunk" in remote and near["trunk"] != remote["trunk"]:
            bad.append(f"Trunk {a} to {b} allows different VLANs on each end")
        if "trunk" in remote and not near.get("trunk"):
            subs = sorted(v["vlan"] for p, v in configs[a]["interfaces"].items()
                          if p.startswith(pa + ".") and "vlan" in v)
            if subs != remote["trunk"]:
                bad.append(f"{a} subinterfaces {subs} do not match the {b} trunk {remote['trunk']}")
    report.add("Links use real ports with matching VLANs", bad, f"{len(plan['links'])} links")

    bad, servers = [], [n for n, c in configs.items() if c["scopes"]]
    for name in servers:
        cfg, site = configs[name], devices[name]["site"]
        for number, (low, high) in cfg["scopes"].items():
            net = ip.ip_network(vlans[site, number]["subnet"])
            low, high = ip.ip_address(low), ip.ip_address(high)
            if low not in net or high not in net or low > high:
                bad.append(f"Scope {number} does not fit {net}")
            bad += [f"Scope {number} includes {a}, used by {n[0]}" for a, n in seen.items()
                    if low <= ip.ip_address(a) <= high]
        bad += [f"DNS record {r} points to {a}, which no device uses" for r, a in cfg["records"].items()
                if a not in seen]
    answer = {str(ip.ip_interface(configs[n]["host"]["address"]).ip) for n in servers}
    bad += [f"{n} uses DNS {c['host']['dns']}, which is not a DNS server" for n, c in configs.items()
            if c["host"].get("dns") and c["host"]["dns"] not in answer]
    report.add("DHCP scopes and DNS records fit the plan", bad,
               f"{sum(len(configs[n]['scopes']) for n in servers)} scopes, "
               f"{sum(len(configs[n]['records']) for n in servers)} records")

    bad = []
    pair = [n for n, c in configs.items() if c["vips"]]
    for name in pair:
        mate = configs[name]["sync_peer"]
        if mate not in pair or configs[mate]["sync_peer"] != name:
            bad.append(f"{name} and {mate} do not name each other")
        elif configs[name]["vips"] != configs[mate]["vips"]:
            bad.append(f"{name} and {mate} have different virtual addresses")
    report.add("The firewall pair agrees on its peer and virtual addresses", bad, " and ".join(pair))
    return tunnels


def read_checklist():
    stage, rows = None, []
    for line in CHECKLIST.read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            stage = line[3:]
        cells = [c.strip() for c in line.strip("|").split(" | ")] if line.startswith("|") else []
        if len(cells) == 5 and re.fullmatch(r"[A-Z]\d+", cells[0]):
            rows.append(dict(id=cells[0], stage=stage, check=cells[1], command=cells[2],
                             expect=cells[3], result=None if BLANK in cells[4] else cells[4]))
    return rows


# Live checks that show the state of each branch tunnel.
TUNNEL_CHECKS = {"BR1": ["B1", "B2", "B4"], "BR2": ["D1", "D2", "D4"]}


def read_decisions():
    text = (ROOT / "docs" / "design-decisions.md").read_text(encoding="utf-8")
    plain = lambda t: re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", " ".join(t.split()))
    return [dict(title=part.split("\n", 1)[0].strip(), text=plain(part.split("\n", 1)[1]))
            for part in text.split("\n## ")[1:]]


def read_build_steps():
    text = (ROOT / "docs" / "replicate.md").read_text(encoding="utf-8")
    return re.findall(r"^\d+\. (.+)$", text, re.M)


def copy_logs(live):
    """Copy the saved output behind each result so the site can show it."""
    folder = DATA / "evidence"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.log"):
        old.unlink()
    for row in live:
        link = re.search(r"\]\(\.\./(evidence/[^)]+\.log)\)", row["result"] or "")
        row["log"] = f"{row['id']}.log" if link else None
        if link:
            shutil.copyfile(ROOT / link[1], folder / row["log"])
        row["text"] = re.sub(r",? ?\[[^\]]+\]\([^)]+\)", "", row["result"]) if row["result"] else None


def read_policy(plan, live):
    """Load the access policy and make sure it only names real networks and checks."""
    rules = json.loads((ROOT / "architecture" / "access-policy.json").read_text(encoding="utf-8"))["rules"]
    names = {f"{v['site']} {v['name']}" for v in plan["vlans"]} | {"*"}
    ids = {r["id"] for r in live}
    for r in rules:
        unknown = [r[k] for k in ("from", "to") if r[k] not in names]
        if unknown or r.get("check", "C1") not in ids:
            raise SystemExit(f"access-policy.json has an unknown name: {unknown or r['check']}")
    return rules


def read_stories(live):
    """Pull the key lines for each replay out of the saved logs. A replay without its logs is left out."""
    logs = {r["id"]: ROOT / m[1] for r in live
            if (m := re.search(r"\]\(\.\./(evidence/[^)]+\.log)\)", r["result"] or ""))}
    stories = []
    for story in json.loads((ROOT / "docs" / "replays.json").read_text(encoding="utf-8")):
        steps = []
        for step in story["steps"]:
            source = logs.get(step["check"])
            if source and step.get("file"):
                source = source.with_name(step["file"])
            if not source or not source.exists():
                break
            found = [line.strip()[:160] for line in source.read_text(encoding="utf-8").splitlines()
                     if re.search(step["match"], line)][:step.get("limit", 6)]
            if not found:
                raise SystemExit(f"{source.name} has no line for the replay step '{step['title']}'")
            steps.append(dict(title=step["title"], text=step["text"], check=step["check"], lines=found, scene=step["scene"]))
        else:
            stories.append(dict(title=story["title"], text=story["text"], button=story["button"], pin=story["pin"], steps=steps))
    return stories


def write_outputs(plan, configs, report, tunnels, live):
    count = lambda word: sum(r["result"] == word for r in report.rows)
    waiting = sum(not r["result"] for r in live)
    lines = ["# Validation report", "",
             "`scripts/validate_design.py` writes this file. Pass means the design is consistent "
             "on paper. It does not mean the network ran.", "",
             f"Design checks: {count('Pass')} pass, {count('Fail')} fail. "
             f"Live checks: {len(live) - waiting} recorded, {waiting} pending.", "",
             "## Design checks", "", "| Check | Result | Detail |", "|---|---|---|"]
    lines += [f"| {r['check']} | {r['result']} | {r['detail']} |" for r in report.rows]
    lines += ["", "## Live checks", "",
              "These come from the [verification plan](verification-plan.md).", "",
              "| ID | Check | Result |", "|---|---|---|"]
    lines += [f"| {r['id']} | {r['check']} | {r['result'] or 'Pending -- needs the live build'} |" for r in live]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")

    copy_logs(live)
    copies = DATA / "configs"
    copies.mkdir(parents=True, exist_ok=True)
    for old in copies.glob("*.cfg"):
        old.unlink()
    devices = []
    for d in plan["devices"]:
        source, cfg = ROOT / d["config"], configs[d["name"]]
        shutil.copyfile(source, copies / source.name)
        addresses = {p: v["address"] for p, v in cfg["interfaces"].items() if v.get("address")}
        if cfg["host"]:
            addresses["data"] = cfg["host"]["address"]
        devices.append(dict(name=d["name"], site=d["site"], role=d["role"], kind=d["template"],
                            stage=d["stage"], config=source.name, addresses=addresses,
                            vlan=cfg["host"].get("vlan"), draft="not loaded, not verified" in cfg["text"].lower()))
    site_of = {d["name"]: d["site"] for d in plan["devices"]}
    routed = lambda site: [v["subnet"] for v in plan["vlans"] if v["site"] == site and v["name"] != "Guest"]
    data = dict(project=plan["project"], sites=plan["sites"], devices=devices,
                vlans=[{k: v[k] for k in ("site", "id", "name", "subnet", "gateway", "owner")} for v in plan["vlans"]],
                networks=[{k: n[k] for k in ("name", "subnet")} for n in plan["networks"]],
                links=[dict(ends=[e[0] for e in l["ends"]], purpose=l["purpose"]) for l in plan["links"]],
                tunnels=[dict(ends=[dict(device=e["device"], site=site_of[e["device"]], wan=e["wan"],
                                         address=e["address"], subnets=routed(site_of[e["device"]])) for e in t])
                         for t in tunnels],
                policy=read_policy(plan, live), stories=read_stories(live), decisions=read_decisions(), build_steps=read_build_steps(),
                design_checks=report.rows, live_checks=live)
    for t in data["tunnels"]:
        t["checks"] = next(TUNNEL_CHECKS[e["site"]] for e in t["ends"] if e["site"] in TUNNEL_CHECKS)
    (DATA / "network-data.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(lines[4])
    for r in report.rows:
        print(f"{r['result']}: {r['check']} ({r['detail']})")


def main():
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    configs = {d["name"]: parse_config(ROOT / d["config"]) for d in plan["devices"]}
    report = Report()
    tunnels = check_design(plan, configs, report)
    write_outputs(plan, configs, report, tunnels, read_checklist())
    return any(r["result"] == "Fail" for r in report.rows)


if __name__ == "__main__":
    sys.exit(main())
