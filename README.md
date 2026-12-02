# @erosire/create-storyline

Zero-dependency initializer that scaffolds a minimal TypeScript starter project for Storyline.

## Usage

```bash
npm create @erosire/storyline            # prompted for the directory
npm create @erosire/storyline my-app     # explicit directory
npm create @erosire/storyline@latest my-app
```

```bash
yarn create @erosire/storyline my-app
pnpm create @erosire/storyline my-app
```

Every form resolves this package (`npm create X` runs `create-X`) and executes its
`create-storyline` bin. Extra flags: `-h, --help` prints usage, `-v, --version` prints the version.

## What you get

```
package.json    private ESM package, scripts: build (tsc) / start (node dist/index.js) / typecheck
tsconfig.json   strict, ES2022 target, NodeNext module + resolution, rootDir src → outDir dist
src/index.ts    small strictly-typed demo entry
.gitignore      node_modules, dist, coverage, logs, .DS_Store
README.md       install/build/start instructions
```

The generated `package.json` `name` is derived from the target directory name
(lowercased, invalid characters replaced with `-`), defaulting to
`storyline-project`. The template ships `_gitignore`, which the CLI renames to
`.gitignore` because npm strips `.gitignore` files from published tarballs.

## Behaviour notes

- The target directory is prompted for when stdin is a TTY; non-interactive runs
  must pass it explicitly, otherwise the CLI prints usage and exits `1`.
- An existing, non-empty target directory aborts with a clear error — nothing is
  ever overwritten or merged.

## Requirements

- Node.js >= 20

## Storyline UI

This package is the Author's desk — the browser workstation that renders what the Storyline server
sends. It is **UI only**: the server (the loop, the Store, the tool catalogue, the REST/SSE transport)
lives in the separate `@underload/storyline` package/repository and is never imported here.

- **The UI** (`src/dashboard/`) — the compact Stories panel with the phrase rail, the tabbed home desk,
  the pane-aware directive bar, the crew rail, the Ideas tray, the Goal panel, the prose editor and the
  phrase panes (Summary groups, Plotlines chapters, Seed views). The create card asks the server's catalog
  (`GET /phrases`) which kinds a story may begin with and offers them in the catalog's order; the same
  endpoint is the Author's own list; a custom definition added with `POST /phrases` (and removed with
  `DELETE /phrases/:key`) remains catalog data, but the desk's rail lists only the three preset kinds
  (a legacy custom instance in an old payload is data, not a surface — `StoryOutline.instances.test.tsx`
  "the desk ships THREE kinds") — and since 2026-12-02
  that rail is a **flat, kind-grouped list of independent Phrase instances** (`Summary` / `Plotlines` /
  `Narrative` sections; `story-nav.ts:railPhraseGroups`, `StoryOutline.tsx:1400-1465`): a book may hold
  several Summaries or several Plotlines at once, each with its own Seed, entries, status, clean versions and
  sign-off. Each started row carries its own **Stop/Resume** (`StoryOutline.tsx:1700-1728`), addressed by
  `phrases.id`; the row's own `stopped`/`signed_off` is the only state those controls read, never
  `story.phase`. **Sign off** and **Delete** live in the phrase detail pane's action bar
  (`PhraseInstanceBar.tsx`), not on the rail: the rail is a navigator, and the Author signs or discards the
  instance they are reading. The phase-wide
  Accept/Lock block is gone (`StoryView.tsx:165-179`); a sign-off confirms "only this phrase instance is
  signed off; no sibling and no phase pointer moves". The `+` on a kind section opens the start form, which
  picks a source instance and one of its **selectable clean versions** through
  `GET /stories/:id/phrases/:phraseId/versions` and sends
  `{source:'phrase', from_phrase_id, from_vector_hash}`; it can also paste a Seed. The reviewed Summary pane
  lists every clean combination the instance produced, labelled by its per-group numbers (U-32). The findings a phrase
  raised are listed on that phrase's pane, not in a story-level tray, and a **Knowledge** section opens the
  workspace's four shelves — Characters, Locations, Items (physical objects) and Skills (abilities). Each
  shelf lists its entity rows in the sidebar and renders them as structured records: named fields in a
  deterministic order, typed links resolved by exact `(kind, id)` and derived backlinks, citations,
  importance and provenance. One cross-kind **Research Requests** destination sits beneath the four shelves:
  it lists every request and its state (with the brief it was filed under), and a fulfilled row opens the
  entry it produced by exact `(kind, id)`. The requests read has its own frame state (`requestsLanded` /
  `requestsError`), so an entries refusal never hides the queue and a requests refusal prints the request
  route's sentence rather than an empty list. A character card reads `voice` and `dialogue_sample_1..24` as a
  **Sample dialogue** block — quoted, numbered, keys matched case-insensitively against the server's 24
  slots (the profile guidance asks for at least a dozen, and every present sample renders; the server's
  prompt/directory may show a subset), a key past the 24th stays a generic field, each line `sourced` when
  the field carries its own citations and `derived` when it does not — and the same fields ride the
  workspace export unchanged. The Author may
  ask for research (`POST /knowledge/requests`), export one entity
  or the whole workspace as JSON, and delete one entry through a two-step Confirm; a delete re-reads the
  shelf instead of optimistically removing a row. The chapter-count
  box is optional and an empty box means "the Editor decides" rather than zero; the proofread switch is off by
  default and spends no model call while off; the Seed pane shows the phrase's copied Seed in full. Narrative prose
  is written to the backend's style law (proper paragraphs, show-don't-tell, active voice, novel-quality
  scenes in `src/templates/writer-narrative.md` and `critic-narrative.md`), and that law is enforced by the
  prompt and the Reader/Critic review only — the desk has no prose-shape validator and the server installs a
  wall of text like any other non-blank answer. It holds no authoritative state:
  components render store snapshots, and `src/dashboard/api.ts` is the only transport.
- **The wire types** (`src/types.ts`) — TYPE DEFINITIONS ONLY: the §4 record shapes the server sends.
  There is no runtime product data in this package (no phrase catalog/composition, criteria roster,
  Seed hash or default dials); those live in `@underload/storyline` and arrive in the Story projection
  (`StoryView.vocabulary`) or in the phrase reads. Test-only mocks live under `src/dashboard/testing/`.
- **The transport** — one root, `/v1/storyline`. `vite.config.ts` proxies it in development
  (`STORYLINE_DEV_TARGET`, default `http://127.0.0.1:5000`), and `GET /v1/storyline/stream` is the SSE
  feed the store follows. Listing reads are requested in chunks (`?limit=&offset=`, default 50 rows);
  Stories, the queue, runs and employee threads each append the next chunk from a "Load more" control
  instead of fetching the whole workspace up front. A structured `question` row in the queue renders the
  server's option ids and labels as a native radio group next to a labelled custom-answer box; only the
  explicit Answer press POSTs `/stories/:storyId/questions/:questionId/answer`, while an operational
  escalation keeps its free-text directive. The OpenAPI contract lives with the server
  (`@underload/storyline`'s `src/storyline-server.swagger.yaml`).
- **The product contract** — `documents/specifications.md`. The server package's `knowledge.md` is the
  map to it, and the code here cites the same requirement ids (`L-`, `D-`, `U-`, `S-`, `T-`, `G-`, `E-`,
  `P-`, `V-`) the documents define. Where a code comment cites a WAVE TASK label instead — the 2026-11-29
  instance wave's `S1`–`S12`, `S2/R1`–`S2/R4`, `S4`, `U1` and `D-3`–`D-9` — the collision is recorded in
  the spec's decision-id notes (server spec §22.8, desk spec §20), not in the code.

### Running it

```bash
yarn workspace @erosire/create-storyline dev        # the UI on http://localhost:4510
yarn workspace @erosire/create-storyline build      # dist/ — the dashboard bundle
yarn workspace @erosire/create-storyline preview    # serve the built bundle
yarn workspace @erosire/create-storyline test       # vitest run
yarn workspace @erosire/create-storyline typecheck  # tsc --noEmit
```

`dev` is Vite only: it proxies `/v1/storyline` to wherever the server is actually running, so the
browser stays same-origin with the API while you work on the UI. Build the UI and serve `dist/` from
the server when you want one origin.

```bash
# from this package's directory
yarn vite dev
```

### Server boundary

The dashboard is a client of the server and nothing else. `src/dashboard/server-boundary.test.ts`
enforces it: production code under `src/dashboard/` may import the type-only `src/types.ts`, but it may not
import a server module or `@underload/harness`, and network I/O lives in exactly one file
(`src/dashboard/api.ts`). The server package has no dependency on this one either — the only agreement
between them is the wire.
