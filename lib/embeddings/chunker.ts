import { createHash } from "node:crypto";

export type Chunk = {
  ordinal: number;
  text: string;
  chunkHash: string;
  section: string | null;
};

// Target ~400 tokens (~1600 characters) with ~50 tokens (~200 characters) overlap
const TARGET_CHUNK_CHARS = 1600;
const OVERLAP_CHARS = 200;

function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/**
 * Splits markdown text into semantic chunks with context prefixes.
 * Context prefix format: `[Title: ${title}] > [Section: ${section}]`
 */
export function chunkMarkdown(title: string, markdown: string): Chunk[] {
  const cleanTitle = title.trim() || "Untitled";
  if (!markdown || markdown.trim().length === 0) {
    const text = `[Title: ${cleanTitle}]\n\n${cleanTitle}`;
    return [
      {
        ordinal: 0,
        text,
        chunkHash: sha256(text),
        section: null,
      },
    ];
  }

  const lines = markdown.split("\n");
  const chunks: Chunk[] = [];

  let currentSection: string | null = null;
  let currentBuffer: string[] = [];
  let currentLength = 0;
  let ordinal = 0;

  const flushBuffer = (section: string | null) => {
    if (currentBuffer.length === 0) return;

    const bodyText = currentBuffer.join("\n").trim();
    if (!bodyText) return;

    const prefix = section
      ? `[Title: ${cleanTitle}] > [Section: ${section}]\n\n`
      : `[Title: ${cleanTitle}]\n\n`;

    const fullChunkText = `${prefix}${bodyText}`;
    chunks.push({
      ordinal,
      text: fullChunkText,
      chunkHash: sha256(fullChunkText),
      section,
    });
    ordinal += 1;

    // Retain overlap for continuity
    const overlapLines: string[] = [];
    let overlapCount = 0;
    for (let i = currentBuffer.length - 1; i >= 0; i--) {
      const line = currentBuffer[i];
      if (overlapCount + line.length > OVERLAP_CHARS) break;
      overlapLines.unshift(line);
      overlapCount += line.length;
    }
    currentBuffer = overlapLines;
    currentLength = overlapCount;
  };

  for (const line of lines) {
    const trimmed = line.trim();

    // Section header detection
    const headerMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headerMatch) {
      if (currentLength >= TARGET_CHUNK_CHARS / 2) {
        flushBuffer(currentSection);
      }
      currentSection = headerMatch[2].trim();
    }

    currentBuffer.push(line);
    currentLength += line.length + 1;

    if (currentLength >= TARGET_CHUNK_CHARS) {
      flushBuffer(currentSection);
    }
  }

  flushBuffer(currentSection);

  if (chunks.length === 0) {
    const fallbackText = `[Title: ${cleanTitle}]\n\n${markdown.slice(0, TARGET_CHUNK_CHARS)}`;
    chunks.push({
      ordinal: 0,
      text: fallbackText,
      chunkHash: sha256(fallbackText),
      section: null,
    });
  }

  return chunks;
}
