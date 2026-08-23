export const BACKGROUND = "#0a0a0f";

export const NODE_COLOR = {
  root: "#fbbf24",
  observability: "#22d3ee",
  page: "#8b7cf6",
  selected: "#f1f5f9",
} as const;

/**
 * 7 distinct categorical hues + 1 neutral for "other" (Healey 1996, VISUALIZATION.md §5.3).
 * Hue carries category only, never magnitude.
 */
export const COMMUNITY_COLORS = [
  "#a78bfa", // 0: violet
  "#34d399", // 1: emerald
  "#f472b6", // 2: pink
  "#60a5fa", // 3: blue
  "#fb923c", // 4: orange
  "#2dd4bf", // 5: teal
  "#c084fc", // 6: purple
  "#94a3b8", // 7: neutral / other
] as const;

export function nodeColor(
  node: { depth: number; observability?: boolean; community?: number },
  selected = false,
): string {
  if (selected) return NODE_COLOR.selected;
  if (node.depth === 0) return NODE_COLOR.root;
  if (node.observability) return NODE_COLOR.observability;
  if (typeof node.community === "number" && node.community >= 0) {
    const idx = Math.min(node.community, COMMUNITY_COLORS.length - 1);
    return COMMUNITY_COLORS[idx];
  }
  return NODE_COLOR.page;
}

export const EDGE_COLOR = {
  hierarchy: [0.31, 0.27, 0.62] as const,
  relation: [0.13, 0.55, 0.62] as const,
  active: [0.75, 0.9, 1] as const,
  ai: [0.85, 0.45, 0.9] as const,
};

/** Stable per-node phase so pulses look organic instead of synchronized. */
export function phaseFor(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (((hash >>> 0) % 997) / 997) * Math.PI * 2;
}
