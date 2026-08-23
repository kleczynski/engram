import { NextResponse } from "next/server";

import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayIso = todayStart.toISOString();

    const [pendingRes, approvedTodayRes, rejectedTodayRes, pagesRes] = await Promise.all([
      supabase
        .from("proposals")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
      supabase
        .from("proposals")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved")
        .gte("created_at", todayIso),
      supabase
        .from("proposals")
        .select("id", { count: "exact", head: true })
        .eq("status", "rejected")
        .gte("created_at", todayIso),
      supabase
        .from("pages")
        .select("id, title, kind"),
    ]);

    if (pendingRes.error) {
      throw new Error(`Failed to load proposals: ${pendingRes.error.message}`);
    }

    const pagesMap = new Map((pagesRes.data ?? []).map((p) => [p.id, p]));

    const enrichedProposals = (pendingRes.data ?? []).map((proposal) => {
      const targetPage = proposal.target_page_id ? pagesMap.get(proposal.target_page_id) : undefined;
      const sourcePage = proposal.source_page_id ? pagesMap.get(proposal.source_page_id) : undefined;

      return {
        ...proposal,
        targetNode: targetPage ?? null,
        sourceNode: sourcePage ?? null,
      };
    });

    return NextResponse.json({
      proposals: enrichedProposals,
      metrics: {
        pending: enrichedProposals.length,
        approvedToday: approvedTodayRes.count ?? 0,
        rejectedToday: rejectedTodayRes.count ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load review queue";
    console.error("[api/proposals GET]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
