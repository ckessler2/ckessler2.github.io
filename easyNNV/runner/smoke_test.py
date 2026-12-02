"""Smoke test for the runner image: python3 smoke_test.py IMAGE [marabou|abcrown|abcrown-gpu]

Starts the image the way the Quick start tells users to (hardened, port on 127.0.0.1 only), reads
the key from the link it prints, then checks the example verification, the page and its
bundled libraries, the request checks, and that the app stops itself. The second argument is the
image's variant (runner/Dockerfile), which decides its one solver: Marabou (marabou) or
alpha-beta-CROWN (abcrown, abcrown-gpu; without a GPU the latter runs on the CPU, as on the build
machines). Every verification runs with that solver; the other must be refused.
The daily image build publishes an image only if this passes.
"""

import base64
import hashlib
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

IMAGE = sys.argv[1]
VARIANT = sys.argv[2] if len(sys.argv) > 2 else "marabou"
if VARIANT not in ("marabou", "abcrown", "abcrown-gpu"):
    raise SystemExit("the variant is marabou, abcrown or abcrown-gpu")
ABCROWN = VARIANT.startswith("abcrown")
SOLVER, OTHER = ("alpha-beta-CROWN", "Marabou") if ABCROWN else ("Marabou", "alpha-beta-CROWN")
PORT = "8765"
URL = f"http://127.0.0.1:{PORT}"
ORIGIN = f"http://127.0.0.1:{PORT}"  # the app's own page
TOKEN = None  # read from the link the app prints
TAB = secrets.token_hex(8)
HERE = os.path.dirname(os.path.abspath(__file__))
HARDENING = ["--platform=linux/amd64", "--init", "--read-only", "--tmpfs", "/tmp:size=2g", "--cap-drop=ALL",
             "--security-opt=no-new-privileges", "--memory=4g", "--cpus=2", "--pids-limit=256"]


def request(path, body=None, origin=ORIGIN, token="current", host=None, content_type="application/json", tab=TAB, extra=None):
    token = TOKEN if token == "current" else token
    headers = {"Content-Type": content_type, **(extra or {})}
    if tab:
        headers["X-EasyNNV-Tab"] = tab
    if origin:
        headers["Origin"] = origin
    if token:
        headers["X-EasyNNV-Token"] = token
    if host:
        headers["Host"] = host
    data = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
    req = urllib.request.Request(URL + path, data=data, headers=headers, method="POST" if data else "GET")
    try:
        with urllib.request.urlopen(req, timeout=300) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def start(*extra_env, connect=True):
    """Start the app; read the key from the link it prints; optionally check in as a tab."""
    global TOKEN
    env = [a for e in extra_env for a in ("-e", e)]
    name = "easynnv-smoke-" + secrets.token_hex(4)
    subprocess.run(["docker", "run", "-d", "--rm", "--name", name, "-p", f"127.0.0.1:{PORT}:8765",
                    *HARDENING, *env, IMAGE], check=True, capture_output=True)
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


name = start("EASYNNV_IDLE_TIMEOUT=15")
try:
    status, body = request("/status")
    print("status:", body)
    check("status reports versions", status == 200 and "vehicle" in json.loads(body)["versions"])

    job = {
        "specification": open(os.path.join(HERE, "example", "spec.vcl")).read(),
        "networks": {"f": {"data": base64.b64encode(open(os.path.join(HERE, "example", "model.onnx"), "rb").read()).decode()}},
        "solver": SOLVER,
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
    check("plans and the counterexample are sent", {e["type"] for e in events} >= {"plan", "assignments", "queries"}, body)
    plans = {e["property"]: e["queries"] for e in events if e["type"] == "plan"}
    check("plans are read (one query each)", plans == {"belowOneAndAHalf": 1, "belowTwoAndAHalf": 1}, plans)
    check("no colour codes in output", "\x1b[" not in output)
    if os.environ.get("EASYNNV_SMOKE_OUTPUT"):  # the workflow checks the page's reading of it
        with open(os.environ["EASYNNV_SMOKE_OUTPUT"], "w") as handle:
            handle.write(body)

    status, body = request("/compile", job)
    compiled = [json.loads(line) for line in body.splitlines() if line]
    queries = next((e["files"] for e in compiled if e["type"] == "queries"), {})
    check("compile returns plans and query files", status == 200 and "1" in queries.get("belowOneAndAHalf", {})
          and any(e["type"] == "plan" for e in compiled), body[:2000])
    check("solver options are checked", request("/verify", {**job, "solverOptions": {"dump": "/x"}})[0] == 400)

    # This variant's one solver.
    info = json.loads(request("/status")[1])
    check(f"offers {SOLVER} only", info["solvers"] == [SOLVER], str(info["solvers"]))
    check("reports its variant", info["versions"].get("variant") == VARIANT, str(info["versions"].get("variant")))
    check(f"refuses {OTHER}", request("/verify", {**job, "solver": OTHER})[0] == 400)
    # Where alpha-beta-CROWN runs: the build machines have no GPU, so the GPU image must fall back
    # to the CPU (and say so); the CPU image never claims a GPU.
    check("reports no GPU here", info["versions"].get("gpu") is False, str(info["versions"].get("gpu")))
    if ABCROWN:
        check("reports alpha-beta-CROWN's version", re.fullmatch(r"[0-9.]+", info["versions"].get("abcrown", "")) is not None,
              str(info["versions"].get("abcrown")))
        check("compile gives VNN-LIB queries", "vnnlib-version" in queries.get("belowOneAndAHalf", {}).get("1", ""))
        check("its options are accepted", request("/verify", {**job, "solverOptions": {"queryTimeout": 60, "batchSize": 256, "seed": 1}})[0] == 200)
        check("Marabou-only options are refused", request("/verify", {**job, "solverOptions": {"workers": 2}})[0] == 400)
    else:
        check("compile gives Marabou queries", "vnnlib-version" not in queries.get("belowOneAndAHalf", {}).get("1", "x"))

    # A property per dataset element (robust!0, robust!1, …): the page matches Vehicle's events to the
    # plans and query files by these keys, so all three must agree.
    data = lambda name: base64.b64encode(open(os.path.join(HERE, "example", name), "rb").read()).decode()
    status, body = request("/verify", {
        "specification": open(os.path.join(HERE, "example", "points.vcl")).read(),
        "networks": {"f": {"data": data("model.onnx")}},
        "datasets": {"points": {"data": data("points.idx"), "extension": "idx"}},
        "solver": SOLVER, "timeout": 300,
    })
    events = [json.loads(line) for line in body.splitlines() if line]
    key = lambda a: "!".join([a["propertyName"], *map(str, reversed(a.get("propertyIndices", [])))])
    verdicts = {key(e["event"]["contents"][0]): e["event"]["contents"][1]
                for e in events if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
    plan_keys = {e["property"] for e in events if e["type"] == "plan"}
    query_keys = set(next((e["files"] for e in events if e["type"] == "queries"), {}))
    check("dataset elements: verdicts", verdicts == {"nearPoints!0": True, "nearPoints!1": False}, body[-3000:])
    status, body = request("/verify", {
        "specification": open(os.path.join(HERE, "example", "points.vcl")).read(),
        "networks": {"f": {"data": data("model.onnx")}},
        "datasets": {"points": {"data": data("points.idx"), "extension": "csv"}}, "solver": SOLVER})
    check("datasets other than IDX are refused", status == 400 and "IDX" in body, body[:300])
    check("dataset elements: plans and query files use the same keys",
          plan_keys == query_keys == set(verdicts), f"{plan_keys} {query_keys} {set(verdicts)}")

    # A small convolutional network in the style of older ONNX files (SAME padding, a Reshape to a
    # fixed batch size; example/make-model.js), with every solver this image has.
    conv = {
        "specification": open(os.path.join(HERE, "example", "conv.vcl")).read(),
        "networks": {"g": {"data": base64.b64encode(open(os.path.join(HERE, "example", "conv.onnx"), "rb").read()).decode()}},
        "timeout": 300,
    }
    for solver in [SOLVER]:
        status, body = request("/verify", {**conv, "solver": solver})
        events = [json.loads(line) for line in body.splitlines() if line]
        finished = {e["event"]["contents"][0]["propertyName"]: e["event"]["contents"][1]
                    for e in events if e["type"] == "vehicle" and e["event"]["tag"] == "PropertyFinish"}
        check(f"{solver}: convolutional example (one proved, one refuted with a counterexample)",
              status == 200 and finished == {"belowTwentySix": True, "belowTwenty": False}
              and any(e["type"] == "assignments" and e.get("property") == "belowTwenty" for e in events), body[-3000:])

    # The page served by the runner itself (the fallback for browsers that block the public site).
    def get(path, host=f"127.0.0.1:{PORT}"):
        conn = __import__("http.client").client.HTTPConnection("127.0.0.1", int(PORT), timeout=10)
        conn.request("GET", path, headers={"Host": host})
        reply = conn.getresponse()
        return reply.status, reply.read()
    status, page = get("/")
    check("runner serves the page", status == 200 and b"easyNNV" in page)
    check("page files only", get("/../server.py")[0] == 404 and get("/%2e%2e/server.py")[0] == 404
          and get("/runner/example/../../../server.py")[0] == 404)
    check("page needs the right Host", get("/", host="evil.example:8765")[0] == 403)
    check("served index.html is marked as the app", b'data-app="1"' in page)
    check("served page loads nothing from the CDN", b"cdn.jsdelivr.net/npm/" not in page
          and b"cdn.jsdelivr.net/npm/" not in get("/src/lib/cdn.js")[1])
    # Every library the page loads from jsDelivr on the public site is bundled in the image.
    libraries = subprocess.run(
        ["node", "--input-type=module", "-e",
         "import * as c from './src/lib/cdn.js'; console.log([c.TFJS_URL, c.ORT_URL, c.ORT_WASM_BASE + "
         "'ort-wasm-simd-threaded.wasm', c.ORT_WASM_BASE + 'ort-wasm-simd-threaded.mjs'].join('\\n'))"],
        cwd=os.path.dirname(HERE), capture_output=True, text=True, check=True).stdout.split()
    libraries += re.findall(r'src="(https://cdn\.jsdelivr\.net/npm/[^"]+)"', open(os.path.join(HERE, "..", "index.html")).read())
    missing = [u for u in libraries if get(u.replace("https://cdn.jsdelivr.net/npm/", "/vendor/npm/"))[0] != 200]
    check(f"bundled libraries present ({len(libraries)})", len(libraries) >= 5 and not missing, " ".join(missing))
    listed = " ".join(json.loads(request("/status")[1])["versions"]["packages"])
    own = "alpha-beta-CROWN: torch==" if ABCROWN else "maraboupy=="
    check("status lists packages", "vehicle" in listed.lower() and own in listed, listed[:300])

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
    check("unknown solver rejected", request("/verify", {**job, "solver": "sh"})[0] == 400)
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
            f"X-EasyNNV-Token: {TOKEN}\r\nX-EasyNNV-Tab: {TAB}\r\n\r\n")
    smuggle = (f"POST /verify HTTP/1.1\r\nHost: evil.example\r\nOrigin: https://evil.example\r\n"
               f"Content-Type: text/plain\r\nContent-Length: {len(good)}\r\n\r\n{good}")
    reply = raw(smuggle.encode())
    check("a rejected request's body is not run as a second request", reply.count("HTTP/1.1") == 1, reply)
    reply = raw(f"POST /verify HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: {ORIGIN}\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n".encode())
    check("chunked request bodies rejected", reply.startswith("HTTP/1.1 400"), reply)
    reply = raw(f"POST /shutdown HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nOrigin: {ORIGIN}\r\nContent-Length: 100000000\r\n\r\n".encode())
    check("large shutdown body refused before reading", reply.startswith("HTTP/1.1 413"), reply)
    reply = raw(good.replace(f"X-EasyNNV-Token: {TOKEN}", "X-EasyNNV-Token: \xff\xfe").encode("latin-1"))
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

    name = start("EASYNNV_IDLE_TIMEOUT=5")
    check("runner stops when the page goes quiet", wait_for_exit(name, 30), logs(name))

    name = start("EASYNNV_START_TIMEOUT=5", connect=False)
    check("app stops if its link is never opened", wait_for_exit(name, 30), logs(name))
finally:
    subprocess.run(["docker", "rm", "-f", name], capture_output=True)

print(f"\n{len(failures)} failure(s)" if failures else "\nAll checks passed.")
sys.exit(1 if failures else 0)
