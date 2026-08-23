"use client";

import { Billboard, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  SphereGeometry,
  TorusGeometry,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from "three";

import { GATE_COLOR, nodeColor, phaseFor } from "@/components/graph/theme";
import type { NodeGateStatus } from "@/lib/graph/doi";
import type { GraphNode } from "@/lib/graph/types";
import { computeRecency, pulseSpeedForRecency } from "@/lib/graph/weights";

// Shared geometries across all neurons for optimal GPU memory reuse
const CORE_GEOMETRY = new SphereGeometry(1, 24, 24);
const HALO_GEOMETRY = new SphereGeometry(1, 20, 20);
const HIT_GEOMETRY = new SphereGeometry(1, 12, 12);
const BEACON_RING_GEOMETRY = new TorusGeometry(1.8, 0.22, 16, 32);
const GATE_GLYPH_GEOMETRY = new SphereGeometry(1, 10, 10);

type Props = {
  node: GraphNode;
  position: [number, number, number];
  radius: number;
  selected: boolean;
  hovered: boolean;
  active: boolean;
  dimmed: boolean;
  showLabel: boolean;
  scaleProgress?: number;
  gateStatus?: NodeGateStatus;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onExpandGate?: (id: string, direction: "in" | "out") => void;
};

export function NeuronNode({
  node,
  position,
  radius,
  selected,
  hovered,
  active,
  dimmed,
  showLabel,
  scaleProgress = 1,
  gateStatus,
  onSelect,
  onHover,
  onExpandGate,
}: Props) {
  const core = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const beaconRing = useRef<Mesh>(null);
  const phase = useMemo(() => phaseFor(node.id), [node.id]);

  const color = nodeColor(node, selected);

  const recency = useMemo(
    () => computeRecency(node.lastEditedTime),
    [node.lastEditedTime],
  );

  const speed = useMemo(() => {
    // Open questions pulse louder/faster to draw attention (VISION.md §2 #15)
    if (node.kind === "question" && node.status !== "answered") return 2.6;
    if (node.kind === "investigation" && node.status === "active") return 2.0;
    return pulseSpeedForRecency(recency);
  }, [node.kind, node.status, recency]);

  // Recency and node kind drive emissive intensity
  const baseGlow = dimmed
    ? 0.15 + 0.05 * recency
    : selected
      ? 2.2
      : hovered
        ? 1.6 + 0.4 * recency
        : node.kind === "question" && node.status !== "answered"
          ? 1.8 // Open questions are the loudest beacons
          : active
            ? 1.1 + 0.4 * recency
            : 0.45 + 0.65 * recency;

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(time * speed + phase);

    const coreMaterial = core.current?.material as
      | MeshStandardMaterial
      | undefined;
    if (coreMaterial) {
      coreMaterial.emissiveIntensity =
        baseGlow +
        pulse *
          (dimmed
            ? 0.08
            : selected
              ? 0.8
              : node.kind === "question" && node.status !== "answered"
                ? 0.9
                : 0.45 + 0.35 * recency);
    }

    if (halo.current) {
      const haloMultiplier =
        node.kind === "question" && node.status !== "answered" ? 3.2 : 2.4;
      const haloScale =
        radius *
        (selected ? 3.0 : haloMultiplier) *
        (1 + pulse * (selected ? 0.35 : 0.25)) *
        scaleProgress;
      halo.current.scale.setScalar(Math.max(haloScale, 0.001));
      const haloMaterial = halo.current.material as MeshBasicMaterial;
      haloMaterial.opacity =
        (dimmed
          ? 0.02
          : selected
            ? 0.35
            : hovered
              ? 0.25
              : node.kind === "question" && node.status !== "answered"
                ? 0.28
                : 0.08 + 0.08 * recency) +
        pulse * (dimmed ? 0.01 : 0.06 + 0.04 * recency);
    }

    if (beaconRing.current) {
      const ringScale = radius * (1.1 + pulse * 0.35) * scaleProgress;
      beaconRing.current.scale.setScalar(Math.max(ringScale, 0.001));
      beaconRing.current.rotation.x = time * 0.8 + phase;
      beaconRing.current.rotation.y = time * 0.5;
    }
  });

  const currentRadius = Math.max(radius * scaleProgress, 0.001);
  const isOpenQuestion = node.kind === "question" && node.status !== "answered";
  const isActiveInvestigation =
    node.kind === "investigation" && node.status === "active";

  const incomingGateColor = gateStatus
    ? GATE_COLOR[gateStatus.incoming]
    : GATE_COLOR.hollow;
  const outgoingGateColor = gateStatus
    ? GATE_COLOR[gateStatus.outgoing]
    : GATE_COLOR.hollow;

  return (
    <group position={position}>
      {/* Invisible enlarged hit target for effortless pointer snapping */}
      <mesh
        geometry={HIT_GEOMETRY}
        scale={Math.max(radius * 2.2 * scaleProgress, 12)}
        visible={false}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(node.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(node.id);
        }}
        onPointerOut={() => onHover(null)}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Neuron Core Mesh */}
      <mesh ref={core} geometry={CORE_GEOMETRY} scale={currentRadius}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={baseGlow}
          roughness={0.25}
          metalness={0.15}
          transparent
          opacity={dimmed ? 0.25 : 1}
          dithering
        />
      </mesh>

      {/* Rotating Beacon Ring for Open Questions & Active Investigations (Hole in knowledge) */}
      {(isOpenQuestion || isActiveInvestigation) && !dimmed && (
        <mesh ref={beaconRing} geometry={BEACON_RING_GEOMETRY}>
          <meshBasicMaterial
            color={isOpenQuestion ? "#fbbf24" : "#38bdf8"}
            transparent
            opacity={0.7}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Organic Energy Halo Aura */}
      <mesh
        ref={halo}
        geometry={HALO_GEOMETRY}
        scale={Math.max(radius * 2.4 * scaleProgress, 0.001)}
      >
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.12}
          blending={AdditiveBlending}
          side={BackSide}
          depthWrite={false}
          dithering
        />
      </mesh>

      {/* Gate Glyphs: 3-State Directional Boundary Indicators (VISUALIZATION.md §2 #5) */}
      {gateStatus && (selected || hovered || gateStatus.hasElidedNeighbors) && (
        <group>
          {/* Incoming Gate (Top) */}
          <mesh
            geometry={GATE_GLYPH_GEOMETRY}
            position={[0, radius * 1.35, 0]}
            scale={gateStatus.incoming === "elided" ? 3.5 : 2.2}
            onClick={(e) => {
              e.stopPropagation();
              if (gateStatus.incoming === "elided" && onExpandGate) {
                onExpandGate(node.id, "in");
              } else {
                onSelect(node.id);
              }
            }}
          >
            <meshBasicMaterial
              color={incomingGateColor}
              transparent
              opacity={gateStatus.incoming === "hollow" ? 0.3 : 0.95}
              blending={
                gateStatus.incoming === "elided"
                  ? AdditiveBlending
                  : undefined
              }
              depthWrite={false}
            />
          </mesh>

          {/* Outgoing Gate (Bottom) */}
          <mesh
            geometry={GATE_GLYPH_GEOMETRY}
            position={[0, -radius * 1.35, 0]}
            scale={gateStatus.outgoing === "elided" ? 3.5 : 2.2}
            onClick={(e) => {
              e.stopPropagation();
              if (gateStatus.outgoing === "elided" && onExpandGate) {
                onExpandGate(node.id, "out");
              } else {
                onSelect(node.id);
              }
            }}
          >
            <meshBasicMaterial
              color={outgoingGateColor}
              transparent
              opacity={gateStatus.outgoing === "hollow" ? 0.3 : 0.95}
              blending={
                gateStatus.outgoing === "elided"
                  ? AdditiveBlending
                  : undefined
              }
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Troika SDF Billboard Text Label with Everts Background Halo */}
      {showLabel && scaleProgress > 0.4 && (
        <Billboard
          position={[0, radius * 1.5 + 8, 0]}
          follow={true}
          lockX={false}
          lockY={false}
          lockZ={false}
        >
          <Text
            fontSize={Math.max(12, Math.min(22, radius * 0.9))}
            color={
              isOpenQuestion
                ? "#fef08a"
                : selected
                  ? "#ffffff"
                  : hovered
                    ? "#f1f5f9"
                    : "#cbd5e1"
            }
            anchorX="center"
            anchorY="bottom"
            outlineWidth="10%"
            outlineColor="#0a0a0f"
            outlineBlur="15%"
            outlineOpacity={0.95}
            depthOffset={-2}
            maxWidth={260}
            textAlign="center"
          >
            {node.kind === "question" && node.status !== "answered"
              ? `? ${node.title}`
              : node.kind === "investigation"
                ? `⚡ ${node.title}`
                : node.title}
          </Text>
        </Billboard>
      )}
    </group>
  );
}
