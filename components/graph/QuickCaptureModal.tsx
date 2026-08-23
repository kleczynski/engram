"use client";

import { useState } from "react";

import type { GraphNode, NodeKind } from "@/lib/graph/types";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newNodeId: string) => void;
  nodes: GraphNode[];
  selectedNodeId?: string | null;
};

const KINDS: { value: NodeKind; label: string; icon: string; desc: string }[] = [
  {
    value: "note",
    label: "Note",
    icon: "📝",
    desc: "Short working insight or summary",
  },
  {
    value: "question",
    label: "Question",
    icon: "❓",
    desc: "Unanswered gap or hypothesis to verify",
  },
  {
    value: "investigation",
    label: "Investigation",
    icon: "⚡",
    desc: "Active research context / operational ticket",
  },
  {
    value: "reference",
    label: "Reference",
    icon: "🔗",
    desc: "External link, doc or artifact pointer",
  },
];

export function QuickCaptureModal({
  isOpen,
  onClose,
  onCreated,
  nodes,
  selectedNodeId = null,
}: Props) {
  const [kind, setKind] = useState<NodeKind>("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [linkToNodeId, setLinkToNodeId] = useState<string>(selectedNodeId ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          kind,
          body: body.trim() || null,
          linkToNodeId: linkToNodeId || null,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to create node.");
      }

      setTitle("");
      setBody("");
      onCreated(data.node.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create node.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-950/95 p-6 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚡</span>
            <h2 className="text-sm font-semibold tracking-tight text-slate-50">
              Quick Capture
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Kind Selector Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
            {KINDS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setKind(item.value)}
                className={`flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium transition-colors ${
                  kind === item.value
                    ? "bg-cyan-500/20 text-cyan-200 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className="text-base">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Title input */}
          <div>
            <label
              htmlFor="capture-title"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              {kind === "question"
                ? "Question title"
                : kind === "investigation"
                  ? "Investigation name"
                  : "Title"}
            </label>
            <input
              id="capture-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "question"
                  ? "e.g. Why does token latency spike on cluster B?"
                  : kind === "investigation"
                    ? "e.g. Incident 2026-08: Auth rate limits"
                    : "e.g. Memory footprint notes"
              }
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
            />
          </div>

          {/* Body markdown input */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="capture-body"
                className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
              >
                Details (Markdown)
              </label>
              <span className="font-mono text-[10px] text-slate-500">
                {body.length} / 2000
              </span>
            </div>
            <textarea
              id="capture-body"
              rows={4}
              maxLength={2000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Short markdown notes or context..."
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
            />
          </div>

          {/* Connect to existing node */}
          <div>
            <label
              htmlFor="capture-link"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Link to Neighbour / Context
            </label>
            <select
              id="capture-link"
              value={linkToNodeId}
              onChange={(e) => setLinkToNodeId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs text-slate-200 focus:border-cyan-400/50 focus:outline-none focus:ring-1 focus:ring-cyan-400/50"
            >
              <option value="">(None - standalone / outer shell)</option>
              {nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.kind === "question"
                    ? `? ${node.title}`
                    : node.kind === "investigation"
                      ? `⚡ ${node.title}`
                      : node.title}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-opacity hover:bg-cyan-400 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Create Node"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
