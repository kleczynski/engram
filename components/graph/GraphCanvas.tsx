"use client";

import { CameraControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NeutralToneMapping, Sphere, Vector3 } from "three";

import {
  GraphControls,
  type GraphFilter,
} from "@/components/graph/GraphControls";
import { NeuronNode } from "@/components/graph/NeuronNode";
import { QuickCaptureModal } from "@/components/graph/QuickCaptureModal";
import { SidePanel } from "@/components/graph/SidePanel";
import { SynapseEdges } from "@/components/graph/SynapseEdge";
import { BACKGROUND } from "@/components/graph/theme";
import { computeDoi, type FocusDirection } from "@/lib/graph/doi";
import {
  boundsOf,
  computeLayout,
  type Layout,
} from "@/lib/graph/layout";
import type { GraphNode, GraphPayload, NodeStatus, SyncSummary } from "@/lib/graph/types";
import { nodeRadius } from "@/lib/graph/weights";
import { createClient } from "@/utils/supabase/client";

/** Opening the app re-syncs only when the last crawl is older than this. */
const STALE_AFTER_MS = 10 * 60 * 1000;
const STATUS_LINGER_MS = 9000;

/**
 * Ambient camera drift keeps motion parallax active per Ware & Franck (1996),
 * which provides a ~2.2x gain in graph comprehension. Pauses during interaction.
 */
function AmbientDrift({
  controlsRef,
  isInteracting,
}: {
  controlsRef: React.RefObject<CameraControls | null>;
  isInteracting: React.RefObject<boolean>;
}) {
  const reducedMotion = useRef(false);

  useEffect(() => {
    reducedMotion.current =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useFrame((_, delta) => {
    if (reducedMotion.current || isInteracting.current || !controlsRef.current) return;
    controlsRef.current.rotate(0.015 * delta, 0, false);
  });

  return null;
}

export function GraphCanvas({ hasSession = false }: { hasSession?: boolean }) {
  const router = useRouter();

  const [payload, setPayload] = useState<GraphPayload | null>(null);
  const [layoutState, setLayoutState] = useState<{
    source: GraphPayload;
    layout: Layout;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<GraphFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectionTime, setSelectionTime] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Degree-of-Interest (DOI) Focus Horizon state (VISION.md §6 Phase 2 #11)
  const [focusHopDepth, setFocusHopDepth] = useState<number>(2);
  const [focusDirection, setFocusDirection] = useState<FocusDirection>("all");
  const [captureOpen, setCaptureOpen] = useState(false);

  // Entrance reveal animation progress (0 -> 1 over 1.2s on first graph load)
  const [entranceProgress, setEntranceProgress] = useState(1);

  const autoSynced = useRef(false);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controlsRef = useRef<CameraControls>(null);
  const isInteracting = useRef(false);

  const announce = useCallback((message: string | null) => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setStatus(message);

    if (message) {
      statusTimer.current = setTimeout(() => setStatus(null), STATUS_LINGER_MS);
    }
  }, []);

  const loadGraph = useCallback(async () => {
    try {
      const response = await fetch("/api/graph", { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Could not load the graph.");
      }

      setPayload((await response.json()) as GraphPayload);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the graph.");
    } finally {
      setLoading(false);
    }
  }, []);

  const runSync = useCallback(async () => {
    setSyncing(true);
    announce("Crawling Notion…");

    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const body = await response.json().catch(() => null);

      if (!response.ok) throw new Error(body?.error ?? "Sync failed.");

      const summary = body as SyncSummary;
      announce(
        `+${summary.pagesAdded} new · ${summary.pagesChanged} changed · ${summary.pagesUnchanged} unchanged`,
      );
      await loadGraph();
    } catch (cause) {
      announce(cause instanceof Error ? cause.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  }, [announce, loadGraph]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  // Read URL query params on mount for ?focus=<id>&depth=N&dir=all
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const focusParam = params.get("focus");
    const depthParam = params.get("depth");
    const dirParam = params.get("dir") as FocusDirection | null;

    if (focusParam) setSelectedId(focusParam);
    if (depthParam) {
      const parsed = parseInt(depthParam, 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 5) {
        setFocusHopDepth(parsed);
      }
    }
    if (dirParam && (dirParam === "all" || dirParam === "in" || dirParam === "out")) {
      setFocusDirection(dirParam);
    }
  }, []);

  // Sync state changes back to URL without reloading
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (selectedId) {
      params.set("focus", selectedId);
      params.set("depth", String(focusHopDepth));
      if (focusDirection !== "all") params.set("dir", focusDirection);
      else params.delete("dir");
    } else {
      params.delete("focus");
      params.delete("depth");
      params.delete("dir");
    }
    const query = params.toString();
    const newUrl = query ? `?${query}` : window.location.pathname;
    window.history.replaceState(null, "", newUrl);
  }, [selectedId, focusHopDepth, focusDirection]);

  useEffect(
    () => () => {
      if (statusTimer.current) clearTimeout(statusTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!hasSession || !payload || autoSynced.current) return;
    autoSynced.current = true;

    const stale =
      !payload.lastSyncedAt ||
      Date.now() - Date.parse(payload.lastSyncedAt) > STALE_AFTER_MS;

    if (stale) void runSync();
  }, [hasSession, payload, runSync]);

  // Layout v2 calculation
  useEffect(() => {
    if (!payload) return;

    const handle = requestAnimationFrame(() => {
      setLayoutState({
        source: payload,
        layout: computeLayout(payload.nodes, payload.edges),
      });
      setEntranceProgress(1);
    });

    return () => cancelAnimationFrame(handle);
  }, [payload]);

  const layout = layoutState?.source === payload ? layoutState.layout : null;

  const nodesById = useMemo(
    () => new Map((payload?.nodes ?? []).map((node) => [node.id, node])),
    [payload],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, GraphNode[]>();

    for (const node of payload?.nodes ?? []) {
      if (!node.parentId) continue;
      const siblings = map.get(node.parentId);
      if (siblings) siblings.push(node);
      else map.set(node.parentId, [node]);
    }

    for (const siblings of map.values()) {
      siblings.sort((a, b) => a.title.localeCompare(b.title));
    }

    return map;
  }, [payload]);

  // Compute Degree-of-Interest (DOI)
  const doiResult = useMemo(() => {
    if (!payload) return null;
    return computeDoi({
      nodes: payload.nodes,
      edges: payload.edges,
      focusId: selectedId,
      maxHops: focusHopDepth,
      direction: focusDirection,
    });
  }, [payload, selectedId, focusHopDepth, focusDirection]);

  const visibleIds = useMemo(() => {
    const ids = new Set<string>();
    if (!payload) return ids;

    if (filter === "all") {
      for (const node of payload.nodes) ids.add(node.id);
      return ids;
    }

    // Keep each match's ancestors so the branch stays attached to the root.
    for (const node of payload.nodes) {
      if (!node.observability) continue;

      let current: GraphNode | undefined = node;
      while (current && !ids.has(current.id)) {
        ids.add(current.id);
        current = current.parentId ? nodesById.get(current.parentId) : undefined;
      }
    }

    return ids;
  }, [payload, filter, nodesById]);

  const visibleNodes = useMemo(
    () => (payload?.nodes ?? []).filter((node) => visibleIds.has(node.id)),
    [payload, visibleIds],
  );

  const radii = useMemo(() => {
    const map = new Map<string, number>();
    for (const node of payload?.nodes ?? []) {
      map.set(
        node.id,
        nodeRadius({ edgeCount: node.edgeCount, hubScore: node.hubScore }),
      );
    }
    return map;
  }, [payload]);

  const selected = selectedId ? (nodesById.get(selectedId) ?? null) : null;
  const selectedChildren = useMemo(
    () => (selectedId ? (childrenByParent.get(selectedId) ?? []) : []),
    [selectedId, childrenByParent],
  );
  const selectedParent = selected?.parentId
    ? (nodesById.get(selected.parentId) ?? null)
    : null;

  const activeIds = useMemo(() => {
    if (!selectedId) return new Set<string>();
    return doiResult ? doiResult.visibleIds : new Set<string>([selectedId]);
  }, [selectedId, doiResult]);

  const visibleEdgeCount = useMemo(
    () =>
      (payload?.edges ?? []).filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
      ).length,
    [payload, visibleIds],
  );

  const focusOn = useCallback(
    (ids: string[]) => {
      if (!layout || !controlsRef.current) return;

      const bounds = boundsOf(layout, ids);
      const sphere = new Sphere(
        new Vector3(bounds.center.x, bounds.center.y, bounds.center.z),
        bounds.radius * 2.2 + 80,
      );
      void controlsRef.current.fitToSphere(sphere, true);
    },
    [layout],
  );

  const resetView = useCallback(() => {
    setSelectedId(null);
    if (!layout || !controlsRef.current) return;
    const bounds = boundsOf(
      layout,
      visibleNodes.map((node) => node.id),
    );
    const sphere = new Sphere(
      new Vector3(bounds.center.x, bounds.center.y, bounds.center.z),
      bounds.radius * 2.4 + 120,
    );
    void controlsRef.current.fitToSphere(sphere, true);
  }, [layout, visibleNodes]);

  const selectNode = useCallback(
    (id: string) => {
      setSelectedId(id);
      setSelectionTime(performance.now() / 1000);
      const children = childrenByParent.get(id) ?? [];
      focusOn([id, ...children.map((child) => child.id)]);
    },
    [childrenByParent, focusOn],
  );

  const handleExpandGate = useCallback(
    (nodeId: string, dir: "in" | "out") => {
      setSelectedId(nodeId);
      setFocusDirection(dir);
      setFocusHopDepth((prev) => Math.min(prev + 1, 5));
    },
    [],
  );

  const handleStatusChange = useCallback(
    async (id: string, newStatus: NodeStatus) => {
      try {
        const res = await fetch(`/api/nodes/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        if (res.ok) {
          await loadGraph();
        }
      } catch (err) {
        console.error("[GraphCanvas handleStatusChange]", err);
      }
    },
    [loadGraph],
  );

  // Frame the whole graph once the first layout is ready.
  const framedFor = useRef<Layout | null>(null);
  useEffect(() => {
    if (!layout || framedFor.current === layout || visibleNodes.length === 0) {
      return;
    }

    framedFor.current = layout;
    const timer = setTimeout(() => {
      if (!controlsRef.current) return;
      const bounds = boundsOf(
        layout,
        visibleNodes.map((node) => node.id),
      );
      const sphere = new Sphere(
        new Vector3(bounds.center.x, bounds.center.y, bounds.center.z),
        bounds.radius * 2.4 + 140,
      );
      void controlsRef.current.fitToSphere(sphere, false);
    }, 50);

    return () => clearTimeout(timer);
  }, [layout, visibleNodes]);

  // Keyboard navigation (+/- depth, numbers 1-5, N capture, Escape resets, Space reframes)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (event.key === "Escape") {
        resetView();
      } else if (event.key === " " && selectedId) {
        event.preventDefault();
        focusOn([selectedId]);
      } else if (event.key === "n" || event.key === "N" || (event.metaKey && event.key === "k")) {
        event.preventDefault();
        setCaptureOpen(true);
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setFocusHopDepth((prev) => Math.min(prev + 1, 5));
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        setFocusHopDepth((prev) => Math.max(prev - 1, 1));
      } else if (["1", "2", "3", "4", "5"].includes(event.key)) {
        if (selectedId) {
          setFocusHopDepth(parseInt(event.key, 10));
        } else if (event.key === "1") {
          setFilter("all");
        } else if (event.key === "2") {
          setFilter("observability");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resetView, selectedId, focusOn]);

  const signOut = useCallback(async () => {
    await createClient().auth.signOut();
    router.replace("/login");
  }, [router]);

  const isEmpty = Boolean(payload && payload.nodes.length === 0);

  return (
    <div
      className="relative h-dvh w-full overflow-hidden"
      style={{ background: BACKGROUND }}
    >
      {layout && (
        <Canvas
          dpr={[1, 2]}
          gl={{
            toneMapping: NeutralToneMapping,
            toneMappingExposure: 1.0,
            antialias: true,
          }}
          camera={{ position: [0, 400, 1500], fov: 55, near: 1, far: 12000 }}
          onPointerMissed={() => setSelectedId(null)}
        >
          <color attach="background" args={[BACKGROUND]} />
          <fog
            attach="fog"
            args={[
              BACKGROUND,
              selectedId ? 800 : 1400,
              selectedId ? 3800 : 5200,
            ]}
          />

          <ambientLight intensity={0.4} />
          <pointLight position={[0, 0, 0]} intensity={2.4} distance={2600} color="#7dd3fc" />
          <pointLight position={[600, 500, 700]} intensity={0.9} color="#c4b5fd" />

          <SynapseEdges
            edges={payload?.edges ?? []}
            layout={layout}
            visibleIds={visibleIds}
            activeIds={activeIds}
            selectedId={selectedId}
            selectionTime={selectionTime}
          />

          {visibleNodes.map((node) => {
            const position = layout.get(node.id);
            if (!position) return null;

            const radius = radii.get(node.id) ?? 8;
            const isSelected = node.id === selectedId;
            const isHovered = node.id === hoveredId;
            const gateStatus = doiResult?.gateStatusMap.get(node.id);
            const isDoiElided = selectedId ? !activeIds.has(node.id) : false;

            return (
              <NeuronNode
                key={node.id}
                node={node}
                position={[position.x, position.y, position.z]}
                radius={radius}
                selected={isSelected}
                hovered={isHovered}
                active={activeIds.size === 0 || activeIds.has(node.id)}
                dimmed={isDoiElided}
                showLabel={
                  isSelected ||
                  isHovered ||
                  node.depth === 0 ||
                  (node.depth === 1 && activeIds.size === 0) ||
                  activeIds.has(node.id)
                }
                scaleProgress={entranceProgress}
                gateStatus={gateStatus}
                onSelect={selectNode}
                onHover={setHoveredId}
                onExpandGate={handleExpandGate}
              />
            );
          })}

          <CameraControls
            ref={controlsRef}
            smoothTime={0.4}
            draggingSmoothTime={0.12}
            dollyToCursor={true}
            minDistance={40}
            maxDistance={5000}
            onStart={() => {
              isInteracting.current = true;
            }}
            onEnd={() => {
              isInteracting.current = false;
            }}
          />

          <AmbientDrift
            controlsRef={controlsRef}
            isInteracting={isInteracting}
          />
        </Canvas>
      )}

      <GraphControls
        filter={filter}
        onFilterChange={setFilter}
        onSync={() => void runSync()}
        onResetView={resetView}
        onSignOut={() => void signOut()}
        onOpenCapture={() => setCaptureOpen(true)}
        syncing={syncing}
        status={status}
        visibleNodes={visibleNodes.length}
        totalNodes={payload?.nodes.length ?? 0}
        visibleEdges={visibleEdgeCount}
        lastSyncedAt={payload?.lastSyncedAt ?? null}
        hasSession={hasSession}
        selectedId={selectedId}
        hopDepth={focusHopDepth}
        onHopDepthChange={setFocusHopDepth}
        direction={focusDirection}
        onDirectionChange={setFocusDirection}
      />

      <SidePanel
        node={selected}
        parent={selectedParent}
        childPages={selectedChildren}
        onSelect={selectNode}
        onClose={() => setSelectedId(null)}
        onStatusChange={handleStatusChange}
      />

      {hasSession && payload && (
        <QuickCaptureModal
          isOpen={captureOpen}
          onClose={() => setCaptureOpen(false)}
          onCreated={async (newId) => {
            await loadGraph();
            selectNode(newId);
          }}
          nodes={payload.nodes}
          selectedNodeId={selectedId}
        />
      )}

      {(loading || (payload && !layout)) && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <p className="animate-pulse font-mono text-xs text-cyan-300/80">
            {loading ? "loading graph…" : "growing connections…"}
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-red-400/25 bg-slate-950/85 p-5 text-center backdrop-blur-md">
            <p className="text-sm text-red-300">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadGraph();
              }}
              className="mt-3 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400/40"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {isEmpty && !error && !syncing && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-white/10 bg-slate-950/80 p-6 text-center backdrop-blur-md">
            <h2 className="text-sm font-semibold text-slate-100">
              No neurons yet
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Run a sync to crawl your Notion root page and grow the graph. Make
              sure <code className="text-cyan-300">NOTION_API_KEY</code> and{" "}
              <code className="text-cyan-300">
                NOTION_OBSERVABILITY_ROOT_PAGE_ID
              </code>{" "}
              are set, and that the page is shared with your integration.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
