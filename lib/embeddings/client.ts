import { optionalEnv } from "@/lib/env";

const OPENAI_EMBEDDING_URL = "https://api.openai.com/v1/embeddings";
const MODEL = "text-embedding-3-small";
const DIMENSIONS = 256;

export type EmbeddingResponse = {
  embeddings: number[][];
  usage: { prompt_tokens: number; total_tokens: number };
};

/**
 * Generates 256-dimensional Matryoshka embeddings via OpenAI direct API.
 * Uses `text-embedding-3-small` with `dimensions: 256` per VISION.md §2 #12.
 */
export async function createEmbeddings(
  texts: string[],
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const apiKey = optionalEnv("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not configured. Embeddings require a valid OpenAI API key.",
    );
  }

  const response = await fetch(OPENAI_EMBEDDING_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      input: texts,
      model: MODEL,
      dimensions: DIMENSIONS,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `OpenAI embedding API failed with status ${response.status}: ${errorText}`,
    );
  }

  const json = (await response.json()) as {
    data: { embedding: number[]; index: number }[];
  };

  // Sort by index to maintain input ordering
  const sorted = json.data.toSorted((a, b) => a.index - b.index);
  return sorted.map((item) => item.embedding);
}
