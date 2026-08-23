import type { GraphEdge, GraphNode } from "@/lib/graph/types";

export type FocusDirection = "all" | "in" | "out";

export type GateState = "hollow" | "solid" | "elided";

export type NodeGateStatus = {
  incoming: GateState;
  outgoing: GateState;
  hasElidedNeighbors: boolean;
};

export type DoiResult = {
  focusId: string | null;
  maxHops: number;
  direction: FocusDirection;
  hopMap: Map<string, number>;
  doiMap: Map<string, number>;
  visibleIds: Set<string>;
  gateStatusMap: Map<string, NodeGateStatus>;
};

/**
 * Computes Degree-of-Interest (DOI) for every node in the graph relative to
 * a focus node or active investigation using N-hop BFS (VISUALIZATION.md §2 #2).
 *
 * When focusId is null, returns a neutral global view (all nodes visible, DOI = 1.0).
 * When focusId is active:
 * - Hop 0 (focus node): DOI = 1.0, full prominence
 * - Hop 1..N: Sub-linearly attenuated DOI (0.85 -> 0.45)
 * - Hop > N (elided): Attenuated to background floor (DOI = 0.12)
 */
export function computeDoi({
  nodes,
  edges,
  focusId,
  maxHops = 2,
  direction = "all",
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  focusId: string | null;
  maxHops?: number;
  direction?: FocusDirection;
}): DoiResult {
  const hopMap = new Map<string, number>();
  const doiMap = new Map<string, number>();
  const visibleIds = new Set<string>();
  const gateStatusMap = new Map<string, NodeGateStatus>();

  // Build directional adjacency lists
  const outgoingAdjacency = new Map<string, string[]>();
  const incomingAdjacency = new Map<string, string[]>();
  const undirectedAdjacency = new Map<string, string[]>();

  for (const node of nodes) {
    outgoingAdjacency.set(node.id, []);
    incomingAdjacency.set(node.id, []);
    undirectedAdjacency.set(node.id, []);
  }

  for (const edge of edges) {
    if (!outgoingAdjacency.has(edge.source) || !outgoingAdjacency.has(edge.target)) {
      continue;
    }
    outgoingAdjacency.get(edge.source)!.push(edge.target);
    incomingAdjacency.get(edge.target)!.push(edge.source);
    undirectedAdjacency.get(edge.source)!.push(edge.target);
    undirectedAdjacency.get(edge.target)!.push(edge.source);
  }

  if (!focusId || !nodes.some((n) => n.id === focusId)) {
    // Global view: everything is visible, neutral DOI
    for (const node of nodes) {
      hopMap.set(node.id, 0);
      doiMap.set(node.id, 1.0);
      visibleIds.add(node.id);

      const outCount = outgoingAdjacency.get(node.id)?.length ?? 0;
      const inCount = incomingAdjacency.get(node.id)?.length ?? 0;

      gateStatusMap.set(node.id, {
        incoming: inCount > 0 ? "solid" : "hollow",
        outgoing: outCount > 0 ? "solid" : "hollow",
        hasElidedNeighbors: false,
      });
    }

    return {
      focusId: null,
      maxHops,
      direction,
      hopMap,
      doiMap,
      visibleIds,
      gateStatusMap,
    };
  }

  // BFS from focus node
  hopMap.set(focusId, 0);
  const queue: [string, number][] = [[focusId, 0]];

  while (queue.length > 0) {
    const [currentId, currentHops] = queue.shift()!;
    if (currentHops >= maxHops) continue;

    let neighbors: string[] = [];
    if (direction === "out") {
      neighbors = outgoingAdjacency.get(currentId) ?? [];
    } else if (direction === "in") {
      neighbors = incomingAdjacency.get(currentId) ?? [];
    } else {
      neighbors = undirectedAdjacency.get(currentId) ?? [];
    }

    for (const neighborId of neighbors) {
      if (!hopMap.has(neighborId)) {
        hopMap.set(neighborId, currentHops + 1);
        queue.push([neighborId, currentHops + 1]);
      }
    }
  }

  // Populate visible set and compute DOI
  for (const node of nodes) {
    const hops = hopMap.get(node.id);
    if (hops !== undefined && hops <= maxHops) {
      visibleIds.add(node.id);
      // DOI decay: hop 0 = 1.0, hop 1 = 0.78, hop 2 = 0.56, hop 3 = 0.40...
      const attenuation = Math.pow(0.75, hops);
      doiMap.set(node.id, Math.max(0.3, attenuation));
    } else {
      hopMap.set(node.id, Infinity);
      doiMap.set(node.id, 0.1);
    }
  }

  // Calculate 3-State Gate Glyphs (TheBrain indicator per direction, VISUALIZATION.md §2 #5)
  for (const node of nodes) {
    const outNeighbors = outgoingAdjacency.get(node.id) ?? [];
    const inNeighbors = incomingAdjacency.get(node.id) ?? [];

    let outgoingGate: GateState = "hollow";
    if (outNeighbors.length > 0) {
      const anyElided = outNeighbors.some((targetId) => !visibleIds.has(targetId));
      outgoingGate = anyElided ? "elided" : "solid";
    }

    let incomingGate: GateState = "hollow";
    if (inNeighbors.length > 0) {
      const anyElided = inNeighbors.some((sourceId) => !visibleIds.has(sourceId));
      incomingGate = anyElided ? "elided" : "solid";
    }

    gateStatusMap.set(node.id, {
      incoming: incomingGate,
      outgoing: outgoingGate,
      hasElidedNeighbors: outgoingGate === "elided" || incomingGate === "elided",
    });
  }

  return {
    focusId,
    maxHops,
    direction,
    hopMap,
    doiMap,
    visibleIds,
    gateStatusMap,
  };
}
