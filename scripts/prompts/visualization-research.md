Read AGENTS.md in /Users/kacper.leczynski/Desktop/engram first.

## Task: Visualization research — state of the art for knowledge graph UX

This is a RESEARCH session only. Do not write application code. Do not edit any files in the repo.
Produce a structured research report as your final output.

### Context

Engram renders a personal knowledge graph: currently 76 Notion pages as pulsing neurons in Three.js,
connected by hierarchy edges (parent → child from Notion subpages). The graph loads at `/graph`.

Current stack (do not propose replacing these):
- Three.js 0.185 + @react-three/fiber 9 + @react-three/drei 10
- Layout: deterministic force-relaxation on depth shells (`lib/graph/layout.ts`)
  - Shell radius 210, falloff 0.78, 240 iterations, repulsion 9000, spring 0.014
  - Node radius = `6 + edgeCount*2 + hub_score*5` (hub_score = log2(descendants), cap 6)
- Two edge types exist (hierarchy, relation); ai_suggested/ai_approved edge types are reserved
- Filter: title regex (observability branch) or All; default is All
- Interaction: click → SidePanel with page excerpt + children list; OrbitControls for camera

Near-future scale: 76 nodes today → potentially 500–2000 when full Notion workspace is crawled.

Core problem to solve (both must be addressed):
1. **Meaning** — nodes look similar; hard to tell at a glance what is important vs. noise
2. **Connection** — only hierarchy edges exist; semantic/conceptual links between distant nodes
   are invisible (Week 2 will add AI-suggested edges, but the visual system must handle them well)

### Research brief

**Part 1 — UX inspiration**

Research these tools and extract the specific visual/interaction patterns worth stealing:
- Obsidian graph view (local + global)
- Roam Research graph
- Logseq graph
- Reflect
- Mem
- Any other knowledge graph tool active in 2026 worth knowing about

For each: what does it do well for meaning and connection? What breaks down at scale (200+ nodes)?
What specific pattern (hover preview, cluster coloring, edge bundling, focus+context, etc.) is
the highest-ROI steal for Engram?

**Part 2 — Algorithms and techniques**

Research and evaluate these techniques for applicability to the current Three.js/R3F stack:

- Semantic clustering (group nodes by embedding-space proximity — Week 2 will have embeddings)
- Hierarchical edge bundling (reduce visual clutter on dense graphs)
- Focus+context (fisheye / detail-on-demand without leaving 3D)
- Temporal / recency weighting (recently edited nodes more prominent)
- Degree-based visual encoding beyond current radius formula
- Force-directed alternatives (e.g. t-SNE-inspired 3D layouts, UMAP projection for clusters)
- GPU instancing for 500+ nodes in Three.js (current approach: one mesh per node)

For each: feasibility rating (easy/medium/hard) within the existing R3F stack, estimated
implementation complexity, and whether it requires Week 2 embeddings or works with current data.

**Part 3 — Library scan**

Are there Three.js-compatible or R3F-native libraries that would accelerate any of the above?
e.g. force-graph (3d-force-graph), react-force-graph, sigma.js (2D only — flag if so),
d3-force in 3D, custom GLSL shaders. For each: compatible with Three.js 0.185 / R3F 9, active
maintenance, what it replaces or augments.

**Part 4 — Ranked recommendations**

Produce a prioritized list of at most 8 improvements, ranked by ROI for Engram specifically:
- What the improvement is
- Which problem it solves (meaning / connection / scale / interaction)
- Feasibility: works now (no embeddings needed) vs. requires Week 2
- Implementation effort: small (1 session) / medium (2–3 sessions) / large (rewrite)
- Any hard dependency or prerequisite

### Output format

Structured markdown report. Sections matching the four parts above. End with the ranked
recommendations table. Be specific — cite the tool/paper/library by name, not vague gestures.
Flag anything that would require abandoning Three.js/R3F (those are off the table).

Do not implement. Do not edit repo files. Research and report only.
