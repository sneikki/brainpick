/** How the Supervisor and API invoke the Python `brainpick` CLI binary.
 *
 * `BRAINPICK_BIN` (preferred) or `BRAINPICK_ENGINE` overrides the executable;
 * otherwise `brainpick` is resolved from PATH. */
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { parse as parseToml } from "smol-toml";

import type { GraphStats } from "./engineCompat";
import type { Env } from "./paths";

const execFileAsync = promisify(execFile);

export interface EngineCommand {
  command: string;
  prefixArgs: string[];
}

export function resolveEngineCommand(env: Env = process.env): EngineCommand {
  const command = env["BRAINPICK_BIN"] || env["BRAINPICK_ENGINE"] || "brainpick";
  return { command, prefixArgs: [] };
}

/** Resolve the bundle directory governed by `root` (matching Python's
 * `resolve_bundle`): reads `[bundle] root` from `brainpick.toml` (overridden
 * by `brainpick.local.toml` and `BRAINPICK_BUNDLE_ROOT`), defaulting to `root`. */
export function resolveBundleDir(root: string, env: Env = process.env): string {
  let bundleRoot = ".";
  for (const filename of ["brainpick.toml", "brainpick.local.toml"]) {
    const configPath = join(root, filename);
    if (!existsSync(configPath)) continue;
    let parsed: { bundle?: { root?: unknown } };
    try {
      parsed = parseToml(readFileSync(configPath, "utf8")) as { bundle?: { root?: unknown } };
    } catch {
      continue;
    }
    if (typeof parsed.bundle?.root === "string" && parsed.bundle.root.trim() !== "") {
      bundleRoot = parsed.bundle.root.trim();
    }
  }
  const envRoot = env["BRAINPICK_BUNDLE_ROOT"]?.trim();
  if (envRoot) bundleRoot = envRoot;
  return resolve(root, bundleRoot);
}

/** Compile a bundle by shelling out to the Python `brainpick compile` CLI,
 * then reading `.brainpick/t1/graph.json` from the resolved bundle directory. */
export async function runCompile(root: string, env: Env = process.env): Promise<{ stats: GraphStats }> {
  const childEnv = { ...process.env, ...env };
  const { command, prefixArgs } = resolveEngineCommand(childEnv);
  await execFileAsync(command, [...prefixArgs, "compile", "--root", root], {
    env: childEnv,
  });
  const graphPath = join(resolveBundleDir(root, childEnv), ".brainpick", "t1", "graph.json");
  const graph = JSON.parse(readFileSync(graphPath, "utf8")) as { stats: GraphStats };
  return { stats: graph.stats };
}
