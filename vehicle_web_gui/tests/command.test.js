import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommand, cliCommand, imageRef, removeCommands, IMAGE } from "../src/vehicle/command.js";

test("the image and its tags", () => {
  assert.equal(imageRef(), IMAGE);
  assert.equal(imageRef("2026-11-30-abc1234"), `${IMAGE}:2026-11-30-abc1234`);
  assert.equal(imageRef("vehicle-0.30.0"), `${IMAGE}:vehicle-0.30.0`);
  assert.equal(imageRef("bad tag; rm -rf /"), IMAGE);
  assert.equal(imageRef("latest", true), `${IMAGE}:train`);
  assert.equal(imageRef("vehicle-0.30.0", true), `${IMAGE}:vehicle-0.30.0-train`);
  assert.match(buildCommand({ train: true }), new RegExp(`${IMAGE}:train$`));
});

test("the start command: hardened, local only, ends with the image", () => {
  const cmd = buildCommand();
  assert.match(cmd, /^docker run --rm --init --pull=always --platform=linux\/amd64 -p 127\.0\.0\.1:8765:8765 /);
  assert.match(cmd, /--read-only .*--cap-drop=ALL --security-opt=no-new-privileges --memory=4g --cpus=2/);
  assert.match(cmd, new RegExp(`${IMAGE}$`));
  assert.doesNotMatch(cmd, /\/work|\|/);
});

test("your folder: mounted at /work; on Linux the container runs as you", () => {
  assert.match(buildCommand({ folder: true }), /-v "\$\{PWD\}:\/work" --user "\$\(id -u\):\$\(id -g\)" ghcr/);
  assert.match(buildCommand({ folder: true, os: "Windows" }), /-v "\$\{PWD\}:\/work" ghcr/);
  assert.doesNotMatch(buildCommand({ folder: true, os: "Mac" }), /--user/);
});

test("open in browser: per system it opens the printed link", () => {
  assert.match(buildCommand({ open: true }), /vehicle-web-gui \| while read -r l; .*xdg-open "\$l"/);
  assert.match(buildCommand({ open: true, os: "Mac" }), /\| while read -r l; .* open "\$l";;/);
  assert.match(buildCommand({ open: true, os: "Windows" }), /\| ForEach-Object \{ \$_; .*Start-Process \$Matches\[1\]/);
  assert.match(buildCommand({ open: true, folder: true }), /:\/work" .*vehicle-web-gui \| while/);
});

test("command-line mode and removal", () => {
  assert.equal(
    cliCommand({ version: "vehicle-0.30.0" }),
    `docker run --rm --platform=linux/amd64 -v "\${PWD}:/work" --user "$(id -u):$(id -g)" -w /work ${IMAGE}:vehicle-0.30.0 vehicle-web-gui-verify --specification spec.vcl --network f:model.onnx --solver Marabou`,
  );
  assert.doesNotMatch(cliCommand({ os: "Windows" }), /--user/);
  const [prune, ...rest] = removeCommands();
  assert.equal(rest.length, 0);
  assert.match(prune, /^docker image prune -a -f --filter "label=org\.opencontainers\.image\.source=/);
});
