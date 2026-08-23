import { NextResponse } from "next/server";

import { materializeProposal } from "@/lib/proposals/materialize";
import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Proposal ID is required." }, { status: 400 });
  }

  try {
    const json = await request.json();
    const { action, modifiedPayload } = json as {
      action?: "approve" | "reject";
      modifiedPayload?: Record<string, unknown>;
    };

    if (!action || (action !== "approve" && action !== "reject")) {
      return NextResponse.json(
        { error: "Action must be either 'approve' or 'reject'." },
        { status: 400 },
      );
    }

    const result = await materializeProposal(id, action, modifiedPayload);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to review proposal";
    console.error("[api/proposals/[id]/review POST]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
