---
type: reference
about: concept
title: Runtime parity
description: What the Python engine provides in this fork — the capability matrix and how the claims are proven.
tags: [engine]
timestamp: 2026-12-19T23:45:00Z
---

# Runtime parity

This fork (`sneikki/brainpick`) ships the Python engine (`packages/python`) as
its sole engine; the Node engine was removed. `packages/webui` stays, and
`packages/desktop` is a decoupled client spawning `brainpick`. Capabilities are
defined by the [artifact spec](artifact-spec.md) and tested against the shared
conformance fixtures — see [the tiers](the-tiers.md) for the capability ladder
these rows walk.

| Capability | python |
|-----------|--------|
| T1 compile (graph, docs, generated index) | native |
| Watch + incremental recompile + [live deltas](live-deltas.md) | native |
| T2 compile (chunk, embed over HTTP, LanceDB write) | native |
| T2 in-process local embeddings (no endpoint) | native (fastembed) |
| T2 query (hybrid BM25 + vector fusion) | native |
| Serve: REST + web UI + live channel | native |
| MCP stdio + streamable HTTP (5 tools) | native |
| [Guarded writes](guarded-writes.md) + base_sha conflict detection | native |
| [Read-only implants](read-only-implants.md) + [contributing to an implant](contributing-to-an-implant.md) (spec/105) | native |
| Stale-write merge proposal (three-way / LLM) | native |
| Auth: tokens, password, sessions | native |
| init / doctor / integrate / the skill / CLI query mirrors | native |
| T3 compile — entity derivation (algorithmic) | native |
| T3 query over the neutral export | M3 |

T3 derives algorithmically (LLM extraction was removed — see
[ADR: the similarity gap-detector](reference/adr/similarity-gap-detector.md)).
The merge-proposal resolver behind [guarded writes](guarded-writes.md) returns
a three-way (and, with a configured `[models.extraction]` model, LLM) merge
proposal on a stale write.


## How parity is proven

Claims here are not promises — they are checked. The shared
`spec/conformance/cases.yaml` runs in the Python engine's test suite with zero
skips of a claimed case class, and a pinned scrypt vector keeps auth hashes
stable byte-for-byte. This very page is codumented — its claims (LanceDB kept
optional, spec/105 MCP verbs registered) are validated on every push, so the
doc cannot quietly drift from the code.


