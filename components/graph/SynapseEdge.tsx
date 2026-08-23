"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Points,
} from "three";

import { EDGE_COLOR, phaseFor } from "@/components/graph/theme";
import type { Layout } from "@/lib/graph/layout";
import type { GraphEdge } from "@/lib/graph/types";

const IDLE_PULSE_SPEED = 0.28;
const ACTION_POTENTIAL_SPEED = 1.4;

type Props = {
  edges: GraphEdge[];
  layout: Layout;
  visibleIds: Set<string>;
  activeIds: Set<string>;
  selectedId?: string | null;
  selectionTime?: number;
};

type DrawableEdge = {
  edge: GraphEdge;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  active: boolean;
  hopDistance: number;
  phase: number;
};

function baseColor(edge: GraphEdge): readonly [number, number, number] {
  if (edge.type === "relation") return EDGE_COLOR.relation;
  if (edge.type === "hierarchy") return EDGE_COLOR.hierarchy;
  return EDGE_COLOR.ai;
}

/**
 * Renders synapse edges with:
 * 1. Anti-wash depth halos (Everts et al. 2009) to keep edge paths legible.
 * 2. Action-potential signal propagation wave on selection (GRAPH_CRAFT.md §10.1).
 * 3. Additive glowing pulses along neural synapses.
 */
export function SynapseEdges({
  edges,
  layout,
  visibleIds,
  activeIds,
  selectedId = null,
  selectionTime = 0,
}: Props) {
  const pulses = useRef<Points>(null);

  // Compute BFS hop distance from selectedId for staged action potential firing
  const hopDistanceMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!selectedId) return map;

    map.set(selectedId, 0);
    const queue: [string, number][] = [[selectedId, 0]];

    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
      if (!adjacency.has(edge.target)) adjacency.set(edge.target, []);
      adjacency.get(edge.source)!.push(edge.target);
      adjacency.get(edge.target)!.push(edge.source);
    }

    while (queue.length > 0) {
      const [curr, hops] = queue.shift()!;
      if (hops >= 3) continue;

      for (const neighbor of adjacency.get(curr) ?? []) {
        if (!map.has(neighbor)) {
          map.set(neighbor, hops + 1);
          queue.push([neighbor, hops + 1]);
        }
      }
    }

    return map;
  }, [edges, selectedId]);

  const drawable = useMemo<DrawableEdge[]>(() => {
    const result: DrawableEdge[] = [];

    for (const edge of edges) {
      if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) continue;

      const from = layout.get(edge.source);
      const to = layout.get(edge.target);
      if (!from || !to) continue;

      const sourceHop = hopDistanceMap.get(edge.source) ?? 99;
      const targetHop = hopDistanceMap.get(edge.target) ?? 99;
      const hopDistance = Math.min(sourceHop, targetHop);

      result.push({
        edge,
        from,
        to,
        active: activeIds.has(edge.source) && activeIds.has(edge.target),
        hopDistance,
        phase: phaseFor(edge.id),
      });
    }

    return result;
  }, [edges, layout, visibleIds, activeIds, hopDistanceMap]);

  const hasActive = activeIds.size > 0;

  // Background halo geometry (dark depth silhouette)
  const haloGeometry = useMemo(() => {
    const positions = new Float32Array(drawable.length * 6);

    drawable.forEach((item, index) => {
      const offset = index * 6;
      positions[offset] = item.from.x;
      positions[offset + 1] = item.from.y;
      positions[offset + 2] = item.from.z;
      positions[offset + 3] = item.to.x;
      positions[offset + 4] = item.to.y;
      positions[offset + 5] = item.to.z;
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    return geometry;
  }, [drawable]);

  // Foreground colored glow lines
  const lineGeometry = useMemo(() => {
    const positions = new Float32Array(drawable.length * 6);
    const colors = new Float32Array(drawable.length * 6);

    drawable.forEach((item, index) => {
      const offset = index * 6;
      positions[offset] = item.from.x;
      positions[offset + 1] = item.from.y;
      positions[offset + 2] = item.from.z;
      positions[offset + 3] = item.to.x;
      positions[offset + 4] = item.to.y;
      positions[offset + 5] = item.to.z;

      const [r, g, b] = item.active ? EDGE_COLOR.active : baseColor(item.edge);
      const fade = hasActive && !item.active ? 0.18 : 1;

      for (let vertex = 0; vertex < 2; vertex += 1) {
        colors[offset + vertex * 3] = r * fade;
        colors[offset + vertex * 3 + 1] = g * fade;
        colors[offset + vertex * 3 + 2] = b * fade;
      }
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
  }, [drawable, hasActive]);

  // Traveling photon pulse geometry
  const pulseGeometry = useMemo(() => {
    const positions = new Float32Array(drawable.length * 3);
    const colors = new Float32Array(drawable.length * 3);

    drawable.forEach((item, index) => {
      const [r, g, b] = item.active ? EDGE_COLOR.active : baseColor(item.edge);
      const gain = item.active ? 1.8 : hasActive ? 0.3 : 1;

      colors[index * 3] = Math.min(1, r * gain + 0.15);
      colors[index * 3 + 1] = Math.min(1, g * gain + 0.15);
      colors[index * 3 + 2] = Math.min(1, b * gain + 0.2);
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
  }, [drawable, hasActive]);

  useEffect(() => () => haloGeometry.dispose(), [haloGeometry]);
  useEffect(() => () => lineGeometry.dispose(), [lineGeometry]);
  useEffect(() => () => pulseGeometry.dispose(), [pulseGeometry]);

  useFrame(({ clock }) => {
    const points = pulses.current;
    if (!points) return;

    const attribute = points.geometry.getAttribute("position") as BufferAttribute;
    const time = clock.getElapsedTime();
    const timeSinceSelect = selectionTime > 0 ? Math.max(0, time - selectionTime) : 999;

    drawable.forEach((item, index) => {
      // Action potential signal propagation wave
      const isWaveActive = timeSinceSelect < 1.4 && item.hopDistance < 3;
      const waveDelay = item.hopDistance * 0.15;

      let progress: number;
      if (isWaveActive && timeSinceSelect >= waveDelay) {
        progress = ((timeSinceSelect - waveDelay) * ACTION_POTENTIAL_SPEED) % 1;
      } else {
        progress = (time * IDLE_PULSE_SPEED + item.phase) % 1;
      }

      attribute.setXYZ(
        index,
        item.from.x + (item.to.x - item.from.x) * progress,
        item.from.y + (item.to.y - item.from.y) * progress,
        item.from.z + (item.to.z - item.from.z) * progress,
      );
    });

    attribute.needsUpdate = true;
  });

  if (drawable.length === 0) return null;

  return (
    <group>
      {/* 1. Everts Depth-Dependent Halo Backing (cuts clean silhouette across bundles) */}
      <lineSegments geometry={haloGeometry}>
        <lineBasicMaterial
          color="#0a0a0f"
          transparent
          opacity={0.45}
          depthWrite={true}
        />
      </lineSegments>

      {/* 2. Primary Glowing Additive Synapse Lines */}
      <lineSegments geometry={lineGeometry}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.65}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>

      {/* 3. Traveling Photon Pulses */}
      <points ref={pulses} geometry={pulseGeometry}>
        <pointsMaterial
          vertexColors
          size={5.5}
          sizeAttenuation
          transparent
          opacity={0.95}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
