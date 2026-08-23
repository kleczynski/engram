# Vision — what Engram is and what it is not

Grilling session Aug 2026 ("Session C"). Supersedes the placeholder `Vision` page in the hub plan.
Verified against the code at HEAD and against `docs/VISUALIZATION.md`.

**Handoff for agents:** read `AGENTS.md` first, then §1 and §2 here. §3–§7 are the consequences.
`scripts/prompts/WEEK2_PROMPT.md` is **superseded** by §6 — do not follow it.

**Scope note:** this is a decision record. Nothing here is implemented. Do not start an item unless asked.

---

## 1. Thesis

Engram is an **operational view of knowledge work**, scoped to the thing you are working on right now.

The framing comes from a critique of Obsidian's graph, quoted in `VISUALIZATION.md` §6:

> *"It does not show note status. It does not show priorities. It does not tell you which notes are
> stale, which are drafts, which are finished. The graph is a topological map of your connections,
> not an operational view of your knowledge work."*

That gap is the product. Concretely, the loop is:

1. You open an **investigation** (a ticket, an incident, a piece of research).
2. You see what you already know that touches it, and — more importantly — **where the holes are**:
   unanswered questions, unlinked neighbours, regions you never wrote anything about.
3. You write short notes and attach references as you work, and you write down questions you cannot
   yet answer.
4. You close the investigation. The questions you answered stay. The network is bigger.
5. The next investigation starts with the previous ones as context.

Engram is **not** a note-taking app, not a Notion replacement, and not an AI assistant. It is a
spatial index and a review queue over content that mostly lives elsewhere.

### 1.1 Why not just Obsidian

Four differentiators, in order of durability:

| | |
| --- | --- |
| **Deterministic layout** | `computeLayout` never moves a node between loads. `VISUALIZATION.md` §1 identifies this as Engram's one structural advantage; the most-cited complaint about Obsidian's graph is that positions scramble every load, so spatial memory never forms. |
| **Investigations as objects** | Nobody models the working set as a durable, linkable thing. Foam's Named Views are the closest prior art and they are saved filters, not nodes. |
| **Questions as first-class** | InfraNodus is the only tool whose primary output is a question (`VISUALIZATION.md` §6), and it generates them; here you also declare them. |
| **Live Notion mirror** | The corpus maintains itself. No import step, no drift, no second place to write long-form. |

### 1.2 What the market already proved

`VISUALIZATION.md` §1: **nobody won with a global force-directed graph.** Every knowledge tool that
survived to 2026 either scoped the graph to one node (TheBrain, Capacities, Obsidian's local graph),
replaced it with a hand-arranged canvas (Heptabase, Scrintal), or replaced it with a ranked semantic
list (Smart Connections, Mem). Napkin's graph was switched off 2026-06-30; Kosmik sunsets 2026-05-31;
Athens is unmaintained.

Engram survives that pattern only because §4's working-set model is the default and the global view
is an atlas you rarely visit.

---

## 2. Settled decisions

Twenty decisions, all grilled. **Do not reopen without new evidence.**

| # | Decision | Choice |
| --- | --- | --- |
| 1 | Job to be done | Operational sensemaking around an investigation — not a 3D Notion sidebar |
| 2 | Audience | **Instrument.** Single user, forever. No public graph, no testers, no product |
| 3 | Corpus boundary | Notion-only for external content. **No third-party connectors, ever.** Engram itself is the second source |
| 4 | *(superseded by 20)* | — |
| 5 | Agent topology | Engram is a **memory server**, not an agent host. MCP/HTTP surface; external agents call in. **No `fx`** |
| 6 | Content ownership | **Dual.** Notion is SoT for Notion-sourced pages only. Engram owns notes, questions, investigations |
| 7 | Retrieval unit | Chunk-level for Notion pages; whole-note for native notes. Crawl becomes incremental + resumable |
| 8 | *(superseded by 17)* | — |
| 9 | Role of the 3D graph | **Primary.** It owns *absence and neighbourhood* — the things a list cannot show |
| 10 | Agent write authority | **All agent writes are proposals.** Review → approve/reject. No direct append, no deletes, no Notion writes via MCP |
| 11 | Node model | **One abstraction.** `pages` gains `kind` and `source` discriminators. No polymorphic tables |
| 12 | Cost and provider | Direct OpenAI, `text-embedding-3-small`, `dimensions: 256`. No AI Gateway. No dollar cap — governance rule instead (§2.1) |
| 13 | AI tier | **Tier 1 only** — embeddings as an index. No LLM at runtime. Louvain clustering first; it needs nothing |
| 14 | Working set | `investigation` is a **first-class node**. Global view demoted to atlas. One global deterministic layout; investigations *filter* it |
| 15 | Gaps | **Both** computed (orphans, low degree, unlinked neighbours) and declared (`question` nodes). Questions are the loudest thing in the scene |
| 16 | Writing surface | Short markdown, hard length cap, **no rich editor**. Long-form stays in Notion |
| 17 | Ambient behaviour | **No digest.** One merged **review queue**, pull not push |
| 18 | Layout identity | Native notes: `depth = 1 + min(depth of linked neighbours)`; unlinked → far outer shell. Investigations: **depth 0** |
| 19 | Investigation lifecycle | Explicit close. **Decay, never delete, never hide** |
| 20 | Success criteria | Two tests, §5 |

### 2.1 Governance rule

Cost was never the risk; scope creep back into generated content is. Therefore:

> **Any feature that introduces a per-run model call reopens decision 13 as an explicit decision,
> not a slide.**

A budget ceiling would have permitted AI-slop cheaply. This does not.

---

## 3. The three surfaces

Everything the user touches is one of these. Resist adding a fourth.

### 3.1 The graph

One global, deterministic layout over every node. An investigation does not get its own layout —
it applies a **degree-of-interest filter** to the shared one, driving opacity, desaturation and the
fog near-plane. Never geometry, never size (`VISUALIZATION.md` §5.4).

This is the only way to keep both the working-set model and the determinism that makes spatial
memory possible. Positions are computed once, persisted server-side, and identical on every load.

Scene structure after decision 18:

- **Depth 0 (centre):** the workspace root plus your *active* investigations. The roots of attention.
- **Inner shells:** Notion pages by tree depth, as today.
- **Derived depth:** native notes sit adjacent to whatever they link to.
- **Far outer shell:** unlinked native notes — visibly floating. Free gap detection.

### 3.2 The review queue

One screen: *things waiting for your judgement.* It merges what were going to be three separate
surfaces:

- agent-proposed notes and links (decision 10)
- "semantically close but not yet linked" suggestions with a visible score (decision 13)
- unanswered questions, newly orphaned nodes, investigations gone quiet (decision 15)

Pull, not push. No email. No prose. No model wrote any of it.

### 3.3 The memory server

An HTTP/MCP endpoint your external agents call. Bearer auth following the existing
`CRON_SECRET` pattern at `app/api/sync/route.ts:19`; server-side only, never in the browser.

- **Read tools** return content directly.
- **Write tools create proposals**, never rows. Tana's model (`VISUALIZATION.md` §6): *"all AI writes
  go through proposal → diff → approve/reject… this is how Tana prevents the AI-slop problem that
  hits systems where agents can only append content."*
- No delete tool. No Notion write tool.

---

## 4. Data model deltas

Nothing here is applied. After any migration:
`supabase gen types typescript --project-id skjnmileqyxrnjvxipwm > utils/supabase/database.types.ts`

**`pages`** — gains:

| Column | Purpose |
| --- | --- |
| `source text not null default 'notion'` | `notion \| engram \| agent` |
| `kind text not null default 'notion_page'` | `notion_page \| note \| reference \| question \| investigation` |
| `body text` | Native note content, length-capped. Notion pages keep `body` null |
| `excerpt text` | **Currently discarded** (`crawl.ts:215` → `sync.ts:63` → hash → dropped). Blocks all embeddings |
| `status text` | questions: `open \| answered`; investigations: `active \| closed` |
| `depth int` | Persist it. Currently recomputed twice per load |

**`edges`** — gains `confidence float` (`VISUALIZATION.md` §8 #2). Edge strength is currently
unencodable.

**`chunks`** — new. `(id, page_id, ordinal, text, embedding vector(256))`.

**`embeddings`** — **drop.** Its `page_id uuid primary key` is structurally one-vector-per-page and
incompatible with chunking. Migrate `vector(1536) → vector(256)` before anything is written, so no
re-embed is ever needed (Matryoshka, `VISUALIZATION.md` §5.2).

**`link_suggestions`** — generalise to a proposals table covering any agent-originated write. It
already has `status ∈ pending|approved|rejected` and a `reason` column; it was built for this.

**Invariants:**

- Sync prune must never touch rows where `source != 'notion'`, exactly as it already spares
  `ai_suggested` / `ai_approved` edges (`sync.ts:11`).
- RLS unchanged: `for select to authenticated`. Anon gets nothing.
- Semantic edges are built with **mutual kNN or top-k = 3–6 per node, never a global threshold**
  (`VISUALIZATION.md` §5.2 — a 1% threshold at n=2000 yields 20,000 edges and a hairball).

---

## 5. Success and kill criteria

Two tests. Both are checked by noticing, not by instrumentation.

- **Retention** — *"Every investigation I close leaves behind at least one answered question I would
  otherwise have lost."*
- **Compounding** — *"When I start a new investigation, Engram shows me at least one node from a
  previous one that I'd forgotten was relevant."*

Compounding will fail for the first three or four investigations by definition. That is expected.

**Kill criteria**, symmetric and non-negotiable:

- If after **five closed investigations** neither test passes, the fault is the corpus or the capture
  habit, not the code. Stop building.
- If after **three months** the 3D view is never used to find a gap, demote it to a debug surface
  without sentiment (decision 9).

---

## 6. Build sequence

Reordered from `VISUALIZATION.md` §2, which ranks for *meaning and connection*. This ranks for
*operational view and gap-finding*. Phase 2 contains items that document does not have at all.

### Phase 0 — unblockers, no visible change

1. **Fix the halo scale bug** — `NeuronNode.tsx:72` clobbers the JSX `scale` at line 100, so every
   halo is ~1 world unit regardless of radius. One line. Restores the most visible importance channel.
2. Persist `depth`; stop computing it twice.
3. Schema migration per §4. Regenerate types.
4. **Delete hub-plan step 5** from `AGENTS.md`. The graph stays gated (§7).

### Phase 1 — meaning, zero AI

5. **Louvain hue** via `graphology-communities-louvain` — 52 ms at 1000 nodes, seedable, cap 7 colours
   plus one neutral. Works today with no embeddings.
6. Recency → emissive intensity (`0.5^(age/halflife)`); reassign pulse rate off depth to recency at
   **2–3 discrete levels**; cap the degree term in the radius formula.
7. Encode `kind` visually. Question nodes get the loudest treatment in the scene.

### Phase 2 — the operational core

8. Native note capture: short markdown, length-capped, writes `kind`/`source`.
9. `question` nodes with open/answered status, rendered as visible holes in a neighbourhood.
10. `investigation` nodes: create, attach, close. Depth 0 while active, decay on close.
11. **Degree-stepped focus+context** (`VISUALIZATION.md` §2 #2). This *is* the investigation view.
    `+`/`-`, number keys, `esc`; `?focus=<id>&depth=N` in the URL. DOI drives opacity, desaturation
    and fog — never geometry. Subsumes the observability regex.
12. **Gate glyphs** (§2 #5) — hollow / solid / contrasting-solid per direction. Focus+context is only
    trustworthy if you can see what has been elided.

### Phase 3 — the review queue

13. Generalise `link_suggestions` → proposals; build the single review screen (§3.2).
14. `/api/mcp` with bearer auth: read tools + propose-write tools.

### Phase 4 — retrieval

15. Persist `excerpt`/content; remove the `crawl.ts:145` early-exit; make sync incremental by
    `last_edited_time` and resumable. **Gating for everything below.**
16. `chunks` + embeddings at 256 dims.
17. Ranked semantic panel: score visible, `pin` / `hide` / `materialize`. Default filter
    *"semantically close but not yet linked."* A suggestion becomes an edge only when you press the button.

### Phase 5 — scale, deferred

Decision 14 made these non-urgent: positions are computed once and persisted, so no user waits.

18. Layout into a Web Worker (verbatim kernel first, verify bit-identical), then Barnes-Hut.
19. Instanced rendering — **blocked on solving `InstancedMesh` picking** (`VISUALIZATION.md` §5.5).
20. Curved edges with per-edge alpha in one draw call; topic clusters as map typography.

---

## 7. `AGENTS.md` changes required

These invariants are now **false as written** and will cause correct work to be rejected:

| Location | Current | Must become |
| --- | --- | --- |
| `AGENTS.md:3` | "Single-user; Notion is the content source of truth" | "Notion is the source of truth **for Notion-sourced pages.** Engram owns notes, questions and investigations." Single-user stands |
| `AGENTS.md:36` | "No shadcn, **in-app capture**, webhooks, or multi-user" | In-app capture is now **in scope** (short notes only). shadcn / webhooks / multi-user stand |
| `AGENTS.md:127` | "Explicitly not in this phase: … in-app capture …" | Remove in-app capture from the exclusion list |
| `AGENTS.md` hub plan step 5 | "Read-only graph for testers" | **Delete.** §8 below explains why it was never real |
| `.github/workflows/pr-review.yml:48` | System prompt asserts "no in-app capture" | Update, or the reviewer flags correct PRs |
| — | — | **Add:** no LLM at runtime; embeddings are the only model call (§2.1) |

`scripts/prompts/WEEK2_PROMPT.md` is superseded. Of its seven goals: #1 (incremental sync) is
promoted to gating work; #2 (embeddings) survives at 256 dims, panel-only; #5 (write-back) survives,
human-approved only; **#3, #4, #6 and #7 are cut** — LLM link suggestions, a separate inbox, LLM
reorganisation proposals, and webhooks.

---

## 8. Rejected — do not relitigate

| Rejected | Why |
| --- | --- |
| Embedding `fx` | It is a *coding* agent — workspace dir, Read/Edit/Bash — and Engram at runtime is a serverless function with no filesystem. Its WASM SDK is flagged experimental. Wrong tool, high integration cost, zero product value |
| Any LLM at runtime | Generates prose you must read and trust. The vision is active sensemaking, not passive consumption. Governance rule §2.1 |
| A nightly digest / email | Push surfaces get ignored. Merged into the pull-based review queue (§3.2) |
| Public / read-only graph for testers | Decision 2. Note the "leak" never existed: `app/api/graph/route.ts:21-23` 401s, *and* RLS is `authenticated`-only, so removing the route guard alone would give anon nothing anyway |
| Multi-user, RLS tenancy, billing | Decision 2. `owner_id` stays vestigial |
| A rich text editor | Decision 16. Long-form is Notion's job and Notion is already mirrored |
| Third-party connectors (git, Slack, PDFs) | Decision 3. The connective tissue that makes a graph interesting is weakest *across* tools |
| Topology-only link prediction (Adamic-Adar, co-citation) | Bootstrap-blocked. With ~70 hierarchy edges and no manual links, every neighbourhood is just parent+children. Works for Obsidian users with thousands of `[[links]]`; cannot work here |
| Semantic edges drawn automatically | Hairball + hubness (`VISUALIZATION.md` §5.2). Semantics render as a **ranked list**; you materialise edges by hand |
| Per-investigation layout | Destroys cross-view spatial memory — the exact failure Obsidian is criticised for. One global layout, filtered |
| TheBrain's plex as the geometry | Better navigator, but throws away spatial persistence and the aesthetic |
| Libraries that own the renderer, UMAP-as-layout, full edge bundling, geometric 3D fisheye, GPGPU/WebGPU | `VISUALIZATION.md` §4, with citations |
