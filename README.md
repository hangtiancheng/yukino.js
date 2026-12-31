<div align="center">

# Yukino.js

**A monorepo of focused, dependency-light JavaScript & TypeScript utilities.**

[![npm](https://img.shields.io/npm/v/@yukino.js/cache?label=%40yukino.js%2Fcache&color=F05138)](https://www.npmjs.com/package/@yukino.js/cache)
[![npm](https://img.shields.io/npm/v/@yukino.js/anti-copy?label=%40yukino.js%2Fanti-copy&color=F05138)](https://www.npmjs.com/package/@yukino.js/anti-copy)
[![License: MIT](https://img.shields.io/badge/License-MIT-F05138.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D24-3C873A.svg)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-workspace-F69220.svg)](https://pnpm.io)

</div>

---

Yukino.js is a pnpm workspace hosting a family of small, single-purpose packages published under the [`@yukino.js`](https://www.npmjs.com/search?q=%40yukino.js) scope. Each package does one thing well — distributed caching, copy protection, probabilistic data structures, React hooks, and more — with minimal runtime dependencies and full TypeScript typings.

Some packages also ship **agent skills** (`.agents/skills/`), machine-readable references that let AI coding assistants work with the package's source, API, and conventions directly.

## Packages

| Package                                                    | Description                                                                                                                                                                                                                    | Runtime                |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| [`@yukino.js/anti-copy`](./packages/anti-copy)             | Framework-agnostic copy-protection SDK for browsers — clipboard interception, shortcut blocking, print hiding, DevTools detection & countermeasures, region exemptions. Works with browser frameworks.                         | Browser                |
| [`@yukino.js/backbone`](./packages/backbone)               | Reactive DOM JSX framework — function components and hooks powered by Preact Signals, plus routing, Zustand stores, HMR, and SWR-style data fetching.                                                                          | Browser · ESM          |
| [`@yukino.js/bloom-filter`](./packages/bloom-filter)       | Standard Bloom filter with xxHash32 — configurable bit-array size, hash count, seed, and false-positive rate.                                                                                                                  | Node.js ≥ 22 · ESM/CJS |
| [`@yukino.js/cache`](./packages/cache)                     | Distributed read-through cache — a TypeScript port of [groupcache](https://github.com/golang/groupcache) with gRPC peer fan-out, etcd discovery, consistent hashing, single-flight deduplication, and a sharded two-level LRU. | Node.js ≥ 20 · ESM     |
| [`@yukino.js/promises-a-plus`](./packages/promises-a-plus) | Promises/A+ spec implementation, validated against the official `promises-aplus-tests` suite.                                                                                                                                  | Node.js ≥ 22 · private |
| [`@yukino.js/redis-lock`](./packages/redis-lock)           | Redis-based distributed lock with Lua-scripted atomic acquire/release and owner verification.                                                                                                                                  | Node.js ≥ 22 · ESM/CJS |
| [`@yukino.js/hooks`](./packages/hooks)                     | React hooks for state, timing, async work, browser APIs, layout and media.                                                                                                                                                     | Browser · React 19     |
| [`@yukino.js/icon`](./packages/icon)                       | Yukino SVG icons for React, Preact, Vue 3, Lit, vanilla JavaScript, and Node.js — built-in icons, custom SVG components, and static exports.                                                                                   | Browser · Node.js      |
| [`@yukino.js/lit-jsx`](./packages/lit-jsx)                 | JSX runtime for Lit 3 — automatic JSX transform to Lit templates, DOM prop handling, custom elements, registry overrides, and SVG helpers.                                                                                     | Browser · Lit 3        |
| [`@yukino.js/skiplist`](./packages/skiplist)               | Generic ordered map with comparator-based keys, range snapshots and escaped UTF-8 persistence.                                                                                                                                 | Node.js ≥ 22 · ESM/CJS |

## Agent Skills

Four packages ship skills for AI coding assistants:

| Skill                                                   | Package                                                                                                                             |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [`yukino-cache`](./.agents/skills/yukino-cache)         | `@yukino.js/cache` — architecture, public API surface, read/write paths, consistency model, etcd key layout.                        |
| [`yukino-anti-copy`](./.agents/skills/yukino-anti-copy) | `@yukino.js/anti-copy` — feature dimensions, options schema, integration patterns, violation types.                                 |
| [`yukino-backbone`](./.agents/skills/yukino-backbone)   | `@yukino.js/backbone` — DOM JSX rendering, function components, hooks, Preact Signals, routing, stores, HMR, and SWR data fetching. |
| [`yukino-lit-jsx`](./.agents/skills/yukino-lit-jsx)     | `@yukino.js/lit-jsx` — Lit JSX runtime and types, DOM prop handling, custom elements, registry overrides, router, and SVG helpers.  |

Add skills to your agent environment:

```bash
npx skills add github.com/hangtiancheng/yukino.js
```

## Development

Use Node.js 24 (see `.node-version`) and pnpm 12.29.0. Package runtime requirements are listed in the individual manifests. Run these commands from the workspace root.

```sh
pnpm install --frozen-lockfile
pnpm run ci
```

Node.js runs the TypeScript files in `scripts/` directly. Use `pnpm typecheck:root` to check these scripts and `pnpm test:root` to run their tests.

The root workflow includes the hooks package. Run a single package command with `pnpm --filter @yukino.js/cache test`. Build Lit JSX before running icon commands directly in a clean checkout.

| pnpm command                      | Purpose                                             |
| --------------------------------- | --------------------------------------------------- |
| `pnpm install --frozen-lockfile`  | Install locked dependencies                         |
| `pnpm build`                      | Build packages in dependency order                  |
| `pnpm test` or `pnpm t`           | Run tests, including Promises/A+                    |
| `pnpm typecheck` or `pnpm tc`     | Check source and test types                         |
| `pnpm lint` / `pnpm lint:fix`     | Report issues or apply automatic fixes              |
| `pnpm format` or `pnpm fmt`       | Format package sources and docs                     |
| `pnpm format:check`               | Check formatting without writing                    |
| `pnpm check`                      | Run each package's full checks and build            |
| `pnpm verify:exports`             | Verify built entry paths, types, icons and skills   |
| `pnpm run ci`                     | Run checks, verify exports and build the playground |
| `pnpm dev` / `pnpm example:build` | Serve or build the icon playground                  |
| `pnpm demo:cache`                 | Run the three-node etcd and gRPC smoke test once    |
| `pnpm clean`                      | Remove generated package outputs                    |

Redis integration tests require three independent test servers. Set `REDIS_URLS` as described in the [lock guide](./packages/redis-lock/README.md). The [cache demo](./packages/cache/README.md#testing) needs etcd and free local ports. Neither service is required for the default unit tests.

## Packaging

Use `pnpm --filter @yukino.js/cache pack` to prepare a local tarball. Publishable packages rebuild in `prepack`. Edit packaged skills in `.agents/skills/`. The workspace root and Promises/A+ project are private.

## Repository Layout

```
yukino.js/
├── packages/
│   ├── anti-copy/          # Browser copy-protection SDK
│   ├── backbone/           # Reactive DOM JSX framework (Preact Signals)
│   ├── bloom-filter/       # Bloom filter (xxHash32)
│   ├── cache/              # Distributed cache (groupcache port)
│   ├── redis-lock/         # Redis distributed lock
│   ├── hooks/              # React hooks
│   ├── icon/               # Yukino SVG icons (multi-framework)
│   ├── lit-jsx/            # JSX runtime for Lit
│   ├── promises-a-plus/    # Promises/A+ implementation
│   └── skiplist/           # Ordered map and text persistence
├── .agents/skills/         # Agent skill definitions
├── public/                 # Logo assets
└── pnpm-workspace.yaml
```

## License

[MIT](./LICENSE) © [hangtiancheng](https://github.com/hangtiancheng)
