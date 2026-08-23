# Engram — Vision Phase 0+1 build brief

Branch: `feat/vision-phase-1`. Deploy target: Vercel **preview**, never production.

**Read before starting, in this order:**

1. `AGENTS.md` — live state, invariants, auth scar tissue
2. `docs/VISION.md` — §1 (thesis), §2 (the 20 settled decisions), §6 (build sequence), §7 (invariants that must change)
3. `docs/VISUALIZATION.md` — §2 items 1–3, §3.1 (verified bugs), §3.3 (measured layout cost), §5.3 (why radius is the wrong channel)

`scripts/prompts/WEEK2_PROMPT.md` and `BUILD_PROMPT.md` are **superseded**. Do not follow either.

---

## Scope

`docs/VISION.md` §6 Phase 0 and Phase 1, minus one deferral. Seven steps, in order.

**In this branch:**

| Step | Work |
| --- | --- |
| 0 | Branch, baseline, and a database snapshot |
| 1 | Invariant updates — `AGENTS.md`, `pr-review.yml`, `.gitignore` |
| 2 | Fix the halo scale bug |
| 3 | Additive schema migration + prune guard |
| 4 | Persist `depth` |
| 5 | Louvain community → hue |
| 6 | Recency encoding + radius rebalance |
| 7 | Preview deploy and verification |

**Explicitly NOT in this branch** — do not start these, do not scaffold for them:

native note capture, `question` nodes, `investigation` nodes, focus+context, gate glyphs, the review
queue, `/api/mcp`, embeddings, the `chunks` table, dropping the `embeddings` table, crawl changes,
Web Workers, Barnes-Hut, instancing, curved edges, topic labels. Those are Phase 2+ and get their
own briefs.

**Why this slice:** every item works with data that already exists, needs no model call, and is
individually revertible. Phase 1 item 7 from `VISION.md` §6 ("encode `kind` visually") is **deferred
to Phase 2** — until `question` and `investigation` nodes exist, every row is `notion_page` and the
encoding renders nothing.

---

## Ground rules

- **Never commit to `main`.** All work on `feat/vision-phase-1`.
- **No destructive SQL.** No `drop table`, no `drop column`, no `not null` on existing tables, no
  data deletion. Every migration must be safe to leave in place while production runs the *old* code.
- **No new runtime dependencies** except `graphology` and `graphology-communities-louvain`. No AI
  SDK, no force-graph library, no postprocessing.
- **No LLM, no embeddings, no model calls of any kind.** `docs/VISION.md` §2.1 makes this a
  governance rule, not a preference.
- Done gate for every step: `npx tsc --noEmit && npx oxlint .`
- Determinism is non-negotiable. Any change touching `lib/graph/layout.ts` must produce
  **bit-identical positions** for unchanged input. Prove it before moving on.
- **Confirm each numbered step is complete before starting the next.** Report what changed and what
  you verified.
- Do not deploy to production. Do not run `npx vercel deploy --prod`.

---

## Step 0 — Branch and baseline

The working tree is currently dirty on `main`. Handle that first.

1. `git status` — you will find `AGENTS.md` modified and these untracked:
   `.mcp.json`, `docs/VISION.md`, `docs/VISUALIZATION.md`, `scripts/prompts/visualization-research.md`,
   `supabase/.temp/`.
2. Commit the documentation to `main` first so the branch starts clean and the vision docs exist on
   the trunk: `AGENTS.md`, `docs/VISION.md`, `docs/VISUALIZATION.md`,
   `scripts/prompts/visualization-research.md`, `scripts/prompts/vision-phase-1.md`, `.mcp.json`.
   **Do not commit `supabase/.temp/`** — it gets gitignored in Step 1.
3. `git checkout -b feat/vision-phase-1`
4. **Record the baseline.** Hit production `GET /api/graph` while signed in and save the node count,
   edge count, and `lastSyncedAt`. You will compare against this in Step 7.
5. **Snapshot the database.** This is the only real rollback you have — see "Rollback reality" below.
   Use the Supabase MCP or dashboard to take a backup/snapshot of project `skjnmileqyxrnjvxipwm`
   before any migration runs. Record how to restore it. If you cannot produce a snapshot, **stop and
   report** rather than proceeding.

---

## Step 1 — Invariant updates

`docs/VISION.md` §7 is the authoritative diff. Apply it.

1. **`AGENTS.md:3`** — "Single-user; Notion is the content source of truth" becomes: Notion is the
   source of truth **for Notion-sourced pages**; Engram owns notes, questions and investigations.
   Single-user stands.
2. **`AGENTS.md:36`** — remove `in-app capture` from the prohibition list. shadcn, webhooks and
   multi-user stay prohibited.
3. **`AGENTS.md:127`** — remove `in-app capture` from "Explicitly not in this phase".
4. **`AGENTS.md` hub plan step 5** — delete "Read-only graph for testers" entirely. It was never
   implemented (`app/api/graph/route.ts:21-23` still 401s and RLS is `authenticated`-only, so
   removing the route guard alone would give anon nothing) and `docs/VISION.md` decision 2 rejects it.
5. **`.github/workflows/pr-review.yml:48`** — the reviewer's system prompt asserts "no in-app
   capture". Update it, or it will flag correct Phase 2 work. Add "no LLM at runtime" while you are
   there.
6. **`AGENTS.md` Specs table** — add a row for `docs/VISION.md`, marked as superseding
   `WEEK2_PROMPT.md`.
7. ~~`.gitignore` — add `supabase/.temp/`~~ — **already done** on `main` before this branch was cut.

---

## Step 2 — Fix the halo scale bug

`docs/VISUALIZATION.md` §3.1 #4, verified.

`components/graph/NeuronNode.tsx:72` runs `halo.current.scale.setScalar(1 + pulse * 0.28)` every
frame, which overwrites the JSX `scale={radius * 2.4}` at line 100. After frame one every halo is
~1 world unit regardless of node radius, so the most visible importance channel in the scene is
disabled.

Fix: multiply by the node radius in the frame callback rather than replacing it. Verify visually that
large hubs now have visibly larger halos and that the breathing animation still reads.

This is the cheapest item in the entire roadmap. Do it first so there is an immediate visible win.

---

## Step 3 — Additive schema migration

Create `supabase/migrations/003_vision_phase_1.sql`. **Additive only.**

On `pages`:

| Column | Definition | Notes |
| --- | --- | --- |
| `source` | `text not null default 'notion'`, check in `('notion','engram','agent')` | Backfill is implicit via the default |
| `kind` | `text not null default 'notion_page'`, check in `('notion_page','note','reference','question','investigation')` | Phase 2 uses the rest |
| `body` | `text` | Native note content. Null for Notion pages |
| `status` | `text` | questions: `open\|answered`; investigations: `active\|closed`. Null otherwise |
| `depth` | `int` | Step 4 populates it |

On `edges`: `confidence float` (`docs/VISUALIZATION.md` §8 #2 — edge strength is currently unencodable).

**Deliberately not in this migration:**

- `excerpt` — tied to the crawl rewrite and may be superseded by the `chunks` table. Phase 4.
- Dropping `embeddings` — `docs/VISION.md` §4 calls for it, but it is destructive. It stays until
  this branch merges.
- Any RLS change. Policies stay `for select to authenticated`.

**Also in this step**, a guard that costs nothing now and prevents data loss later:

- `lib/notion/sync.ts` prune logic (around line 177) must never delete rows where
  `source != 'notion'`, exactly as `SYNCED_EDGE_TYPES` at line 11 already spares AI edges. No
  Engram-owned rows exist yet — add the guard anyway, before anything can create one.

Put the exact rollback SQL in a comment at the top of the migration file.

Then: `supabase gen types typescript --project-id skjnmileqyxrnjvxipwm > utils/supabase/database.types.ts`

**Verify production still renders after this migration, before continuing.** Additive columns with
defaults should be invisible to the deployed code. Confirm that empirically, do not assume it.

---

## Step 4 — Persist `depth`

`docs/VISUALIZATION.md` §3.3 minor notes: depth is recomputed in `app/api/graph/route.ts:83`
(`resolveDepth`, cycle-guarded) *and* again for shell assignment in `lib/graph/layout.ts`.

Compute it once during sync, write it to `pages.depth`, and have the API read the column instead of
deriving it. Keep the cycle guard. The graph payload shape must not change.

This is also groundwork for `docs/VISION.md` decision 18 — Phase 2 changes how depth is *derived* for
parentless nodes, and that is far easier once there is one place that computes it.

---

## Step 5 — Louvain community → hue

`docs/VISUALIZATION.md` §2 #1 and §5.2. Works today, needs no embeddings.

- Add `graphology` and `graphology-communities-louvain`. Measured at 52 ms for 1000 nodes / 9724
  edges, seedable.
- Run `louvain.detailed(graph)` server-side in `app/api/graph/route.ts` and return a community id per
  node in `GraphNode`. Pass a fixed `rng` seed — **determinism is the product's one structural
  advantage and community ids feed colour, so they must be stable across loads.**
- Cap at **7 colours plus one neutral** for "other" (Healey 1996, §5.3). Assign colours to communities
  by a deterministic ordering — largest community first, ties broken by lowest node id — never by
  iteration order.
- **Hue carries category only, never magnitude** (Callaghan's interference hierarchy, §5.3). Do not
  use hue for degree, recency, or hub score.
- Keep the existing root/observability/selected colours in `theme.ts` overriding community hue.

This is the single largest "meaning" win available with zero new data.

---

## Step 6 — Recency encoding and radius rebalance

`docs/VISUALIZATION.md` §2 #1, §5.3, §5.8.

1. **Recency → emissive intensity.** `recency = exp(-ln(2) * age_days / halflife_days)`, half-life
   30–90 days, bounded [0,1]. `last_edited_time` already reaches the client on every `GraphNode` and
   currently drives nothing.
2. **Reassign pulse rate.** `NeuronNode.tsx:58` currently uses `speed = 1.9 - min(depth,4)*0.18`, but
   depth is already encoded by shell radius, so the channel is wasted. Move it to recency and use
   **2–3 discrete levels only** — §5.3 documents that flicker must differ ≥100% in the periphery to
   be discriminable, so a continuum reads as noise.
3. **Rebalance radius.** `nodeRadius = 6 + edgeCount*2 + hubScore*5` grows linearly and unboundedly;
   a hub with 20 edges is 76 units, more than half of `SPRING_LENGTH = 140`, so large hubs overlap
   their neighbours. Compress or cap the degree term. Perceived magnitude goes as `r^1.4`
   (Stevens), so consider `r = k * sqrt(value)`.

**Constraint:** `nodeRadius` feeds nothing in `lib/graph/layout.ts`, and it must stay that way.
Changing radius must not change any position. Verify bit-identical layout output before and after.

---

## Step 7 — Preview deploy and verification

### Preview environment reality — read this before deploying

Five verified traps:

1. **Preview shares the production database.** `NEXT_PUBLIC_SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` are set for the Preview scope and point at `skjnmileqyxrnjvxipwm`.
   A preview deploy reads and writes **production data**. `NOTION_API_KEY` is also set on Preview, so
   a preview deploy can trigger a real sync. **Do not trigger sync from preview** unless explicitly
   asked.
2. **You cannot sign in to a preview deploy.** The passkey RP ID is pinned to
   `engram-ten-alpha.vercel.app` (`AGENTS.md`), and the Supabase URI allow-list is that host plus
   `http://localhost:3000/**`. A preview URL matches neither, so magic links silently fall back to
   `site_url`. Since `/graph` and `/api/graph` both require a session, **an unauthenticated preview
   shows only the error card.** Options, in order of preference:
   - Verify Steps 2, 5 and 6 on `localhost:3000`, where auth works, and use preview only to confirm
     the build deploys and the bundle is sane.
   - If you genuinely need an authenticated preview, add the branch-stable URL
     `https://engram-git-feat-vision-phase-1-<org>.vercel.app/**` to the Supabase allow-list, use the
     magic-link path (`npx tsx --env-file=.env.local scripts/login-link.ts`), and **remove it
     afterwards**. Passkeys will still not work. Do not touch the RP ID — changing it invalidates
     every enrolled passkey.
3. **`NEXT_PUBLIC_APP_URL` is not set for Preview** (Development and Production only). Set it for
   Preview or accept that anything reading it is wrong on preview.
4. **Preview is behind Vercel SSO.** `AGENTS.md` records Vercel Authentication as preview-only, so
   `curl` against a preview URL returns a 302 to `vercel.com/sso-api`. Browser-only verification.
5. **Vercel crons run on production deployments only.** `/api/sync` will not fire on a schedule from
   preview. That is desirable here.

### Deploy

- Push the branch. Vercel builds a preview automatically; do not use `--prod`.
- Confirm CI is green: `lint`, `typecheck`, `build` are required checks on `main`.

### Verify

1. `npx tsc --noEmit && npx oxlint .` clean.
2. Node and edge counts match the Step 0 baseline. **The corpus must not have changed** — nothing in
   this branch touches the crawl.
3. Layout positions are bit-identical to the baseline for the same input.
4. Halos scale with node radius (Step 2).
5. Communities are stable across three consecutive reloads — same node, same colour, every time.
6. Recently edited nodes are visibly brighter; pulse rate reads as 2–3 tiers, not a continuum.
7. **Production is unaffected.** Load `https://engram-ten-alpha.vercel.app/graph` and confirm it still
   renders correctly against the migrated database.

---

## Rollback reality

Be honest about what is and is not reversible.

| Layer | Rollback | Confidence |
| --- | --- | --- |
| **Application code** | Delete the branch, or never merge. `main` is untouched throughout. | Total |
| **Preview deployment** | Ephemeral. Production alias never moves. | Total |
| **Database schema** | Migration `003` is additive-only and every column is nullable or defaulted, so the *old* code keeps working against the *new* schema. Reverse with the `drop column` statements commented at the top of the migration file. | High — but it is a forward-only migration against a **shared, live** project |
| **Database contents** | **Only the Step 0 snapshot.** There is no branch isolation. | Depends entirely on Step 0 |

The gap is deliberate and worth naming: git protects the code, nothing protects the data. That is why
Step 0 requires a snapshot and Step 3 forbids destructive SQL. If you later want true isolation, the
options are Supabase database branching (requires a paid plan) or a second Supabase project wired to
Preview-scoped env vars — **do not set either up as part of this branch.**

---

## Definition of done

- [ ] Seven steps complete, each confirmed before the next began
- [ ] `npx tsc --noEmit && npx oxlint .` clean
- [ ] CI green on the branch (`lint`, `typecheck`, `build`)
- [ ] Preview deployed; production alias untouched
- [ ] Layout positions bit-identical to baseline
- [ ] Node/edge counts unchanged from baseline
- [ ] Production `/graph` still renders against the migrated schema
- [ ] `AGENTS.md` and `pr-review.yml` no longer contradict `docs/VISION.md`
- [ ] Rollback SQL present as a comment in `003_vision_phase_1.sql`
- [ ] A short report: what changed, what was measured, what surprised you

Do not open a PR to `main` and do not merge unless asked.
