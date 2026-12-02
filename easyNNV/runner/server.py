"""easyNNV app: serves the easyNNV page and runs `vehicle verify` for it, in one container.

Standard library only. Meant to run inside the image (see Dockerfile), started with
`docker run ... -p 127.0.0.1:8765:8765 ghcr.io/ckessler2/easynnv-runner`. At start it makes a
random key and prints a link holding it (in the URL fragment, which browsers never send); the
page opened from that link keeps the key for its tab. The app stops itself when the page goes.

Like Jupyter, everything is same-origin: the page and its API come from this server, so no
other site is allowed in (no CORS). Requests to the API need a local Host, this page's own
origin, the key and the tab's id:
  GET  /status    versions, solvers, whether a job is running. Each tab polls it as a heartbeat.
  POST /verify    JSON job; the reply streams newline-delimited JSON events while Vehicle runs.
  POST /shutdown  a tab is closing (sent by navigator.sendBeacon; body "<key> <tab id>").
Everything else is a GET for the page's files (public, read-only; only a local Host).

Only the key's SHA-256 is kept, so the key is not in the environment, where code running in a
job could read it.
"""

import base64
import hashlib
import hmac
import importlib.metadata
import json
import os
import platform
import queue
import re
import secrets
import select
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN_SHA256 = ""  # set in main(): the SHA-256 of the key in the printed link
HOST_PORT = os.environ.get("EASYNNV_HOST_PORT", "8765")  # the port as published on the host
HOSTS = {f"127.0.0.1:{HOST_PORT}", f"localhost:{HOST_PORT}"}
ORIGINS = {f"http://127.0.0.1:{HOST_PORT}", f"http://localhost:{HOST_PORT}"}  # this page only
SITE = os.path.realpath(os.environ.get("EASYNNV_SITE", "/app/site"))  # the page's files
VENDOR = os.path.realpath(os.environ.get("EASYNNV_VENDOR", "/app/vendor"))  # its libraries
# The page loads its libraries from jsDelivr on the public site; here they come from the image,
# so the page and its libraries work offline (only tutorial examples are fetched, from GitHub).
CDN = b"https://cdn.jsdelivr.net/npm/"
SITE_TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
              ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
              ".vcl": "text/plain; charset=utf-8", ".onnx": "application/octet-stream",
              ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm"}
START_TIMEOUT = float(os.environ.get("EASYNNV_START_TIMEOUT", "600"))  # to open the link at first
IDLE_TIMEOUT = float(os.environ.get("EASYNNV_IDLE_TIMEOUT", "120"))  # seconds without a tab
SHUTDOWN_GRACE = 10.0  # after the last tab closes, a reloaded page has this long to reconnect
MAX_TIMEOUT = int(os.environ.get("EASYNNV_MAX_TIMEOUT", "3600"))
# 200 MB of files per run, all together; the page sends them base64-encoded (4/3 larger) in one JSON body.
MAX_FILES_MB = int(os.environ.get("EASYNNV_MAX_BODY_MB", "200"))
MAX_BODY = (MAX_FILES_MB * 4 // 3 + 2) * 1024 * 1024
MAX_CONNECTIONS = 32
SOCKET_TIMEOUT = 20  # seconds a connection may stall while sending a request or receiving output
KEEPALIVE = 2.0  # seconds between keep-alive events while a job runs
IN_CONTAINER = os.environ.get("EASYNNV_CONTAINER") == "1"  # set by the image; enables full clean-up
ABCROWN = "/opt/abcrown/vehicle-abcrown"  # only in the image's abcrown variant (see the Dockerfile)

NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_']{0,63}")
EXTENSION = re.compile(r"[a-z0-9]{1,8}")
TAB = re.compile(r"[0-9a-f]{8,32}")
LENGTH = re.compile(r"[0-9]{1,10}")
ANSI = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")  # terminal colour codes in Vehicle's output
PARAMETER_VALUE = re.compile(r"-?[0-9]+(\.[0-9]+)?([eE]-?[0-9]+)?|True|False")

# --- page tabs and the runner's lifetime -------------------------------------------------------

state = threading.Lock()
tabs = {}  # tab id -> when it was last heard from
deadline = time.monotonic() + START_TIMEOUT  # exit at this time if no tab is open and no job runs
job_lock = threading.Lock()
current = None  # (process, folder) of the running job


def tab_seen(tab):
    global deadline
    with state:
        tabs[tab] = time.monotonic()
        deadline = None


def tab_closed(tab):
    global deadline
    with state:
        tabs.pop(tab, None)
        if not tabs:
            deadline = time.monotonic() + SHUTDOWN_GRACE


def check_token(value):
    if not isinstance(value, str) or not value.isascii():
        return False
    return bool(TOKEN_SHA256) and hmac.compare_digest(hashlib.sha256(value.encode()).hexdigest(), TOKEN_SHA256)


def abcrown_version():
    """alpha-beta-CROWN's version and commit, if this image has it (see the Dockerfile)."""
    try:
        with open("/opt/abcrown/version", encoding="utf-8") as v, open("/opt/abcrown/commit", encoding="utf-8") as c:
            return {"abcrown": v.read().strip(), "abcrownCommit": c.read().strip()}
    except OSError:
        return {}


GPU_CHECK = """
import json, torch
out = {"available": torch.cuda.is_available()}
if out["available"]:
    major, minor = torch.cuda.get_device_capability(0)
    out.update(name=torch.cuda.get_device_name(0), arch=f"sm_{major}{minor}", built=torch.cuda.get_arch_list(),
               memory=round(torch.cuda.get_device_properties(0).total_memory / 2**30, 1))
print(json.dumps(out))
"""


def arch_supported(arch, built):
    """Can a GPU of this architecture (sm_61) run a PyTorch built for these (sm_60, compute_90, ...)?
    CUDA binaries run on the same major version with an equal or higher minor version (sm_60 code
    on an sm_61 GPU), and PTX (compute_XY) on any GPU at least that new."""
    def version(name):
        digits = name.split("_")[-1]
        return int(digits[:-1]), int(digits[-1])
    major, minor = version(arch)
    for target in built:
        t_major, t_minor = version(target)
        if target.startswith("sm_") and t_major == major and t_minor <= minor:
            return True
        if target.startswith("compute_") and (t_major, t_minor) <= (major, minor):
            return True
    return False


def gpu_check():
    """In the abcrown-gpu image: can alpha-beta-CROWN's PyTorch use the container's GPU? A GPU that
    Docker passes in may still be too old (or too new) for the CUDA build of PyTorch. Sets
    EASYNNV_DEVICE (cuda or cpu), which the adapter (vehicle-abcrown) inherits through Vehicle."""
    result = {"gpu": False}
    if os.environ.get("EASYNNV_VARIANT") != "abcrown-gpu":
        return result
    if not (os.path.exists("/dev/nvidiactl") or os.path.exists("/dev/dxg")):
        result["gpuNote"] = "no GPU was passed to the container (start it with --gpus all)"
    else:
        try:
            done = subprocess.run(["/opt/abcrown/venv/bin/python", "-c", GPU_CHECK], capture_output=True,
                                  text=True, timeout=120)
            found = json.loads(done.stdout.strip().splitlines()[-1])
        except Exception as error:  # noqa: BLE001 - report, fall back to the CPU
            found = {"available": False, "error": str(error)}
        if not found.get("available"):
            result["gpuNote"] = "PyTorch cannot reach the GPU (is the NVIDIA driver installed and recent?)"
        elif not arch_supported(found["arch"], found["built"]):
            result["gpuName"] = found["name"]
            result["gpuNote"] = (f"{found['name']} ({found['arch']}) is not supported by this PyTorch build "
                                 f"(it supports {', '.join(found['built'])})")
        else:
            result.update(gpu=True, gpuName=found["name"], gpuMemoryGB=found.get("memory"))
    os.environ["EASYNNV_DEVICE"] = "cuda" if result["gpu"] else "cpu"
    return result


GPU = gpu_check()


def versions():
    def run(*args):
        try:
            return subprocess.run(args, capture_output=True, text=True, timeout=30).stdout.strip()
        except Exception as error:  # noqa: BLE001 - report, don't crash
            return f"unavailable ({error})"

    def package(name):
        try:
            return importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            return "not installed"

    return {
        "vehicle": run("vehicle", "--version"),
        **({"maraboupy": package("maraboupy")} if shutil.which("Marabou") else {}),
        **abcrown_version(),
        "variant": os.environ.get("EASYNNV_VARIANT", "marabou"),
        # Whether alpha-beta-CROWN runs on an NVIDIA GPU, and why not (see gpu_check).
        **GPU,
        "python": platform.python_version(),
        "image": os.environ.get("EASYNNV_IMAGE_REVISION", "unknown"),
        "packages": packages(),
    }


def packages():
    """Every installed package and version (pip freeze at build time), for reproducible records."""
    found = []
    for path, prefix in (("/app/packages.txt", ""), ("/opt/abcrown/packages.txt", "alpha-beta-CROWN: ")):
        try:
            with open(path) as handle:
                found += [prefix + line.strip() for line in handle if "==" in line]
        except OSError:
            pass
    return found


VERSIONS = versions()


def limits():
    """The container's memory and CPU limits (cgroup v2, or v1 on older systems), for run records."""
    def read(*paths):
        for path in paths:
            try:
                with open(path) as handle:
                    return handle.read().split()
            except OSError:
                pass
        return None

    memory = read("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes")
    cpu = read("/sys/fs/cgroup/cpu.max")
    if cpu is None:  # v1: quota and period in two files
        quota, period = read("/sys/fs/cgroup/cpu/cpu.cfs_quota_us"), read("/sys/fs/cgroup/cpu/cpu.cfs_period_us")
        cpu = [quota[0], period[0]] if quota and period else None
    unlimited = 2**60  # v1 reports "no limit" as a huge number
    return {
        "memoryGB": round(int(memory[0]) / 2**30, 2) if memory and memory[0].isdigit() and int(memory[0]) < unlimited else None,
        "cpus": round(int(cpu[0]) / int(cpu[1]), 2) if cpu and cpu[0].isdigit() and int(cpu[1]) > 0 else None,
    }


LIMITS = limits()

# --- jobs --------------------------------------------------------------------------------------


class JobError(ValueError):
    pass


# Marabou options a job may set (name -> (flag, check)); anything else is refused.
def _int(low, high):
    return lambda v: isinstance(v, int) and not isinstance(v, bool) and low <= v <= high


MARABOU_OPTIONS = {
    "workers": ("--num-workers", _int(1, 64)),
    "queryTimeout": ("--timeout", _int(0, 86400)),
    "seed": ("--seed", _int(0, 2**31)),
    "tightening": ("--tightening-strategy", lambda v: v in ("deeppoly", "sbt", "none")),
    "snc": ("--snc", lambda v: isinstance(v, bool)),
}
ABCROWN_OPTIONS = {
    "queryTimeout": ("--timeout", _int(1, 86400)),
    "batchSize": ("--batch_size", _int(1, 1_000_000)),  # parallel branch-and-bound splits
    "seed": ("--seed", _int(0, 2**31)),
}

# Name in requests -> how Vehicle runs it: executable, query format (for Compile), allowed options.
# Only the solvers this image has are offered: Marabou in the marabou variant, alpha-beta-CROWN in
# the abcrown variant (see the Dockerfile).
SOLVERS = {}
if shutil.which("Marabou"):
    SOLVERS["Marabou"] = {"executable": "Marabou", "format": "MarabouQueries", "options": MARABOU_OPTIONS}
if os.access(ABCROWN, os.X_OK):
    SOLVERS["alpha-beta-CROWN"] = {"executable": ABCROWN, "format": "VNNLibQueries", "options": ABCROWN_OPTIONS}


def solver_args(options, allowed=MARABOU_OPTIONS):
    """Validated solver options as one --solver-args string ("" if none)."""
    if options is None:
        return ""
    if not isinstance(options, dict):
        raise JobError("solverOptions must be an object")
    parts = []
    for name, value in options.items():
        if name not in allowed or not allowed[name][1](value):
            raise JobError(f"invalid solver option {name}")
        flag = allowed[name][0]
        if isinstance(value, bool):
            if value:
                parts.append(flag)
        else:
            parts.extend([flag, str(value)])
    return " ".join(parts)


def build_command(job, folder, mode="verify"):
    """Validate a job and write its files. Returns the arguments for `vehicle --json verify`
    (mode "verify") or `vehicle compile queries` (mode "compile"); either writes the queries and
    plans to `cache` in the job's folder."""
    if not isinstance(job, dict):
        raise JobError("the job must be a JSON object")
    solver = job.get("solver", next(iter(SOLVERS), "Marabou"))
    if solver not in SOLVERS:
        raise JobError(f"unknown solver; available: {', '.join(SOLVERS)}")
    spec = job.get("specification")
    if not isinstance(spec, str) or not spec.strip():
        raise JobError("the specification is missing")
    with open(os.path.join(folder, "spec.vcl"), "w", encoding="utf-8") as f:
        f.write(spec)
    if mode == "compile":
        args = ["vehicle", "compile", "queries", "--format", SOLVERS[solver]["format"], "--specification",
                "spec.vcl", "--output", "cache"]
    else:
        args = ["vehicle", "--json", "verify", "--specification", "spec.vcl", "--solver", SOLVERS[solver]["executable"],
                "--cache", "cache"]
        extra = solver_args(job.get("solverOptions"), SOLVERS[solver]["options"])
        if extra:
            args.extend(["--solver-args", extra])

    def files(kind, flag):
        entries = job.get(kind, {})
        if not isinstance(entries, dict):
            raise JobError(f"{kind} must be an object of name -> file")
        for i, (name, entry) in enumerate(entries.items()):
            if not NAME.fullmatch(name):
                raise JobError(f"invalid {kind[:-1]} name")
            if not isinstance(entry, dict) or not isinstance(entry.get("data"), str):
                raise JobError(f"{kind[:-1]} {name} needs base64 'data'")
            extension = entry.get("extension", "onnx" if kind == "networks" else "")
            if not isinstance(extension, str) or not EXTENSION.fullmatch(extension):
                raise JobError(f"invalid file extension for {name}")
            if kind == "datasets" and extension != "idx":
                raise JobError(f"dataset {name}: Vehicle reads datasets only as IDX files (.idx)")
            filename = f"{kind}-{i}.{extension}"  # the runner chooses every file name
            try:
                data = base64.b64decode(entry["data"], validate=True)
            except ValueError as error:
                raise JobError(f"{kind[:-1]} {name}: invalid base64") from error
            with open(os.path.join(folder, filename), "wb") as f:
                f.write(data)
            args.extend([flag, f"{name}:{filename}"])

    files("networks", "--network")
    files("datasets", "--dataset")
    parameters = job.get("parameters", {})
    if not isinstance(parameters, dict):
        raise JobError("parameters must be an object of name -> value")
    for name, value in parameters.items():
        if not isinstance(value, (str, int, float)) or isinstance(value, bool):
            raise JobError(f"invalid value for parameter {name}")
        value = str(value)
        if not NAME.fullmatch(name) or not PARAMETER_VALUE.fullmatch(value):
            raise JobError("invalid parameter name or value")
        args.extend(["--parameter", f"{name}:{value}"])
    properties = job.get("properties", [])
    if not isinstance(properties, list) or not all(isinstance(p, str) and NAME.fullmatch(p) for p in properties):
        raise JobError("properties must be a list of property names")
    for name in properties:
        args.extend(["--declaration" if mode == "compile" else "--property", name])
    timeout = job.get("timeout", 600)
    if not isinstance(timeout, int) or isinstance(timeout, bool) or not 1 <= timeout <= MAX_TIMEOUT:
        raise JobError(f"timeout must be a whole number of seconds from 1 to {MAX_TIMEOUT}")
    return args, timeout


def clean_up(process, folder):
    """Kill everything a job started and remove its files."""
    try:
        os.killpg(process.pid, signal.SIGKILL)  # Vehicle and every solver process it started
    except ProcessLookupError:
        pass
    if IN_CONTAINER:
        # Processes that left the job's process group, too. In the container every other process
        # of this user belongs to a job; kill(-1) spares this process and PID 1.
        try:
            os.kill(-1, signal.SIGKILL)
        except ProcessLookupError:
            pass
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        pass
    shutil.rmtree(folder, ignore_errors=True)
    if IN_CONTAINER:  # anything a job left elsewhere in /tmp
        tmp = tempfile.gettempdir()
        for entry in os.listdir(tmp):
            path = os.path.join(tmp, entry)
            if os.path.isdir(path) and not os.path.islink(path):
                shutil.rmtree(path, ignore_errors=True)
            else:
                try:
                    os.remove(path)
                except OSError:
                    pass


# --- HTTP --------------------------------------------------------------------------------------


def printable(text):
    """Escape control characters, so requests cannot write terminal escape codes to the log."""
    return text.encode("unicode_escape").decode("ascii")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "easyNNV-runner"
    sys_version = ""
    timeout = SOCKET_TIMEOUT

    def log_message(self, fmt, *args):  # one line per request, no request bodies
        line = f"{getattr(self, 'command', '-')} {getattr(self, 'path', '-')} -> {fmt % args}"
        sys.stderr.write(printable(line) + "\n")

    def handle_expect_100(self):
        return True  # never answer "100 Continue" before the checks

    # --- checks ---------------------------------------------------------------

    def header(self, name):
        """The header's value if it was sent exactly once, else None."""
        values = self.headers.get_all(name) or []
        return values[0] if len(values) == 1 else None

    def allowed(self, need_token=True):
        """Reject before doing any work. Returns True if the request may proceed."""
        if self.header("Host") not in HOSTS:  # defeats DNS rebinding
            self.reply(403, {"error": "wrong Host"})
            return False
        # Only this page: browsers send its Origin, except on same-origin GETs, which carry
        # Sec-Fetch-Site: same-origin instead (a header pages cannot set). Other sites are refused.
        same_origin = self.header("Origin") is None and self.header("Sec-Fetch-Site") == "same-origin"
        if not same_origin and self.header("Origin") not in ORIGINS:
            self.reply(403, {"error": "origin not allowed"})
            return False
        if self.headers.get("Transfer-Encoding") is not None:
            self.reply(400, {"error": "send a Content-Length, not chunked data"})
            return False
        if need_token:
            if not check_token(self.header("X-EasyNNV-Token")):
                self.reply(401, {"error": "wrong or missing token"})
                return False
            if not TAB.fullmatch(self.header("X-EasyNNV-Tab") or ""):
                self.reply(400, {"error": "missing tab id"})
                return False
        return True

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)  # never any CORS headers: other sites cannot read replies
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if status >= 400:
            # Unread request bytes must never be parsed as another request on this connection.
            self.send_header("Connection", "close")
            self.close_connection = True
        self.end_headers()
        self.wfile.write(data)

    def body_length(self, limit):
        """The declared body length if it is valid and at most `limit`, else None (after replying)."""
        length = self.headers.get("Content-Length")
        if length is None or not LENGTH.fullmatch(length):
            self.reply(411, {"error": "Content-Length required"})
            return None
        if int(length) > limit:
            self.reply(413, {"error": f"request larger than {limit} bytes"})
            return None
        return int(length)

    def client_gone(self):
        """True if the page has closed its side of the connection."""
        try:
            readable, _, _ = select.select([self.connection], [], [], 0)
            return bool(readable) and self.connection.recv(1, socket.MSG_PEEK) == b""
        except OSError:
            return True

    def serve_site(self):
        """The page's own files (public, read-only): no key needed, but the Host is checked."""
        if self.header("Host") not in HOSTS:
            return self.reply(403, {"error": "wrong Host"})
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path in ("", "/"):
            path = "/index.html"
        root, rest = (VENDOR, path[len("/vendor/"):]) if path.startswith("/vendor/") else (SITE, path.lstrip("/"))
        file = os.path.realpath(os.path.join(root, rest))
        kind = SITE_TYPES.get(os.path.splitext(file)[1])
        if not file.startswith(root + os.sep) or kind is None or not os.path.isfile(file):
            return self.reply(404, {"error": "not found"})
        with open(file, "rb") as handle:
            data = handle.read()
        if root == SITE and kind.startswith("text/"):
            data = data.replace(CDN, b"/vendor/npm/")
            if path == "/index.html":  # tells the page it is the app, not the public site
                data = data.replace(b"<html ", b'<html data-app="1" ', 1)
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(data)

    # --- endpoints ------------------------------------------------------------

    def do_OPTIONS(self):  # a CORS preflight: only other sites send these, and they are refused
        self.reply(403, {"error": "origin not allowed"})

    def do_GET(self):
        if self.path != "/status":
            return self.serve_site()
        if not self.allowed():
            return
        if self.path != "/status":
            return self.reply(404, {"error": "not found"})
        tab_seen(self.header("X-EasyNNV-Tab"))
        self.reply(200, {"versions": VERSIONS, "solvers": list(SOLVERS), "busy": job_lock.locked(),
                         "maxTimeout": MAX_TIMEOUT, "idleTimeout": IDLE_TIMEOUT, "limits": LIMITS,
                         "maxFilesMB": MAX_FILES_MB})

    def do_POST(self):
        if self.path == "/shutdown":
            # Sent with navigator.sendBeacon, which cannot set headers: the body is "<token> <tab>".
            if not self.allowed(need_token=False):
                return
            length = self.body_length(256)
            if length is None:
                return
            parts = self.rfile.read(length).decode("ascii", "replace").split()
            if len(parts) != 2 or not check_token(parts[0]) or not TAB.fullmatch(parts[1]):
                return self.reply(401, {"error": "wrong or missing token"})
            tab_closed(parts[1])
            return self.reply(200, {"closed": True})
        if not self.allowed():
            return
        if self.path not in ("/verify", "/compile"):
            return self.reply(404, {"error": "not found"})
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            return self.reply(415, {"error": "send application/json"})
        tab = self.header("X-EasyNNV-Tab")
        tab_seen(tab)
        length = self.body_length(MAX_BODY)
        if length is None:
            return
        if not job_lock.acquire(blocking=False):  # before reading: one upload at a time
            return self.reply(409, {"error": "a job is already running"})
        try:
            self.run_job(self.rfile.read(length), tab, self.path[1:])
        finally:
            job_lock.release()

    def run_job(self, body, tab, mode):
        """Run `vehicle --json verify` or `vehicle compile queries` and stream newline-delimited JSON:
        started; output (Vehicle's warnings and errors, as text); vehicle (each JSON event of a
        verification); plan (each property's query tree, as soon as Vehicle writes it); queries
        (compile only: the query files); assignments (counterexamples and witnesses, as IDX in
        base64); done."""
        global current
        folder = tempfile.mkdtemp(prefix="job-")
        try:
            job = json.loads(body)
            args, timeout = build_command(job, folder, mode)
        except (ValueError, TypeError, OverflowError, RecursionError) as error:  # incl. JobError
            shutil.rmtree(folder, ignore_errors=True)
            return self.reply(400, {"error": str(error) if isinstance(error, JobError) else "invalid JSON"})
        except OSError:  # e.g. the temporary space is full
            shutil.rmtree(folder, ignore_errors=True)
            return self.reply(507, {"error": "could not store the job's files"})

        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()

        def send(event):
            # A closed page makes this raise (directly, or on the next write): the job is then killed.
            if self.client_gone():
                raise ConnectionResetError("the page closed the connection")
            data = (json.dumps(event) + "\n").encode()
            self.wfile.write(f"{len(data):x}\r\n".encode() + data + b"\r\n")
            self.wfile.flush()
            tab_seen(tab)

        process = subprocess.Popen(
            args, cwd=folder, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            stdin=subprocess.DEVNULL, start_new_session=True,
        )
        current = (process, folder)
        lines = queue.Queue()
        events = JsonStream()
        errors = JsonStream()  # with --json, Vehicle reports its errors as JSON on stderr

        def read(stream, kind):
            for raw in stream:
                lines.put((kind, raw.decode("utf-8", "replace")))
            lines.put((kind, None))

        threading.Thread(target=read, args=(process.stdout, "stdout"), daemon=True).start()
        threading.Thread(target=read, args=(process.stderr, "stderr"), daemon=True).start()
        cache = os.path.join(folder, "cache")
        plans = PlanWatcher(cache)
        started = time.monotonic()
        outcome = "finished"
        open_streams = 2
        try:
            send({"type": "started", "command": args})
            while True:
                if time.monotonic() - started > timeout:
                    outcome = "timeout"
                    break
                for plan in plans.new():
                    send(plan)
                if open_streams == 0:
                    # Output has ended; wait for the process itself, still within the time limit.
                    try:
                        process.wait(timeout=KEEPALIVE)
                        break
                    except subprocess.TimeoutExpired:
                        send({"type": "keepalive"})
                        continue
                try:
                    kind, text = lines.get(timeout=KEEPALIVE)
                except queue.Empty:
                    if process.poll() is not None:
                        break  # Vehicle has exited; anything still holding its output is killed below
                    send({"type": "keepalive"})
                    continue
                if text is None:
                    open_streams -= 1
                elif kind == "stderr":
                    for item in errors.feed(text):
                        send({"type": "output", "text": error_text(item) if isinstance(item, dict) else ANSI.sub("", item)})
                elif mode == "compile":
                    send({"type": "output", "text": ANSI.sub("", text)})
                else:
                    for item in events.feed(text):
                        send({"type": "vehicle", "event": item} if isinstance(item, dict)
                             else {"type": "output", "text": ANSI.sub("", item)})
            if outcome == "finished":
                for plan in plans.new(final=True):
                    send(plan)
                send({"type": "queries", "files": query_files(cache)})
                for event in assignments(cache):
                    send(event)
            clean_up(process, folder)
            send({"type": "done", "outcome": outcome,
                  "exitCode": process.returncode if outcome == "finished" else None,
                  "seconds": round(time.monotonic() - started, 2)})
            self.wfile.write(b"0\r\n\r\n")
        except OSError:  # the page went away, or stopped reading for SOCKET_TIMEOUT seconds
            self.close_connection = True
        finally:
            clean_up(process, folder)
            current = None


# --- reading Vehicle's results -----------------------------------------------------------------

MAX_QUERY_TEXT = 64 * 1024  # characters of each query file sent to the page
MAX_QUERIES_TOTAL = 16 * 1024 * 1024  # characters of query files in all
MAX_ASSIGNMENT = 4 * 1024 * 1024  # bytes of each counterexample file


class JsonStream:
    """Splits Vehicle's --json output (pretty-printed objects, one after another) into objects;
    anything that is not JSON is passed on as text."""

    def __init__(self):
        self.buffer = ""
        self.decoder = json.JSONDecoder()

    def feed(self, text):
        self.buffer += text
        items = []
        while True:
            stripped = self.buffer.lstrip()
            if not stripped:
                self.buffer = ""
                return items
            if stripped[0] != "{":
                line, _, rest = stripped.partition("\n")
                if not _ and not rest:
                    self.buffer = stripped  # wait for the rest of the line
                    return items
                items.append(line + "\n")
                self.buffer = rest
                continue
            try:
                obj, end = self.decoder.raw_decode(stripped)
            except ValueError:
                self.buffer = stripped  # an object still arriving
                return items
            items.append(obj)
            self.buffer = stripped[end:]


def error_text(error):
    """Vehicle's JSON error, as the text it prints without --json."""
    lines = [f"Error: {error.get('problem') or error.get('tag') or 'unknown error'}"]
    if error.get("fix"):
        lines.append(f"Fix: {error['fix']}")
    return "\n".join(lines) + "\n"


def plan_tree(item, counter):
    """A property's verification plan, reduced to its structure: and / or / query nodes, with
    the query files' numbers (1, 2, … in the order Vehicle numbers them)."""
    tag = item.get("tag")
    contents = item.get("contents", {})
    if tag == "Disjunct":
        return {"kind": "or", "children": [plan_tree(x, counter) for x in contents.get("unDisjunctAll", [])]}
    if tag == "Conjunct":
        return {"kind": "and", "children": [plan_tree(x, counter) for x in contents.get("unConjunctAll", [])]}
    if tag == "Query":
        # Vehicle 0.30+ gives each query its address; older versions only list them in order.
        ids = sorted(set(query_ids(contents)))
        if not ids:
            count = len(contents.get("queries", {}).get("unDisjunctAll", []))
            ids = list(range(counter[0] + 1, counter[0] + count + 1))
        counter[0] = max([counter[0], *ids])
        counter[1] += len(ids)
        return {"kind": "query", "negated": bool(contents.get("negated")), "ids": ids}
    return {"kind": "unknown"}


def query_ids(item):
    """The queryID of every queryAddress inside a plan's Query node."""
    if isinstance(item, dict):
        address = item.get("queryAddress")
        if isinstance(address, dict) and isinstance(address.get("queryID"), int):
            return [address["queryID"]]
        return [i for value in item.values() for i in query_ids(value)]
    if isinstance(item, list):
        return [i for value in item for i in query_ids(value)]
    return []


def read_plan(path):
    with open(path, encoding="utf-8") as handle:
        plan = json.load(handle)
    meta = plan.get("propertyPlan") or plan.get("queryMetaData") or {}  # 0.30+ / earlier
    if meta.get("tag") == "Trivial":
        return {"kind": "trivial", "value": bool(meta.get("contents"))}, 0
    counter = [0, 0]  # highest query number so far, number of queries
    tree = plan_tree(meta.get("contents", {}), counter)
    return tree, counter[1]


def property_key(prefix):
    """A property's key as Vehicle prints it (robust!3) from its file prefix (robust-3): Vehicle 0.30
    names files with "-" between the name and the dataset indices, and prints them with "!". Both
    list the indices in the same (reversed) order, and names cannot contain "-"."""
    name, *indices = prefix.split("-")
    return "!".join([name, *indices]) if all(i.isdigit() for i in indices) else prefix


class PlanWatcher:
    """Reports each property's plan once Vehicle has written it (its size has stopped changing)."""

    def __init__(self, cache):
        self.cache = cache
        self.sizes = {}
        self.sent = set()

    def new(self, final=False):
        found = []
        try:
            names = sorted(n for n in os.listdir(self.cache) if n.endswith(".vcl-plan"))
        except OSError:
            return found
        for name in names:
            if name in self.sent:
                continue
            path = os.path.join(self.cache, name)
            try:
                size = os.path.getsize(path)
            except OSError:
                continue
            if final or self.sizes.get(name) == size:
                try:
                    tree, count = read_plan(path)
                except (OSError, ValueError, RecursionError):
                    continue
                self.sent.add(name)
                found.append({"type": "plan", "property": property_key(name[: -len(".vcl-plan")]), "tree": tree,
                              "queries": count})
            self.sizes[name] = size
        return found


def query_files(cache):
    """The query files Vehicle wrote ({property!index: {number: text}}), within size limits."""
    files = {}
    total = 0
    pattern = re.compile(r"(.+)-query(\d+)\.txt")
    try:
        names = sorted(os.listdir(cache))
    except OSError:
        return files
    for name in names:
        match = pattern.fullmatch(name)
        if not match:
            continue
        with open(os.path.join(cache, name), encoding="utf-8", errors="replace") as handle:
            text = handle.read(MAX_QUERY_TEXT + 1)
        if total + len(text) > MAX_QUERIES_TOTAL:
            text = ""
        total += len(text)
        if len(text) > MAX_QUERY_TEXT:
            text = text[:MAX_QUERY_TEXT] + "\n… (cut here; the full file is larger)"
        files.setdefault(property_key(match.group(1)), {})[match.group(2)] = text
    return files


def assignments(cache):
    """Counterexamples and witnesses Vehicle saved (one IDX file per variable), as events."""
    try:
        names = sorted(n for n in os.listdir(cache) if n.endswith("-assignments"))
    except OSError:
        return []
    events = []
    for name in names:
        folder = os.path.join(cache, name)
        variables = {}
        for variable in sorted(os.listdir(folder)):
            path = os.path.join(folder, variable)
            if os.path.isfile(path) and os.path.getsize(path) <= MAX_ASSIGNMENT:
                with open(path, "rb") as handle:
                    variables[variable.strip('"')] = base64.b64encode(handle.read()).decode()
        events.append({"type": "assignments", "property": name[: -len("-assignments")], "variables": variables})
    return events


class Server(ThreadingHTTPServer):
    """At most MAX_CONNECTIONS at once; further connections are closed at once."""

    daemon_threads = True

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.slots = threading.BoundedSemaphore(MAX_CONNECTIONS)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()


def watchdog():
    """Stop the runner when no page is left: the last tab closed, or none was heard from for a while."""
    global deadline
    while True:
        time.sleep(1)
        now = time.monotonic()
        with state:
            for tab, seen in list(tabs.items()):
                if now - seen > IDLE_TIMEOUT:
                    del tabs[tab]
                    if not tabs:
                        deadline = now
            stop = not tabs and deadline is not None and now >= deadline and not job_lock.locked()
        if stop:
            print("No easyNNV page is open: stopping the runner.", flush=True)
            if current is not None:
                clean_up(*current)
            os._exit(0)


def main():
    global TOKEN_SHA256
    if not os.path.isfile(os.path.join(SITE, "index.html")):
        sys.exit(f"The page's files are missing from {SITE}: use the easyNNV image.")
    if os.geteuid() == 0:
        print("Warning: running as root. Use the easyNNV image, which runs as an unprivileged user.")
    server = Server(("0.0.0.0", 8765), Handler)  # Docker publishes it on 127.0.0.1 only
    key = secrets.token_hex(16)
    TOKEN_SHA256 = hashlib.sha256(key.encode()).hexdigest()
    link = f"http://127.0.0.1:{HOST_PORT}/#/verify?token={key}"
    del key
    threading.Thread(target=watchdog, daemon=True).start()
    tools = f"Vehicle {VERSIONS['vehicle']}"
    if "maraboupy" in VERSIONS:
        tools += f", Marabou {VERSIONS['maraboupy']}"
    if "abcrown" in VERSIONS:
        tools += f", alpha-beta-CROWN {VERSIONS['abcrown']} on the {'GPU' if VERSIONS['gpu'] else 'CPU'}"
    if VERSIONS["gpu"]:
        tools = tools.replace(" on the GPU", f" on the GPU ({VERSIONS['gpuName']})")
    if VERSIONS["variant"] == "abcrown-gpu" and not VERSIONS["gpu"]:
        print(f"Warning: {VERSIONS.get('gpuNote', 'no usable GPU')}, so alpha-beta-CROWN will run on the CPU.",
              flush=True)
    print(f"easyNNV is ready ({tools}). Open:\n\n"
          f"    {link}\n\nThe link holds a key that works until easyNNV stops. It stops when you close its tab, or press Ctrl+C.",
          flush=True)
    del link
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
