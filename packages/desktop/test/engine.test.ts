/** Engine binary resolution: desktop spawns the Python `brainpick` CLI.
 * `BRAINPICK_BIN` (preferred) or `BRAINPICK_ENGINE` overrides the executable;
 * otherwise `brainpick` is resolved from PATH. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, test } from "vitest";

import { resolveEngineCommand, runCompile } from "../src/engine";
import { engineEnv, repoBrainpickBin } from "./testEngine";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function makeSubdirBundle(): string {
  const root = mkdtempSync(join(tmpdir(), "bp-desktop-engine-"));
  dirs.push(root);
  writeFileSync(join(root, "brainpick.toml"), '[bundle]\nroot = "docs"\n', "utf8");
  mkdirSync(join(root, "docs"), { recursive: true });
  writeFileSync(
    join(root, "docs", "index.md"),
    '---\nokf_version: "0.1"\n---\n\n# Index\n\nSee [Kuu](kuu.md).\n',
    "utf8",
  );
  writeFileSync(
    join(root, "docs", "kuu.md"),
    "---\ntype: Concept\ntitle: Kuu\ndescription: The moon.\n---\n\n# Kuu\n\nThe moon.\n",
    "utf8",
  );
  return root;
}

test("BRAINPICK_BIN overrides the engine executable", () => {
  expect(resolveEngineCommand({ BRAINPICK_BIN: "/custom/brainpick" })).toEqual({
    command: "/custom/brainpick",
    prefixArgs: [],
  });
});

test("BRAINPICK_ENGINE overrides the engine executable when BRAINPICK_BIN is unset", () => {
  expect(resolveEngineCommand({ BRAINPICK_ENGINE: "/legacy/brainpick" })).toEqual({
    command: "/legacy/brainpick",
    prefixArgs: [],
  });
});

test("BRAINPICK_BIN takes precedence over BRAINPICK_ENGINE", () => {
  expect(
    resolveEngineCommand({ BRAINPICK_BIN: "/custom/brainpick", BRAINPICK_ENGINE: "/legacy/brainpick" }),
  ).toEqual({
    command: "/custom/brainpick",
    prefixArgs: [],
  });
});

test("defaults to brainpick on PATH", () => {
  expect(resolveEngineCommand({})).toEqual({
    command: "brainpick",
    prefixArgs: [],
  });
});

test("runCompile resolves [bundle] root from brainpick.toml for subdirectory bundles", async () => {
  const root = makeSubdirBundle();
  const result = await runCompile(root, engineEnv());
  expect(result.stats.docs).toBe(2);
});

test("runCompile works with stripped PATH when BRAINPICK_BIN is set", async () => {
  const bin = repoBrainpickBin();
  expect(bin).toBeTruthy();
  const root = mkdtempSync(join(tmpdir(), "bp-desktop-engine-path-"));
  dirs.push(root);
  writeFileSync(join(root, "index.md"), '---\nokf_version: "0.1"\n---\n\n# Index\n', "utf8");
  const result = await runCompile(root, { BRAINPICK_BIN: bin, PATH: "" });
  expect(result.stats.docs).toBe(1);
});
