import { createAdminClient } from "@/utils/supabase/server";

export const getActiveInvestigationsSchema = {
  name: "get_active_investigations",
  description:
    "Retrieve active investigations and open questions from the Engram working set (representing current cognitive focus and known holes).",
  inputSchema: {
    type: "object",
    properties: {},
  },
};

export async function handleGetActiveInvestigations() {
  const supabase = createAdminClient();

  const [investigationsRes, questionsRes] = await Promise.all([
    supabase
      .from("pages")
      .select("id, title, body, status, hub_score, last_edited_time, created_at")
      .eq("kind", "investigation")
      .eq("status", "active")
      .order("created_at", { ascending: false }),
    supabase
      .from("pages")
      .select("id, title, body, status, hub_score, last_edited_time, created_at")
      .eq("kind", "question")
      .eq("status", "open")
      .order("created_at", { ascending: false }),
  ]);

  if (investigationsRes.error) {
    throw new Error(`Failed to fetch investigations: ${investigationsRes.error.message}`);
  }
  if (questionsRes.error) {
    throw new Error(`Failed to fetch questions: ${questionsRes.error.message}`);
  }

  return {
    activeInvestigations: (investigationsRes.data ?? []).map((inv) => ({
      id: inv.id,
      title: inv.title,
      body: inv.body,
      status: inv.status,
      hubScore: inv.hub_score,
      lastEditedTime: inv.last_edited_time,
    })),
    openQuestions: (questionsRes.data ?? []).map((q) => ({
      id: q.id,
      title: q.title,
      body: q.body,
      status: q.status,
      hubScore: q.hub_score,
      lastEditedTime: q.last_edited_time,
    })),
  };
}
