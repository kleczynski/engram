"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { LinkProposalCard } from "@/components/review/LinkProposalCard";
import {
  type EnrichedProposal,
  NoteProposalCard,
} from "@/components/review/NoteProposalCard";

type ReviewMetrics = {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
};

type FilterCategory = "all" | "note" | "link" | "question";

export function ReviewContainer() {
  const [proposals, setProposals] = useState<EnrichedProposal[]>([]);
  const [metrics, setMetrics] = useState<ReviewMetrics>({
    pending: 0,
    approvedToday: 0,
    rejectedToday: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterCategory>("all");
  const [focusedIndex, setFocusedIndex] = useState(0);

  const fetchProposals = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/proposals");
      if (res.ok) {
        const data = await res.json();
        setProposals(data.proposals ?? []);
        setMetrics(data.metrics ?? { pending: 0, approvedToday: 0, rejectedToday: 0 });
      }
    } catch (err) {
      console.error("[ReviewContainer fetch]", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProposals();
  }, [fetchProposals]);

  const filteredProposals = useMemo(() => {
    if (filter === "all") return proposals;
    return proposals.filter((p) => p.type === filter);
  }, [proposals, filter]);

  const handleApprove = useCallback(
    async (id: string, modifiedPayload?: Record<string, unknown>) => {
      try {
        const res = await fetch(`/api/proposals/${id}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve", modifiedPayload }),
        });
        if (res.ok) {
          setProposals((prev) => prev.filter((p) => p.id !== id));
          setMetrics((prev) => ({
            ...prev,
            pending: Math.max(0, prev.pending - 1),
            approvedToday: prev.approvedToday + 1,
          }));
        }
      } catch (err) {
        console.error("[handleApprove]", err);
      }
    },
    [],
  );

  const handleReject = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/proposals/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject" }),
      });
      if (res.ok) {
        setProposals((prev) => prev.filter((p) => p.id !== id));
        setMetrics((prev) => ({
          ...prev,
          pending: Math.max(0, prev.pending - 1),
          rejectedToday: prev.rejectedToday + 1,
        }));
      }
    } catch (err) {
      console.error("[handleReject]", err);
    }
  }, []);

  // Keyboard navigation hotkeys (A for approve, R for reject, J/K or Up/Down to navigate)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (filteredProposals.length === 0) return;
      const active = filteredProposals[focusedIndex];
      if (!active) return;

      if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        void handleApprove(active.id, active.payload ?? undefined);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        void handleReject(active.id);
      } else if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setFocusedIndex((prev) => Math.min(prev + 1, filteredProposals.length - 1));
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setFocusedIndex((prev) => Math.max(prev - 1, 0));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredProposals, focusedIndex, handleApprove, handleReject]);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Background glow ambiance */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-30">
        <div className="absolute -left-40 top-0 size-96 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="absolute right-0 top-1/3 size-96 rounded-full bg-violet-500/20 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Header */}
        <header className="mb-8 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="inline-block size-2 rounded-full bg-cyan-400 animate-pulse" />
              <h1 className="text-xl font-bold tracking-tight text-slate-50">
                Engram Human Review Queue
              </h1>
            </div>
            <p className="text-xs text-slate-400">
              Judgement gate for agent-proposed notes, synapse links, and knowledge gaps.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/graph"
              className="rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-cyan-300"
            >
              ← Back to 3D Graph
            </Link>
          </div>
        </header>

        {/* Quick Metrics Bar */}
        <div className="mb-8 grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 backdrop-blur-md">
            <p className="font-mono text-2xl font-bold text-cyan-300">
              {metrics.pending}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Pending Review
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 backdrop-blur-md">
            <p className="font-mono text-2xl font-bold text-emerald-400">
              {metrics.approvedToday}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Approved Today
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 backdrop-blur-md">
            <p className="font-mono text-2xl font-bold text-rose-400">
              {metrics.rejectedToday}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Rejected Today
            </p>
          </div>
        </div>

        {/* Filter Navigation Tabs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-white/10 bg-slate-950/80 p-1">
            {(
              [
                { id: "all", label: `All (${proposals.length})` },
                {
                  id: "note",
                  label: `Notes (${proposals.filter((p) => p.type === "note").length})`,
                },
                {
                  id: "link",
                  label: `Links (${proposals.filter((p) => p.type === "link").length})`,
                },
                {
                  id: "question",
                  label: `Questions (${proposals.filter((p) => p.type === "question").length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setFocusedIndex(0);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                  filter === tab.id
                    ? "bg-cyan-500/20 text-cyan-200 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
            <span>Hotkeys:</span>
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">A</kbd> Approve
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">R</kbd> Reject
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">↑/↓</kbd> Navigate
          </div>
        </div>

        {/* Proposals List */}
        {loading ? (
          <div className="flex items-center justify-center py-24 text-cyan-400/80">
            <p className="animate-pulse font-mono text-xs">loading review queue…</p>
          </div>
        ) : filteredProposals.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-12 text-center backdrop-blur-md">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
              ✓
            </div>
            <h3 className="text-base font-semibold text-slate-200">Queue is Clear</h3>
            <p className="mt-1 text-xs text-slate-400">
              All agent proposals have been reviewed. New proposals staged via MCP tools will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredProposals.map((proposal, idx) => (
              <div key={proposal.id}>
                {proposal.type === "link" ? (
                  <LinkProposalCard
                    proposal={proposal}
                    isFocused={idx === focusedIndex}
                    onApprove={async (id) => handleApprove(id)}
                    onReject={handleReject}
                  />
                ) : (
                  <NoteProposalCard
                    proposal={proposal}
                    isFocused={idx === focusedIndex}
                    onApprove={handleApprove}
                    onReject={handleReject}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
