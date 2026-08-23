"use client";

import { useState } from "react";

export type ProposalPayload = {
  title?: string;
  body?: string;
  kind?: string;
  targetPageId?: string;
  sourcePageId?: string;
  sourceTitle?: string;
  targetTitle?: string;
};

export type EnrichedProposal = {
  id: string;
  type: string;
  status: string;
  source_agent: string;
  confidence: number | null;
  reasoning: string | null;
  target_page_id: string | null;
  source_page_id: string | null;
  payload: ProposalPayload | null;
  created_at: string | null;
  targetNode?: { id: string; title: string; kind: string } | null;
  sourceNode?: { id: string; title: string; kind: string } | null;
};

type Props = {
  proposal: EnrichedProposal;
  isFocused?: boolean;
  onApprove: (id: string, modifiedPayload?: Record<string, unknown>) => Promise<void>;
  onReject: (id: string) => Promise<void>;
};

export function NoteProposalCard({
  proposal,
  isFocused = false,
  onApprove,
  onReject,
}: Props) {
  const payload = proposal.payload ?? {};
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(payload.title ?? "Untitled Proposal");
  const [body, setBody] = useState(payload.body ?? "");
  const [busy, setBusy] = useState(false);

  const confidencePct = Math.round((proposal.confidence ?? 0.8) * 100);
  const isQuestion = proposal.type === "question" || payload.kind === "question";

  const handleApprove = async () => {
    setBusy(true);
    try {
      await onApprove(proposal.id, {
        ...payload,
        title,
        body,
        kind: isQuestion ? "question" : "note",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await onReject(proposal.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={`relative rounded-2xl border bg-slate-950/80 p-5 backdrop-blur-md transition-all ${
        isFocused
          ? "border-cyan-400/50 shadow-[0_0_24px_rgba(34,211,238,0.12)] ring-1 ring-cyan-400/30"
          : "border-white/10 hover:border-white/20"
      }`}
    >
      {/* Header with Type, Agent, Confidence */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              isQuestion
                ? "border-amber-400/30 bg-amber-400/15 text-amber-300"
                : "border-emerald-400/30 bg-emerald-400/15 text-emerald-300"
            }`}
          >
            {isQuestion ? "Question Proposal" : "Note Proposal"}
          </span>
          <span className="font-mono text-xs text-slate-400">
            via <strong className="text-slate-300">{proposal.source_agent}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
              confidencePct >= 80
                ? "bg-emerald-500/15 text-emerald-300"
                : confidencePct >= 60
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-red-500/15 text-red-300"
            }`}
          >
            {confidencePct}% confidence
          </span>
        </div>
      </header>

      {/* Target Node Attachment Bridge */}
      {proposal.targetNode && (
        <div className="mb-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-1.5 text-xs text-slate-400">
          Attaches to:{" "}
          <strong className="text-cyan-300">{proposal.targetNode.title}</strong>{" "}
          <span className="font-mono text-[10px] text-slate-500">
            ({proposal.targetNode.kind})
          </span>
        </div>
      )}

      {/* Title & Body / Edit Mode */}
      {editing ? (
        <div className="mb-4 space-y-3">
          <div>
            <label
              htmlFor={`proposal-title-${proposal.id}`}
              className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500"
            >
              Title
            </label>
            <input
              id={`proposal-title-${proposal.id}`}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-cyan-400/40 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-100 outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label
              htmlFor={`proposal-body-${proposal.id}`}
              className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500"
            >
              Markdown Body
            </label>
            <textarea
              id={`proposal-body-${proposal.id}`}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      ) : (
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-50">{title}</h3>
          {body && (
            <p className="mt-2 whitespace-pre-wrap rounded-xl border border-white/5 bg-slate-900/60 p-3 font-mono text-xs leading-relaxed text-slate-300">
              {body}
            </p>
          )}
        </div>
      )}

      {/* Agent Reasoning */}
      {proposal.reasoning && (
        <div className="mb-4 rounded-xl border border-white/5 bg-slate-900/40 p-3">
          <h4 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Agent Reasoning
          </h4>
          <p className="text-xs italic leading-relaxed text-slate-400">
            &ldquo;{proposal.reasoning}&rdquo;
          </p>
        </div>
      )}

      {/* Action Buttons & Hotkey Badges */}
      <footer className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={() => setEditing((prev) => !prev)}
          className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-400 transition-colors hover:border-white/20 hover:text-slate-200"
        >
          {editing ? "Cancel Edit" : "Edit Inline"} <kbd className="ml-1 rounded bg-slate-800 px-1 py-0.5 text-[9px] font-mono">E</kbd>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleReject}
            className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
          >
            Reject <kbd className="ml-1 rounded bg-red-950/80 px-1 py-0.5 text-[9px] font-mono">R</kbd>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleApprove}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
          >
            Approve <kbd className="ml-1 rounded bg-emerald-950/80 px-1 py-0.5 text-[9px] font-mono">A</kbd>
          </button>
        </div>
      </footer>
    </article>
  );
}
