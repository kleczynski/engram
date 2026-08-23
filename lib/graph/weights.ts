/** Scene units for a node with no edges and a neutral hub score. */
export const BASE_RADIUS = 6;

/**
 * Rebalanced node radius using square-root scaling (Stevens power law / Flannery correction)
 * to prevent large hubs from overlapping neighbours while keeping importance visible.
 */
export function nodeRadius(input: {
  edgeCount: number;
  hubScore: number;
}): number {
  const edgeTerm = Math.sqrt(Math.max(0, input.edgeCount)) * 4;
  const hubTerm = Math.sqrt(Math.max(0, input.hubScore)) * 3;
  return BASE_RADIUS + edgeTerm + hubTerm;
}

const RECENCY_HALF_LIFE_DAYS = 60;

/**
 * Computes exponential recency in [0, 1] based on last edited timestamp.
 * recency = exp(-ln(2) * age_days / halflife_days)
 */
export function computeRecency(
  lastEditedTime: string | null | undefined,
  halfLifeDays = RECENCY_HALF_LIFE_DAYS,
): number {
  if (!lastEditedTime) return 0.5;
  const timestamp = new Date(lastEditedTime).getTime();
  if (Number.isNaN(timestamp)) return 0.5;

  const ageMs = Math.max(0, Date.now() - timestamp);
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  const recency = Math.exp((-Math.LN2 * ageDays) / halfLifeDays);
  return Math.min(Math.max(recency, 0), 1);
}

/**
 * Maps recency to 2-3 discrete pulse speed tiers (rad/s) with >=100% frequency differences
 * for peripheral visual discriminability (VISUALIZATION.md §5.3).
 */
export function pulseSpeedForRecency(recency: number): number {
  if (recency >= 0.75) return 2.4; // Tier 1: Recent (< 25 days) -> Fast pulse
  if (recency >= 0.35) return 1.2; // Tier 2: Mid (25-90 days) -> Moderate pulse (100% slower)
  return 0.6; // Tier 3: Stale (> 90 days) -> Slow gentle pulse (100% slower)
}

const MAX_HUB_SCORE = 6;

/**
 * Hubs are pages that hold a large subtree beneath them. Log scaling keeps the
 * root from dwarfing everything else.
 */
export function hubScore(descendantCount: number): number {
  const raw = 1 + Math.log2(1 + Math.max(0, descendantCount));
  return Math.min(Math.round(raw * 100) / 100, MAX_HUB_SCORE);
}

/** Counts every descendant of each node in a parent-pointer forest. */
export function descendantCounts(
  nodes: { id: string; parentId: string | null }[],
): Map<string, number> {
  const childrenOf = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const siblings = childrenOf.get(node.parentId);
    if (siblings) siblings.push(node.id);
    else childrenOf.set(node.parentId, [node.id]);
  }

  const counts = new Map<string, number>();

  const walk = (id: string): number => {
    const cached = counts.get(id);
    if (cached !== undefined) return cached;

    // Seed before recursing so a cycle cannot loop forever.
    counts.set(id, 0);
    let total = 0;
    for (const childId of childrenOf.get(id) ?? []) {
      total += 1 + walk(childId);
    }
    counts.set(id, total);
    return total;
  };

  for (const node of nodes) walk(node.id);
  return counts;
}

/** Computes depth of each node in a parent-pointer forest with cycle protection. */
export function calculateDepths(
  nodes: { id: string; parentId: string | null }[],
): Map<string, number> {
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const depths = new Map<string, number>();

  const resolve = (id: string, seen = new Set<string>()): number => {
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    if (seen.has(id)) return 0;

    seen.add(id);
    const parentId = parentOf.get(id) ?? null;
    const depth = parentId ? resolve(parentId, seen) + 1 : 0;
    depths.set(id, depth);
    return depth;
  };

  for (const node of nodes) {
    resolve(node.id);
  }

  return depths;
}

const OBSERVABILITY_PATTERN =
  /observab|evaluat|\beval\b|llmops|monitor|telemetry|tracing|\btrace/i;

export function matchesObservability(title: string): boolean {
  return OBSERVABILITY_PATTERN.test(title);
}

/**
 * A page belongs to the Observability / Evaluation cluster when its own title
 * matches, or when it sits under a page that matches.
 */
export function observabilityCluster(
  nodes: { id: string; parentId: string | null; title: string }[],
): Set<string> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const cluster = new Set<string>();

  for (const node of nodes) {
    let current: (typeof nodes)[number] | undefined = node;
    const visited = new Set<string>();

    while (current && !visited.has(current.id)) {
      visited.add(current.id);

      if (cluster.has(current.id) || matchesObservability(current.title)) {
        cluster.add(node.id);
        break;
      }

      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }

  return cluster;
}

/**
 * Resolves effective depth for layout positioning (VISION.md §2 #18):
 * - Active investigations: depth 0 (center anchor alongside workspace root)
 * - Notion pages: tree depth
 * - Native notes/questions: 1 + min(depth of linked neighbours)
 * - Unlinked native notes: depth 9 (far outer shell)
 */
export function resolveEffectiveDepths(
  nodes: {
    id: string;
    parentId: string | null;
    depth?: number;
    kind?: string;
    source?: string;
    status?: string | null;
  }[],
  edges: { source: string; target: string }[] = [],
): Map<string, number> {
  const depths = new Map<string, number>();
  const baseDepths = calculateDepths(
    nodes.map((n) => ({ id: n.id, parentId: n.parentId })),
  );

  const neighborsOf = new Map<string, string[]>();
  for (const edge of edges) {
    if (!neighborsOf.has(edge.source)) neighborsOf.set(edge.source, []);
    if (!neighborsOf.has(edge.target)) neighborsOf.set(edge.target, []);
    neighborsOf.get(edge.source)!.push(edge.target);
    neighborsOf.get(edge.target)!.push(edge.source);
  }

  for (const node of nodes) {
    if (node.kind === "investigation" && node.status === "active") {
      depths.set(node.id, 0);
    } else if (!node.kind || node.kind === "notion_page" || node.source === "notion") {
      depths.set(node.id, node.depth ?? baseDepths.get(node.id) ?? 0);
    } else {
      const neighbors = neighborsOf.get(node.id) ?? [];
      if (neighbors.length === 0) {
        depths.set(node.id, 9);
      } else {
        const neighborDepths = neighbors
          .map((nId) => baseDepths.get(nId) ?? depths.get(nId) ?? 1)
          .filter((d) => d !== undefined);
        const minNeighborDepth =
          neighborDepths.length > 0 ? Math.min(...neighborDepths) : 0;
        depths.set(node.id, Math.min(minNeighborDepth + 1, 8));
      }
    }
  }

  return depths;
}
