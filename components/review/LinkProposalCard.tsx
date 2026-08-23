"use client";

import { useState } from "react";

import type { EnrichedProposal } from "@/components/review/NoteProposalCard";

type Props = {
  proposal: EnrichedProposal;
  isFocused?: boolean;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
};

export function LinkProposalCard({
  proposal,
  isFocused = false,
  onApprove,
  onReject,
}: Props) {
  const [busy, setBusy] = useState(false);
  const payload = proposal.payload ?? {};

  const sourceTitle =
    proposal.sourceNode?.title || payload.sourceTitle || "Source Node";
  const targetTitle =
    proposal.targetNode?.title || payload.targetTitle || "Target Node";

  const confidencePct = Math.round((proposal.confidence ?? 0.8) * 100);

  const handleApprove = async () => {
    setBusy(true);
    try {
      await onApprove(proposal.id);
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
      {/* Header */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-cyan-400/30 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            Synapse Link Proposal
          </span>
          <span className="font-mono text-xs text-slate-400">
            via <strong className="text-slate-300">{proposal.source_agent}</strong>
          </span>
        </div>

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
      </header>

      {/* Visual Connection Bridge */}
      <div className="mb-4 rounded-xl border border-white/10 bg-slate-900/80 p-4">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <div className="w-full text-center sm:w-5/12 sm:text-left">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              Source Node
            </span>
            <p className="truncate text-sm font-semibold text-slate-100">
              {sourceTitle}
            </p>
          </div>

          <div className="flex flex-col items-center justify-center text-cyan-400">
            <span className="text-xs">⚡</span>
            <span className="font-mono text-[10px] uppercase text-cyan-300/70">
              synapse
            </span>
          </div>

          <div className="w-full text-center sm:w-5/12 sm:text-right">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">
              Target Node
            </span>
            <p className="truncate text-sm font-semibold text-slate-100">
              {targetTitle}
            </p>
          </div>
        </div>
      </div>

      {/* Agent Reasoning */}
      {proposal.reasoning && (
        <div className="mb-4 rounded-xl border border-white/5 bg-slate-900/40 p-3">
          <h4 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Link Rationale
          </h4>
          <p className="text-xs italic leading-relaxed text-slate-300">
            &ldquo;{proposal.reasoning}&rdquo;
          </p>
        </div>
      )}

      {/* Action Footer */}
      <footer className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleReject}
          className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
        >
          Reject Link <kbd className="ml-1 rounded bg-red-950/80 px-1 py-0.5 text-[9px] font-mono">R</kbd>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleApprove}
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
        >
          Approve Synapse <kbd className="ml-1 rounded bg-emerald-950/80 px-1 py-0.5 text-[9px] font-mono">A</kbd>
        </button>
      </footer>
    </article>
  );
}
