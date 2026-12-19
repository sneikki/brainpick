import * as fs from 'fs';
import * as path from 'path';

export const content = `## How parity is proven

Claims here are not promises — they are checked. The shared
\`spec/conformance/cases.yaml\` runs in the Python engine's test suite with zero
skips of a claimed case class, and a pinned scrypt vector keeps auth hashes
stable byte-for-byte. This very page is codumented — its claims (LanceDB kept
optional, spec/105 MCP verbs registered) are validated on every push, so the
doc cannot quietly drift from the code.
`;

export const validate = async () => {
  const repo = path.join(__dirname, '..', '..');
  const read = (rel: string) => fs.readFileSync(path.join(repo, rel), 'utf-8');

  // Claim: the shared conformance cases run in the Python engine with zero skips of a claimed class.
  const cases = read('spec/conformance/cases.yaml');
  const classes = new Set([...cases.matchAll(/^\s+class:\s*([a-z-]+)/gm)].map((m) => m[1]));
  if (classes.size === 0) throw new Error('no case classes found in cases.yaml — the parity proof is empty');
  const harness = read('packages/python/tests/test_conformance.py');
  if (/\.skip\(|test\.skip|it\.skip|@pytest\.mark\.skip/.test(harness)) {
    throw new Error('python conformance harness contains a skip — a claimed class must never be skipped');
  }
  for (const cls of classes) {
    if (!harness.includes(cls)) {
      throw new Error(`python conformance harness does not implement the "${cls}" case class`);
    }
  }

  // Claim: the pinned scrypt vector exists in the Python auth test suite.
  const pyAuth = read('packages/python/tests/test_auth.py');
  const vector = /80608aa957eedae8f1b922e3bf1ed3ede04db92345065a02ea4cf7081d2ece06/;
  if (!vector.test(pyAuth)) {
    throw new Error('the pinned scrypt vector is missing from the Python auth suite — hash stability is unproven');
  }
};

export const errorContent = `
[Validation Failed] The "How parity is proven" section drifted.

This section claims the conformance suite runs skip-free in the Python engine
and that a pinned scrypt vector proves hash stability. If the harness gained a
skip or the vector moved, the claim is now false — fix the suite, or update the
prose in docs/runtime-parity.md.codx/howParityIsProven.ts.
`;
