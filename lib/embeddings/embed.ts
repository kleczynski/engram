import { chunkMarkdown } from "@/lib/embeddings/chunker";
import { createEmbeddings } from "@/lib/embeddings/client";
import { optionalEnv } from "@/lib/env";
import type { TablesInsert } from "@/utils/supabase/database.types";
import { createAdminClient } from "@/utils/supabase/server";

export type EmbedResult = {
  pageId: string;
  totalChunks: number;
  dirtyChunks: number;
  embeddingsGenerated: number;
};

/**
 * Splits text into chunks, diffs against existing chunk hashes, and updates
 * the `chunks` table with 256-dimensional embeddings for dirty chunks.
 */
export async function embedPageChunks(
  pageId: string,
  title: string,
  text: string,
): Promise<EmbedResult> {
  const supabase = createAdminClient();
  const chunks = chunkMarkdown(title, text);

  // Read existing chunks for this page to detect dirty chunks
  const { data: existingChunks, error: readError } = await supabase
    .from("chunks")
    .select("id, ordinal, chunk_hash, embedding")
    .eq("page_id", pageId)
    .order("ordinal");

  if (readError) {
    throw new Error(`Failed to read chunks for page ${pageId}: ${readError.message}`);
  }

  const existingMap = new Map(
    (existingChunks ?? []).map((c) => [c.ordinal, c] as const),
  );

  const dirtyIndexes: number[] = [];
  const dirtyTexts: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const existing = existingMap.get(chunk.ordinal);

    if (!existing || existing.chunk_hash !== chunk.chunkHash || !existing.embedding) {
      dirtyIndexes.push(i);
      dirtyTexts.push(chunk.text);
    }
  }

  const apiKey = optionalEnv("OPENAI_API_KEY");
  let newEmbeddings: number[][] = [];

  if (dirtyTexts.length > 0 && apiKey) {
    try {
      newEmbeddings = await createEmbeddings(dirtyTexts);
    } catch (err) {
      console.warn(`[embedPageChunks] Embedding generation skipped for page ${pageId}:`, err);
    }
  }

  const upsertPayload: TablesInsert<"chunks">[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const existing = existingMap.get(chunk.ordinal);
    const dirtyPos = dirtyIndexes.indexOf(i);

    let vectorString: string | null = null;
    if (dirtyPos !== -1 && newEmbeddings[dirtyPos]) {
      vectorString = JSON.stringify(newEmbeddings[dirtyPos]);
    } else if (existing?.embedding) {
      vectorString = existing.embedding;
    }

    upsertPayload.push({
      page_id: pageId,
      ordinal: chunk.ordinal,
      chunk_hash: chunk.chunkHash,
      text: chunk.text,
      embedding: vectorString,
    });
  }

  if (upsertPayload.length > 0) {
    const { error: upsertError } = await supabase
      .from("chunks")
      .upsert(upsertPayload, { onConflict: "page_id,ordinal" });

    if (upsertError) {
      throw new Error(`Failed to upsert chunks for page ${pageId}: ${upsertError.message}`);
    }
  }

  // Delete any excess chunks from previous runs with higher ordinals
  if ((existingChunks?.length ?? 0) > chunks.length) {
    const obsoleteOrdinals = (existingChunks ?? [])
      .filter((c) => c.ordinal >= chunks.length)
      .map((c) => c.id);

    if (obsoleteOrdinals.length > 0) {
      await supabase.from("chunks").delete().in("id", obsoleteOrdinals);
    }
  }

  return {
    pageId,
    totalChunks: chunks.length,
    dirtyChunks: dirtyIndexes.length,
    embeddingsGenerated: newEmbeddings.length,
  };
}
