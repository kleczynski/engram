import { createAdminClient } from "@/utils/supabase/server";

export type ProposeNoteInput = {
  title: string;
  body: string;
  kind?: "note" | "question";
  targetPageId?: string;
  reasoning: string;
  confidence?: number;
  sourceAgent?: string;
};

export const proposeNoteSchema = {
  name: "propose_note",
  description:
    "Propose a new note or question to attach to the Engram vault. All agent writes stage to the human review queue and are never written directly to pages.",
  inputSchema: {
    type: "object",
    properties: {
      title: {
        type: "string",
        description: "Concise title of the proposed note or question.",
      },
      body: {
        type: "string",
        description: "Markdown body content (max 2000 chars).",
      },
      kind: {
        type: "string",
        enum: ["note", "question"],
        description: "Whether this proposal is a Note or an open Question (default: 'note').",
      },
      targetPageId: {
        type: "string",
        description: "UUID of the existing page or node to attach/link this note to.",
      },
      reasoning: {
        type: "string",
        description: "Why this note or question should be added and how it connects to the target node.",
      },
      confidence: {
        type: "number",
        description: "Confidence score in [0.0, 1.0].",
      },
      sourceAgent: {
        type: "string",
        description: "Identifier of the agent submitting the proposal (e.g., 'researcher-agent').",
      },
    },
    required: ["title", "body", "reasoning"],
  },
};

export async function handleProposeNote(input: ProposeNoteInput) {
  const title = input.title?.trim();
  const body = input.body?.trim();
  const reasoning = input.reasoning?.trim();

  if (!title) return { error: "Title is required." };
  if (!body) return { error: "Body is required." };
  if (!reasoning) return { error: "Reasoning is required." };

  const kind = input.kind === "question" ? "question" : "note";
  const confidence = Math.min(Math.max(0, input.confidence ?? 0.85), 1.0);
  const sourceAgent = input.sourceAgent?.trim() || "external-mcp-agent";

  const supabase = createAdminClient();

  // Validate targetPageId if provided
  let targetPageId: string | null = null;
  if (input.targetPageId) {
    const { data: targetPage } = await supabase
      .from("pages")
      .select("id")
      .eq("id", input.targetPageId)
      .single();

    if (targetPage) {
      targetPageId = targetPage.id;
    }
  }

  const { data: proposal, error } = await supabase
    .from("proposals")
    .insert({
      type: kind,
      status: "pending",
      source_agent: sourceAgent,
      confidence,
      reasoning,
      target_page_id: targetPageId,
      payload: {
        title,
        body,
        kind,
        targetPageId,
      },
    })
    .select()
    .single();

  if (error || !proposal) {
    throw new Error(`Failed to stage proposal: ${error?.message}`);
  }

  return {
    proposalId: proposal.id,
    type: proposal.type,
    status: proposal.status,
    message: "Proposal staged successfully for human review in Engram Review Queue.",
  };
}
