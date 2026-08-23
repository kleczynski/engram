import { createAdminClient } from "@/utils/supabase/server";

export type ProposeLinkInput = {
  sourcePageId: string;
  targetPageId: string;
  reasoning: string;
  confidence?: number;
  sourceAgent?: string;
};

export const proposeLinkSchema = {
  name: "propose_link",
  description:
    "Propose a semantic synapse link between two existing nodes. All agent writes stage to the human review queue and are never written directly to edges.",
  inputSchema: {
    type: "object",
    properties: {
      sourcePageId: {
        type: "string",
        description: "UUID of the source node.",
      },
      targetPageId: {
        type: "string",
        description: "UUID of the target node.",
      },
      reasoning: {
        type: "string",
        description: "Explanation of why these two concepts/nodes should be linked.",
      },
      confidence: {
        type: "number",
        description: "Confidence score in [0.0, 1.0].",
      },
      sourceAgent: {
        type: "string",
        description: "Identifier of the agent creating the proposal.",
      },
    },
    required: ["sourcePageId", "targetPageId", "reasoning"],
  },
};

export async function handleProposeLink(input: ProposeLinkInput) {
  const { sourcePageId, targetPageId } = input;
  const reasoning = input.reasoning?.trim();

  if (!sourcePageId || !targetPageId) {
    return { error: "Both sourcePageId and targetPageId are required." };
  }
  if (sourcePageId === targetPageId) {
    return { error: "Cannot create self-referencing links." };
  }
  if (!reasoning) {
    return { error: "Reasoning is required." };
  }

  const confidence = Math.min(Math.max(0, input.confidence ?? 0.85), 1.0);
  const sourceAgent = input.sourceAgent?.trim() || "external-mcp-agent";

  const supabase = createAdminClient();

  // Validate that both nodes exist
  const { data: nodes, error: nodesError } = await supabase
    .from("pages")
    .select("id, title")
    .in("id", [sourcePageId, targetPageId]);

  if (nodesError || !nodes || nodes.length < 2) {
    return { error: "One or both nodes do not exist in Engram vault." };
  }

  // Check if edge already exists
  const { data: existingEdge } = await supabase
    .from("edges")
    .select("id")
    .or(
      `and(source_page_id.eq.${sourcePageId},target_page_id.eq.${targetPageId}),and(source_page_id.eq.${targetPageId},target_page_id.eq.${sourcePageId})`,
    )
    .limit(1);

  if (existingEdge && existingEdge.length > 0) {
    return { error: "A synapse edge already connects these two nodes." };
  }

  const { data: proposal, error } = await supabase
    .from("proposals")
    .insert({
      type: "link",
      status: "pending",
      source_agent: sourceAgent,
      confidence,
      reasoning,
      source_page_id: sourcePageId,
      target_page_id: targetPageId,
      payload: {
        sourcePageId,
        targetPageId,
        sourceTitle: nodes.find((n) => n.id === sourcePageId)?.title,
        targetTitle: nodes.find((n) => n.id === targetPageId)?.title,
      },
    })
    .select()
    .single();

  if (error || !proposal) {
    throw new Error(`Failed to stage link proposal: ${error?.message}`);
  }

  return {
    proposalId: proposal.id,
    type: "link",
    status: proposal.status,
    message: "Link proposal staged successfully for human review in Engram Review Queue.",
  };
}
