/** Shared test helper: resolve the repo's local Python venv `brainpick` binary
 * when present, so live-engine tests never depend on a global PATH install or
 * accidentally execute a stale `~/.local/bin/brainpick`. */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Env } from "../src/paths";

const VENV_BRAINPICK = fileURLToPath(new URL("../../python/.venv/bin/brainpick", import.meta.url));

export function repoBrainpickBin(): string | undefined {
  if (process.env["BRAINPICK_BIN"]) return process.env["BRAINPICK_BIN"];
  if (existsSync(VENV_BRAINPICK)) return VENV_BRAINPICK;
  return undefined;
}

export function engineEnv(): Env {
  const bin = repoBrainpickBin();
  return bin ? { BRAINPICK_BIN: bin } : {};
}
