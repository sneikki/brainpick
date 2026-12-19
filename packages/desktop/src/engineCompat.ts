/** Local stand-ins for the small pure helpers packages/desktop used to import
 * from the removed `brainpick` npm package (packages/node). Each matches the
 * Python reference engine (packages/python/src/brainpick/{auth,config,detect}.py)
 * so desktop and engine share the same `.brainpick-auth.json` format, scrypt
 * parameters, bundle ids, and detection semantics without an npm engine dep. */
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";

import type { Env } from "./paths";

export const AUTH_FILE = ".brainpick-auth.json";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LEN = 32;
const SCRYPT_SALT_LEN = 16;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

const BUNDLE_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const BUNDLE_ID_LENGTH = 21;
const MIN_TYPED_DOCS = 3;

const ALWAYS_EXCLUDED_DIRS = new Set([
  ".git",
  ".brainpick",
  ".obsidian",
  ".trash",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".mypy_cache",
  ".pytest_cache",
  ".ruff_cache",
]);

export interface TokenRecord {
  id: string;
  name: string | null;
  algo: string;
  salt: string;
  hash: string;
  created: string;
}

interface AuthStore {
  version?: number;
  password?: Record<string, unknown>;
  tokens: TokenRecord[];
  session_secret: string;
}

export interface BundleInfo {
  kind: "okf" | "density" | "none";
  docs: number;
  typed: number;
}

export interface GraphStats {
  docs: number;
  edges: number;
  ghosts: number;
  islands: number;
  orphans: number;
  tags: number;
}

export function generateBundleId(): string {
  let out = "";
  for (let i = 0; i < BUNDLE_ID_LENGTH; i++) {
    out += BUNDLE_ID_ALPHABET[randomInt(BUNDLE_ID_ALPHABET.length)];
  }
  return out;
}

export function scryptHash(secret: string, salt: Buffer): Buffer {
  return scryptSync(secret, salt, SCRYPT_KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
}

function authPath(root: string): string {
  return join(root, AUTH_FILE);
}

function loadAuth(root: string): AuthStore | null {
  const path = authPath(root);
  if (!existsSync(path)) return null;
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${AUTH_FILE} is not valid JSON — fix or delete it, then rerun`);
  }
  const data = raw as Record<string, unknown>;
  const tokens = Array.isArray(data["tokens"]) ? (data["tokens"] as TokenRecord[]) : [];
  const password =
    typeof data["password"] === "object" && data["password"] !== null && !Array.isArray(data["password"])
      ? (data["password"] as Record<string, unknown>)
      : undefined;
  return {
    tokens,
    password,
    session_secret: typeof data["session_secret"] === "string" ? data["session_secret"] : "",
  };
}

function saveAuth(root: string, store: AuthStore): void {
  if (!store.session_secret) {
    store.session_secret = randomBytes(32).toString("hex");
  }
  const data: AuthStore = { version: 1, tokens: store.tokens, session_secret: store.session_secret };
  if (store.password !== undefined) data.password = store.password;
  const path = authPath(root);
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
  if (process.platform !== "win32") {
    chmodSync(path, 0o600);
  }
}

export function createToken(root: string, name: string | null = null): [string, string] {
  const store = loadAuth(root) ?? { tokens: [], session_secret: "" };
  const secret = `bp_${randomBytes(16).toString("hex")}`;
  const existing = new Set(store.tokens.map((record) => record.id));
  let tokenId = `tk_${randomBytes(4).toString("hex")}`;
  while (existing.has(tokenId)) {
    tokenId = `tk_${randomBytes(4).toString("hex")}`;
  }
  const salt = randomBytes(SCRYPT_SALT_LEN);
  const record: TokenRecord = {
    id: tokenId,
    name,
    algo: "scrypt",
    salt: salt.toString("hex"),
    hash: scryptHash(secret, salt).toString("hex"),
    created: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  };
  store.tokens.push(record);
  saveAuth(root, store);
  return [tokenId, secret];
}

export function listTokens(root: string): TokenRecord[] {
  const store = loadAuth(root);
  return store === null ? [] : [...store.tokens];
}

export function revokeToken(root: string, tokenId: string): boolean {
  const store = loadAuth(root);
  if (store === null) return false;
  const kept = store.tokens.filter((record) => record.id !== tokenId);
  if (kept.length === store.tokens.length) return false;
  store.tokens = kept;
  saveAuth(root, store);
  return true;
}

function collectMarkdownFiles(root: string): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (ALWAYS_EXCLUDED_DIRS.has(entry.name)) continue;
        walk(join(dir, entry.name));
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(join(dir, entry.name));
      }
    }
  };
  if (existsSync(root) && statSync(root).isDirectory()) walk(root);
  return files.sort();
}

function parseFrontmatterKeys(text: string): Set<string> {
  const keys = new Set<string>();
  const normalized = text.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return keys;
  const end = normalized.indexOf("\n---", 4);
  if (end === -1) return keys;
  const block = normalized.slice(4, end);
  for (const line of block.split("\n")) {
    const match = /^([A-Za-z0-9_-]+)\s*:\s*\S/.exec(line);
    if (match) keys.add(match[1]);
  }
  return keys;
}

export function detectBundle(root: string): BundleInfo {
  const absRoot = resolve(root);
  const files = collectMarkdownFiles(absRoot);
  let okf = false;
  let typed = 0;
  for (const file of files) {
    const keys = parseFrontmatterKeys(readFileSync(file, "utf8"));
    if (file === join(absRoot, "index.md") && keys.has("okf_version")) {
      okf = true;
    }
    if (keys.has("type")) typed++;
  }
  if (okf) return { kind: "okf", docs: files.length, typed };
  if (typed >= MIN_TYPED_DOCS) return { kind: "density", docs: files.length, typed };
  return { kind: "none", docs: files.length, typed };
}

function findRepoRoot(dir: string): string | null {
  let current = resolve(dir);
  for (;;) {
    if (existsSync(join(current, ".git"))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function detectHenxels(root: string): string | null {
  const absRoot = resolve(root);
  const local = join(absRoot, "henxels.yaml");
  if (existsSync(local) && statSync(local).isFile()) return local;
  const repo = findRepoRoot(absRoot);
  if (repo !== null && repo !== absRoot) {
    const parent = join(repo, "henxels.yaml");
    if (existsSync(parent) && statSync(parent).isFile()) return parent;
  }
  return null;
}

export function henxelsOnPath(env: Env = process.env): boolean {
  const pathValue = env["PATH"] ?? "";
  const candidates =
    process.platform === "win32" ? ["henxels.exe", "henxels.cmd", "henxels.bat", "henxels"] : ["henxels"];
  for (const dir of pathValue.split(delimiter)) {
    if (!dir) continue;
    for (const name of candidates) {
      const full = join(dir, name);
      try {
        accessSync(full, process.platform === "win32" ? constants.F_OK : constants.X_OK);
        return true;
      } catch {
        // keep scanning PATH
      }
    }
  }
  return false;
}
