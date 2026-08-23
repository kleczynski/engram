"use client";

import { useState } from "react";

import type { GraphNode, NodeStatus } from "@/lib/graph/types";

type Props = {
  node: GraphNode | null;
  parent: GraphNode | null;
  childPages: GraphNode[];
  onSelect: (id: string) => void;
  onClose: () => void;
  onStatusChange?: (id: string, newStatus: NodeStatus) => Promise<void>;
};

function MarkdownViewer({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        if (trimmed.startsWith("### ")) {
          return (
            <h5 key={idx} className="font-semibold text-slate-100 text-xs mt-2">
              {trimmed.slice(4)}
            </h5>
          );
        }

        if (trimmed.startsWith("## ")) {
          return (
            <h4 key={idx} className="font-semibold text-slate-50 text-xs mt-2.5">
              {trimmed.slice(3)}
            </h4>
          );
        }

        if (trimmed.startsWith("# ")) {
          return (
            <h3 key={idx} className="font-bold text-slate-50 text-sm mt-3">
              {trimmed.slice(2)}
            </h3>
          );
        }

        if (trimmed.startsWith("> ")) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-cyan-400/50 pl-2.5 italic text-slate-300 my-1 bg-white/[0.02] py-0.5"
            >
              {renderFormattedText(trimmed.slice(2))}
            </blockquote>
          );
        }

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1.5">
              <span className="text-cyan-400 select-none">•</span>
              <span>{renderFormattedText(trimmed.slice(2))}</span>
            </div>
          );
        }

        return <p key={idx}>{renderFormattedText(trimmed)}</p>;
      })}
    </div>
  );
}

function renderFormattedText(text: string) {
  // Regex pattern for bold **text**, inline `code`, and links [title](url)
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);

  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-slate-800/80 px-1 py-0.5 font-mono text-[11px] text-cyan-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noreferrer"
          className="text-cyan-400 underline decoration-cyan-400/40 hover:text-cyan-300"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}
function formatDate(iso: string | null): string {
  if (!iso) return "unknown";

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown";

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function kindBadge(kind: string | undefined): { label: string; color: string } {
  switch (kind) {
    case "question":
      return { label: "Question", color: "bg-amber-400/20 text-amber-300 border-amber-400/30" };
    case "investigation":
      return { label: "Investigation", color: "bg-cyan-400/20 text-cyan-300 border-cyan-400/30" };
    case "note":
      return { label: "Note", color: "bg-emerald-400/20 text-emerald-300 border-emerald-400/30" };
    case "reference":
      return { label: "Reference", color: "bg-sky-400/20 text-sky-300 border-sky-400/30" };
    default:
      return { label: "Notion Page", color: "bg-violet-400/20 text-violet-300 border-violet-400/30" };
  }
}

export function SidePanel({
  node,
  parent,
  childPages,
  onSelect,
  onClose,
  onStatusChange,
}: Props) {
  const [updating, setUpdating] = useState(false);

  if (!node) return null;

  const badge = kindBadge(node.kind);

  const handleToggleStatus = async () => {
    if (!onStatusChange || !node) return;
    setUpdating(true);
    try {
      let nextStatus: NodeStatus = null;
      if (node.kind === "question") {
        nextStatus = node.status === "answered" ? "open" : "answered";
      } else if (node.kind === "investigation") {
        nextStatus = node.status === "closed" ? "active" : "closed";
      }
      await onStatusChange(node.id, nextStatus);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <aside className="pointer-events-auto absolute bottom-0 right-0 z-20 flex max-h-[75vh] w-full flex-col overflow-hidden border-t border-white/10 bg-slate-950/90 backdrop-blur-md sm:bottom-6 sm:right-6 sm:max-h-[calc(100vh-13rem)] sm:w-[22rem] sm:rounded-2xl sm:border">
      <header className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${badge.color}`}
            >
              {badge.label}
            </span>
            {node.status && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                  node.status === "answered" || node.status === "closed"
                    ? "bg-slate-800 text-slate-400"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {node.status}
              </span>
            )}
          </div>

          {parent && (
            <button
              type="button"
              onClick={() => onSelect(parent.id)}
              className="mb-1 block max-w-full truncate text-left text-[11px] text-slate-500 transition-colors hover:text-cyan-300"
            >
              ↑ {parent.title}
            </button>
          )}
          <h2 className="text-sm font-semibold leading-snug text-slate-50">
            {node.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="shrink-0 rounded-md px-2 py-1 text-slate-500 transition-colors hover:text-slate-200"
        >
          ✕
        </button>
      </header>

      <div className="grid grid-cols-3 gap-px border-b border-white/10 bg-white/5">
        {[
          { label: "depth", value: node.depth },
          { label: "synapses", value: node.edgeCount },
          { label: "hub", value: node.hubScore.toFixed(1) },
        ].map((stat) => (
          <div key={stat.label} className="bg-slate-950/60 px-3 py-2.5">
            <p className="font-mono text-sm text-slate-100">{stat.value}</p>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              {stat.label}
            </p>
          </div>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Question / Investigation Operational Controls */}
        {(node.kind === "question" || node.kind === "investigation") && onStatusChange && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                {node.kind === "question"
                  ? node.status === "answered"
                    ? "Answered gap"
                    : "Open question"
                  : node.status === "closed"
                    ? "Closed investigation"
                    : "Active investigation"}
              </span>
              <button
                type="button"
                disabled={updating}
                onClick={handleToggleStatus}
                className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
              >
                {node.kind === "question"
                  ? node.status === "answered"
                    ? "Re-open ?"
                    : "Mark Answered ✓"
                  : node.status === "closed"
                    ? "Re-activate ⚡"
                    : "Close Investigation"}
              </button>
            </div>
          </div>
        )}

        {/* Native Note Body Preview */}
        {node.body && (
          <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3">
            <h3 className="mb-2 text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Note Content
            </h3>
            <MarkdownViewer content={node.body} />
          </div>
        )}

        <dl className="space-y-2 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Source</dt>
            <dd className="font-mono text-slate-300 capitalize">{node.source ?? "notion"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Last edited</dt>
            <dd className="text-slate-300">{formatDate(node.lastEditedTime)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Cluster</dt>
            <dd className="text-slate-300">
              {node.observability ? "Observability" : "General"}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-2">
          {node.notionUrl && (
            <a
              href={node.notionUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-cyan-200"
            >
              Open in Notion ↗
            </a>
          )}
          {node.lucidUrl && (
            <a
              href={node.lucidUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-amber-400/40 hover:text-amber-200"
            >
              Lucid diagram ↗
            </a>
          )}
        </div>

        {childPages.length > 0 && (
          <section className="pt-2">
            <h3 className="text-[10px] uppercase tracking-wider text-slate-500">
              {childPages.length} child{" "}
              {childPages.length === 1 ? "page" : "pages"}
            </h3>
            <ul className="mt-2 space-y-1">
              {childPages.map((child) => (
                <li key={child.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(child.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-300 transition-colors hover:bg-white/5 hover:text-slate-50"
                  >
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${
                        child.kind === "question"
                          ? "bg-amber-400"
                          : child.kind === "investigation"
                            ? "bg-cyan-300"
                            : child.observability
                              ? "bg-cyan-400"
                              : "bg-violet-400"
                      }`}
                    />
                    <span className="truncate">{child.title}</span>
                    {child.childCount > 0 && (
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-500">
                        {child.childCount}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
