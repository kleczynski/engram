"use client";

import Link from "next/link";

import type { FocusDirection } from "@/lib/graph/doi";

export type GraphFilter = "all" | "observability";

type Props = {
  filter: GraphFilter;
  onFilterChange: (filter: GraphFilter) => void;
  onSync: () => void;
  onResetView: () => void;
  onSignOut: () => void;
  onOpenCapture: () => void;
  syncing: boolean;
  status: string | null;
  visibleNodes: number;
  totalNodes: number;
  visibleEdges: number;
  lastSyncedAt: string | null;
  hasSession?: boolean;
  selectedId?: string | null;
  hopDepth?: number;
  onHopDepthChange?: (depth: number) => void;
  direction?: FocusDirection;
  onDirectionChange?: (dir: FocusDirection) => void;
};

const FILTERS: { value: GraphFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "observability", label: "Observability" },
];

function relativeTime(iso: string | null): string {
  if (!iso) return "never";

  const elapsed = Date.now() - Date.parse(iso);
  if (Number.isNaN(elapsed)) return "unknown";

  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  return `${Math.floor(hours / 24)}d ago`;
}

export function GraphControls({
  filter,
  onFilterChange,
  onSync,
  onResetView,
  onSignOut,
  onOpenCapture,
  syncing,
  status,
  visibleNodes,
  totalNodes,
  visibleEdges,
  lastSyncedAt,
  hasSession = false,
  selectedId = null,
  hopDepth = 2,
  onHopDepthChange,
  direction = "all",
  onDirectionChange,
}: Props) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
      <div className="pointer-events-auto space-y-2">
        <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-2">
              <h1 className="text-base font-semibold tracking-tight text-slate-50">
                Engram
              </h1>
              <span className="text-[11px] uppercase tracking-[0.16em] text-cyan-300/70">
                knowledge graph
              </span>
            </div>

            {hasSession && (
              <button
                type="button"
                onClick={onOpenCapture}
                className="flex items-center gap-1.5 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/30 transition-colors hover:bg-cyan-500/30"
              >
                <span>+</span> Capture
              </button>
            )}
          </div>

          <p className="mt-1 font-mono text-[11px] text-slate-400">
            {visibleNodes}/{totalNodes} neurons · {visibleEdges} synapses
          </p>

          <div className="mt-3 flex rounded-lg border border-white/10 p-0.5">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onFilterChange(option.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === option.value
                    ? "bg-cyan-400/15 text-cyan-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Degree-of-Interest (DOI) Focus Horizon Controls (VISION.md §2 #14 & VISUALIZATION.md §2 #2) */}
        {selectedId && onHopDepthChange && (
          <div className="rounded-xl border border-cyan-500/30 bg-slate-950/90 p-2.5 shadow-xl backdrop-blur-md animate-in fade-in">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-mono text-[11px] text-cyan-300">
                Focus Depth: {hopDepth}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={hopDepth <= 1}
                  onClick={() => onHopDepthChange(hopDepth - 1)}
                  className="rounded bg-white/5 px-2 py-0.5 text-xs font-bold text-slate-300 hover:bg-white/10 disabled:opacity-30"
                >
                  -
                </button>
                <button
                  type="button"
                  disabled={hopDepth >= 5}
                  onClick={() => onHopDepthChange(hopDepth + 1)}
                  className="rounded bg-white/5 px-2 py-0.5 text-xs font-bold text-slate-300 hover:bg-white/10 disabled:opacity-30"
                >
                  +
                </button>
              </div>

              {onDirectionChange && (
                <div className="flex rounded border border-white/10 p-0.5 text-[10px] uppercase">
                  {(["all", "in", "out"] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => onDirectionChange(dir)}
                      className={`px-1.5 py-0.5 rounded ${
                        direction === dir
                          ? "bg-cyan-400/20 text-cyan-200"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetView}
            className="rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-300 backdrop-blur-md transition-colors hover:text-slate-50"
          >
            Reset view
          </button>

          {hasSession && (
            <button
              type="button"
              onClick={onSync}
              disabled={syncing}
              className="flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 backdrop-blur-md transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className={syncing ? "inline-block animate-spin" : undefined}>
                ↻
              </span>
              {syncing ? "Syncing" : "Sync"}
            </button>
          )}

          {hasSession && (
            <Link
              href="/review"
              className="flex items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-500/10 px-3 py-2 text-xs font-semibold text-purple-200 backdrop-blur-md transition-colors hover:bg-purple-500/20"
            >
              <span>⚖</span> Review Queue
            </Link>
          )}

          {hasSession && (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-400 backdrop-blur-md transition-colors hover:text-slate-200"
            >
              Sign out
            </button>
          )}
        </div>

        <p className="rounded-lg bg-slate-950/60 px-2 py-1 font-mono text-[11px] text-slate-400 backdrop-blur-md">
          {status ?? `synced ${relativeTime(lastSyncedAt)}`}
        </p>
      </div>
    </div>
  );
}
