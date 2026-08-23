import { randomUUID } from "node:crypto";

import { createAdminClient } from "@/utils/supabase/server";

export type MaterializeResult = {
  success: boolean;
  action: "approve" | "reject";
  proposalId: string;
  createdNodeId?: string;
  createdEdgeId?: string;
};

/**
 * Handles the materialization of human review decisions:
 * - On approval: Converts proposal into real pages/edges in the Engram graph.
 * - On rejection: Marks rejected and records link pairs in rejected_links.
 */
export async function materializeProposal(
  proposalId: string,
  action: "approve" | "reject",
  modifiedPayload?: Record<string, unknown>,
): Promise<MaterializeResult> {
  const supabase = createAdminClient();

  // 1. Fetch proposal
  const { data: proposal, error: fetchError } = await supabase
    .from("proposals")
    .select("*")
    .eq("id", proposalId)
    .single();

  if (fetchError || !proposal) {
    throw new Error(`Proposal ${proposalId} not found.`);
  }

  if (proposal.status !== "pending") {
    throw new Error(`Proposal is already ${proposal.status}.`);
  }

  const payload = (modifiedPayload ?? (proposal.payload as Record<string, unknown>) ?? {}) as {
    title?: string;
    body?: string;
    kind?: string;
    targetPageId?: string;
    sourcePageId?: string;
  };

  // 2. Handle Rejection
  if (action === "reject") {
    const { error: updateError } = await supabase
      .from("proposals")
      .update({ status: "rejected" })
      .eq("id", proposalId);

    if (updateError) {
      throw new Error(`Failed to update proposal status: ${updateError.message}`);
    }

    // If it was a link, record in rejected_links to prevent future re-suggestions
    const sourceId = proposal.source_page_id || payload.sourcePageId;
    const targetId = proposal.target_page_id || payload.targetPageId;

    if (proposal.type === "link" && sourceId && targetId) {
      await supabase.from("rejected_links").upsert(
        {
          from_page_id: sourceId,
          to_page_id: targetId,
          rejected_at: new Date().toISOString(),
        },
        { onConflict: "from_page_id,to_page_id", ignoreDuplicates: true },
      );
    }

    return {
      success: true,
      action: "reject",
      proposalId,
    };
  }

  // 3. Handle Approval
  const now = new Date().toISOString();

  if (proposal.type === "link") {
    const sourceId = proposal.source_page_id || payload.sourcePageId;
    const targetId = proposal.target_page_id || payload.targetPageId;

    if (!sourceId || !targetId) {
      throw new Error("Missing source or target node for link proposal.");
    }

    // Insert approved synapse edge
    const { data: edge, error: edgeError } = await supabase
      .from("edges")
      .insert({
        source_page_id: sourceId,
        target_page_id: targetId,
        edge_type: "ai_approved",
        confidence: proposal.confidence,
        owner_id: proposal.owner_id,
      })
      .select("id")
      .single();

    if (edgeError) {
      throw new Error(`Failed to create approved edge: ${edgeError.message}`);
    }

    await supabase
      .from("proposals")
      .update({ status: "approved" })
      .eq("id", proposalId);

    return {
      success: true,
      action: "approve",
      proposalId,
      createdEdgeId: edge.id,
    };
  }

  // Handle Note or Question Approval
  const title = (payload.title ?? "Untitled Proposal").trim();
  const body = payload.body ?? null;
  const kind = payload.kind === "question" || proposal.type === "question" ? "question" : "note";
  const targetPageId = proposal.target_page_id || payload.targetPageId;

  const pageId = randomUUID();
  const notionId = `engram_${pageId.replace(/-/g, "")}`;

  const { data: newPage, error: pageError } = await supabase
    .from("pages")
    .insert({
      id: pageId,
      notion_id: notionId,
      title,
      body,
      kind,
      source: "agent",
      status: kind === "question" ? "open" : null,
      owner_id: proposal.owner_id,
      depth: 1,
      hub_score: 1,
      last_edited_time: now,
      last_synced_at: now,
    })
    .select("id")
    .single();

  if (pageError) {
    throw new Error(`Failed to create page from proposal: ${pageError.message}`);
  }

  let createdEdgeId: string | undefined;
  if (targetPageId) {
    const { data: edge } = await supabase
      .from("edges")
      .insert({
        source_page_id: targetPageId,
        target_page_id: pageId,
        edge_type: "ai_approved",
        confidence: proposal.confidence,
        owner_id: proposal.owner_id,
      })
      .select("id")
      .single();

    if (edge) createdEdgeId = edge.id;
  }

  await supabase
    .from("proposals")
    .update({ status: "approved" })
    .eq("id", proposalId);

  return {
    success: true,
    action: "approve",
    proposalId,
    createdNodeId: newPage.id,
    createdEdgeId,
  };
}
