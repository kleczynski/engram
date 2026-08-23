# Graph visualization — roadmap and research (Engram)

Research session Aug 2026. Verified against the code at `lib/graph/*`, `components/graph/*`, `app/api/graph/route.ts`, and against `three@0.185.1` / `@react-three/fiber@9.7.0` / `@react-three/drei@10.7.8` as installed.

**Handoff for agents:** read `AGENTS.md` and `docs/VISION.md` first. This doc is visualization-specific depth (correctness, scale, and algorithm architecture). For visual feel, tone mapping, bloom, camera choreography, and layout quality, see the companion doc **`docs/GRAPH_CRAFT.md`**. If you only need the decision, read §1 and §2 and stop — §3–§6 are the supporting evidence and exist so nobody relitigates a rejected option.

**Status update (Aug 2026):** Phase 0+1 items (Multi-channel encoding: Louvain community hue, recency emissive/pulse, sqrt radius rebalance, halo scale fix, depth persistence) are **shipped in `7b924b6`**. Do not re-implement them.

**Scope note:** this is a research + roadmap document. Do not start an unimplemented item unless asked.

---

## 1. Framing

Engram renders a personal knowledge graph as pulsing neurons in Three.js. Two problems drive this work:

1. **Meaning** — nodes look alike; you cannot tell important from noise at a glance.
2. **Connection** — only hierarchy edges exist; semantic links between distant nodes are invisible.

Scale target: 76 nodes today → 500–2000 when the full workspace is crawled.

**The market has already run this experiment.** Every knowledge tool that survived to 2026 either (a) scoped the graph to one node — TheBrain, Capacities, Obsidian's local graph; (b) replaced it with a hand-arranged canvas — Heptabase, Scrintal, Obsidian Canvas; or (c) replaced it with a ranked semantic list — Smart Connections, Mem Copilot. **Nobody won with a global force-directed graph.**

Engram's one structural advantage is that `computeLayout` is **deterministic**. The single most-cited technical complaint about Obsidian's graph is that positions change on every load, which prevents spatial memory from ever forming. Engram already solved that. Everything below is designed to protect that property — **no recommendation moves geometry as a function of camera, selection, or re-run.**

The corollary: a deterministic layout only pays off if each position has a *reason*. Recommendations 1, 2 and 8 supply the reason; the rest is infrastructure for them.

---

## 2. Ranked roadmap

Ranked by (impact on meaning/connection/scale) ÷ (cost). **Do not reorder without re-reading §3.**

| # | Improvement | Solves | Feasibility | Effort | Prerequisite |
| --- | --- | --- | --- | --- | --- |
| 1 | **Multi-channel node encoding** | Meaning | ✅ **Shipped** (`7b924b6`) | Small | none |
| 2 | **Degree-stepped focus+context** | Connection, scale, interaction | Works now | Small | none |
| 3 | **Layout off main thread + Barnes-Hut** | Scale | Works now | Medium | none |
| 4 | **Instanced rendering + single animation loop** | Scale, meaning | Works now | Medium | solve InstancedMesh picking first |
| 5 | **Gate glyphs + typed edge channels** | Connection, interaction | Works now | Small–Medium | #2 |
| 6 | **Curved edges + per-edge alpha, one draw call** | Connection, scale | Works now | Small–Medium | none |
| 7 | **Ranked semantic side panel** | Connection | Week 2 | Medium | 🚫 `excerpt` + `edges.confidence` columns |
| 8 | **Topic clusters as map typography** | Meaning, scale | Hybrid | Medium | #1, #4 |

**Parallelisation:** #1, #3, #6 are independent and can run concurrently. #4 touches the same files as #1 — serialise those. #5 requires #2. #8 requires #1 and #4.

### 1. Multi-channel node encoding

Stop overloading radius.

- **Fix the halo bug** (see §3.1) — the most visible importance channel is currently disabled.
- **Recency → emissive intensity.** `recency = exp(-ln(2) · age_days / halflife_days)`, half-life 30–90 days. Bounded in [0,1], directly usable as a multiplier. `last_edited_time` already reaches the client on every `GraphNode` and drives nothing.
- **Reassign pulse rate.** Currently `speed = 1.9 - min(depth,4)*0.18` (`NeuronNode.tsx:58`) — depth is already encoded by shell radius, so the channel is wasted. Move it to recency, and use **2–3 discrete levels only** (see §5.3 on flicker discriminability).
- **Rebalance radius.** `6 + edgeCount*2 + hubScore*5` grows linearly and unboundedly with degree. A capped hub with 20 edges is 76 units — more than half of `SPRING_LENGTH = 140`, so large hubs overlap their neighbours. Compress or cap the degree term.
- **Hue = Louvain community**, capped at 7 colours plus one neutral for "other". Works today with zero embeddings via `graphology-communities-louvain`.

Channel discipline, per Callaghan's interference hierarchy: **hue carries category, luminance carries magnitude, never the reverse.**

### 2. Degree-stepped focus+context

N-hop BFS from the selected node. `+`/`-` steps depth by one, number keys `1`–`5` jump to exactly N, `esc` resets. Add `focus-direction: in | out | all` — cheap, since hierarchy edges are already directed. Persist `?focus=<id>&depth=N` in the URL.

DOI drives **opacity, desaturation, and the fog near-plane** — never geometry, never size. See §5.4 for why geometric fisheye is wrong in 3D.

This generalises and subsumes the observability regex filter, which is already a hand-rolled special case (title match **plus ancestors**). `activeIds` at `GraphCanvas.tsx:255-264` is a depth-1 version of the same idea.

### 3. Layout off main thread + Barnes-Hut

Two steps, in order:

1. Move the **existing kernel verbatim** into a Web Worker. Transferable `Float32Array`, 24 KB at 2000 nodes — effectively free. Determinism preserved exactly, zero algorithm risk.
2. *Then* swap only the repulsion inner loop for `d3-octree` Barnes-Hut, keeping the integrator, shells, and iteration count.

Optionally persist computed positions server-side so layout runs on change, not on load.

Verify positions are **bit-identical** before and after each step.

### 4. Instanced rendering + single animation loop

One `InstancedMesh` (`IcosahedronGeometry(1, 1)` or detail 2) for cores, one additive `<Points>` layer for halos. Per-instance `aPhase`/`aRate` via `InstancedBufferAttribute`, animated in the vertex shader from a single `uTime` uniform driven by **one** parent `useFrame`. Use drei `<Instances frames={1}>` — the layout is static, so freeze the matrix upload.

Swap DOM `<Html>` labels for drei `<Text>` (troika SDF, already installed) with a **hard top-K visible cap (~20)** and distance LOD.

Removing 76→2000 React `useFrame` subscriptions is the single largest CPU win available.

**Blocker:** `InstancedMesh.raycast` loops all instances. At 2000 × 1104-tri spheres that is 2.2M triangle tests per pointer-move. Solve picking first — low-poly pick geometry, or GPU ID-colour picking. `three-mesh-bvh` does **not** help (see §5.5).

### 5. Gate glyphs + typed edge channels

TheBrain's three-state indicator, per direction, on each visible node: **hollow** (no links that way), **solid** (links, all visible), **solid in a contrasting colour** (links to nodes *not currently shown*). Click expands one hop.

This is the missing half of #2. Focus+context is only trustworthy if the user can see what has been elided — otherwise hiding feels like lying and users turn the filter off.

Give `hierarchy`, `relation` and `ai_suggested` three visually distinct **channels** — curvature + hue + gate position — not three line colours. Note `SynapseEdge.tsx:33-37` currently collapses `ai_suggested` and `ai_approved` into one colour.

### 6. Curved edges + per-edge alpha in one draw call

Low-β (0.3–0.5) curvature via a single LCA-midpoint, pre-tessellated into **one** `LineSegmentsGeometry`. Alpha = DOI × recency × edge confidence. Animate β→0 for the focused node's edges (interactive un-bundling). 2–3 width tiers as separate `LineSegments2` objects, since `linewidth` is a uniform.

**Per-edge alpha in one draw call is only available via `three-stdlib`'s 4-component `setColors`**, which drei bundles — core three hard-codes itemSize 3. See §5.6.

This is deliberately **not** full hierarchical edge bundling. See §4.3.

### 7. Ranked semantic side panel — Week 2

Smart Connections' form factor, which is the most-adopted embeddings feature in this space (5,389★) and is **a list, not a graph**. For the focused node: top-N related pages with a **visible similarity score**, collapsible excerpt, and three actions — **pin**, **hide**, **materialize** (`ai_suggested` → `ai_approved`, drawing the edge). Play/pause to freeze the panel while navigating. Default filter: *"semantically close but not yet linked."* Two-tier search: instant lexical, then semantic streaming in a beat later (Mem's Deep Search).

Pin/hide feeds back into ranking, so ordinary use generates training signal for free.

**Edge construction must use mutual kNN or top-k = 3–6 per node, never a global similarity threshold.** See §4.2.

🚫 **Blocked** on the schema gaps in §3.1.

### 8. Topic clusters as map typography

Nomic Atlas's model. A 2–3 level cluster hierarchy (Louvain now, embedding clusters in Week 2), LLM-named, rendered as billboard labels with **zoom-dependent LOD**: broad labels when zoomed out, medium then specific as you zoom in. Click a label to filter. Recolour the graph by topic at any level. Let the user **rename** a machine-generated label with the top keywords shown alongside.

Layer this **over** the existing deterministic layout as an annotation plane. Do not replace the layout with an embedding projection — see §4.2.

The geographic metaphor ("continents → states → cities") needs no explanation, and it is the only meaning channel that scales *up* rather than down.

---

## 3. Codebase baseline

### 3.1 Blockers and bugs (verified)

These are facts about the current code, not opinions. They also belong in `AGENTS.md`.

1. **`excerpt` is never persisted.** Computed at `lib/notion/crawl.ts:13` (`EXCERPT_LIMIT = 2000`), fed into `contentHash` at `lib/notion/sync.ts:63`, then discarded. There is no `excerpt`/`content` column on `pages`. **Week 2 embeddings are blocked** — without it, embedding requires a full re-crawl (~93 s / 222 requests).
2. **No edge weight.** `edges` has `id, source_page_id, target_page_id, edge_type, created_at` only (`001_initial_schema.sql:21-28`). `link_suggestions.confidence` is the only relatedness number anywhere in the schema. Edge strength cannot be encoded today.
3. **`/api/graph` still 401s** (`app/api/graph/route.ts:21-23`) despite `middleware.ts` treating it as public. RLS is also `for select to authenticated`, so hub-plan step 5 needs **both** a route change and a policy change — removing the route guard alone gives anon nothing.
4. **Halo scale is dead.** *(✅ Fixed in `7b924b6`)* — `NeuronNode.tsx:78` now properly scales with `radius * 2.4 * (1 + pulse * 0.28)`.

Minor: `depth` is now persisted on `pages` and returned directly *(✅ Fixed in `7b924b6`)*; `created_at` and `sync_log` are never read; `rootId` is derived from the first parentless node in title order (arbitrary with multiple roots) and consumed by nothing.

### 3.2 What exists

| Item | Reality | Source |
| --- | --- | --- |
| Layout | O(n²) × 240 iterations, synchronous, main thread, inside a `requestAnimationFrame` | `lib/graph/layout.ts:81-152`, `GraphCanvas.tsx:170-181` |
| Determinism | Genuine — coincidence guard uses integer-modulo nudges, not RNG | `layout.ts:97-103` |
| Shells | Fibonacci sphere per depth band, `SHELL_RADIUS * depth^0.78`, Y squashed ×0.65 | `layout.ts:40-70` |
| Nodes | 2 meshes + 2 materials + 1 `useFrame` **per node**. Geometry shared, materials not. | `NeuronNode.tsx:79-114` |
| Edges | Already good: one `lineSegments` + one `points` cloud, vertex colours, additive | `SynapseEdge.tsx:143-166` |
| Springs | Edge-type-blind and weight-blind — hierarchy and relation pull identically | `layout.ts:118-135` |
| Labels | drei `<Html>` — real DOM nodes, a scaling hazard | `NeuronNode.tsx:116-134` |
| Post-processing | None. "Glow" is `emissiveIntensity` + additive halo spheres. | verified by grep |
| Semantics | One hardcoded regex. No embeddings written. | `weights.ts:52-53` |

Available-but-unused fields for visual encoding: `last_edited_time` (SidePanel text only), `created_at` (nothing), `content_hash` (could detect "changed this run"), `lucid_url` (boolean badge).

### 3.3 Measured layout cost

Tight 3D repulsion kernel over typed arrays, 240 iterations, single thread, Apple Silicon:

| n | total | per iter | pair-ops |
| --- | --- | --- | --- |
| 76 | **10 ms** | 0.04 ms | 1.4 M |
| 200 | 32 ms | 0.13 ms | 9.6 M |
| 500 | **203 ms** | 0.85 ms | 60 M |
| 1000 | 789 ms | 3.3 ms | 240 M |
| 2000 | **3,176 ms** | 13.2 ms | 960 M |
| 4000 | 43,416 ms | 181 ms | 3.8 G |

That is a **floor**. A real implementation with a spring pass and shell constraints runs **3–10× slower**. So 500 nodes ≈ 0.2–1 s of frozen main thread (tolerable once); **2000 nodes ≈ 3–15 s (unacceptable)**. Practical cliff: **n ≈ 700–1000**. The superlinear break at 4000 is the position arrays falling out of L2.

Barnes-Hut at n=2000, θ=0.9 cuts interactions from 4M to ~22k per iteration — **~180×**.

---

## 4. What was rejected, and why

Do not propose these again without new evidence.

### 4.1 Libraries that own the renderer

`3d-force-graph`, `react-force-graph-3d`, `@cosmograph/cosmos`, `sigma.js`, Deck.gl, Graphistry. All bring their own canvas/renderer — adopting any means abandoning Three.js/R3F, which is off the table.

`sigma@3.0.3` is additionally **2D only**. `@cosmograph/cosmos` is built on `@luma.gl/*` (the deck.gl stack). Cosmograph remains excellent *inspiration* — histogram brushing as the primary filter idiom, 10⁵–10⁶ nodes — and the right benchmark if GPGPU layout ever becomes necessary.

`three-forcegraph@1.43.4` is the one exception in that family: it subclasses `THREE.Group`, so `scene.add(myGraph)` composes into an existing scene, and `nodeThreeObject`/`linkThreeObject` with `...Extend` let you keep custom visuals. It ships `dagMode: 'radialout'` (close to the depth shells), `linkCurvature`, and `linkDirectionalParticles` (the travelling pulses, for free). **Risk: nothing guarantees determinism across reloads.** Study it; don't adopt it blind.

`r3f-forcegraph@1.1.1` is the official R3F binding by the same author — but ~1.1k downloads/week and it owns node/edge rendering, which is where Engram's identity lives.

### 4.2 UMAP/t-SNE as the layout

Seeded UMAP is deterministic for fixed seed + fixed row order + pinned version, but it is **not stable under data change**. Adding one page re-runs the optimisation and can globally rotate, reflect, or reorder clusters — destroying spatial memory, which is Engram's only structural advantage.

If you want semantics in the layout, use it as a **soft anchor force** — `forceX/Y/Z` toward projected coordinates, with the fit frozen and `umap.transform()` for additions, or Procrustes-aligned to the stored previous projection. This is GraphTSNE's loss expressed as forces, in the spirit of semantic substrates. See §4.4 for citations.

### 4.3 Full hierarchical edge bundling

- McGee & Dingliana, *AVI 2012*, DOI `10.1145/2254556.2254670` — controlled study: bundling **aids cluster perception but degrades accurate path following and adjacency/degree judgement.**
- Luo et al., *IEEE TVCG* 18(5), 2012, DOI `10.1109/TVCG.2011.104` — once edges merge into a bundle you cannot recover which endpoints each strand connects.
- **3D-specific:** perspective, depth ordering and parallax already separate lines that overlap in projection, so bundling buys *less* in 3D while re-introducing occlusion *along* the bundle.

Take recommendation #6 instead — low-β curvature captures most of the de-cluttering at a fraction of the cost and none of the traceability loss.

### 4.4 Geometric 3D fisheye

Carpendale, Cowperthwaite & Fracchia (*UIST '95*, DOI `10.1145/215585.215978`; *IEEE InfoVis '96*; *IEEE CG&A* 17(4):42-51, 1997) found that **in 3D, geometric magnification is confounded with perspective** — the viewer cannot distinguish "large because important" from "large because near the camera."

Camera distance is a poor DOI substitute on three counts: it is not semantic (tracks pose, not query); it is not stable (changes on every orbit — fatal for spatial memory); and it is monotone in one variable, whereas DOI is two-term. Use non-geometric encodings: opacity, desaturation, DOI-driven fog, label LOD.

### 4.5 GPGPU layout and WebGPU

`GPUComputationRenderer` tops out around 4k–8k nodes for naive O(n²) repulsion, and springs are a *scatter* operation fragment shaders cannot do (workaround: a padded per-node neighbour list of fixed length K). The target is 2000, which a worker handles in well under a second. **Premature.**

three r185 ships `WebGPURenderer` and the full TSL node system, and R3F 9 can drive it — but drei 10.7 components target WebGL materials and `three-stdlib` (Line2, meshline, troika), and many break or silently no-op under the node pipeline. **Revisit 2027.**

---

## 5. Technique reference

### 5.1 Force layout scaling

Barnes & Hut, *Nature* 324:446-449 (1986). Quad/octree; collapse a cell of width *w* at distance *l* when *w/l < θ*. `d3-force`'s `forceManyBody` stores `theta2 = 0.81` (θ = 0.9).

**`d3-force-3d@3.0.6`** (vasturiano, pub 2025-04-09) is the right building block: `forceSimulation(nodes, 3)`, backed by `d3-octree`. Ships `forceCenter`, `forceCollide`, `forceLink`, `forceManyBody`, `forceX/Y/Z`, `forceRadial`. **Determinism preserved** — `randomSource()` defaults to a fixed-seed LCG and NaN positions get deterministic phyllotaxis. Static layout via `simulation.stop()` then `simulation.tick(n)` is reproducible given stable node array order. Companion: `d3-force-cluster-3d@1.1.3`.

Rejected: `graphology-layout-forceatlas2@0.10.1` is excellent (LinLog, Barnes-Hut θ=0.5, `/worker` entry) but **2D only** — requires `x`/`y`, no z. `ngraph.forcelayout@3.3.1` does 3D + Barnes-Hut (θ=0.8) and is deterministic by construction (`ngraph.random.random(42)`, hard-coded at `createPhysicsSimulator.js:103`), but last published 2022 and uses runtime codegen per dimensionality.

### 5.2 Embeddings, clustering, edge construction

**Projection.** UMAP (McInnes, Healy, Melville, arXiv:1802.03426, 2018) beats t-SNE (van der Maaten & Hinton, *JMLR* 9:2579-2605, 2008) for 3D — t-SNE's Student-t kernel with 1 d.o.f. is tuned for 2D and over-expands in 3D. PCA is fully deterministic but 3 components of 1536-dim embeddings capture little variance; its real role is preprocessing to ~50 dims.

`umap-js@1.4.0` supports `nComponents: 3` and routes all stochasticity through an injectable `random`, so seeding gives bit-identical output. Gotchas: **no spectral initialisation** (inits uniformly in [-10,10], so the seed materially changes global orientation), and pure JS over `number[][]` — budget **10–40 s for 2000 × 1536**. **`@saehrimnir/druidjs@0.9.0`** (pub 2026-08-02; Cutura, Kralj, Sedlmair, *IEEE VIS 2020*) is the better choice: 20 DR methods, HNSW/Annoy indices, SIMD WASM, and **`seed` as a first-class constructor option**. Do not use `tsne-js` (last published 2016).

**Prior art for blending DR with force layout:** tsNET (Kruiger et al., *CGF* 36(3), EuroVis 2017, DOI `10.1111/cgf.13187`); **GraphTSNE** (Leow, Laurent, Bresson, ICLR 2019 Workshop, arXiv:1904.06915 — a weighted sum of a structure loss and a feature loss, which is exactly the anchor-force idea); semantic substrates (Shneiderman & Aris, *IEEE TVCG* 12(5), 2006, DOI `10.1109/TVCG.2006.166`); PivotMDS (Brandes & Pich, GD 2006) as the canonical "DR init → refine" pipeline.

**Cluster assignment** (distinct from projection; this is what colours nodes, and it works today):
- **Louvain** — Blondel et al., *J. Stat. Mech.* 2008, P10008. `graphology-communities-louvain@2.0.2`: `louvain.detailed(graph)` → `{communities, count, modularity, dendrogram}`, seedable `rng`. **52 ms for 1000 nodes / 9724 edges.** Right choice at this size, needs nothing from Week 2.
- **Leiden** (Traag et al., *Sci. Rep.* 9:5233, 2019) — **no maintained JS port.** Real gap; use Louvain.
- Week 2 options over embeddings: `hdbscan-ts@1.0.17`, `ml-kmeans@7.0.1` (seedable), `skmeans@0.11.3`.

**Cosine similarity on `text-embedding-3-small`.** OpenAI normalises to unit length, so cosine = dot product and cosine/Euclidean rank identically. Unrelated ~0.0–0.25, same-topic ~0.3–0.5, near-duplicate >0.7 — **but the mean shifts right hard on a single-author single-domain corpus, so there is no transferable threshold.**

At n=2000 there are ~2.0M candidate pairs; if 1% clear a global threshold you get 20,000 edges (average degree 20) — a hairball, and Barnes-Hut does not help because link force is O(|E|). Compounding this is **hubness**: generic pages ("Index", "Notes") appear in almost everyone's neighbour list in high dimensions.

Fixes in order: **(1) top-k per node, k = 3–6, then symmetrise; (2) mutual kNN** — keep (i,j) only if j ∈ kNN(i) *and* i ∈ kNN(j), which directly kills hubs; **(3) adaptive per-node thresholds** — the principled version is UMAP's own `smoothKNNDistance`, liftable straight out of `umap-js`.

Also: request `dimensions: 256` from the embeddings API (Matryoshka Representation Learning, Kusupati et al., NeurIPS 2022 — OpenAI's `dimensions` parameter) to cut storage and kNN cost with minimal quality loss.

### 5.3 Perception — why radius is the wrong primary channel

**Cleveland & McGill 1984** (*JASA* 79(387):531-554) rank elementary perceptual tasks: position on a common scale → position on non-aligned scales → length → angle/slope → **area (5th)** → **volume (6th)** → shading/saturation. A 3D sphere whose radius encodes importance uses the second-worst channel available.

**Bertin 1967/1983:** of the seven retinal variables, only **position and size are *quantitative*** (support ratio reading). Value is *ordered* but not quantitative. **Hue is selective but not ordered — it must never carry magnitude.**

**Stevens 1957** (*Psych. Review* 64(3):153-181) exponents: projected length 1.0, projected **area 0.7**, brightness 0.33–0.5, lightness 1.2, **saturation 1.7**. Apparent volume ≈ 0.6–0.67 (Stevens & Guirao 1963). Teghtsoonian 1965 (*Am. J. Psych.* 78) found area ≈ 0.76 under "apparent size" instructions, ≈1.0 under objective instructions. All mean **systematic underestimation of large magnitudes.**

Applied to `nodeRadius = 6 + edgeCount*2 + hubScore*5`: perceived magnitude ≈ (πr²)^0.7 ∝ **r^1.4**. Standard corrections are `r = k·sqrt(value)` (projected area ∝ value, the Flannery/bubble-chart correction) or `r = k·value^0.714` (perceived magnitude ∝ value). Note `three-forcegraph` takes a third position — `nodeRelSize` is "volume per value unit", i.e. `r ∝ value^(1/3)`.

**But perspective dominates anyway:** a sphere at 2× camera distance halves its projected radius and quarters its area — **a larger signal than most importance differences you will encode.** Size is structurally weak in a perspective 3D scene.

**Stronger channels, ranked for a dark 3D scene:**

1. **Motion / pulse rate** — preattentive, and the only channel that survives clutter and depth. Bartram, Ware & Calvert 2003 (*IJHCS* 58(5), "Moticons"): slow oscillating motion is detected peripherally without disrupting a foreground task. **But** flicker must differ 2–5% at fovea, ≥100% in periphery to be discriminable → **~2–3 usable levels, not a continuum.**
2. **Luminance / emissive intensity** — most reliable ordered channel with additive bloom. Compressive (0.33–0.5), so you need large physical ratios.
3. **Halo ring / outline presence** — binary, essentially free, excellent for top-N marking. Currently broken (§3.1).
4. **Size** — ordered but weak.
5. **Saturation** — ~4 discriminable steps, expansive exponent 1.7.
6. **Label presence** — not preattentive but the strongest *semantic* channel; treat as a discrete top-K budget.
7. **Hue** — categorical only.

**Categorical colour count:** Healey 1996 (*IEEE Vis '96*) supports **~7** with constant rapid identification; Ware's practical range is 6–12 (12 only with a legend). **Cap cluster colours at 7 plus one neutral.**

**Channel interference** (Callaghan): luminance interferes with hue reading, hue interferes with form reading — not vice versa. Hence: hue = category, luminance = magnitude.

### 5.4 Focus+context / Degree-of-Interest

- **Furnas 1986** (*CHI '86*, DOI `10.1145/22627.22342`): **DOI(x | focus = y) = API(x) − D(x, y)**. Separates intrinsic importance from focus-relative distance, and yields a **filtering** criterion, not necessarily a geometric one.
- **Sarkar & Brown 1992/1994** (DOI `10.1145/142750.142763`, `10.1145/198366.198384`): add geometric distortion plus a **visual worth function** driving size, LOD and label visibility — keeping the geometric transform and the semantic filter separately tunable.
- **van Ham & Perer 2009** (*IEEE TVCG* 15(6):953-960, DOI `10.1109/TVCG.2009.108`), "Search, Show Context, Expand on Demand": `DOI(x|y) = API(x) + UI(x) − α·D(x,y)` with D a *graph* distance. **The model never lays out the whole graph** — seed from a search hit, grow a DOI-ranked bounded subgraph, expand on demand. This also dissolves the layout cost problem, because you only lay out the working set. Kumu shipped this verbatim as `focus: prompt` twelve years later.
- **Card & Nation 2002** (*AVI 2002*): degree-of-interest trees — low-DOI branches elided into aggregate glyphs. Directly applicable to a Notion subtree.

**Recommended DOI encodings** — all per-frame *appearance* changes that never perturb layout, hence compatible with determinism:

1. Opacity ramp, more aggressive on edges than nodes (cf. Zinsmaier, Brandes, Deussen, Strobelt, *IEEE TVCG* 18(12), 2012 — GPU edge-density LOD).
2. **Desaturation, not dimming** — keeps luminance roughly constant so the silhouette survives.
3. **Label LOD with a hard top-K cap (~20)** — the largest legibility win past 500 nodes, and stable across camera moves because it is a threshold, not a distortion.
4. Cull by DOI threshold, then aggregate — top-N plus a per-parent "…237 more" glyph.
5. **Size from API only, never DOI or camera distance.** The current radius formula is already pure API. Keep it that way.
6. **Drive fog by (1 − DOI) instead of by z.** `<fog>` already exists at `GraphCanvas.tsx:337`. Keying haze to DOI reuses a channel the viewer already reads as "background," achieving context suppression with zero geometry change.

### 5.5 Instancing

`THREE.InstancedMesh` — `setMatrixAt(i, m)` + `instanceMatrix.needsUpdate`. `instanceColor` is **null until first `setColorAt`**, then 3 components — **no per-instance alpha**. `count` can be lowered below allocated capacity (allocate 2000, draw 76). **Culling gotcha:** frustum culling uses a lazily-computed `boundingSphere`; call `computeBoundingSphere()` after layout settles or set `frustumCulled = false`.

**drei 10.7.8 confirmed exports** (read from `core/Instances.d.ts` in this install): `<Instances>` (`limit`, `range`, `frames`), `<Instance>`, `<InstancedAttribute>`, `createInstances<T>()`, `<Merged>`, plus `<Points>`/`<Point>`/`<PointMaterial>` and `<Segments>`/`<Segment>`. **`frames={1}` freezes matrix upload after one frame** — correct for a static layout.

**Per-instance pulse without per-object `useFrame`:** add `geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(...))`, then either `material.onBeforeCompile` injecting `uniform float uTime` into `#include <begin_vertex>` — **gotcha: if the injected GLSL branches on any JS flag you must override `material.customProgramCacheKey()` or you get a stale program** — or drei's `shaderMaterial()` helper for an unlit emissive neuron (you lose PBR lighting, which for a glow aesthetic is a feature).

**Raycasting is the trap.** `InstancedMesh.raycast` does a bounding-sphere reject then loops all `count` instances. `SphereGeometry(1, 24, 24)` is ~1104 triangles → **2000 instances ≈ 2.2M triangle tests per pointer-move. Unusable.** Fixes: `IcosahedronGeometry(1, 1)` (80 tris), a separate low-poly pick mesh, or GPU ID-colour picking. **`three-mesh-bvh` does not help** — it patches `Mesh`/`BatchedMesh`/`Points` prototypes, but `InstancedMesh` overrides `raycast` itself, so BVH accelerates *within* one instance's geometry, not across instances.

**Ceilings** (WebGL2, laptop, 1× DPR, no shadows): 2000 × 80-tri icospheres = 160k tris in one draw call, trivially 60fps. 2000 × 1104-tri = 2.2M tris — fine on a discrete GPU, marginal on Intel Iris at 2× DPR. `THREE.Points` sprites are 1–2 orders cheaper and handle 10⁵–10⁶ but give no shading.

### 5.6 Lines

`LineBasicMaterial.linewidth` is ignored because WebGL inherits OpenGL ES `glLineWidth`, where `ALIASED_LINE_WIDTH_RANGE` only guarantees [1,1], and Chrome/Edge run ANGLE → D3D11, which has no wide-line primitive.

The `Line2` family (`three/examples/jsm/lines/*`, re-exported by `three-stdlib`, which ships **inside drei**) uses instanced quads. **Key finding:** core r185 `LineSegmentsGeometry.setColors()` hard-codes itemSize 3 — no per-vertex alpha. **`three-stdlib@2.36.1` is forked ahead**: `setColors(array, itemSize = 3)` accepts **4**, with `attribute vec4 instanceColorStart/End`. drei's `<Line>` detects this (`itemSize = vertexColors[0].length === 4 ? 4 : 3`) and sets `transparent`. **So per-edge opacity in one draw call is available — but only via drei's `<Line segments>` with RGBA `vertexColors`.**

**Per-edge width in one draw call is not supported** (`linewidth` is a uniform). Bucket into 2–4 `LineSegments2` by tier, fake it with alpha, or fork the shader.

`resolution` gotcha: `linewidth` is in CSS pixels when `worldUnits === false`, and `material.resolution` must be updated on every canvas resize — drei's `<Line>` handles this.

Also in drei 10.7.8: `<QuadraticBezierLine>` (imperative `ref.setPoints(start, end, mid)` — animate without React re-render), `<CubicBezierLine>`, `<CatmullRomLine>` (`curveType: 'centripetal'`). **Do not render 4000 separate `<QuadraticBezierLine>` — that is 4000 draw calls.** Pre-tessellate into one `LineSegmentsGeometry` (8 segments/edge → 32k segments ≈ 64k tris, one draw call).

### 5.7 Workers

`new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })` works in Next 15 + Turbopack with **no config**. Confirmed by the Turbopack API reference: webpack magic comments explicitly apply to `new Worker()`, and there is a first-class `turbopackWorkerAssetPrefix` option ("Mirrors webpack's `output.workerPublicPath`").

Constraints: the `new URL(...)` must be a **static literal** (no template strings) for the bundler to trace it; instantiate inside `useEffect`, never during SSR; `'use client'` on the importing module.

**Transferable vs SharedArrayBuffer:** at 2000 nodes the positions buffer is 24 KB. `postMessage(buf, [buf.buffer])` is O(1). SAB requires cross-origin isolation (`COOP: same-origin` + `COEP: require-corp`), which breaks cross-origin iframes/images/scripts lacking CORP. **Not worth it at this size** — SAB starts to pay above ~10⁵ nodes.

### 5.8 Recency

Beck, Burch, Diehl & Weiskopf 2017, "A Taxonomy and Survey of Dynamic Graph Visualization", *CGF* 36(1):133-159 — primary axis is animation (time→time) vs timeline (time→space). **Engram's case is neither**: a *scalar recency attribute per node*, i.e. the degenerate time→visual-variable case. Encode it as a retinal variable, not as animation of topology.

Formula: `recency = exp(-ln(2) · age_days / halflife_days)` = `0.5^(age/halflife)`. Bounded in [0,1], one tunable, directly usable as an alpha or emissive multiplier. Continuous analogue of Ebbinghaus (1885) and SM-2 retrievability. Contrast Hacker News (`(points−1)/(age_hours+2)^1.8`, power-law) and Reddit hot (log-vote + linear time) — exponential fits better here because it is bounded.

There is **no widely adopted staleness visual standard.** Closest prior art: `ElsaTam/obsidian-extended-graph` (property-driven node colouring), Juggl's property-keyed style rules. Genuinely open design space.

---

## 6. UX prior art — what to steal

Full survey in the research session; the durable extracts:

### Obsidian
Node size = inbound link count, and that is the **only** built-in importance signal. Settings: Filters (search query, tags, attachments, orphans), **Groups** (colour by arbitrary search query — the manual meaning layer everyone actually uses), Display (**Text fade threshold** — a global alpha, not per-node LOD), Forces. Local graph adds a **depth slider**.

The canonical critique thread is [forum.obsidian.md/t/71316](https://forum.obsidian.md/t/whats-the-point-of-the-graph-view-how-are-you-using-it/71316). Sharpest diagnosis, from `zhMGjFoyz`: *"the position of each note changes on every load… This problem even occurs at depth = 2 on the local graph… You can not pin nodes."* Recurring r/ObsidianMD line: *"Local graph view is great! …the global graph is a huge marketing gimmick."*

The failure ladder: **<50** nothing breaks; **~200** force layout collapses and degree-based radius saturates; **~200 local at depth 2** even the local graph overlaps; **~500** render cost; **any size** non-deterministic layout destroys spatial memory.

Structural critique worth internalising: *"It does not show note status. It does not show priorities. It does not tell you which notes are stale, which are drafts, which are finished. The graph is a topological map of your connections, not an operational view of your knowledge work."*

**Plugins are the real signal.** *Smart Connections* (5,389★) — the most-adopted embeddings feature in the space, and its form factor is a **ranked list with a score**, with pin/hide/drag-to-link, where *"hidden and pinned connections are used by new connections algorithms to improve results."* *Graph Analysis* (529★) — co-citations, Adamic-Adar link prediction, and the documented trick of CSS-hiding `analysis-linked` rows so the panel becomes a pure **"should be linked but isn't" queue**. *ExcaliBrain* (987★) — README opens *"inspired by TheBrain"*; a 200k-member community built a TheBrain clone because a flat force graph cannot navigate. *New 3D Graph* (Apoo711, pushed 2026-08) — Rust/WASM Barnes-Hut octree in a Web Worker with SIMD, zero-copy transfers, kinetic-energy cooling, GPU instancing, drag-to-pin, and a **label visibility distance** LOD.

### TheBrain — the strongest focus+context model
The **plex** centres the active thought with four fixed zones: **parent above, child below, sibling right, JUMP left** — *"related to the active thought but neither child nor parent… an 'equal weight' relationship."* The jump gate gives non-hierarchical relations their own permanent spatial channel. Contrast Obsidian, where hierarchy and association are the same undifferentiated line.

**Gates:** a circular glyph per direction with three states — **hollow** (no links), **solid** (links, all visible), **solid in a contrasting colour** (links to thoughts *not currently shown*). Cleanest solution found to *"what am I not seeing?"*, and it doubles as a drag handle for creating links.

Hard scale guards: only one hop is ever drawn; *"Sibling thoughts will not be displayed if there are more than 50 parents."* Brains scale to hundreds of thousands of thoughts precisely because the plex never draws more than one hop. Also: **Past Thought List** (*"the visual representation of the phrase, 'train of thought'"*), Pins, and search that ranks Exact → Starting → Continuous → Matches with **last-30-days-activated first within each band.**

### Kumu — the best focus *controls*
Click-and-hold to focus; **`+`/`-` steps degree by one, number keys jump to exactly N, `esc` restores.** Declarative presets: `@settings { focus: #jack out 2 }`, `focus-direction: in|out|all`, and **`focus: prompt`** — you never see the whole map, you assemble the view from search. Metrics (degree, betweenness, eigenvector, reach) write to a field so you can style on them: `element["betweenness">"0.6"] { color: blue }`. Uses SLPA for **overlapping** communities. Two lines of honesty worth adopting: *"not all networks have meaningful community structure"* and *"use the results to ask better questions, but don't take them as fact."*

### Nomic Atlas — the embedding-atlas model
No edges; points positioned by projection with a topic-label layer. Their own metaphor: *"When we see the whole world on our screen at once, we can see labels of continents, countries… Zooming in brings more granularity, like states and provinces… In Atlas, topics reveal themselves in a similar way."* Mechanics: **2–3 level topic hierarchy** (`broad`/`medium`/`specific`), **Color by topic at any level**, **click a label to filter**, and **Edit Topic Labels in place** with the cluster's top keywords shown next to an editable name.

### The rest, briefly
- **Logseq** — default graph mode is **tags-and-objects** (the type skeleton, not raw page soup); depth slider **disabled unless nodes are selected**; **time-travel slider** over creation date; `show-journals?` defaults **off** because daily notes are universal hubs that destroy modularity.
- **Roam** — the community defends linked references, not the graph. Transferable: references as live editable blocks in context, **Unlinked References** as a standing "you should link this" queue, **filter backlinks by co-occurring page**, and the right sidebar as a stack of 3–8 contexts.
- **Reflect** — own docs undercut the graph: *"other than creating pretty visualizations… the answer is to do with recall."* One stealable rule: **backlinks are for entities, tags are for categories.**
- **Mem** — *never had a graph.* The 2023 sunset cut every manual-organisation feature on the principle *"concepts and features in Mem are ones that the knowledge assistant is aware of."* A graph view fails that test. Its **Deep Search** is two-tier: instant lexical, then semantic streaming in.
- **Capacities** — *"There is no global or full-space graph view. Each graph is scoped to one object."* Typed properties render as edge labels; typed vs untyped edges are visually distinguished. The type system carries the meaning so the graph doesn't have to.
- **Tana** — no graph visualization, but **merge proposals** are the state of the art for machine-augmented graphs: all AI writes go through **proposal → diff → approve/reject**, including deletes. *"This is how Tana prevents the AI-slop problem that hits systems where agents can only append content."* Maps directly onto `ai_suggested` / `ai_approved`.
- **Foam** (17,369★) — **Named Views**: a `foam.graph.views` array of saved, keyboard-bindable graph lenses with a `"Default"` applied automatically; group rules match type/path/tag/title/**any frontmatter key** with `/regex/` support, last matching group wins. Plus **Preview Mode** — click a node, get a rendered preview in a side panel.
- **InfraNodus** — the only tool whose primary output is a **question**. "Topics to Connect" finds two important-but-poorly-connected clusters and generates a bridging question. Also **"Reveal Underlying Ideas"** (remove top-betweenness nodes to see what hides behind them) and **Jenks natural breaks** to decide how many labels to show.
- **Heptabase / Scrintal / Obsidian Canvas** — the anti-graph position: spatial memory *because a human placed the cards*. Scaling strategy is **partition** (many small boards), not layout.
- **Dead:** Napkin's desktop graph switched off 2026-06-30 (now a resurfacing "Daily Flow"; *"we don't offer note imports as they'd usually clutter your Napkin"* — a deliberate corpus cap as design strategy); Kosmik sunsets 2026-05-31; Athens unmaintained since Feb 2023.

---

## 7. Library scan

| Library | Version / activity | Compatible? | Verdict |
| --- | --- | --- | --- |
| `d3-force-3d` | 3.0.6, pub 2025-04-09 | Yes — pure math | **Strongest recommendation.** Barnes-Hut octree, `numDimensions(3)`, seeded, `forceX/Y/Z` for embedding anchors, `forceRadial` for shells. |
| `graphology` + `graphology-communities-louvain` | 0.26.0 / 2.0.2; 1.5M dl/wk | Yes — pure data | **Adopt for clustering.** 52 ms / 1000 nodes, seedable. Works today. |
| `three-stdlib` | 2.36.1 — **already installed via drei** | Yes | **Zero install.** 4-component vertex colours → per-edge alpha in one draw call. |
| `troika-three-text` | 0.52.5 — **already installed via drei** | Yes | **Zero install.** drei `<Text>`, SDF billboards; replaces DOM `<Html>` labels. |
| `@react-three/postprocessing` | 3.0.5, pub 2026-08-09 | Yes — peers `three >=0.182`, `@react-three/fiber >=9.7.0` | Adopt if you want real bloom. ⚠️ peer wants `react ^19.2.0`; repo pins `19.1.0` — verify first. |
| `@saehrimnir/druidjs` | 0.9.0, pub 2026-08-02 | Yes — pure math | Better than `umap-js` for a determinism-hard product (`seed` is first-class). Week 2. |
| `umap-js` | 1.4.0, pub 2024-06-05 | Yes — pure math | Works, seedable, but no spectral init and slow in pure JS. |
| `three-forcegraph` | 1.43.4, pub 2026-04-16 | Yes — subclasses `THREE.Group` | Study, don't adopt. Composes into an existing scene, but no determinism guarantee. |
| `r3f-forcegraph` | 1.1.1, pub 2025-07-03, ~1.1k dl/wk | Yes — is an R3F component | Study. Owns node/edge rendering, which is where Engram's identity lives. |
| `ngraph.forcelayout` | 3.3.1, pub 2022 | Yes — pure math | Viable fallback. 3D + Barnes-Hut, hard-seeded. `d3-force-3d` is better maintained. |
| `meshline` | 3.3.1 — already via drei | Yes | Tapered lines via `widthCallback`. One material per line, no batching win. |
| `three-mesh-bvh` | drei ships 0.8.3; upstream 0.9.14 | Yes | **Does not solve InstancedMesh picking.** |
| `d3-hierarchy` | 3.1.2 (2022) | Yes | Only if bundling. LCA is ~15 lines from `parentId`. |
| `graphology-layout-forceatlas2` | 0.10.1 | ✗ **2D only** | No. Its `/worker` entry is worth reading as a pattern. |
| `3d-force-graph` / `react-force-graph-3d` | 1.80.0 / 1.29.1 | ✗ owns renderer | No. |
| `@cosmograph/cosmos` | 3.4.1 | ✗ luma.gl | No — abandoning Three.js. Excellent inspiration. |
| `sigma` | 3.0.3 | ✗ **2D only, own renderer** | No. |

**Nothing currently installed needs replacing.** The largest wins — instancing, per-edge alpha, SDF labels — are available with **zero new dependencies** via drei 10.7.8 and its bundled `three-stdlib`.

---

## 8. Prerequisites before Week 2 visualization work

1. **Persist `excerpt`** (or full content) on `pages` — see §3.1.
2. **Add `edges.confidence float`** — or reuse `link_suggestions.confidence`.
3. **Decide the public-graph story** — route change *and* RLS policy, not just middleware.
4. Consider persisting `depth` — currently recomputed twice per load.

After any migration: `supabase gen types typescript --project-id skjnmileqyxrnjvxipwm > utils/supabase/database.types.ts`
