import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommand, imageRef, removeCommands, IMAGE } from "../src/vehicle/command.js";

test("Marabou is the default image", () => {
  assert.equal(imageRef(), IMAGE);
  assert.match(buildCommand(), new RegExp(`${IMAGE}$`));
  assert.equal(imageRef("2026-11-30-abc1234"), `${IMAGE}:2026-11-30-abc1234`);
});

test("the alpha-beta-CROWN variant has its own tags", () => {
  assert.equal(imageRef("latest", "abcrown"), `${IMAGE}:latest-abcrown`);
  assert.equal(imageRef("2026-11-30-abc1234", "abcrown"), `${IMAGE}:2026-11-30-abc1234-abcrown`);
  // A revision copied from an abcrown run record is not suffixed twice.
  assert.equal(imageRef("2026-11-30-abc1234-abcrown", "abcrown"), `${IMAGE}:2026-11-30-abc1234-abcrown`);
  assert.match(buildCommand({ variant: "abcrown" }), /easynnv-runner:latest-abcrown$/);
});

test("settings shape the command; bad values fall back", () => {
  const cmd = buildCommand({ memory: 8, cpus: 4, port: 9000, pull: false, sudo: true });
  assert.match(cmd, /^sudo docker run /);
  assert.match(cmd, /--memory=8g --cpus=4/);
  assert.match(cmd, /-p 127\.0\.0\.1:9000:8765 -e EASYNNV_HOST_PORT=9000/);
  assert.doesNotMatch(cmd, /--pull=always/);
  assert.match(buildCommand({ port: 80 }), /-p 127\.0\.0\.1:8765:8765/);
  assert.equal(imageRef("bad tag; rm -rf /"), IMAGE);
});

test("the GPU variant adds --gpus all and its own tags", () => {
  assert.equal(imageRef("latest", "abcrown-gpu"), `${IMAGE}:latest-abcrown-gpu`);
  assert.equal(imageRef("2026-11-30-abc1234-abcrown-gpu", "abcrown-gpu"), `${IMAGE}:2026-11-30-abc1234-abcrown-gpu`);
  assert.match(buildCommand({ variant: "abcrown-gpu" }), /--gpus all ghcr\.io\/ckessler2\/easynnv-runner:latest-abcrown-gpu$/);
  assert.doesNotMatch(buildCommand({ variant: "abcrown" }), /--gpus/);
});

test("remove commands follow the chosen image and sudo", () => {
  const [rm, prune] = removeCommands({ variant: "abcrown", sudo: true });
  assert.equal(rm, `sudo docker image rm ${IMAGE}:latest-abcrown`);
  assert.match(prune, /^sudo docker image prune -f --filter "label=org\.opencontainers\.image\.source=/);
  assert.equal(removeCommands()[0], `docker image rm ${IMAGE}`);
});

test("open in browser: off by default; per system it opens the printed link", () => {
  assert.doesNotMatch(buildCommand(), /\|/);
  assert.match(buildCommand({ open: true }), /easynnv-runner \| while read -r l; .*xdg-open "\$l"/);
  assert.match(buildCommand({ open: true, os: "Mac" }), /\| while read -r l; .* open "\$l";;/);
  assert.match(buildCommand({ open: true, os: "Windows" }), /\| ForEach-Object \{ \$_; .*Start-Process \$Matches\[1\]/);
});
