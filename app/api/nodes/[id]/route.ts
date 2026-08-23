import { NextResponse } from "next/server";

import type { NodeStatus } from "@/lib/graph/types";
import type { Database } from "@/utils/supabase/database.types";
import { createAdminClient, createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BODY_MAX_LENGTH = 2000;

export async function PATCH(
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

  try {
    const json = await request.json();
    const { title, body, status } = json as {
      title?: string;
      body?: string | null;
      status?: NodeStatus;
    };

    if (body && typeof body === "string" && body.length > BODY_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Body exceeds ${BODY_MAX_LENGTH} characters limit.` },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const now = new Date().toISOString();

    const updates: Database["public"]["Tables"]["pages"]["Update"] = {
      last_edited_time: now,
    };

    if (title !== undefined && typeof title === "string") {
      updates.title = title.trim();
    }
    if (body !== undefined) {
      updates.body = typeof body === "string" ? body.trim() : null;
    }
    if (status !== undefined) {
      updates.status = status;
    }

    const { data: page, error } = await admin
      .from("pages")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("[api/nodes/[id] PATCH]", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ node: page });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update node";
    console.error("[api/nodes/[id] PATCH]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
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
  const admin = createAdminClient();

  // Invariant check: only Engram-owned native nodes can be deleted via app
  const { data: existing, error: fetchError } = await admin
    .from("pages")
    .select("source")
    .eq("id", id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Node not found." }, { status: 404 });
  }

  if (existing.source === "notion") {
    return NextResponse.json(
      { error: "Cannot delete Notion-sourced pages from Engram." },
      { status: 403 },
    );
  }

  const { error: deleteError } = await admin
    .from("pages")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
