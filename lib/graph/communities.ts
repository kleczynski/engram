import GraphologyGraph from "graphology";
import louvain from "graphology-communities-louvain";

/**
 * 32-bit Mulberry PRNG for a fixed seed so Louvain's random node visit order
 * produces bit-identical community assignments on every invocation.
 */
function mulberry32(seed: number) {
  let s = seed;
  return function () {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULT_SEED = 42;
export const MAX_COMMUNITY_TIERS = 7; // Top 7 communities (0..6), then 7 for other

/**
 * Detects communities using Louvain algorithm with a deterministic seed,
 * ordering communities by size (descending) and lowest node ID (ascending) to break ties.
 *
 * Returns a map of nodeId -> community tier (0..7).
 */
export function detectCommunities(
  nodeIds: string[],
  edges: { source: string; target: string }[],
  seed = DEFAULT_SEED,
): Map<string, number> {
  const result = new Map<string, number>();
  if (nodeIds.length === 0) return result;

  const graph = new GraphologyGraph({ type: "undirected", multi: false });
  for (const id of nodeIds) {
    if (!graph.hasNode(id)) {
      graph.addNode(id);
    }
  }

  for (const edge of edges) {
    if (
      edge.source !== edge.target &&
      graph.hasNode(edge.source) &&
      graph.hasNode(edge.target) &&
      !graph.hasEdge(edge.source, edge.target)
    ) {
      graph.addEdge(edge.source, edge.target);
    }
  }

  const rng = mulberry32(seed);
  const detailed = louvain.detailed(graph, { rng });

  // Group node IDs by raw community ID
  const communityNodes = new Map<number, string[]>();
  for (const [nodeId, rawComm] of Object.entries(detailed.communities)) {
    const list = communityNodes.get(rawComm) ?? [];
    list.push(nodeId);
    communityNodes.set(rawComm, list);
  }

  // Deterministic ordering: largest community first, ties broken by lowest node ID
  const sortedCommunities = Array.from(communityNodes.entries())
    .map(([rawComm, members]) => {
      const minNodeId = members.toSorted()[0];
      return { rawComm, size: members.length, minNodeId, members };
    })
    .toSorted((a, b) => {
      if (b.size !== a.size) return b.size - a.size;
      return a.minNodeId.localeCompare(b.minNodeId);
    });

  sortedCommunities.forEach((comm, rank) => {
    // Top 7 get 0..6, anything beyond gets 7 (neutral / other)
    const tier = rank < MAX_COMMUNITY_TIERS ? rank : MAX_COMMUNITY_TIERS;
    for (const memberId of comm.members) {
      result.set(memberId, tier);
    }
  });

  // Any node not assigned (e.g. isolated) defaults to other (7)
  for (const id of nodeIds) {
    if (!result.has(id)) {
      result.set(id, MAX_COMMUNITY_TIERS);
    }
  }

  return result;
}
