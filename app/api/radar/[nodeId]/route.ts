import { NextResponse } from "next/server";

import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ nodeId: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { nodeId } = await params;
  if (!nodeId) {
    return NextResponse.json({ error: "Node ID is required." }, { status: 400 });
  }

  const url = new URL(request.url);
  const matchCountParam = url.searchParams.get("limit");
  const thresholdParam = url.searchParams.get("threshold");

  const matchCount = matchCountParam ? Math.min(Math.max(1, parseInt(matchCountParam, 10)), 20) : 5;
  const similarityThreshold = thresholdParam ? parseFloat(thresholdParam) : 0.5;

  try {
    const { data, error } = await supabase.rpc("match_unlinked_page_neighbors", {
      target_page_id: nodeId,
      match_count: matchCount,
      similarity_threshold: similarityThreshold,
    });

    if (error) {
      console.error("[api/radar RPC error]", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      targetNodeId: nodeId,
      candidates: data ?? [],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to query radar candidates";
    console.error("[api/radar]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
