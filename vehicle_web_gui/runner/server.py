"""vehicle_web_gui app: serves the vehicle_web_gui page and runs `vehicle verify` for it, in one container.

Standard library only. Meant to run inside the image (see Dockerfile), started with
`docker run ... -p 127.0.0.1:8765:8765 ghcr.io/ckessler2/vehicle-web-gui`. At start it makes a
random key and prints a link holding it (in the URL fragment, which browsers never send); the
page opened from that link keeps the key for its tab. The app stops itself when the page goes.
Given a command instead (`docker run ... IMAGE vehicle verify ...`), the image runs that command
and exits: the command-line mode, for scripts and CI.

Like Jupyter, everything is same-origin: the page and its API come from this server, so no
other site is allowed in (no CORS). Requests to the API need a local Host, this page's own
origin, the key and the tab's id:
  GET  /status    versions, limits, whether a job is running. Each tab polls it as a heartbeat.
  POST /verify    JSON job; the reply streams newline-delimited JSON events while Vehicle runs.
                  Its mode: verify, compile (queries only) or train (the `train` image, train.py).
  GET  /files     the .vcl, .onnx and .idx files in your folder, if one is mounted at /work.
  GET  /file?path=…  one of those files. PUT /file?path=… saves a .vcl or .onnx file there.
  POST /shutdown  a tab is closing (sent by navigator.sendBeacon; body "<key> <tab id>").
Everything else is a GET for the page's files (public, read-only; only a local Host).

Only the key's SHA-256 is kept, so the key is not in the environment, where code running in a
job could read it.
"""

import base64
import hashlib
import hmac
import importlib.metadata
import importlib.util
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
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Command-line mode: run the given command (e.g. vehicle verify ...) instead of the app.
if __name__ == "__main__" and len(sys.argv) > 1:
    try:
        os.execvp(sys.argv[1], sys.argv[1:])
    except OSError as error:
        sys.exit(f"Cannot run {sys.argv[1]}: {error.strerror}")

TOKEN_SHA256 = ""  # set in main(): the SHA-256 of the key in the printed link
HOST_PORT = os.environ.get("VEHICLE_WEB_GUI_HOST_PORT", "8765")  # the port as published on the host
HOSTS = {f"127.0.0.1:{HOST_PORT}", f"localhost:{HOST_PORT}"}
ORIGINS = {f"http://127.0.0.1:{HOST_PORT}", f"http://localhost:{HOST_PORT}"}  # this page only
SITE = os.path.realpath(os.environ.get("VEHICLE_WEB_GUI_SITE", "/app/site"))  # the page's files
SITE_TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
              ".css": "text/css; charset=utf-8",
              ".vcl": "text/plain; charset=utf-8", ".onnx": "application/octet-stream", ".idx": "application/octet-stream",
              ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
              ".woff2": "font/woff2"}
START_TIMEOUT = float(os.environ.get("VEHICLE_WEB_GUI_START_TIMEOUT", "600"))  # to open the link at first
IDLE_TIMEOUT = float(os.environ.get("VEHICLE_WEB_GUI_IDLE_TIMEOUT", "120"))  # seconds without a tab
SHUTDOWN_GRACE = 10.0  # after the last tab closes, a reloaded page has this long to reconnect
MAX_TIMEOUT = int(os.environ.get("VEHICLE_WEB_GUI_MAX_TIMEOUT", "3600"))
# 200 MB of files per run, all together; the page sends them base64-encoded (4/3 larger) in one JSON body.
MAX_FILES_MB = int(os.environ.get("VEHICLE_WEB_GUI_MAX_BODY_MB", "200"))
MAX_BODY = (MAX_FILES_MB * 4 // 3 + 2) * 1024 * 1024
MAX_CONNECTIONS = 32
SOCKET_TIMEOUT = 20  # seconds a connection may stall while sending a request or receiving output
KEEPALIVE = 2.0  # seconds between keep-alive events while a job runs
IN_CONTAINER = os.environ.get("VEHICLE_WEB_GUI_CONTAINER") == "1"  # set by the image; enables full clean-up
# Your folder: mounted with -v "${PWD}:/work" (optional). The page lists, opens and saves files there.
WORK = os.path.realpath(os.environ.get("VEHICLE_WEB_GUI_WORK", "/work"))
FOLDER_TYPES = {".vcl", ".onnx", ".idx"}  # files the page can use (it saves .vcl and .onnx)
MAX_FOLDER_FILES = 2000
MAX_FOLDER_DEPTH = 4
MAX_SAVE = 5 * 1024 * 1024  # bytes of a saved specification
TRAIN_SCRIPT = os.environ.get("VEHICLE_WEB_GUI_TRAIN", "/app/train.py")
CAN_TRAIN = os.path.isfile(TRAIN_SCRIPT) and importlib.util.find_spec("torch") is not None  # the train image
LOGICS = ("Vehicle", "DL2")  # Vehicle's differentiable logics (vehicle compile loss --logic)

NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_']{0,63}")
EXTENSION = re.compile(r"[a-z0-9]{1,8}")
TAB = re.compile(r"[0-9a-f]{8,32}")
LENGTH = re.compile(r"[0-9]{1,10}")
QUERY_FILE = re.compile(r"(.+)-query([0-9]+)\.txt")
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
        "maraboupy": package("maraboupy"),
        "torch": package("torch"),
        "python": platform.python_version(),
        "image": os.environ.get("VEHICLE_WEB_GUI_IMAGE_REVISION", "unknown"),
        "packages": packages(),
    }


def packages():
    """Every installed package and version (pip freeze at build time), for reproducible records."""
    try:
        with open("/app/packages.txt") as handle:
            return [line.strip() for line in handle if "==" in line]
    except OSError:
        return []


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


def build_command(job, folder):
    """Validate a job and write its files. Returns the arguments for `vehicle --json verify` (mode
    "verify"), which writes the plans and counterexamples to `cache` in the job's folder, or for
    `vehicle compile queries` (mode "compile"), which writes the plans and the query files there,
    or for train.py (mode "train"), which writes trained-<network>.onnx there."""
    if not isinstance(job, dict):
        raise JobError("the job must be a JSON object")
    mode = job.get("mode", "verify")
    if mode not in ("verify", "compile", "train"):
        raise JobError("mode must be verify, compile or train")
    if mode == "train" and not CAN_TRAIN:
        raise JobError("this image cannot train: use the vehicle-web-gui:train image")
    spec = job.get("specification")
    if not isinstance(spec, str) or not spec.strip():
        raise JobError("the specification is missing")
    with open(os.path.join(folder, "spec.vcl"), "w", encoding="utf-8") as f:
        f.write(spec)
    if mode == "verify":
        args = ["vehicle", "--json", "verify", "--specification", "spec.vcl", "--solver", "Marabou", "--cache", "cache"]
    elif mode == "train":
        args = ["python", "-I", TRAIN_SCRIPT, "train.json"]
        training = {"networks": {}, "datasets": {}, "parameters": {}}
    else:
        args = ["vehicle", "--json", "compile", "queries", "--format", "MarabouQueries", "--specification", "spec.vcl",
                "--output", "cache"]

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
            if mode == "train":
                training[kind][name] = filename
            else:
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
        if mode == "train":
            training["parameters"][name] = value
        else:
            args.extend(["--parameter", f"{name}:{value}"])
    properties = job.get("properties", [])
    if not isinstance(properties, list) or not all(isinstance(p, str) and NAME.fullmatch(p) for p in properties):
        raise JobError("properties must be a list of property names")
    if mode == "train":
        if not properties:
            raise JobError("training needs at least one property")
        training.update(properties=properties, **train_settings(job.get("train")))
        with open(os.path.join(folder, "train.json"), "w", encoding="utf-8") as f:
            json.dump(training, f)
    for name in properties if mode != "train" else []:
        args.extend(["--property" if mode == "verify" else "--declaration", name])
    timeout = job.get("timeout", 600)
    if not isinstance(timeout, int) or isinstance(timeout, bool) or not 1 <= timeout <= MAX_TIMEOUT:
        raise JobError(f"timeout must be a whole number of seconds from 1 to {MAX_TIMEOUT}")
    return args, timeout


def train_settings(settings):
    """The training settings of a job: epochs, batch size, learning rate and logic."""
    if not isinstance(settings, dict):
        raise JobError("training needs its settings ('train')")
    whole = lambda v, low, high: isinstance(v, int) and not isinstance(v, bool) and low <= v <= high  # noqa: E731
    if not whole(settings.get("epochs"), 1, 10000) or not whole(settings.get("batch"), 1, 100000):
        raise JobError("epochs (1 to 10000) and batch size (1 to 100000) must be whole numbers")
    rate = settings.get("learningRate")
    if not isinstance(rate, (int, float)) or isinstance(rate, bool) or not 0 < rate <= 10:
        raise JobError("the learning rate must be a number above 0, at most 10")
    if settings.get("logic") not in LOGICS:
        raise JobError(f"the logic must be one of {', '.join(LOGICS)}")
    return {"epochs": settings["epochs"], "batch": settings["batch"], "learningRate": float(rate),
            "logic": settings["logic"]}


def trained_networks(folder):
    """The networks train.py wrote (trained-<name>.onnx), as events."""
    events = []
    for entry in sorted(os.listdir(folder)):
        name = entry[len("trained-"):-len(".onnx")]
        if entry.startswith("trained-") and entry.endswith(".onnx") and NAME.fullmatch(name):
            with open(os.path.join(folder, entry), "rb") as handle:
                events.append({"type": "trained", "network": name, "data": base64.b64encode(handle.read()).decode()})
    return events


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
    server_version = "vehicle-web-gui"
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
            if not check_token(self.header("X-Vehicle-Web-Gui-Token")):
                self.reply(401, {"error": "wrong or missing token"})
                return False
            if not TAB.fullmatch(self.header("X-Vehicle-Web-Gui-Tab") or ""):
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
        file = os.path.realpath(os.path.join(SITE, path.lstrip("/")))
        kind = SITE_TYPES.get(os.path.splitext(file)[1])
        if not file.startswith(SITE + os.sep) or kind is None or not os.path.isfile(file):
            return self.reply(404, {"error": "not found"})
        with open(file, "rb") as handle:
            data = handle.read()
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
        path, _, query = self.path.partition("?")
        if path not in ("/status", "/files", "/file"):
            return self.serve_site()
        if not self.allowed():
            return
        tab_seen(self.header("X-Vehicle-Web-Gui-Tab"))
        if path == "/files":
            if not has_folder():
                return self.reply(404, {"error": "no folder mounted"})
            return self.reply(200, {"files": folder_files()})
        if path == "/file":
            return self.send_folder_file(query)
        self.reply(200, {"versions": VERSIONS, "busy": job_lock.locked(),
                         "maxTimeout": MAX_TIMEOUT, "idleTimeout": IDLE_TIMEOUT, "limits": LIMITS,
                         "maxFilesMB": MAX_FILES_MB, "folder": has_folder(), "train": CAN_TRAIN})

    def send_folder_file(self, query):
        file = folder_path(query)
        if file is None or not os.path.isfile(file):
            return self.reply(404, {"error": "no such file in your folder"})
        if os.path.getsize(file) > MAX_FILES_MB * 1024 * 1024:
            return self.reply(413, {"error": f"larger than {MAX_FILES_MB} MB"})
        try:
            with open(file, "rb") as handle:
                data = handle.read()
        except OSError:
            return self.reply(403, {"error": "cannot read this file"})
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_PUT(self):
        """Save a specification (.vcl) or a trained network (.onnx) into your folder."""
        if not self.allowed():
            return
        path, _, query = self.path.partition("?")
        if path != "/file":
            return self.reply(404, {"error": "not found"})
        tab_seen(self.header("X-Vehicle-Web-Gui-Tab"))
        file = folder_path(query)
        network = file is not None and file.endswith(".onnx")
        if file is None or not (file.endswith(".vcl") or network) or not os.path.isdir(os.path.dirname(file)):
            return self.reply(400, {"error": "only .vcl and .onnx files in your folder can be saved"})
        length = self.body_length(MAX_FILES_MB * 1024 * 1024 if network else MAX_SAVE)
        if length is None:
            return
        data = self.rfile.read(length)
        try:
            if not network:
                data.decode("utf-8")
            with open(file, "wb") as handle:
                handle.write(data)
        except UnicodeDecodeError:
            return self.reply(400, {"error": "a specification is UTF-8 text"})
        except OSError as error:
            return self.reply(403, {"error": f"cannot write there ({error.strerror})"})
        self.reply(200, {"saved": os.path.relpath(file, WORK).replace(os.sep, "/")})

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
        if self.path != "/verify":
            return self.reply(404, {"error": "not found"})
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            return self.reply(415, {"error": "send application/json"})
        tab = self.header("X-Vehicle-Web-Gui-Tab")
        tab_seen(tab)
        length = self.body_length(MAX_BODY)
        if length is None:
            return
        if not job_lock.acquire(blocking=False):  # before reading: one upload at a time
            return self.reply(409, {"error": "a job is already running"})
        try:
            self.run_job(self.rfile.read(length), tab)
        finally:
            job_lock.release()

    def run_job(self, body, tab):
        """Run `vehicle --json verify` and stream newline-delimited JSON: started; output (Vehicle's
        warnings and errors, as text); vehicle (each JSON event of a verification); train (each
        event of train.py: start, epoch, saved); trained (each trained network, base64); plan (each
        property's query tree, for the progress bar and the query graph); assignments
        (counterexamples and witnesses, as IDX in base64); query (each query's text, as Vehicle
        wrote it); done."""
        global current
        folder = tempfile.mkdtemp(prefix="job-")
        try:
            job = json.loads(body)
            args, timeout = build_command(job, folder)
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
                else:
                    for item in events.feed(text):
                        if not isinstance(item, dict):
                            send({"type": "output", "text": ANSI.sub("", item)})
                        else:
                            send({"type": "train", "event": item} if args[0] == "python" else {"type": "vehicle", "event": item})
            if outcome == "finished":
                for plan in plans.new(final=True):
                    send(plan)
                for event in assignments(cache) + query_texts(cache) + trained_networks(folder):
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


def plan_tree(item):
    """A property's plan reduced to and / or / query nodes; a query lists its query numbers."""
    tag, contents = item.get("tag"), item.get("contents")
    if tag == "NonTrivial":
        return plan_tree(contents)
    if tag == "Trivial":
        return {"kind": "trivial", "value": bool(contents)}
    if tag in ("Conjunct", "Disjunct"):
        children = contents.get("unConjunctAll" if tag == "Conjunct" else "unDisjunctAll", [])
        return {"kind": "and" if tag == "Conjunct" else "or", "children": [plan_tree(c) for c in children]}
    if tag == "Query":
        ids = set()

        def walk(value):
            if isinstance(value, dict):
                address = value.get("queryAddress")
                if isinstance(address, dict) and isinstance(address.get("queryID"), int):
                    ids.add(address["queryID"])
                value = list(value.values())
            if isinstance(value, list):
                for v in value:
                    walk(v)

        walk(contents)
        return {"kind": "query", "negated": bool(contents.get("negated")), "ids": sorted(ids)}
    return {"kind": "unknown"}


def read_plan(path):
    """A property's plan as (tree, number of queries, negated): negated unless every query looks
    for a witness, so the page can say "counterexample" or "witness"."""
    with open(path, encoding="utf-8") as handle:
        tree = plan_tree(json.load(handle).get("propertyPlan", {}))
    queries = []

    def collect(node):
        if node["kind"] == "query":
            queries.append(node)
        for child in node.get("children", []):
            collect(child)

    collect(tree)
    return tree, sum(len(q["ids"]) for q in queries), not queries or any(q["negated"] for q in queries)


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
                    tree, count, negated = read_plan(path)
                except (OSError, ValueError, RecursionError):
                    continue
                self.sent.add(name)
                found.append({"type": "plan", "property": property_key(name[: -len(".vcl-plan")]),
                              "tree": tree, "queries": count, "negated": negated})
            self.sizes[name] = size
        return found


MAX_QUERY_TEXT = 200_000  # characters of each query file sent to the page
MAX_QUERY_TOTAL = 20_000_000  # characters of query files in all


def query_texts(cache):
    """The query files `vehicle compile queries` wrote (robust-3-query2.txt), as events."""
    try:
        names = sorted(n for n in os.listdir(cache) if QUERY_FILE.fullmatch(n))
    except OSError:
        return []
    events, total = [], 0
    for name in names:
        prefix, number = QUERY_FILE.fullmatch(name).groups()
        try:
            with open(os.path.join(cache, name), encoding="utf-8", errors="replace") as handle:
                text = handle.read(MAX_QUERY_TEXT + 1)
        except OSError:
            continue
        if len(text) > MAX_QUERY_TEXT:
            text = text[:MAX_QUERY_TEXT] + "\n… (cut here; the file is longer)\n"
        total += len(text)
        if total > MAX_QUERY_TOTAL:
            break
        events.append({"type": "query", "property": property_key(prefix), "id": int(number), "text": text})
    return events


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


# --- your folder (optional) --------------------------------------------------------------------


def has_folder():
    return os.path.isdir(WORK)


def folder_files():
    """The usable files in your folder ([{path, size}]), a few levels deep, hidden folders skipped."""
    found = []
    for root, dirs, names in os.walk(WORK):
        depth = 0 if root == WORK else os.path.relpath(root, WORK).count(os.sep) + 1
        dirs[:] = sorted(d for d in dirs if depth < MAX_FOLDER_DEPTH and not d.startswith(".")
                         and d not in ("node_modules", "__pycache__"))
        for name in sorted(names):
            if name.startswith(".") or os.path.splitext(name)[1].lower() not in FOLDER_TYPES:
                continue
            path = os.path.join(root, name)
            if not os.path.realpath(path).startswith(WORK + os.sep):  # a link out of the folder
                continue
            try:
                size = os.path.getsize(path)
            except OSError:
                continue
            found.append({"path": os.path.relpath(path, WORK).replace(os.sep, "/"), "size": size})
            if len(found) >= MAX_FOLDER_FILES:
                break
        if len(found) >= MAX_FOLDER_FILES:
            break
    return sorted(found, key=lambda f: f["path"])


def folder_path(query):
    """The file a ?path=… query names, if it is a usable file inside your folder, else None."""
    values = urllib.parse.parse_qs(query).get("path", [])
    if not has_folder() or len(values) != 1 or "\0" in values[0] or os.path.isabs(values[0]):
        return None
    file = os.path.realpath(os.path.join(WORK, values[0]))
    if not file.startswith(WORK + os.sep) or os.path.splitext(file)[1].lower() not in FOLDER_TYPES:
        return None
    return file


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
            print("No vehicle_web_gui page is open: stopping the runner.", flush=True)
            if current is not None:
                clean_up(*current)
            os._exit(0)


def main():
    global TOKEN_SHA256
    if not os.path.isfile(os.path.join(SITE, "index.html")):
        sys.exit(f"The page's files are missing from {SITE}: use the vehicle_web_gui image.")
    if os.geteuid() == 0:
        print("Warning: running as root. Use the vehicle_web_gui image, which runs as an unprivileged user.")
    server = Server(("0.0.0.0", 8765), Handler)  # Docker publishes it on 127.0.0.1 only
    key = secrets.token_hex(16)
    TOKEN_SHA256 = hashlib.sha256(key.encode()).hexdigest()
    link = f"http://127.0.0.1:{HOST_PORT}/#/verify?token={key}"
    del key
    threading.Thread(target=watchdog, daemon=True).start()
    tools = f"Vehicle {VERSIONS['vehicle']}, Marabou {VERSIONS['maraboupy']}"
    if has_folder():
        tools += "; your folder is at /work"
    print(f"vehicle_web_gui is ready ({tools}). Open:\n\n"
          f"    {link}\n\nThe link holds a key that works until vehicle_web_gui stops. It stops when you close its tab, or press Ctrl+C.",
          flush=True)
    del link
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
