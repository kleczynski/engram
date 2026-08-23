import { createAdminClient } from "@/utils/supabase/server";

export type GetNodeContextInput = {
  nodeId: string;
};

export const getNodeContextSchema = {
  name: "get_node_context",
  description:
    "Retrieve full node metadata, body, and connected 1-hop neighborhood (parents, children, relations, AI links).",
  inputSchema: {
    type: "object",
    properties: {
      nodeId: {
        type: "string",
        description: "UUID of the target node in Engram.",
      },
    },
    required: ["nodeId"],
  },
};

export async function handleGetNodeContext(input: GetNodeContextInput) {
  const { nodeId } = input;
  if (!nodeId) {
    return { error: "nodeId is required." };
  }

  const supabase = createAdminClient();

  // 1. Fetch node metadata
  const { data: node, error: nodeError } = await supabase
    .from("pages")
    .select("id, notion_id, title, kind, source, body, excerpt, status, depth, hub_score, notion_url, lucid_url, last_edited_time")
    .eq("id", nodeId)
    .single();

  if (nodeError || !node) {
    return { error: `Node with ID ${nodeId} not found.` };
  }

  // 2. Fetch 1-hop connected edges
  const { data: edges, error: edgesError } = await supabase
    .from("edges")
    .select("id, source_page_id, target_page_id, edge_type, confidence")
    .or(`source_page_id.eq.${nodeId},target_page_id.eq.${nodeId}`);

  if (edgesError) {
    throw new Error(`Failed to fetch node edges: ${edgesError.message}`);
  }

  const neighborIds = new Set<string>();
  for (const edge of edges ?? []) {
    if (edge.source_page_id && edge.source_page_id !== nodeId) {
      neighborIds.add(edge.source_page_id);
    }
    if (edge.target_page_id && edge.target_page_id !== nodeId) {
      neighborIds.add(edge.target_page_id);
    }
  }

  let neighbors: { id: string; title: string; kind: string; hub_score: number | null }[] = [];
  if (neighborIds.size > 0) {
    const { data: neighborNodes } = await supabase
      .from("pages")
      .select("id, title, kind, hub_score")
      .in("id", Array.from(neighborIds));
    neighbors = neighborNodes ?? [];
  }

  const neighborMap = new Map(neighbors.map((n) => [n.id, n]));

  const connections = (edges ?? []).map((edge) => {
    const isSource = edge.source_page_id === nodeId;
    const otherId = isSource ? edge.target_page_id : edge.source_page_id;
    const otherNode = otherId ? neighborMap.get(otherId) : undefined;

    return {
      edgeId: edge.id,
      direction: isSource ? "outgoing" : "incoming",
      type: edge.edge_type,
      confidence: edge.confidence,
      connectedNodeId: otherId,
      connectedNodeTitle: otherNode?.title ?? "Unknown",
      connectedNodeKind: otherNode?.kind ?? "notion_page",
    };
  });

  return {
    node: {
      id: node.id,
      title: node.title,
      kind: node.kind,
      source: node.source,
      body: node.body,
      excerpt: node.excerpt,
      status: node.status,
      depth: node.depth,
      hubScore: node.hub_score,
      notionUrl: node.notion_url,
      lucidUrl: node.lucid_url,
      lastEditedTime: node.last_edited_time,
    },
    neighborhood: {
      totalConnections: connections.length,
      connections,
    },
  };
}
