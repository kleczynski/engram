export const BACKGROUND = "#0a0a0f";

export const NODE_COLOR = {
  root: "#fbbf24",
  observability: "#22d3ee",
  page: "#8b7cf6",
  selected: "#f8fafc",
  halo: "#0a0a0f",
  questionOpen: "#f59e0b",
  questionAnswered: "#10b981",
  investigationActive: "#38bdf8",
  investigationClosed: "#64748b",
  nativeNote: "#34d399",
  reference: "#06b6d4",
} as const;

export const GATE_COLOR = {
  hollow: "#1e293b",
  solid: "#64748b",
  elided: "#38bdf8",
} as const;

/**
 * 7 distinct categorical hues + 1 neutral for "other" designed in OKLCH space
 * (L=0.74, C=0.14, GRAPH_CRAFT.md §9 / Colorgorical).
 * Guarantees min dE >= 0.104 under all dichromat conditions (deuteranopia safe)
 * and keeps lightness uniform so hue carries category only, never magnitude.
 */
export const COMMUNITY_COLORS = [
  "#bb86fc", // 0: Amethyst (305°)
  "#5c9cff", // 1: Cobalt (250°)
  "#00adb5", // 2: Turquoise (195°)
  "#62b56e", // 3: Sage Green (135°)
  "#d49a00", // 4: Amber Gold (75°)
  "#f07b65", // 5: Coral Orange (30°)
  "#ea69a2", // 6: Magenta Rose (355°)
  "#94a3b8", // 7: Neutral Gray (250°, low chroma)
] as const;

export function nodeColor(
  node: {
    depth: number;
    observability?: boolean;
    community?: number;
    kind?: string;
    status?: string | null;
  },
  selected = false,
): string {
  if (selected) return NODE_COLOR.selected;

  // Question nodes: loudest element in scene (VISION.md §2 #15)
  if (node.kind === "question") {
    return node.status === "answered"
      ? NODE_COLOR.questionAnswered
      : NODE_COLOR.questionOpen;
  }

  // Investigation nodes
  if (node.kind === "investigation") {
    return node.status === "closed"
      ? NODE_COLOR.investigationClosed
      : NODE_COLOR.investigationActive;
  }

  // Native notes and references
  if (node.kind === "note") return NODE_COLOR.nativeNote;
  if (node.kind === "reference") return NODE_COLOR.reference;

  if (node.depth === 0) return NODE_COLOR.root;
  if (node.observability) return NODE_COLOR.observability;
  if (typeof node.community === "number" && node.community >= 0) {
    const idx = Math.min(node.community, COMMUNITY_COLORS.length - 1);
    return COMMUNITY_COLORS[idx];
  }
  return NODE_COLOR.page;
}

export const EDGE_COLOR = {
  hierarchy: [0.35, 0.3, 0.7] as const,
  relation: [0.12, 0.6, 0.7] as const,
  active: [0.85, 0.95, 1.0] as const,
  ai: [0.9, 0.45, 0.95] as const,
  pulse: [1.0, 0.95, 0.8] as const,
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
