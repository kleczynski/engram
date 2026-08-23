import { createAdminClient } from "@/utils/supabase/server";

export type SearchVaultInput = {
  query: string;
  limit?: number;
};

export const searchVaultSchema = {
  name: "search_vault",
  description:
    "Search nodes in Engram vault by keyword/title. Returns title, kind, hub score, excerpt, and node id.",
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Keywords or phrase to search across node titles and excerpts.",
      },
      limit: {
        type: "number",
        description: "Maximum number of results to return (default: 10, max: 30).",
      },
    },
    required: ["query"],
  },
};

export async function handleSearchVault(input: SearchVaultInput) {
  const query = input.query?.trim();
  if (!query) {
    return { error: "Search query is required." };
  }

  const limit = Math.min(Math.max(1, input.limit ?? 10), 30);
  const supabase = createAdminClient();

  // Search in title, excerpt, and body
  const { data, error } = await supabase
    .from("pages")
    .select("id, title, kind, source, hub_score, excerpt, body, last_edited_time")
    .or(`title.ilike.%${query}%,excerpt.ilike.%${query}%,body.ilike.%${query}%`)
    .order("hub_score", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`search_vault query failed: ${error.message}`);
  }

  return {
    query,
    count: data?.length ?? 0,
    results: (data ?? []).map((node) => ({
      id: node.id,
      title: node.title,
      kind: node.kind,
      source: node.source,
      hubScore: node.hub_score,
      excerpt: node.excerpt ?? node.body?.slice(0, 300) ?? null,
      lastEditedTime: node.last_edited_time,
    })),
  };
}
