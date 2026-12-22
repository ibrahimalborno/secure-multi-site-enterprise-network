"""Prepare stopped nodes through the GNS3 2.2 controller. No project deletion."""
import argparse
import base64
import configparser
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import quote
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DEFAULT = "http://127.0.0.1:3080"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def controller(url):
    headers = {}
    if url == DEFAULT and "APPDATA" in os.environ:
        ini = configparser.ConfigParser(interpolation=None)
        ini.read(Path(os.environ["APPDATA"]) / "GNS3/2.2/gns3_server.ini", encoding="utf-8-sig")
        if ini.getboolean("Server", "auth", fallback=False):
            pair = ini["Server"]["user"] + ":" + ini["Server"]["password"]
            headers["Authorization"] = "Basic " + base64.b64encode(pair.encode()).decode()
    opener = build_opener(ProxyHandler({}), NoRedirect())

    def api(path, data=None, raw=False):
        mime = "application/octet-stream" if raw else "application/json"
        body = data if raw or data is None else json.dumps(data).encode()
        req = Request(url + "/v2" + path, body, {**headers, "Content-Type": mime})
        with opener.open(req, timeout=60) as response:
            result = response.read()
        return result if raw else json.loads(result) if result else None
    return api


def inventory(api, spec):
    installed = sorted(api("/templates"), key=lambda t: t["name"].lower())
    print("Installed templates:", len(installed))
    for t in installed:
        print(t["name"], "|", t["template_type"], "|", t["template_id"])
    selected = {}
    for role, rule in spec["templates"].items():
        matches = [t for t in installed if (t["name"] == rule["name"] if rule["name"]
                   else re.search(rule["pattern"], t["name"], re.I))]
        print(role, ":", ", ".join(t["name"] for t in matches) or "MISSING (no match)")
        if len(matches) == 1 and rule["name"]:
            selected[role] = matches[0]["template_id"]
    print("Pattern matches are candidates only. A build requires unique exact names.")
    return selected


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def assemble(args, spec, stage):
    files = {}
    issues = []
    for node in stage["nodes"]:
        name = node["name"]
        print("Node", name, node["template"], "config", node["config"],
              "startup", node["startup"] or "UNRESOLVED")
        p = (ROOT / node["config"]).resolve()
        require((ROOT / "configs") in p.parents, "Invalid config path")
        content = p.read_bytes()
        if not node["startup"] or node["format"] != "native":
            issues.append(name + " needs a confirmed native format and startup path")
        if re.search(rb"<[A-Z][A-Z0-9_]+>", content):
            issues.append(name + " has unresolved config placeholders")
        if node["startup"]:
            require(re.fullmatch(r"[\w.-]+(?:/[\w.-]+)*", node["startup"])
                    and ".." not in node["startup"], "Invalid startup path")
        files[name] = content
    for link in stage["links"]:
        print("Link", link["ends"], link["purpose"], "adapter/port", link["ports"])
        if not all(isinstance(p, list) and len(p) == 2 and
                   all(type(n) is int and n >= 0 for n in p) for p in link["ports"]):
            issues.append("Missing port mapping for " + str(link["ends"]))
        if "Confirm direct" in link["purpose"]:
            issues.append(link["purpose"])
    for issue in issues:
        print("BLOCKED:", issue)
    if args.dry_run:
        return
    require(not issues, "Resolve the listed items before assembly")
    api = controller(args.server)
    projects = [p for p in api("/projects") if p["name"].casefold() == spec["project"].casefold()]
    state = Path.home() / ".gns3-multisite-state.json"
    if args.stage == 1:
        require(not projects, "A project with this name already exists. Stopped.")
        require(not state.exists(), "Existing assembly record. Stopped.")
        record = dict(server=args.server, nodes={}, completed=0)
    else:
        require(state.exists(), "No stage 1 ownership record. Stopped.")
        record = json.loads(state.read_text())
        require(record["server"] == args.server and len(projects) == 1 and
                projects[0]["project_id"] == record["project_id"] and
                projects[0]["status"] == "opened" and record["completed"] == args.stage - 1,
                "Wrong project, closed project or out-of-order stage")
    ids = inventory(api, spec)
    require(len(ids) == len(spec["templates"]), "Confirm all template names first")
    if args.stage == 1:
        record["project_id"] = api("/projects", {"name": spec["project"]})["project_id"]
    prefix = "/projects/" + record["project_id"]
    nodes = record["nodes"]
    current = {n["name"]: n["node_id"] for n in api(prefix + "/nodes")}
    require(current == nodes, "Project inventory differs from last completed stage")
    for i, node in enumerate(stage["nodes"]):
        name = node["name"]
        require(name not in nodes, "Duplicate node " + name)
        created = api(prefix + "/templates/" + ids[node["template"]],
                      dict(name=name, x=220*(i % 3), y=400*(args.stage-1)+130*(i//3)))
        require(created["name"] == name and created["status"] == "stopped", name)
        nodes[name] = created["node_id"]
        dest = prefix + "/nodes/" + nodes[name] + "/files/" + quote(node["startup"])
        api(dest, files[name], raw=True)
        require(api(dest, raw=True) == files[name], "Startup file differs on " + name)
        print("Copied startup file", name)
    for link in stage["links"]:
        ends = []
        for (name, _), (adapter, port) in zip(link["ends"], link["ports"]):
            ends.append(dict(node_id=nodes[name], adapter_number=adapter, port_number=port))
        api(prefix + "/links", {"nodes": ends})
        print("Connected", link["ends"])
    record["completed"] = args.stage
    state.write_text(json.dumps(record))
    print("Stage assembled with stopped nodes. Boot and verification are separate.")


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--preflight", action="store_true")
    group.add_argument("--stage", type=int, choices=range(1, 5))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--server", default=DEFAULT)
    args = parser.parse_args()
    args.server = args.server.rstrip("/")
    spec = json.loads((HERE / "topology-spec.json").read_text(encoding="utf-8"))
    if args.preflight:
        if args.dry_run:
            parser.error("--dry-run requires --stage")
        print("GET", args.server + "/v2/templates")
        inventory(controller(args.server), spec)
    else:
        assemble(args, spec, spec["stages"][args.stage - 1])


if __name__ == "__main__":
    try:
        main()
    except HTTPError as exc:
        sys.exit(f"{exc}: {exc.read().decode(errors='replace')}")
    except (OSError, ValueError, KeyError, configparser.Error) as exc:
        sys.exit("Stopped: " + str(exc))

