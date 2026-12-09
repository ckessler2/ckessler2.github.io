"""Smoke test for the runner image: python3 smoke_test.py IMAGE

Starts the image the way Get started tells users to (hardened, port on 127.0.0.1 only), reads
the key from the link it prints, then checks the example verification, the page, the request
checks, your-folder mode (-v …:/work), the command-line mode,
and that the app stops itself. The daily image build publishes an image only if this passes.
"""

import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

IMAGE = sys.argv[1]
PORT = "8765"
URL = f"http://127.0.0.1:{PORT}"
ORIGIN = f"http://127.0.0.1:{PORT}"  # the app's own page
TOKEN = None  # read from the link the app prints
TAB = secrets.token_hex(8)
HERE = os.path.dirname(os.path.abspath(__file__))
HARDENING = ["--platform=linux/amd64", "--init", "--read-only", "--tmpfs", "/tmp:size=2g", "--cap-drop=ALL",
             "--security-opt=no-new-privileges", "--memory=4g", "--cpus=2", "--pids-limit=256"]


def request(path, body=None, origin=ORIGIN, token="current", host=None, content_type="application/json", tab=TAB, extra=None,
            method=None):
    token = TOKEN if token == "current" else token
    headers = {"Content-Type": content_type, **(extra or {})}
    if tab:
        headers["X-Vehicle-Web-Gui-Tab"] = tab
    if origin:
        headers["Origin"] = origin
    if token:
        headers["X-Vehicle-Web-Gui-Token"] = token
    if host:
        headers["Host"] = host
    data = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
    req = urllib.request.Request(URL + path, data=data, headers=headers, method=method or ("POST" if data else "GET"))
    try:
        with urllib.request.urlopen(req, timeout=300) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def start(*extra_env, connect=True, docker_args=()):
    """Start the app; read the key from the link it prints; optionally check in as a tab."""
    global TOKEN
    env = [a for e in extra_env for a in ("-e", e)]
    name = "vehicle-web-gui-smoke-" + secrets.token_hex(4)
    subprocess.run(["docker", "run", "-d", "--rm", "--name", name, "-p", f"127.0.0.1:{PORT}:8765",
                    *HARDENING, *docker_args, *env, IMAGE], check=True, capture_output=True)
    for _ in range(60):
        link = re.search(rf"http://127\.0\.0\.1:{PORT}/#/verify\?token=([0-9a-f]{{32}})", logs(name))
        if link:
            TOKEN = link.group(1)
            break
        time.sleep(1)
    else:
        raise SystemExit("the app printed no link:\n" + logs(name))
    if not connect:
        return name
    for _ in range(30):
        try:
            if request("/status")[0] == 200:
                return name
        except OSError:
            pass
        time.sleep(1)
    raise SystemExit("the app did not answer:\n" + logs(name))


def logs(name):
    return subprocess.run(["docker", "logs", name], capture_output=True, text=True).stdout


def running(name):
    return name in subprocess.run(["docker", "ps", "--format", "{{.Names}}"], capture_output=True, text=True).stdout


def wait_for_exit(name, seconds):
    for _ in range(seconds):
        if not running(name):
            return True
        time.sleep(1)
    return False


failures = []


def raw_status(text):
    with socket.create_connection(("127.0.0.1", int(PORT)), timeout=5) as s:
        s.sendall(text.encode())
        first = s.recv(64).decode("latin-1")
    return int(first.split()[1]) if first.startswith("HTTP/") else None


def check(label, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + label)
    if not ok:
        failures.append(label)
        if detail:
            print("     " + detail[:2000].replace("\n", "\n     "))


name = start("VEHICLE_WEB_GUI_IDLE_TIMEOUT=15")
try:
    status, body = request("/status")
    print("status:", body)
    check("status reports versions", status == 200 and "vehicle" in json.loads(body)["versions"])

    job = {
        "specification": open(os.path.join(HERE, "example", "spec.vcl")).read(),
        "networks": {"f": {"data": base64.b64encode(open(os.path.join(HERE, "example", "model.onnx"), "rb").read()).decode()}},
        "timeout": 300,
    }
    status, body = request("/verify", job)
    events = [json.loads(line) for line in body.splitlines() if line]
    output = "".join(e.get("text", "") for e in events)
    check("verify streams events and finishes", status == 200 and events[-1].get("outcome") == "finished", body)
    finished = {e["event"]["contents"][0]["propertyName"]: e["event"]["contents"][1]
                for e in events if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
    check("true property is proved", finished.get("belowTwoAndAHalf") is True, body)
    check("false property is refuted", finished.get("belowOneAndAHalf") is False, body)
    check("plans and the counterexample are sent", {e["type"] for e in events} >= {"plan", "assignments"}, body)
    plans = {e["property"]: e["queries"] for e in events if e["type"] == "plan"}
    check("plans are read (one query each)", plans == {"belowOneAndAHalf": 1, "belowTwoAndAHalf": 1}, plans)
    check("no colour codes in output", "\x1b[" not in output)
    if os.environ.get("VEHICLE_WEB_GUI_SMOKE_OUTPUT"):  # the workflow checks the page's reading of it
        with open(os.environ["VEHICLE_WEB_GUI_SMOKE_OUTPUT"], "w") as handle:
            handle.write(body)

    check("plans carry the query tree", all(e["tree"] == {"kind": "query", "negated": True, "ids": [1]}
                                            for e in events if e["type"] == "plan"), body[-2000:])

    status, body = request("/verify", {**job, "mode": "compile", "properties": ["belowOneAndAHalf"]})
    events = [json.loads(line) for line in body.splitlines() if line]
    queries = [e for e in events if e["type"] == "query"]
    check("compile: no verification, one plan and its query text",
          status == 200 and events[-1].get("outcome") == "finished" and events[-1].get("exitCode") == 0
          and not any(e["type"] == "vehicle" and e["event"].get("tag") == "PropertyFinish" for e in events)
          and [e["property"] for e in events if e["type"] == "plan"] == ["belowOneAndAHalf"]
          and [(q["property"], q["id"]) for q in queries] == [("belowOneAndAHalf", 1)] and "x0" in queries[0]["text"],
          body[-3000:])
    check("an unknown mode is refused", request("/verify", {**job, "mode": "guess"})[0] == 400)

    # Training (the train image only): train a property, then verify the trained network.
    can_train = json.loads(request("/status")[1]).get("train")
    settings = {"epochs": 30, "batch": 32, "learningRate": 0.05, "logic": "Vehicle"}
    if not can_train:
        status, body = request("/verify", {**job, "mode": "train", "properties": ["belowOneAndAHalf"], "train": settings})
        check("train: refused by an image without PyTorch", status == 400 and "train image" in body, body[:300])
    else:
        def train_then_verify(base, network, prop, expect):
            status, body = request("/verify", {**base, "mode": "train", "properties": [prop], "train": settings})
            events = [json.loads(line) for line in body.splitlines() if line]
            epochs = [e["event"] for e in events if e["type"] == "train" and e["event"].get("event") == "epoch"]
            trained = [e for e in events if e["type"] == "trained" and e["network"] == network]
            ok = status == 200 and events[-1].get("exitCode") == 0 and len(epochs) == 30 and len(trained) == 1
            check(f"train {prop}: 30 epochs and the trained network", ok, body[-3000:])
            if not ok:
                return
            status, body = request("/verify", {**base, "networks": {network: {"data": trained[0]["data"]}}})
            finished = {e["event"]["contents"][0]["propertyName"]: e["event"]["contents"][1] for e in map(json.loads, body.splitlines())
                        if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
            check(f"train {prop}: Marabou then proves {expect}", finished == expect, body[-3000:])

        train_then_verify(job, "f", "belowOneAndAHalf", {"belowTwoAndAHalf": True, "belowOneAndAHalf": True})
        conv_job = {"specification": open(os.path.join(HERE, "example", "conv.vcl")).read(), "timeout": 300,
                    "networks": {"g": {"data": base64.b64encode(open(os.path.join(HERE, "example", "conv.onnx"), "rb").read()).decode()}}}
        train_then_verify(conv_job, "g", "belowTwenty", {"belowTwentySix": True, "belowTwenty": True})
        status, body = request("/verify", {**job, "mode": "train", "properties": ["belowOneAndAHalf"],
                                           "train": {**settings, "logic": "Fuzzy"}})
        check("train: an unknown logic is refused", status == 400 and "logic" in body, body[:300])
        status, body = request("/verify", {**job, "mode": "train", "properties": [], "train": settings})
        check("train: needs a property", status == 400 and "one property" in body, body[:300])

    info = json.loads(request("/status")[1])
    check("no folder unless one is mounted", info.get("folder") is False and request("/files")[0] == 404, str(info.get("folder")))

    # A property per dataset element (robust!0, robust!1, …): the page matches Vehicle's events to the
    # plans by these keys, so both must agree.
    data = lambda name: base64.b64encode(open(os.path.join(HERE, "example", name), "rb").read()).decode()
    status, body = request("/verify", {
        "specification": open(os.path.join(HERE, "example", "points.vcl")).read(),
        "networks": {"f": {"data": data("model.onnx")}},
        "datasets": {"points": {"data": data("points.idx"), "extension": "idx"}},
        "timeout": 300,
    })
    events = [json.loads(line) for line in body.splitlines() if line]
    key = lambda a: "!".join([a["propertyName"], *map(str, reversed(a.get("propertyIndices", [])))])
    verdicts = {key(e["event"]["contents"][0]): e["event"]["contents"][1]
                for e in events if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
    plan_keys = {e["property"] for e in events if e["type"] == "plan"}
    check("dataset elements: verdicts", verdicts == {"nearPoints!0": True, "nearPoints!1": False}, body[-3000:])
    status, body = request("/verify", {
        "specification": open(os.path.join(HERE, "example", "points.vcl")).read(),
        "networks": {"f": {"data": data("model.onnx")}},
        "datasets": {"points": {"data": data("points.idx"), "extension": "csv"}}})
    check("datasets other than IDX are refused", status == 400 and "IDX" in body, body[:300])
    check("dataset elements: plans use the same keys", plan_keys == set(verdicts), f"{plan_keys} {set(verdicts)}")

    # A small convolutional network in the style of older ONNX files (SAME padding, a Reshape to a
    # fixed batch size; example/make-model.js).
    conv = {
        "specification": open(os.path.join(HERE, "example", "conv.vcl")).read(),
        "networks": {"g": {"data": base64.b64encode(open(os.path.join(HERE, "example", "conv.onnx"), "rb").read()).decode()}},
        "timeout": 300,
    }
    status, body = request("/verify", conv)
    events = [json.loads(line) for line in body.splitlines() if line]
    finished = {e["event"]["contents"][0]["propertyName"]: e["event"]["contents"][1]
                for e in events if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
    check("convolutional example (one proved, one refuted with a counterexample)",
          status == 200 and finished == {"belowTwentySix": True, "belowTwenty": False}
          and any(e["type"] == "assignments" and e.get("property") == "belowTwenty" for e in events), body[-3000:])

    # The page served by the runner itself (the fallback for browsers that block the public site).
    def get(path, host=f"127.0.0.1:{PORT}"):
        conn = __import__("http.client").client.HTTPConnection("127.0.0.1", int(PORT), timeout=10)
        conn.request("GET", path, headers={"Host": host})
        reply = conn.getresponse()
        return reply.status, reply.read()
    status, page = get("/")
    check("runner serves the page and the examples' files", status == 200 and b"vehicle_web_gui" in page
          and all(get(f"/runner/example/{f}")[0] == 200 for f in os.listdir(os.path.join(HERE, "example"))
                  if not f.endswith(".js"))
          and get("/site.css")[0] == 200 and get("/fonts/inter-latin.woff2")[0] == 200 and get("/logo.png")[0] == 200)
    check("page files only", get("/../server.py")[0] == 404 and get("/%2e%2e/server.py")[0] == 404
          and get("/runner/example/../../../server.py")[0] == 404)
    check("page needs the right Host", get("/", host="evil.example:8765")[0] == 403)
    check("served index.html is marked as the app", b'data-app="1"' in page)
    check("served page loads nothing from a CDN", b"cdn.jsdelivr.net" not in page)
    listed = " ".join(json.loads(request("/status")[1])["versions"]["packages"])
    check("status lists packages", "vehicle" in listed.lower() and "maraboupy==" in listed, listed[:300])

    check("wrong origin rejected", request("/status", origin="https://evil.example")[0] == 403)
    check("missing origin rejected", request("/status", origin=None)[0] == 403)
    check("the public site's origin is refused", request("/status", origin="https://ckessler2.github.io")[0] == 403)
    check("CORS preflights refused", raw_status(f"OPTIONS /verify HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: https://evil.example\r\n\r\n") == 403)
    check("the served page's own requests accepted", request("/status", origin=None, extra={"Sec-Fetch-Site": "same-origin"})[0] == 200)
    check("same-origin still needs the token",
          request("/status", origin=None, token="0" * 32, extra={"Sec-Fetch-Site": "same-origin"})[0] == 401)
    check("cross-site request without Origin rejected", request("/status", origin=None, extra={"Sec-Fetch-Site": "cross-site"})[0] == 403)
    check("wrong Host (DNS rebinding) rejected", request("/status", host=f"evil.example:{PORT}")[0] == 403)
    check("missing token rejected", request("/status", token=None)[0] == 401)
    check("wrong token rejected", request("/status", token="x" * 32)[0] == 401)
    check("form-style POST rejected", request("/verify", b"a=b", content_type="text/plain")[0] == 415)
    check("unsafe network name rejected", request("/verify", {**job, "networks": {"../x": job["networks"]["f"]}})[0] == 400)
    check("unsafe parameter rejected", request("/verify", {**job, "parameters": {"p": "1; rm -rf /"}})[0] == 400)

    # Raw requests that urllib cannot send.
    def raw(data, read_for=2.0):
        with socket.create_connection(("127.0.0.1", int(PORT)), timeout=read_for) as s:
            s.sendall(data)
            chunks = []
            try:
                while True:
                    chunk = s.recv(65536)
                    if not chunk:
                        break
                    chunks.append(chunk)
            except socket.timeout:
                pass
            return b"".join(chunks).decode("latin-1")

    good = (f"GET /status HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: {ORIGIN}\r\n"
            f"X-Vehicle-Web-Gui-Token: {TOKEN}\r\nX-Vehicle-Web-Gui-Tab: {TAB}\r\n\r\n")
    smuggle = (f"POST /verify HTTP/1.1\r\nHost: evil.example\r\nOrigin: https://evil.example\r\n"
               f"Content-Type: text/plain\r\nContent-Length: {len(good)}\r\n\r\n{good}")
    reply = raw(smuggle.encode())
    check("a rejected request's body is not run as a second request", reply.count("HTTP/1.1") == 1, reply)
    reply = raw(f"POST /verify HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: {ORIGIN}\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n".encode())
    check("chunked request bodies rejected", reply.startswith("HTTP/1.1 400"), reply)
    reply = raw(f"POST /shutdown HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: {ORIGIN}\r\nContent-Length: 100000000\r\n\r\n".encode())
    check("large shutdown body refused before reading", reply.startswith("HTTP/1.1 413"), reply)
    reply = raw(good.replace(f"X-Vehicle-Web-Gui-Token: {TOKEN}", "X-Vehicle-Web-Gui-Token: \xff\xfe").encode("latin-1"))
    check("non-ASCII token rejected cleanly", reply.startswith("HTTP/1.1 401"), reply)
    reply = raw(good.replace("\r\n\r\n", f"\r\nOrigin: {ORIGIN}\r\n\r\n").encode())
    check("duplicate Origin header rejected", reply.startswith("HTTP/1.1 403"), reply)
    check("infinite timeout rejected cleanly", request("/verify", b'{"specification": "x", "timeout": 1e400}')[0] == 400)
    check("missing tab id rejected", request("/status", tab=None)[0] == 400)
    idle = [socket.create_connection(("127.0.0.1", int(PORT))) for _ in range(60)]
    for s in idle:
        s.sendall(b"GET /status HTTP/1.1\r\n")  # never finished
    time.sleep(1)
    try:
        status, _ = request("/status")
    except OSError:
        status = None
    for s in idle:
        s.close()
    time.sleep(1)
    check("idle connections are capped (runner still answers afterwards)", request("/status")[0] == 200)
    check("token is not in the container's environment",
          TOKEN not in subprocess.run(["docker", "exec", name, "sh", "-c", "cat /proc/[0-9]*/environ 2>/dev/null"], capture_output=True, text=True).stdout)

    status, _ = request("/shutdown", f"{TOKEN} {TAB}".encode(), token=None, content_type="text/plain", tab=None)
    check("shutdown accepted", status == 200)
    check("runner stops after shutdown", wait_for_exit(name, 30), logs(name))

    name = start("VEHICLE_WEB_GUI_IDLE_TIMEOUT=5")
    check("runner stops when the page goes quiet", wait_for_exit(name, 30), logs(name))

    # Your folder, mounted at /work (as Get started's "Use this folder" does; on Linux with your
    # user id, so saved files are yours).
    work = tempfile.mkdtemp(prefix="vehicle-web-gui-work-")
    outside = tempfile.mkdtemp(prefix="vehicle-web-gui-outside-")
    try:
        os.makedirs(os.path.join(work, "nets"))
        os.makedirs(os.path.join(work, ".hidden"))
        shutil.copy(os.path.join(HERE, "example", "spec.vcl"), work)
        shutil.copy(os.path.join(HERE, "example", "model.onnx"), os.path.join(work, "nets"))
        shutil.copy(os.path.join(HERE, "example", "spec.vcl"), os.path.join(work, ".hidden"))
        open(os.path.join(work, "notes.txt"), "w").write("not listed")
        open(os.path.join(outside, "secret.vcl"), "w").write("secret")
        os.symlink(os.path.join(outside, "secret.vcl"), os.path.join(work, "link.vcl"))
        os.chmod(work, 0o777)
        name = start("VEHICLE_WEB_GUI_IDLE_TIMEOUT=15", docker_args=("-v", f"{work}:/work", "--user", f"{os.getuid()}:{os.getgid()}"))
        quote = lambda path: "/file?path=" + urllib.parse.quote(path)
        check("folder: status says a folder is mounted", json.loads(request("/status")[1]).get("folder") is True)
        status, body = request("/files")
        listed = [f["path"] for f in json.loads(body).get("files", [])] if status == 200 else body
        check("folder: lists .vcl, .onnx and .idx files, not hidden or other files",
              listed == ["nets/model.onnx", "spec.vcl"], str(listed))
        status, body = request(quote("nets/model.onnx"))
        check("folder: reads a file", status == 200 and len(body) > 100, str(status))
        check("folder: no way out", all(request(quote(p))[0] == 404 for p in
              ("../etc/passwd.vcl", "/etc/passwd", "nets/../../x.vcl", "link.vcl", "notes.txt")))
        saved = "-- saved by the smoke test\n" + open(os.path.join(HERE, "example", "spec.vcl")).read()
        status, body = request(quote("nets/new.vcl"), saved.encode(), content_type="text/plain", method="PUT")
        check("folder: saves a .vcl file", status == 200 and open(os.path.join(work, "nets", "new.vcl")).read() == saved, body)
        network = open(os.path.join(HERE, "example", "model.onnx"), "rb").read()
        status, body = request(quote("nets/trained.onnx"), network, content_type="application/octet-stream", method="PUT")
        check("folder: saves a trained .onnx network", status == 200 and open(os.path.join(work, "nets", "trained.onnx"), "rb").read() == network, body)
        os.remove(os.path.join(work, "nets", "trained.onnx"))
        check("folder: saves only .vcl and .onnx files", request(quote("new.txt"), b"x", content_type="text/plain", method="PUT")[0] == 400
              and request(quote("nets/data.idx"), b"x", content_type="application/octet-stream", method="PUT")[0] == 400)
        check("folder: saving needs the key", request(quote("x.vcl"), b"x", content_type="text/plain", method="PUT", token=None)[0] == 401)
        check("folder: nothing written outside", open(os.path.join(outside, "secret.vcl")).read() == "secret"
              and request(quote("link.vcl"), b"x", content_type="text/plain", method="PUT")[0] == 400)
        request("/shutdown", f"{TOKEN} {TAB}".encode(), token=None, content_type="text/plain", tab=None)
        wait_for_exit(name, 30)

        # Command-line mode: the image runs the command it is given, here Vehicle on the folder.
        # Vehicle writes a compiled copy (spec.vclo) beside the specification, so the folder is
        # writable, and on Linux the container runs as your user (as Get started says).
        cli = subprocess.run(["docker", "run", "--rm", "--platform=linux/amd64", "-v", f"{work}:/work", "-w", "/work",
                              "--user", f"{os.getuid()}:{os.getgid()}", IMAGE, "vehicle", "verify", "--specification", "spec.vcl", "--network", "f:nets/model.onnx",
                              "--solver", "Marabou"], capture_output=True, text=True, timeout=300)
        text = cli.stdout + cli.stderr
        check("command line: vehicle verify runs on the folder",
              "belowTwoAndAHalf" in text and "belowOneAndAHalf" in text and "Traceback" not in text, text[-2000:])
        def ci(*extra):
            return subprocess.run(["docker", "run", "--rm", "--platform=linux/amd64", "-v", f"{work}:/work", "-w", "/work",
                                   "--user", f"{os.getuid()}:{os.getgid()}", IMAGE, "vehicle-web-gui-verify", "--specification",
                                   "spec.vcl", "--network", "f:nets/model.onnx", "--solver", "Marabou", *extra],
                                  capture_output=True, text=True, timeout=300)
        some = ci()
        check("command line: vehicle-web-gui-verify exits 1 when a property does not hold",
              some.returncode == 1 and "belowOneAndAHalf: does not hold" in some.stdout
              and "belowTwoAndAHalf: holds" in some.stdout, some.stdout + some.stderr)
        held = ci("--property", "belowTwoAndAHalf")
        check("command line: vehicle-web-gui-verify exits 0 when all hold", held.returncode == 0, held.stdout + held.stderr)
        broken = ci("--property", "noSuchProperty")
        check("command line: vehicle-web-gui-verify exits 2 on an error", broken.returncode == 2, broken.stdout + broken.stderr)
        version = subprocess.run(["docker", "run", "--rm", "--platform=linux/amd64", IMAGE, "Marabou", "--version"],
                                 capture_output=True, text=True, timeout=120)
        check("command line: Marabou runs too", version.returncode == 0, version.stdout + version.stderr)
        missing = subprocess.run(["docker", "run", "--rm", "--platform=linux/amd64", IMAGE, "no-such-command"],
                                 capture_output=True, text=True, timeout=120)
        check("command line: an unknown command fails clearly", missing.returncode != 0 and "Cannot run" in missing.stderr,
              missing.stderr)
    finally:
        shutil.rmtree(work, ignore_errors=True)
        shutil.rmtree(outside, ignore_errors=True)

    name = start("VEHICLE_WEB_GUI_START_TIMEOUT=5", connect=False)
    check("app stops if its link is never opened", wait_for_exit(name, 30), logs(name))
finally:
    subprocess.run(["docker", "rm", "-f", name], capture_output=True)

print(f"\n{len(failures)} failure(s)" if failures else "\nAll checks passed.")
sys.exit(1 if failures else 0)
