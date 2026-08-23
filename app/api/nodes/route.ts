import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import type { NodeKind, NodeStatus } from "@/lib/graph/types";
import { createAdminClient, createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BODY_MAX_LENGTH = 2000;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const json = await request.json();
    const {
      title,
      kind = "note",
      body = null,
      status = null,
      linkToNodeId = null,
    } = json as {
      title?: string;
      kind?: NodeKind;
      body?: string | null;
      status?: NodeStatus;
      linkToNodeId?: string | null;
    };

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 },
      );
    }

    if (body && typeof body === "string" && body.length > BODY_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Body exceeds ${BODY_MAX_LENGTH} characters limit.` },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const pageId = randomUUID();
    const notionId = `engram_${pageId.replace(/-/g, "")}`;
    const now = new Date().toISOString();

    let initialStatus: NodeStatus = status ?? null;
    if (!initialStatus) {
      if (kind === "question") initialStatus = "open";
      if (kind === "investigation") initialStatus = "active";
    }

    const { data: page, error: pageError } = await admin
      .from("pages")
      .insert({
        id: pageId,
        notion_id: notionId,
        title: title.trim(),
        kind,
        source: "engram",
        body: body?.trim() ?? null,
        status: initialStatus,
        depth: kind === "investigation" && initialStatus === "active" ? 0 : 1,
        owner_id: user.id,
        hub_score: kind === "investigation" ? 3 : 1,
        last_edited_time: now,
        last_synced_at: now,
      })
      .select()
      .single();

    if (pageError) {
      console.error("[api/nodes POST page]", pageError);
      return NextResponse.json(
        { error: pageError.message },
        { status: 500 },
      );
    }

    let edge = null;
    if (linkToNodeId) {
      const { data: edgeData, error: edgeError } = await admin
        .from("edges")
        .insert({
          source_page_id: linkToNodeId,
          target_page_id: pageId,
          edge_type: "relation",
          owner_id: user.id,
        })
        .select()
        .single();

      if (edgeError) {
        console.error("[api/nodes POST edge]", edgeError);
      } else {
        edge = edgeData;
      }
    }

    return NextResponse.json({
      node: page,
      edge,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create node";
    console.error("[api/nodes POST]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
