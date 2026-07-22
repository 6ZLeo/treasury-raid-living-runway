"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, Preload } from "@react-three/drei";
import { MathUtils, type Group, Vector3 } from "three";

export type WorldBranch = "baseline" | "fortified" | "efficient";

export type ReceivableNode = {
  id: string;
  customer: string;
  amount: number;
  dueDay: number;
  paymentProbability: number;
  evidenceConfidence: number;
  status: "healthy" | "watch" | "critical";
};

export type WorldAction = {
  id: string;
  title: string;
  owner: string;
  impact: string;
  deadline: string;
  guardrail: string;
  status: "ready" | "proposed" | "simulated";
};

export type WorldThreat = "DORMANT" | "CRITICAL" | "CONTAINED" | "SECURED";

export type TreasuryWorldProps = {
  receivables: ReceivableNode[];
  selectedId: string;
  onSelect: (id: string) => void;
  day: number;
  branch: WorldBranch;
  raidActive: boolean;
  liquidityRatio: number;
  covenantHeadroomRatio: number;
  missionStep: number;
  score: number;
  commandPoints: number;
  threat: WorldThreat;
  actions: WorldAction[];
  onLaunchRaid: () => void;
  onSimulateAction: (id: string) => void;
  onAskDirector: () => void;
  onReset: () => void;
  directorLoading?: boolean;
  directorHeadline?: string | null;
  onReady?: () => void;
  onFailure?: (message: string) => void;
};

type LandmarkId = "northstar" | "processor" | "covenant" | "payroll" | "rift" | "forge" | "oracle";
type MoveDirection = "north" | "south" | "west" | "east";

const WORLD_LIMIT_X = 13.2;
const WORLD_LIMIT_Z = 9.2;
const INTERACTION_RADIUS = 2.45;

const landmarks: Record<LandmarkId, { x: number; z: number; label: string }> = {
  northstar: { x: -10.2, z: -5.6, label: "NORTHSTAR INVOICE HARBOR" },
  processor: { x: 0.25, z: -1.25, label: "PROCESSOR RESERVE LOCK" },
  covenant: { x: 4.2, z: -0.8, label: "COVENANT CREDIT BANK" },
  payroll: { x: 9.6, z: 4.6, label: "PAYROLL NEIGHBORHOOD" },
  rift: { x: 5.25, z: -6.25, label: "MVB STRESS-TEST GATE" },
  forge: { x: 9.35, z: -0.65, label: "TREASURY ACTION LAB" },
  oracle: { x: -7.7, z: 5.6, label: "GPT ANALYSIS OBSERVATORY" },
};

const missionCopy = [
  {
    label: "01 · SCOUT",
    title: "Inspect money that has not arrived",
    instruction: "Walk to the west harbor. Enter the mint ring beside the red invoice clock and press E.",
    why: "Crates are invoices: their size is dollars, clock is arrival day and color is payment risk. They are not cash until they clear the canal.",
    target: "northstar" as LandmarkId,
  },
  {
    label: "02 · RAID",
    title: "Release a controlled risk storm",
    instruction: "Follow the red-risk road to the storm gate. Press E and watch the failure move through every financial district.",
    why: "The raid delays the $880K crate, diverts water into restricted reserve, closes the credit bridge and starves Day 28 payroll.",
    target: "rift" as LandmarkId,
  },
  {
    label: "03 · COUNTERPLAY",
    title: "Build one affordable defense",
    instruction: "Follow the blue countermeasure road to the Action Lab. Press E, compare three physical routes and build one.",
    why: "Prepay speeds invoice cargo, early draw opens the credit bridge, and capex deferral preserves reservoir water. Each has a real guardrail.",
    target: "forge" as LandmarkId,
  },
  {
    label: "04 · CONTAIN",
    title: "Return and stop the storm",
    instruction: "Return to the storm gate and press E. A successful defense must restore flow all the way to the payroll homes.",
    why: "You win only when usable liquidity crosses every gate before the Day 28 payroll clock—not when a dashboard number merely turns green.",
    target: "rift" as LandmarkId,
  },
] as const;

const actionWorldEffects = [
  { label: "COLLECTION TIMING", world: "Express cargo reaches the canal before the test", tone: "gold" },
  { label: "CREDIT TIMING", world: "The covenant drawbridge opens before eligibility freezes", tone: "blue" },
  { label: "CASH PRESERVATION", world: "Reservoir water is preserved without breaking operations", tone: "green" },
] as const;

const receivablePositions: [number, number][] = [
  [-10.2, -5.6],
  [-11.2, -2.3],
  [-8.8, -2.35],
  [-11.15, 1.35],
  [-8.8, 1.45],
  [-6.45, -2.25],
];

const intelPositions: [number, number, number][] = [
  [-8.0, 0.62, -5.25],
  [0.25, 0.62, -2.85],
  [4.15, 0.62, -2.3],
  [8.0, 0.62, 4.55],
];

function canStandAt(x: number, z: number) {
  const insideCanal = x >= -7.55 && x <= -0.65 && z >= -0.25 && z <= 3.25;
  const onBridge = (x >= -6.55 && x <= -5.65) || (x >= -4.25 && x <= -3.35);
  return !insideCanal || onBridge;
}

function VoxelTree({ position, daylight, scale = 1 }: { position: [number, number, number]; daylight: boolean; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.45, 0]} castShadow><boxGeometry args={[0.22, 0.9, 0.22]} /><meshStandardMaterial color={daylight ? "#7a5634" : "#3b4035"} /></mesh>
      <mesh position={[0, 1.05, 0]} castShadow><boxGeometry args={[0.78, 0.68, 0.78]} /><meshStandardMaterial color={daylight ? "#70bd4b" : "#1d634e"} roughness={0.86} /></mesh>
      <mesh position={[0.2, 1.48, -0.08]} castShadow><boxGeometry args={[0.52, 0.5, 0.52]} /><meshStandardMaterial color={daylight ? "#8bd35a" : "#28745b"} roughness={0.86} /></mesh>
    </group>
  );
}

function StreetLamp({ position, daylight }: { position: [number, number, number]; daylight: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.72, 0]}><boxGeometry args={[0.08, 1.44, 0.08]} /><meshStandardMaterial color={daylight ? "#657a7e" : "#43616a"} metalness={0.32} /></mesh>
      <mesh position={[0, 1.48, 0]}><boxGeometry args={[0.25, 0.18, 0.25]} /><meshStandardMaterial color={daylight ? "#fff1af" : "#b8f7ee"} emissive={daylight ? "#ffe288" : "#74f3df"} emissiveIntensity={daylight ? 0.18 : 1.2} /></mesh>
    </group>
  );
}

function SkylineBuilding({ position, size, daylight, accent = "#77b8c8" }: { position: [number, number, number]; size: [number, number, number]; daylight: boolean; accent?: string }) {
  const rows = Math.max(2, Math.floor(size[1] / 0.65));
  return (
    <group position={position}>
      <mesh position={[0, size[1] / 2, 0]} castShadow><boxGeometry args={size} /><meshStandardMaterial color={daylight ? "#f3f7f5" : "#18323b"} roughness={0.72} /></mesh>
      {Array.from({ length: rows }, (_, index) => (
        <mesh key={index} position={[0, 0.48 + index * 0.64, -size[2] / 2 - 0.012]}>
          <boxGeometry args={[size[0] * 0.68, 0.22, 0.025]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={daylight ? 0.04 : 0.35} />
        </mesh>
      ))}
    </group>
  );
}

function MovingTruck({ raidActive }: { raidActive: boolean }) {
  const truck = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!truck.current) return;
    const progress = raidActive ? 0.12 : (clock.elapsedTime * 0.035) % 1;
    truck.current.position.x = MathUtils.lerp(-11.8, -3.8, progress);
    truck.current.position.z = -4.78;
  });
  return (
    <group ref={truck} position={[-11.8, 0, -4.78]}>
      <mesh position={[0, 0.37, 0]} castShadow><boxGeometry args={[1.05, 0.58, 0.62]} /><meshStandardMaterial color={raidActive ? "#e96658" : "#f7f8f5"} /></mesh>
      <mesh position={[0.55, 0.3, 0]} castShadow><boxGeometry args={[0.46, 0.46, 0.58]} /><meshStandardMaterial color="#2e8f9e" /></mesh>
      {[-0.34, 0.48].map((x) => <mesh key={x} position={[x, 0.08, -0.34]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.13, 0.13, 0.1, 12]} /><meshStandardMaterial color="#23343b" /></mesh>)}
    </group>
  );
}

function CloudCluster({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const cloud = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (cloud.current) cloud.current.position.x = position[0] + Math.sin(clock.elapsedTime * 0.08 + position[2]) * 1.1;
  });
  return (
    <group ref={cloud} position={position} scale={scale}>
      {[[-0.8, 0, 0], [0, 0.22, 0], [0.75, 0, 0], [0.2, -0.12, 0]].map((part, index) => (
        <mesh key={index} position={part as [number, number, number]}><boxGeometry args={[1.2, 0.62, 0.72]} /><meshStandardMaterial color="#ffffff" roughness={1} /></mesh>
      ))}
    </group>
  );
}

function VoxelGround({ daylight, raidActive }: { daylight: boolean; raidActive: boolean }) {
  const grassTiles = useMemo(() => {
    const blocks: { key: string; x: number; z: number; tone: string }[] = [];
    for (let x = -13; x <= 13; x += 1) {
      for (let z = -9; z <= 9; z += 1) {
        const canal = x >= -7 && x <= -1 && z >= 0 && z <= 3;
        if (canal) continue;
        blocks.push({
          key: `${x}:${z}`,
          x,
          z,
          tone: daylight ? ((x + z) % 4 === 0 ? "#a8d985" : "#bce69a") : ((x + z) % 4 === 0 ? "#174d42" : "#1c5949"),
        });
      }
    }
    return blocks;
  }, [daylight]);
  const roads: { key: string; position: [number, number, number]; size: [number, number, number] }[] = [
    { key: "risk-road", position: [-2.2, 0.025, -5.6], size: [21.2, 0.16, 2.05] },
    { key: "priority-road", position: [5.3, 0.03, 1.25], size: [2.15, 0.17, 13.7] },
    { key: "action-road", position: [8.2, 0.035, -0.65], size: [6.1, 0.18, 2.05] },
    { key: "payroll-road", position: [8.0, 0.035, 4.65], size: [7.4, 0.18, 2.0] },
    { key: "oracle-road", position: [-8.1, 0.035, 4.65], size: [7.6, 0.18, 2.0] },
    { key: "west-link", position: [-9.25, 0.035, -1.05], size: [2.1, 0.18, 8.9] },
    { key: "central-bank", position: [1.75, 0.04, -0.85], size: [8.8, 0.2, 2.15] },
  ];
  const trees: [number, number, number][] = [
    [-12.1, 0, 4.7], [-10.7, 0, 4.7], [-6.2, 0, 4.65], [-4.9, 0, 4.65],
    [7.0, 0, 3.35], [8.1, 0, 3.35], [10.9, 0, 3.45], [11.7, 0, 5.8],
    [7.2, 0, 6.2], [8.6, 0, 6.2], [10.2, 0, 6.25], [-1.0, 0, 6.8],
    [1.1, 0, 6.75], [3.1, 0, 6.7], [-4.1, 0, -7.6], [1.6, 0, -7.6],
  ];
  const lamps: [number, number, number][] = [
    [-7.2, 0, -4.25], [-3.5, 0, -4.25], [0.2, 0, -4.25], [3.6, 0, -4.25],
    [6.55, 0, -2.5], [6.55, 0, 1.4], [6.55, 0, 4.2], [-6.9, 0, 3.55], [-3.9, 0, 3.55],
  ];
  return (
    <group>
      <mesh position={[0, -0.5, 0]} receiveShadow><boxGeometry args={[28.5, 0.9, 20.5]} /><meshStandardMaterial color={daylight ? "#8fc777" : "#0b2c2b"} roughness={0.98} /></mesh>
      <mesh position={[-15.2, -0.18, 0]} receiveShadow><boxGeometry args={[4.0, 0.42, 22]} /><meshStandardMaterial color={daylight ? "#28b8d2" : "#085b6b"} emissive={daylight ? "#59d9e7" : "#073844"} emissiveIntensity={0.16} roughness={0.24} /></mesh>
      {[-8, -4, 0, 4, 8].map((z) => <Line key={`ocean-${z}`} points={[[-17, 0.06, z], [-13.4, 0.06, z + 0.6]]} color="#b9f8ff" transparent opacity={0.42} lineWidth={1.2} />)}
      {grassTiles.map((block) => <mesh key={block.key} position={[block.x, -0.08, block.z]} receiveShadow><boxGeometry args={[0.96, 0.18, 0.96]} /><meshStandardMaterial color={block.tone} roughness={0.92} /></mesh>)}
      {roads.map((road) => <mesh key={road.key} position={road.position} receiveShadow><boxGeometry args={road.size} /><meshStandardMaterial color={daylight ? "#d8dfdf" : "#233b42"} roughness={0.84} /></mesh>)}
      {roads.slice(0, 5).map((road) => <Line key={`${road.key}-mark`} points={road.size[0] > road.size[2] ? [[road.position[0] - road.size[0] / 2 + 0.5, 0.15, road.position[2]], [road.position[0] + road.size[0] / 2 - 0.5, 0.15, road.position[2]]] : [[road.position[0], 0.15, road.position[2] - road.size[2] / 2 + 0.5], [road.position[0], 0.15, road.position[2] + road.size[2] / 2 - 0.5]]} color={raidActive && road.key === "risk-road" ? "#ef584d" : "#ffffff"} lineWidth={1.3} dashed dashSize={0.35} gapSize={0.35} transparent opacity={0.8} />)}
      <mesh position={[-4, 0.03, 1.5]} receiveShadow><boxGeometry args={[7.2, 0.16, 3.65]} /><meshStandardMaterial color={daylight ? "#22bad0" : "#0b6878"} emissive={daylight ? "#5ce3ee" : "#093845"} emissiveIntensity={0.18} metalness={0.15} roughness={0.24} /></mesh>
      {[-6.6, -5.4, -4.2, -3, -1.8].map((x) => <Line key={x} points={[[x, 0.13, 0], [x + 0.55, 0.13, 1.1], [x, 0.13, 3]]} color="#b8fbff" transparent opacity={0.42} lineWidth={1.1} />)}
      <mesh position={[-1.2, 0.14, 1.5]}><boxGeometry args={[0.35, 0.34, 3.7]} /><meshStandardMaterial color={daylight ? "#eef4f1" : "#33525a"} /></mesh>
      <mesh position={[-0.93, -0.05, 1.5]} rotation={[0, 0, -0.3]}><boxGeometry args={[0.12, 1.2, 3.4]} /><meshStandardMaterial color="#69dce8" emissive="#4fd4df" emissiveIntensity={0.3} transparent opacity={0.78} /></mesh>
      {[-6.1, -3.8].map((x) => <group key={x}><mesh position={[x, 0.23, 1.5]}><boxGeometry args={[0.8, 0.18, 4.25]} /><meshStandardMaterial color={daylight ? "#f0f3f1" : "#38505a"} /></mesh><mesh position={[x, 0.38, 1.5]}><boxGeometry args={[0.55, 0.12, 3.8]} /><meshStandardMaterial color={daylight ? "#cbd3d2" : "#263c45"} /></mesh></group>)}
      {trees.map((position, index) => <VoxelTree key={index} position={position} daylight={daylight} scale={0.78 + (index % 3) * 0.08} />)}
      {lamps.map((position, index) => <StreetLamp key={index} position={position} daylight={daylight} />)}
      <SkylineBuilding position={[-12.4, 0, 7.5]} size={[1.5, 4.6, 1.8]} daylight={daylight} />
      <SkylineBuilding position={[-10.4, 0, 7.55]} size={[1.8, 3.4, 1.7]} daylight={daylight} accent="#8dc6e7" />
      <SkylineBuilding position={[0.0, 0, 8.1]} size={[2.1, 4.8, 1.6]} daylight={daylight} accent="#80b8d3" />
      <SkylineBuilding position={[2.5, 0, 8.0]} size={[1.6, 3.4, 1.7]} daylight={daylight} accent="#9fc8da" />
      <SkylineBuilding position={[12.1, 0, -1.9]} size={[1.7, 4.1, 1.8]} daylight={daylight} accent="#88b5cf" />
      <MovingTruck raidActive={raidActive} />
      {daylight && <><CloudCluster position={[-6, 8.8, -12]} scale={1.05} /><CloudCluster position={[6, 10.2, -14]} scale={1.3} /><CloudCluster position={[0, 8, 6]} scale={0.82} /></>}
    </group>
  );
}

function VoxelAvatar({ moving }: { moving: boolean }) {
  const model = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);

  useFrame(({ clock }) => {
    const stride = moving ? Math.sin(clock.elapsedTime * 11) * 0.55 : 0;
    if (model.current) model.current.position.y = moving ? Math.abs(Math.sin(clock.elapsedTime * 11)) * 0.06 : 0;
    if (leftArm.current) leftArm.current.rotation.x = stride;
    if (rightArm.current) rightArm.current.rotation.x = -stride;
    if (leftLeg.current) leftLeg.current.rotation.x = -stride;
    if (rightLeg.current) rightLeg.current.rotation.x = stride;
  });

  return (
    <group ref={model}>
      <mesh position={[0, 1.62, 0]} castShadow>
        <boxGeometry args={[0.56, 0.56, 0.56]} />
        <meshStandardMaterial color="#efc6a3" roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.73, -0.3]}>
        <boxGeometry args={[0.62, 0.23, 0.09]} />
        <meshStandardMaterial color="#0e3138" />
      </mesh>
      <mesh position={[0, 1.02, 0]} castShadow>
        <boxGeometry args={[0.68, 0.72, 0.42]} />
        <meshStandardMaterial color="#4ee1cb" roughness={0.64} />
      </mesh>
      <mesh position={[0, 1.05, -0.24]}>
        <boxGeometry args={[0.38, 0.32, 0.08]} />
        <meshStandardMaterial color="#f4d26f" emissive="#f4d26f" emissiveIntensity={0.18} />
      </mesh>
      <group ref={leftArm} position={[-0.47, 1.24, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.22, 0.66, 0.24]} />
          <meshStandardMaterial color="#32616a" />
        </mesh>
      </group>
      <group ref={rightArm} position={[0.47, 1.24, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.22, 0.66, 0.24]} />
          <meshStandardMaterial color="#32616a" />
        </mesh>
      </group>
      <group ref={leftLeg} position={[-0.19, 0.69, 0]}>
        <mesh position={[0, -0.36, 0]} castShadow>
          <boxGeometry args={[0.25, 0.7, 0.27]} />
          <meshStandardMaterial color="#182c3c" />
        </mesh>
      </group>
      <group ref={rightLeg} position={[0.19, 0.69, 0]}>
        <mesh position={[0, -0.36, 0]} castShadow>
          <boxGeometry args={[0.25, 0.7, 0.27]} />
          <meshStandardMaterial color="#182c3c" />
        </mesh>
      </group>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.44, 0.54, 24]} />
        <meshBasicMaterial color="#5ee6d5" transparent opacity={0.78} />
      </mesh>
    </group>
  );
}

function TallyBot({ daylight }: { daylight: boolean }) {
  const bot = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!bot.current) return;
    bot.current.position.y = 1.28 + Math.sin(clock.elapsedTime * 2.4) * 0.1;
    bot.current.rotation.y = Math.sin(clock.elapsedTime * 1.1) * 0.18;
  });
  return (
    <group ref={bot} position={[1.05, 1.28, 0.72]}>
      <mesh castShadow>
        <boxGeometry args={[0.64, 0.52, 0.5]} />
        <meshStandardMaterial color={daylight ? "#ffffff" : "#b9d9d6"} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.02, -0.27]}><boxGeometry args={[0.5, 0.3, 0.035]} /><meshBasicMaterial color="#102a36" /></mesh>
      <mesh position={[-0.14, 0.05, -0.3]}><boxGeometry args={[0.08, 0.08, 0.03]} /><meshBasicMaterial color="#63f2e2" /></mesh>
      <mesh position={[0.14, 0.05, -0.3]}><boxGeometry args={[0.08, 0.08, 0.03]} /><meshBasicMaterial color="#63f2e2" /></mesh>
      <mesh position={[0, -0.08, -0.3]}><boxGeometry args={[0.18, 0.035, 0.03]} /><meshBasicMaterial color="#63f2e2" /></mesh>
      <mesh position={[0, -0.38, 0]}><boxGeometry args={[0.54, 0.28, 0.42]} /><meshStandardMaterial color={daylight ? "#f2f5f4" : "#9fbebc"} /></mesh>
      <mesh position={[0, -0.56, 0]}>
        <cylinderGeometry args={[0.1, 0.2, 0.24, 8]} />
        <meshStandardMaterial color="#59d9c7" emissive="#59d9c7" emissiveIntensity={0.25} />
      </mesh>
      {[-0.42, 0.42].map((x) => <group key={x} position={[x, -0.3, 0]}><mesh><boxGeometry args={[0.18, 0.42, 0.18]} /><meshStandardMaterial color={daylight ? "#ffffff" : "#a9c8c5"} /></mesh><mesh position={[x < 0 ? -0.12 : 0.12, -0.18, 0]}><boxGeometry args={[0.18, 0.16, 0.18]} /><meshStandardMaterial color="#58d9c7" /></mesh></group>)}
      <mesh position={[0, 0.31, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.24, 6]} />
        <meshStandardMaterial color="#315d66" />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshBasicMaterial color="#ff8b70" />
      </mesh>
      <Html center position={[0, -0.4, -0.24]} distanceFactor={8} zIndexRange={[6, 2]}><span className="tally-body-mark">TALLY</span></Html>
    </group>
  );
}

function CashFlowOrb({
  from,
  to,
  index,
}: {
  from: [number, number, number];
  to: [number, number, number];
  index: number;
}) {
  const orb = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!orb.current) return;
    const progress = (clock.elapsedTime * 0.12 + index * 0.27) % 1;
    orb.current.position.set(
      MathUtils.lerp(from[0], to[0], progress),
      0.32 + Math.sin(progress * Math.PI) * 0.18,
      MathUtils.lerp(from[2], to[2], progress),
    );
    orb.current.rotation.y = clock.elapsedTime * 2.5;
  });
  return (
    <group ref={orb} position={from}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.06, 16]} />
        <meshStandardMaterial color="#39cdb6" emissive="#39cdb6" emissiveIntensity={0.55} />
      </mesh>
      <pointLight color="#5ee6d5" intensity={1.8} distance={1.2} />
    </group>
  );
}

function IntelShard({
  position,
  collected,
  index,
}: {
  position: [number, number, number];
  collected: boolean;
  index: number;
}) {
  const shard = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!shard.current) return;
    shard.current.rotation.y = clock.elapsedTime * 1.6;
    shard.current.position.y = position[1] + Math.sin(clock.elapsedTime * 2.3 + position[0]) * 0.12;
  });
  if (collected) return null;
  return (
    <group ref={shard} position={position}>
      <mesh castShadow><boxGeometry args={[0.42, 0.52, 0.12]} /><meshStandardMaterial color="#f8d35e" emissive="#f0bf3c" emissiveIntensity={0.42} /></mesh>
      <mesh position={[0, 0.08, -0.07]}><boxGeometry args={[0.27, 0.04, 0.02]} /><meshBasicMaterial color="#7a5700" /></mesh>
      <mesh position={[0, -0.03, -0.07]}><boxGeometry args={[0.27, 0.04, 0.02]} /><meshBasicMaterial color="#7a5700" /></mesh>
      <mesh position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.36, 20]} />
        <meshBasicMaterial color="#f0bf3c" transparent opacity={0.55} />
      </mesh>
      <Html center position={[0, 0.55, 0]} distanceFactor={10} zIndexRange={[6, 2]}><span className="evidence-file-mark">{["CUSTOMER PO", "RESERVE RULE", "CREDIT TERM", "PAYROLL ROSTER"][index]}</span></Html>
    </group>
  );
}

function InvoiceCrate({ position, critical = false, scale = 1 }: { position: [number, number, number]; critical?: boolean; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh castShadow><boxGeometry args={[0.82, 0.7, 0.72]} /><meshStandardMaterial color={critical ? "#ee745f" : "#dcae58"} roughness={0.82} /></mesh>
      <mesh position={[0, 0, -0.37]}><boxGeometry args={[0.62, 0.1, 0.025]} /><meshStandardMaterial color={critical ? "#7e2c27" : "#7c5727"} /></mesh>
      <mesh position={[0, 0, 0.37]}><boxGeometry args={[0.62, 0.1, 0.025]} /><meshStandardMaterial color={critical ? "#7e2c27" : "#7c5727"} /></mesh>
      <Html center position={[0, 0, -0.39]} distanceFactor={8} zIndexRange={[6, 2]}><span className="invoice-crate-mark">INVOICE</span></Html>
    </group>
  );
}

function RevenueHarbor({
  item,
  selected,
  onInspect,
  daylight,
  raidActive,
  showLabel,
}: {
  item: ReceivableNode;
  selected: boolean;
  onInspect: () => void;
  daylight: boolean;
  raidActive: boolean;
  showLabel: boolean;
}) {
  const craneHook = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (craneHook.current) craneHook.current.position.y = 2.25 + Math.sin(clock.elapsedTime * 1.15) * 0.18;
  });
  const x = landmarks.northstar.x;
  const z = landmarks.northstar.z;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[-0.35, 0.18, 0]} receiveShadow><boxGeometry args={[4.6, 0.38, 3.7]} /><meshStandardMaterial color={daylight ? "#d9d4c6" : "#3a4544"} roughness={0.82} /></mesh>
      {[-2.35, -1.5, -0.65, 0.2, 1.05].map((dockX) => <mesh key={dockX} position={[dockX, -0.42, -1.45]}><boxGeometry args={[0.18, 1.2, 0.18]} /><meshStandardMaterial color="#59483b" /></mesh>)}
      <mesh position={[-1.7, 1.7, 0.65]} castShadow><boxGeometry args={[0.28, 3.4, 0.32]} /><meshStandardMaterial color="#3b4c55" metalness={0.3} /></mesh>
      <mesh position={[0.25, 3.25, 0.65]} castShadow><boxGeometry args={[4.2, 0.32, 0.34]} /><meshStandardMaterial color="#3b4c55" metalness={0.3} /></mesh>
      <mesh position={[1.7, 2.65, 0.65]}><boxGeometry args={[0.18, 1.1, 0.18]} /><meshStandardMaterial color="#d95345" /></mesh>
      <group ref={craneHook} position={[1.7, 2.25, 0.65]}>
        <mesh><boxGeometry args={[0.38, 0.22, 0.3]} /><meshStandardMaterial color="#e8b53c" /></mesh>
        <mesh position={[0, -0.42, 0]}><boxGeometry args={[0.08, 0.7, 0.08]} /><meshStandardMaterial color="#3e4b4f" metalness={0.4} /></mesh>
      </group>
      <InvoiceCrate position={[-1.15, 0.74, -0.75]} critical={raidActive} />
      <InvoiceCrate position={[-0.15, 0.74, -0.75]} />
      <InvoiceCrate position={[0.85, 0.74, -0.75]} />
      <InvoiceCrate position={[-0.6, 1.45, -0.75]} critical={raidActive} scale={0.92} />
      <group position={[1.55, 1.15, -0.85]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh><cylinderGeometry args={[0.57, 0.57, 0.16, 32]} /><meshStandardMaterial color={daylight ? "#fffdf7" : "#dce8e5"} /></mesh>
        <mesh position={[0, 0, -0.1]}><torusGeometry args={[0.48, 0.055, 8, 32]} /><meshStandardMaterial color={raidActive ? "#e24f42" : "#315a69"} /></mesh>
        <mesh position={[0.12, -0.05, -0.19]} rotation={[0, 0, raidActive ? -0.45 : 0.45]}><boxGeometry args={[0.055, 0.42, 0.04]} /><meshBasicMaterial color={raidActive ? "#d64237" : "#244954"} /></mesh>
      </group>
      <mesh position={[-1.35, 0.56, 1.35]} castShadow><boxGeometry args={[1.5, 1.12, 0.72]} /><meshStandardMaterial color={daylight ? "#f5f6f2" : "#29434b"} /></mesh>
      <mesh position={[-1.35, 1.24, 1.35]} castShadow><boxGeometry args={[1.7, 0.22, 0.9]} /><meshStandardMaterial color="#24889b" /></mesh>
      <Html center position={[-1.35, 0.73, 0.96]} distanceFactor={9} zIndexRange={[6, 2]}><span className="harbor-office-mark">ACCOUNTS RECEIVABLE</span></Html>
      <mesh position={[0.5, 0.43, 1.35]} castShadow><boxGeometry args={[1.7, 0.78, 0.72]} /><meshStandardMaterial color={raidActive ? "#f0b2a9" : "#d8eeea"} /></mesh>
      <Html center position={[0.5, 0.45, 0.96]} distanceFactor={9} zIndexRange={[6, 2]}><span className="harbor-office-mark">{Math.round(item.paymentProbability * 100)}% PAY PROBABILITY</span></Html>
      {showLabel && (
        <Html center position={[0, 4.12, 0]} distanceFactor={11} zIndexRange={[16, 8]}>
          <button className={`world-place-label is-harbor ${daylight ? "is-day-label" : ""} ${selected ? "is-selected" : ""}`} type="button" onClick={onInspect}>
            <span>REVENUE HARBOR · PROMISES ENTER HERE</span>
            <strong>Northstar invoice · ${Math.round(item.amount / 1000)}K</strong>
            <small>crates = amount · clock = Day {item.dueDay} · red cargo = timing risk</small>
          </button>
        </Html>
      )}
    </group>
  );
}

function ReceivableTower({
  item,
  index,
  selected,
  onInspect,
  daylight,
  showLabel,
}: {
  item: ReceivableNode;
  index: number;
  selected: boolean;
  onInspect: () => void;
  daylight: boolean;
  showLabel: boolean;
}) {
  const [x, z] = receivablePositions[index] ?? [0, 0];
  const height = 1.25 + Math.min(item.amount / 430000, 2.05);
  const tone = item.status === "critical" ? "#ff7868" : item.status === "watch" ? "#e3c35f" : "#56dfc9";

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]} castShadow onClick={onInspect}>
        <boxGeometry args={[1.15, height, 1.15]} />
        <meshStandardMaterial
          color={selected ? "#ffffff" : tone}
          emissive={tone}
          emissiveIntensity={selected ? 0.42 : 0.08}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[0, 0.12, -0.86]} castShadow>
        <boxGeometry args={[1.55, 0.22, 0.62]} />
        <meshStandardMaterial color={daylight ? "#e8efec" : "#17333a"} roughness={0.82} />
      </mesh>
      {[0.42, 0.95, 1.48].filter((level) => level < height).map((level) => (
        <mesh key={level} position={[0, level, -0.47]}>
          <boxGeometry args={[0.52, 0.15, 0.04]} />
          <meshBasicMaterial color="#08232a" />
        </mesh>
      ))}
      <mesh position={[0, height + 0.18, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.26, 0.26, 0.26]} />
        <meshBasicMaterial color={tone} />
      </mesh>
      <group position={[0, height * 0.62, -0.51]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.25, 0.25, 0.06, 24]} />
          <meshStandardMaterial color={daylight ? "#ffffff" : "#d7e6e2"} />
        </mesh>
        <mesh position={[0.08, -0.04, -0.05]} rotation={[0, 0, -0.8]}>
          <boxGeometry args={[0.04, 0.18, 0.03]} />
          <meshBasicMaterial color={item.status === "critical" ? "#d7483e" : "#315d66"} />
        </mesh>
      </group>
      {showLabel && selected && (
        <Html center position={[0, height + 0.72, 0]} distanceFactor={10} zIndexRange={[16, 8]}>
          <button className={`world-place-label ${daylight ? "is-day-label" : ""}`} type="button" onClick={onInspect}>
            <span>{item.status.toUpperCase()} RECEIVABLE</span>
            <strong>{item.customer} AR Office</strong>
            <small>${Math.round(item.amount / 1000)}K expected · arrives Day {item.dueDay}</small>
          </button>
        </Html>
      )}
    </group>
  );
}

function TreasuryReservoir({ ratio, daylight, showLabel }: { ratio: number; daylight: boolean; showLabel: boolean }) {
  const level = Math.max(0.1, Math.min(1, ratio));
  return (
    <group position={[-2.15, 0, 5.75]}>
      <mesh position={[0, 0.18, 0]} receiveShadow><boxGeometry args={[3.8, 0.36, 3.25]} /><meshStandardMaterial color={daylight ? "#edf1ee" : "#29464e"} roughness={0.82} /></mesh>
      {[[-1.72, 0], [1.72, 0], [0, -1.42], [0, 1.42]].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.68, z]}><boxGeometry args={index < 2 ? [0.34, 1.0, 3.1] : [3.7, 1.0, 0.34]} /><meshStandardMaterial color={daylight ? "#f9fbf9" : "#355760"} /></mesh>
      ))}
      <mesh position={[0, 0.32 + level * 0.58, 0]}>
        <boxGeometry args={[3.25, 0.22, 2.65]} />
        <meshStandardMaterial color="#5ee6d5" emissive="#5ee6d5" emissiveIntensity={0.35} />
      </mesh>
      {[[-1.25, -1.12], [1.25, -1.12], [-1.25, 1.12], [1.25, 1.12]].map(([x, z], index) => <mesh key={index} position={[x, 0.9, z]}><boxGeometry args={[0.18, 1.2, 0.18]} /><meshStandardMaterial color="#71949a" /></mesh>)}
      <mesh position={[1.95, 0.78, -0.55]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.22, 0.22, 1.55, 12]} /><meshStandardMaterial color="#6e8f95" metalness={0.32} /></mesh>
      <mesh position={[-1.9, 1.42, 0]}><boxGeometry args={[0.12, 2.25, 0.12]} /><meshStandardMaterial color="#47656c" /></mesh>
      <mesh position={[-1.83, 0.32 + level * 1.1, -0.01]}><boxGeometry args={[0.18, 0.14, 0.18]} /><meshStandardMaterial color={level > 0.35 ? "#4cdbc4" : "#ef6558"} emissive={level > 0.35 ? "#4cdbc4" : "#ef6558"} emissiveIntensity={0.55} /></mesh>
      <Html center position={[0, 0.82, -1.64]} distanceFactor={10} zIndexRange={[6, 2]}><span className="district-plaque is-aqua">USABLE LIQUIDITY</span></Html>
      {showLabel && (
        <Html center position={[0, 2.05, 0]} distanceFactor={11} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static ${daylight ? "is-day-label" : ""}`}>
            <span>LIQUIDITY RESERVOIR · MONEY USABLE NOW</span>
            <strong>{Math.round(level * 100)}% reachable liquidity</strong>
            <small>water = settled cash + eligible credit · gauge excludes restricted funds</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function ProcessorReservePlant({ raidActive, daylight, showLabel }: { raidActive: boolean; daylight: boolean; showLabel: boolean }) {
  const restrictedLevel = raidActive ? 0.9 : 0.36;
  return (
    <group position={[landmarks.processor.x, 0, landmarks.processor.z]}>
      <mesh position={[0, 0.2, 0]} castShadow><boxGeometry args={[3.2, 0.4, 2.6]} /><meshStandardMaterial color={daylight ? "#eef2ef" : "#263f47"} /></mesh>
      {[-0.78, 0.78].map((x, index) => <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, 0.95, 0]}><cylinderGeometry args={[0.62, 0.62, 1.65, 18]} /><meshStandardMaterial color={index === 0 ? "#bdece6" : raidActive ? "#f0aaa2" : "#d9ccef"} transparent opacity={0.92} /></mesh>
        <mesh position={[0, index === 0 ? 0.75 : 0.28 + restrictedLevel * 0.72, 0]}><cylinderGeometry args={[0.53, 0.53, 0.18, 18]} /><meshStandardMaterial color={index === 0 ? "#53d8c6" : "#9a69d1"} emissive={index === 0 ? "#53d8c6" : "#b04488"} emissiveIntensity={0.25} /></mesh>
        <Html center position={[0, 1.02, -0.64]} distanceFactor={9} zIndexRange={[6, 2]}><span className={`reserve-tank-mark ${index === 1 ? "is-locked" : ""}`}>{index === 0 ? "FREE" : "RESTRICTED"}</span></Html>
      </group>)}
      <mesh position={[0, 1.95, 0]}><boxGeometry args={[2.55, 0.22, 0.24]} /><meshStandardMaterial color="#60757d" metalness={0.3} /></mesh>
      <mesh position={[0, 1.3, -0.02]}><boxGeometry args={[0.2, 1.25, 0.2]} /><meshStandardMaterial color={raidActive ? "#e14d44" : "#3f807a"} /></mesh>
      <mesh position={[0, 1.7, -0.22]} rotation={[0, 0, raidActive ? Math.PI / 2 : 0]}><boxGeometry args={[0.12, 0.82, 0.12]} /><meshStandardMaterial color={raidActive ? "#f1b13d" : "#5edcca"} /></mesh>
      <Html center position={[0, 0.36, -1.33]} distanceFactor={10} zIndexRange={[6, 2]}><span className="district-plaque is-purple">PROCESSOR RESERVE LOCK</span></Html>
      {showLabel && (
        <Html center position={[0, 2.8, 0]} distanceFactor={10} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-reserve ${daylight ? "is-day-label" : ""} ${raidActive ? "is-danger" : ""}`}>
            <span>{raidActive ? "$180K DIVERTED · NOT AVAILABLE" : "SETTLEMENT GATE · NORMAL RESERVE"}</span>
            <strong>Payment Processor Reserve Lock</strong>
            <small>purple tank = real cash legally held back from payroll use</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function CovenantBank({ frozen, headroom, daylight, showLabel }: { frozen: boolean; headroom: number; daylight: boolean; showLabel: boolean }) {
  const normalized = Math.max(0.03, Math.min(1, headroom));
  return (
    <group position={[landmarks.covenant.x, 0, landmarks.covenant.z]}>
      <mesh position={[0, 0.36, 0.15]} castShadow><boxGeometry args={[3.5, 0.72, 2.8]} /><meshStandardMaterial color={daylight ? "#f7f5ed" : "#30444a"} /></mesh>
      <mesh position={[0, 1.85, 0.15]} castShadow><boxGeometry args={[3.2, 2.35, 2.4]} /><meshStandardMaterial color={daylight ? "#f8faf7" : "#344d55"} /></mesh>
      {[-1.05, -0.52, 0, 0.52, 1.05].map((x) => <mesh key={x} position={[x, 1.55, -1.15]} castShadow><cylinderGeometry args={[0.14, 0.18, 2.25, 8]} /><meshStandardMaterial color={daylight ? "#e6e3d8" : "#5d7073"} /></mesh>)}
      <mesh position={[0, 3.25, 0.15]} rotation={[0, Math.PI / 4, 0]} castShadow><coneGeometry args={[2.15, 0.7, 4]} /><meshStandardMaterial color={daylight ? "#dfe7e3" : "#253b43"} /></mesh>
      <mesh position={[0, 0.62, -1.55]} rotation={[0, 0, frozen ? 0 : -0.75]}><boxGeometry args={[2.9, 0.18, 0.22]} /><meshStandardMaterial color={frozen ? "#e25449" : "#48c9b6"} emissive={frozen ? "#e25449" : "#48c9b6"} emissiveIntensity={0.28} /></mesh>
      <mesh position={[-1.55, 1.32, -1.38]}><boxGeometry args={[0.18, 2.2, 0.18]} /><meshStandardMaterial color="#5d7378" /></mesh>
      <mesh position={[-1.55, 0.34 + normalized * 1.55, -1.5]}><boxGeometry args={[0.28, 0.17, 0.1]} /><meshStandardMaterial color={frozen ? "#e25449" : "#efc954"} emissive={frozen ? "#e25449" : "#efc954"} emissiveIntensity={0.48} /></mesh>
      <Html center position={[0, 1.05, -1.32]} distanceFactor={10} zIndexRange={[6, 2]}><span className={`district-plaque is-blue ${frozen ? "is-danger" : ""}`}>COVENANT · CREDIT GATE</span></Html>
      {showLabel && (
        <Html center position={[0, 4.25, 0]} distanceFactor={11} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-covenant ${daylight ? "is-day-label" : ""} ${frozen ? "is-danger" : ""}`}>
            <span>{frozen ? "CREDIT BRIDGE CLOSED" : "REVOLVER ELIGIBLE"}</span>
            <strong>Covenant Bank · {Math.round(normalized * 100)}% headroom</strong>
            <small>barrier = whether the company may still draw committed credit</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function PaymentPriorityBoulevard({ raidActive, daylight }: { raidActive: boolean; daylight: boolean }) {
  const stops = [
    { z: 1.7, rank: "1", title: "PAYROLL", detail: "hard priority" },
    { z: 3.05, rank: "2", title: "TAX", detail: "statutory" },
    { z: 4.4, rank: "3", title: "SUPPLIERS", detail: "operating" },
  ];
  return (
    <group position={[6.75, 0, 0]}>
      {stops.map((stop) => <group key={stop.title} position={[0, 0, stop.z]}>
        <mesh position={[0, 0.7, 0]}><boxGeometry args={[0.13, 1.4, 0.13]} /><meshStandardMaterial color="#60757a" /></mesh>
        <mesh position={[0, 1.42, 0]}><boxGeometry args={[1.25, 0.72, 0.14]} /><meshStandardMaterial color={stop.rank === "1" && raidActive ? "#ee5a4e" : daylight ? "#ffffff" : "#263f47"} /></mesh>
        <Html center position={[0, 1.45, -0.1]} distanceFactor={9} zIndexRange={[6, 2]}><span className={`priority-sign ${stop.rank === "1" && raidActive ? "is-danger" : ""}`}><b>{stop.rank}</b>{stop.title}<small>{stop.detail}</small></span></Html>
      </group>)}
    </group>
  );
}

function RunwayClocktower({ day, daylight, showLabel }: { day: number; daylight: boolean; showLabel: boolean }) {
  const progress = Math.max(0, Math.min(1, day / 91));
  return (
    <group position={[2.25, 0, 5.55]}>
      <mesh position={[0, 1.35, 0]} castShadow><boxGeometry args={[1.65, 2.7, 1.55]} /><meshStandardMaterial color={daylight ? "#f4f5ef" : "#314a52"} /></mesh>
      <mesh position={[0, 2.92, 0]} castShadow><boxGeometry args={[1.95, 0.45, 1.85]} /><meshStandardMaterial color={daylight ? "#dbe7e3" : "#253b43"} /></mesh>
      <group position={[0, 2.05, -0.8]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh><cylinderGeometry args={[0.58, 0.58, 0.12, 28]} /><meshStandardMaterial color="#fffdf5" /></mesh>
        <mesh position={[0.08, -0.04, -0.09]} rotation={[0, 0, -progress * Math.PI * 1.65]}><boxGeometry args={[0.05, 0.43, 0.035]} /><meshBasicMaterial color="#244954" /></mesh>
      </group>
      <mesh position={[0, 0.45, -0.82]}><boxGeometry args={[1.16, 0.76, 0.06]} /><meshStandardMaterial color="#183b45" /></mesh>
      <Html center position={[0, 0.45, -0.87]} distanceFactor={9} zIndexRange={[6, 2]}><span className="runway-day-mark">DAY <b>{day}</b> / 91</span></Html>
      {Array.from({ length: 13 }, (_, index) => <mesh key={index} position={[-0.66 + index * 0.11, 1.05, -0.83]}><boxGeometry args={[0.075, 0.16, 0.04]} /><meshStandardMaterial color={index / 13 < progress ? "#50d6c3" : "#9bb0ad"} emissive={index / 13 < progress ? "#50d6c3" : "#000000"} emissiveIntensity={0.25} /></mesh>)}
      {showLabel && (
        <Html center position={[0, 3.72, 0]} distanceFactor={11} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-clock ${daylight ? "is-day-label" : ""}`}>
            <span>TIME IS A FINANCIAL FACTOR</span>
            <strong>91-Day Runway Clock</strong>
            <small>every receipt and obligation is ordered by settlement timestamp</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function EntityBoundaryCheckpoint({ daylight }: { daylight: boolean }) {
  return (
    <group position={[-5.95, 0.42, 1.48]}>
      {[-0.62, 0.62].map((x, index) => <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, 0.65, 0]}><boxGeometry args={[0.92, 1.3, 0.28]} /><meshStandardMaterial color={daylight ? "#eff3f0" : "#324c54"} /></mesh>
        <mesh position={[0, 0.54, -0.18]}><boxGeometry args={[0.55, 0.66, 0.06]} /><meshStandardMaterial color={index === 0 ? "#5aa0d8" : "#8a70c4"} /></mesh>
        <Html center position={[0, 0.55, -0.24]} distanceFactor={9} zIndexRange={[6, 2]}><span className="entity-lane-mark">{index === 0 ? "ENTITY A · USD" : "ENTITY B · EUR"}</span></Html>
      </group>)}
      <mesh position={[0, 1.48, 0]}><boxGeometry args={[2.25, 0.3, 0.34]} /><meshStandardMaterial color="#4f646a" /></mesh>
      <Html center position={[0, 1.52, -0.22]} distanceFactor={9} zIndexRange={[6, 2]}><span className="boundary-mark">NO CROSS-ENTITY NETTING</span></Html>
    </group>
  );
}

function FailureChain({ active, contained }: { active: boolean; contained: boolean }) {
  const path: [number, number, number][] = [
    [landmarks.northstar.x, 0.24, landmarks.northstar.z],
    [-5.5, 0.24, -5.35],
    [landmarks.processor.x, 0.24, landmarks.processor.z],
    [landmarks.covenant.x, 0.24, landmarks.covenant.z],
    [6.0, 0.24, 2.0],
    [landmarks.payroll.x, 0.24, landmarks.payroll.z],
  ];
  const tone = contained ? "#278bd8" : active ? "#ef554a" : "#80a7a4";
  return (
    <group>
      <Line points={path} color={tone} lineWidth={active ? 4.6 : 1.35} transparent opacity={active ? 0.95 : 0.45} dashed={!active} dashSize={0.45} gapSize={0.28} />
      {[0, 1, 2].map((index) => <RiskPulse key={index} path={path} index={index} active={active} contained={contained} />)}
    </group>
  );
}

function RiskPulse({ path, index, active, contained }: { path: [number, number, number][]; index: number; active: boolean; contained: boolean }) {
  const pulse = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!pulse.current) return;
    const progress = ((clock.elapsedTime * (active ? 0.12 : 0.055)) + index / 3) % 1;
    const scaled = progress * (path.length - 1);
    const segment = Math.min(path.length - 2, Math.floor(scaled));
    const local = scaled - segment;
    pulse.current.position.set(MathUtils.lerp(path[segment][0], path[segment + 1][0], local), 0.32 + Math.sin(progress * Math.PI * 2) * 0.06, MathUtils.lerp(path[segment][2], path[segment + 1][2], local));
  });
  return <group ref={pulse}><mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.18, 0.18, 0.1, 12]} /><meshStandardMaterial color={contained ? "#329ddc" : active ? "#ef554a" : "#58d9c7"} emissive={contained ? "#329ddc" : active ? "#ef554a" : "#58d9c7"} emissiveIntensity={0.65} /></mesh></group>;
}

function PayrollHabitat({ daylight, atRisk, showLabel }: { daylight: boolean; atRisk: boolean; showLabel: boolean }) {
  return (
    <group position={[landmarks.payroll.x, 0, landmarks.payroll.z]}>
      {[[-1.55, -0.65, 1.05], [0, -0.6, 1.35], [1.55, -0.65, 1.1], [-0.8, 1.05, 0.95], [0.95, 1.08, 1.18]].map(([x, z, height], index) => (
        <group key={index} position={[x, 0, z]}>
          <mesh position={[0, height / 2, 0]} castShadow>
            <boxGeometry args={[1.18, height, 1.25]} />
            <meshStandardMaterial color={atRisk ? (index % 2 ? "#f6c2b8" : "#f1d5ca") : index === 1 ? "#fff1c9" : daylight ? "#f9fbf8" : "#b7c9c1"} roughness={0.76} />
          </mesh>
          <mesh position={[0, height + 0.18, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.92, 0.62, 4]} />
            <meshStandardMaterial color={index === 1 ? "#e86958" : index % 2 ? "#31839a" : "#4e9a8b"} />
          </mesh>
          <mesh position={[0, 0.4, -0.64]}>
            <boxGeometry args={[0.28, 0.48, 0.04]} />
            <meshStandardMaterial color="#315d66" />
          </mesh>
          {[-0.38, 0.38].map((windowX) => <mesh key={windowX} position={[windowX, height * 0.62, -0.65]}><boxGeometry args={[0.25, 0.25, 0.04]} /><meshStandardMaterial color={atRisk ? "#e25b4e" : "#76d8e4"} emissive={atRisk ? "#e25b4e" : "#76d8e4"} emissiveIntensity={0.28} /></mesh>)}
        </group>
      ))}
      {[-1.55, -0.75, 0.05, 0.85, 1.65].map((x, index) => (
        <group key={x} position={[x, 0, 2.05 + (index % 2) * 0.22]}>
          <mesh position={[0, 0.58, 0]}><boxGeometry args={[0.24, 0.24, 0.24]} /><meshStandardMaterial color="#efc5a1" /></mesh>
          <mesh position={[0, 0.3, 0]}><boxGeometry args={[0.3, 0.42, 0.22]} /><meshStandardMaterial color={atRisk ? "#d65448" : index % 2 ? "#5aa69c" : "#557ab8"} /></mesh>
          <mesh position={[-0.09, 0.06, 0]}><boxGeometry args={[0.1, 0.38, 0.12]} /><meshStandardMaterial color="#263944" /></mesh>
          <mesh position={[0.09, 0.06, 0]}><boxGeometry args={[0.1, 0.38, 0.12]} /><meshStandardMaterial color="#263944" /></mesh>
        </group>
      ))}
      <group position={[-2.25, 0, 1.55]}>
        <mesh position={[0, 0.48, 0]}><boxGeometry args={[1.0, 0.72, 0.65]} /><meshStandardMaterial color={atRisk ? "#e45f53" : "#f6f7f2"} /></mesh>
        <mesh position={[0.52, 0.39, 0]}><boxGeometry args={[0.42, 0.52, 0.6]} /><meshStandardMaterial color="#338da0" /></mesh>
      </group>
      <group position={[2.15, 1.48, 1.45]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh><cylinderGeometry args={[0.48, 0.48, 0.14, 28]} /><meshStandardMaterial color="#fffdf7" /></mesh>
        <mesh position={[0.1, -0.05, -0.1]} rotation={[0, 0, -0.68]}><boxGeometry args={[0.05, 0.38, 0.035]} /><meshBasicMaterial color={atRisk ? "#d7473b" : "#244954"} /></mesh>
      </group>
      <Html center position={[0, 0.32, -1.38]} distanceFactor={10} zIndexRange={[6, 2]}><span className={`district-plaque is-gold ${atRisk ? "is-danger" : ""}`}>PAYROLL · DAY 28</span></Html>
      {showLabel && (
        <Html center position={[0, 3.25, 0]} distanceFactor={11} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-payroll ${daylight ? "is-day-label" : ""} ${atRisk ? "is-danger" : ""}`}>
            <span>{atRisk ? "DAY 28 PAYROLL AT RISK" : "PAYROLL FUNDED · PEOPLE PROTECTED"}</span>
            <strong>Payroll Neighborhood · hard-priority settlement</strong>
            <small>homes + workers = real obligations · clock = payment deadline</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function RaidRift({ active, contained, daylight, showLabel }: { active: boolean; contained: boolean; daylight: boolean; showLabel: boolean }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = clock.elapsedTime * (active ? 1.6 : 0.45);
  });
  const tone = contained ? "#5ee6d5" : active ? "#ff7868" : "#bf715e";

  return (
    <group position={[landmarks.rift.x, 0.06, landmarks.rift.z]}>
      {[-1.45, 1.45].map((x) => <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, 1.4, 0]} castShadow><boxGeometry args={[0.7, 2.8, 0.82]} /><meshStandardMaterial color={daylight ? "#4a5159" : "#202830"} roughness={0.82} /></mesh>
        <mesh position={[0, 2.95, 0]} castShadow><boxGeometry args={[0.95, 0.42, 1.0]} /><meshStandardMaterial color={active ? "#7c2c2a" : "#3d5258"} /></mesh>
      </group>)}
      <mesh position={[0, 3.1, 0]} castShadow><boxGeometry args={[3.55, 0.58, 0.78]} /><meshStandardMaterial color={active ? "#682823" : daylight ? "#4e5960" : "#27333b"} /></mesh>
      <mesh position={[0, 1.48, 0.25]}><boxGeometry args={[2.18, 2.55, 0.22]} /><meshStandardMaterial color={active ? "#9d2925" : contained ? "#2e89b9" : "#314a52"} emissive={active ? "#d23c34" : contained ? "#258fca" : "#214049"} emissiveIntensity={active ? 0.9 : 0.35} transparent opacity={0.9} /></mesh>
      <group ref={group}>
        {[0, 1, 2].map((index) => (
          <mesh key={index} rotation={[Math.PI / 2, 0, index * 1.05]}>
            <torusGeometry args={[0.72 + index * 0.18, 0.08, 6, 24]} />
            <meshStandardMaterial color={tone} emissive={tone} emissiveIntensity={active ? 0.9 : 0.26} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[0.16, 2.35, 0.16]} />
        <meshBasicMaterial color={tone} transparent opacity={active ? 0.95 : 0.3} />
      </mesh>
      {active && [[-0.48, 1.65, 0], [0, 1.92, 0.12], [0.48, 1.66, -0.05], [0.2, 1.52, -0.25]].map((position, index) => (
        <mesh key={index} position={position as [number, number, number]} castShadow>
          <boxGeometry args={[0.82, 0.46, 0.62]} />
          <meshStandardMaterial color={daylight ? "#4a5261" : "#252936"} emissive="#9f2f2b" emissiveIntensity={0.18} />
        </mesh>
      ))}
      {active && (
        <Line
          points={[[0, 1.55, 0], [-0.24, 1.05, 0.04], [0.14, 0.62, -0.08], [-0.06, 0.18, 0]]}
          color="#ffd45c"
          lineWidth={4}
        />
      )}
      <Html center position={[0, 0.42, -0.48]} distanceFactor={10} zIndexRange={[6, 2]}><span className={`district-plaque ${active ? "is-danger" : ""}`}>MVB STRESS TEST</span></Html>
      {showLabel && (
        <Html center position={[0, 4.55, 0]} distanceFactor={10} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static ${daylight ? "is-day-label" : ""} ${active ? "is-danger" : ""}`}>
            <span>{active ? "FAILURE CHAIN RELEASED" : contained ? "CHAIN BROKEN · PAYROLL SAFE" : "CONTROLLED STRESS-TEST PORTAL"}</span>
            <strong>Minimum-Viable-Bankruptcy Gate</strong>
            <small>{active ? "follow the red pulses: invoice → reserve → credit → payroll" : "press E to expose the smallest plausible bankruptcy path"}</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function ActionForge({ fortified, daylight, selectedAction, showLabel }: { fortified: boolean; daylight: boolean; selectedAction?: string; showLabel: boolean }) {
  const hammer = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (hammer.current) hammer.current.rotation.z = -0.5 + Math.sin(clock.elapsedTime * 2.2) * 0.32;
  });
  return (
    <group position={[landmarks.forge.x, 0, landmarks.forge.z]}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[3.65, 1.44, 2.8]} />
        <meshStandardMaterial color={fortified ? "#5d7fc3" : daylight ? "#dce7ec" : "#36525d"} roughness={0.52} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.55, -1.43]}><boxGeometry args={[3.25, 1.05, 0.12]} /><meshStandardMaterial color="#2269c7" emissive="#2f82ec" emissiveIntensity={fortified ? 0.45 : 0.15} /></mesh>
      {[-1.1, 0, 1.1].map((x, index) => {
        const ids = ["customer-prepay", "draw-early", "capex-option"];
        const active = selectedAction === ids[index];
        const color = index === 0 ? "#e0b054" : index === 1 ? "#66a1e8" : "#62be91";
        return <group key={x} position={[x, 0.2, 1.55]}><mesh position={[0, 0.45, 0]}><boxGeometry args={[0.82, 0.9, 0.55]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={active ? 0.75 : 0.06} /></mesh>{active && <pointLight position={[0, 1, 0]} color={color} intensity={4} distance={2.4} />}<Html center position={[0, 0.45, -0.3]} distanceFactor={9} zIndexRange={[6, 2]}><span className={`action-bay-mark ${active ? "is-active" : ""}`}>{["PREPAY", "EARLY DRAW", "DEFER CAPEX"][index]}</span></Html></group>;
      })}
      <group ref={hammer} position={[0.92, 2.08, 0]}>
        <mesh position={[0, -0.34, 0]}><boxGeometry args={[0.11, 0.72, 0.11]} /><meshStandardMaterial color="#8b623e" /></mesh>
        <mesh position={[0, 0.02, 0]}><boxGeometry args={[0.62, 0.24, 0.28]} /><meshStandardMaterial color="#647987" metalness={0.45} /></mesh>
      </group>
      <mesh position={[-0.85, 1.58, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.48, 0.28, 8]} />
        <meshStandardMaterial color="#506570" metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.75, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial color="#88a8ff" emissive="#88a8ff" emissiveIntensity={fortified ? 0.72 : 0.28} />
      </mesh>
      <Html center position={[0, 1.5, -1.52]} distanceFactor={10} zIndexRange={[6, 2]}><span className="district-plaque is-blue">TREASURY ACTION LAB</span></Html>
      {showLabel && (
        <Html center position={[0, 3.35, 0]} distanceFactor={10} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-forge ${daylight ? "is-day-label" : ""}`}>
            <span>{fortified ? "DEFENSE ROUTE BUILT" : "CHOOSE HOW TO RESTORE FLOW"}</span>
            <strong>Treasury Action Lab</strong>
            <small>three bays = collection timing · credit timing · cash preservation</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function OracleSpire({ loading, headline, daylight, showLabel }: { loading?: boolean; headline?: string | null; daylight: boolean; showLabel: boolean }) {
  const crystal = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (crystal.current) {
      crystal.current.rotation.y = clock.elapsedTime * 0.55;
      crystal.current.position.y = 2.05 + Math.sin(clock.elapsedTime * 1.8) * 0.12;
    }
  });

  return (
    <group position={[landmarks.oracle.x, 0, landmarks.oracle.z]}>
      {[0, 1, 2].map((index) => (
        <mesh key={index} position={[(index - 1) * 0.55, 0.45 + index * 0.22, 0]} castShadow>
          <boxGeometry args={[0.48, 0.9 + index * 0.44, 0.48]} />
          <meshStandardMaterial color={daylight ? "#d9d6f1" : "#263e6c"} roughness={0.48} />
        </mesh>
      ))}
      <group ref={crystal} position={[0, 2.05, 0]}>
        <mesh rotation={[0.2, 0, Math.PI / 4]}>
          <octahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial color="#b499ff" emissive="#8968ff" emissiveIntensity={0.72} />
        </mesh>
      </group>
      {showLabel && (
        <Html center position={[0, 3.05, 0]} distanceFactor={10} zIndexRange={[16, 8]}>
          <div className={`world-place-label is-static is-oracle ${daylight ? "is-day-label" : ""}`}>
            <span>{loading ? "ORACLE REASONING…" : "ASK WHY · OPTIONAL"}</span>
            <strong>GPT-5.6 Analysis Observatory</strong>
            <small>{headline ?? "explains the causal chain; cannot move or invent money"}</small>
          </div>
        </Html>
      )}
    </group>
  );
}

function ObjectiveBeacon({ target, complete }: { target: LandmarkId; complete: boolean }) {
  const beam = useRef<Group>(null);
  const landmark = landmarks[target];
  useFrame(({ clock }) => {
    if (beam.current) {
      beam.current.rotation.y = clock.elapsedTime * 0.9;
      const scale = 1 + Math.sin(clock.elapsedTime * 2.4) * 0.12;
      beam.current.scale.setScalar(scale);
    }
  });
  if (complete) return null;

  return (
    <group ref={beam} position={[landmark.x, 0.06, landmark.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.12, 1.32, 32]} />
        <meshBasicMaterial color="#66f3dc" transparent opacity={0.82} />
      </mesh>
      <mesh position={[0, 2.85, 0]}>
        <boxGeometry args={[0.09, 5.6, 0.09]} />
        <meshBasicMaterial color="#66f3dc" transparent opacity={0.42} />
      </mesh>
      <mesh position={[0, 3.35, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.24, 0]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function WorldScene(props: TreasuryWorldProps) {
  const player = useRef(new Vector3(-10.2, 0, -3.25));
  const playerGroup = useRef<Group>(null);
  const heldKeys = useRef(new Set<string>());
  const activeLandmark = useRef<LandmarkId | null>(null);
  const nearbyLandmark = useRef<LandmarkId | null>(null);
  const interactRef = useRef<() => void>(() => undefined);
  const [nearby, setNearby] = useState<LandmarkId | null>(null);
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  const [forgeOpen, setForgeOpen] = useState(false);
  const [daylight, setDaylight] = useState(true);
  const [onboardingOpen, setOnboardingOpen] = useState(true);
  const [financialMapOpen, setFinancialMapOpen] = useState(false);
  const [overviewMode, setOverviewMode] = useState(false);
  const [intelCount, setIntelCount] = useState(0);
  const [collectedIntel, setCollectedIntel] = useState<string[]>([]);
  const collectedIntelRef = useRef(new Set<string>());
  const [toast, setToast] = useState("");
  const toastDeadline = useRef<number | null>(null);
  const cameraTarget = useRef(new Vector3());
  const complete = props.missionStep >= missionCopy.length;
  const objective = missionCopy[Math.min(props.missionStep, missionCopy.length - 1)] ?? missionCopy[3];
  const failurePathOpen = props.raidActive && props.branch === "baseline" && !complete;
  const blockingPanelOpen = onboardingOpen || financialMapOpen || forgeOpen;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastDeadline.current !== null) window.clearTimeout(toastDeadline.current);
    toastDeadline.current = window.setTimeout(() => setToast(""), 4200);
  }, []);

  useEffect(() => () => {
    if (toastDeadline.current !== null) window.clearTimeout(toastDeadline.current);
  }, []);

  const updateNearby = useCallback(() => {
    let closest: LandmarkId | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;
    (Object.keys(landmarks) as LandmarkId[]).forEach((id) => {
      const landmark = landmarks[id];
      const distance = Math.hypot(player.current.x - landmark.x, player.current.z - landmark.z);
      if (distance < INTERACTION_RADIUS && distance < closestDistance) {
        closest = id;
        closestDistance = distance;
      }
    });
    activeLandmark.current = closest;
    if (nearbyLandmark.current !== closest) {
      nearbyLandmark.current = closest;
      setNearby(closest);
    }
  }, []);

  const interact = useCallback(() => {
    if (forgeOpen || financialMapOpen) return;
    if (onboardingOpen) {
      setOnboardingOpen(false);
      showToast("Start inside the glowing ring: press E again to scan Northstar's invoice cargo.");
      return;
    }
    const id = activeLandmark.current;
    if (!id) {
      showToast(`Move closer to ${landmarks[objective.target].label}.`);
      return;
    }
    if (id === "northstar") {
      props.onSelect(props.receivables[0].id);
      showToast("Northstar scanned: $880K slips beyond the Day 28 covenant window.");
      return;
    }
    if (id === "rift") {
      if (props.missionStep === 0) {
        showToast("The Rift is locked. Scan Northstar first.");
        return;
      }
      if (props.missionStep === 2) {
        showToast("The breach is still lethal. Forge a defense first.");
        return;
      }
      props.onLaunchRaid();
      showToast(props.raidActive ? "Breach sealed. Payroll runway secured." : "Raid released: the Day 28 failure chain is now visible.");
      return;
    }
    if (id === "forge") {
      if (props.missionStep < 2) {
        showToast("Action Forge locked. Release the raid to reveal the real weak point.");
        return;
      }
      heldKeys.current.clear();
      setOverviewMode(false);
      setToast("");
      setForgeOpen(true);
      return;
    }
    if (id === "processor") {
      showToast(props.raidActive ? "Reserve lock: $180K has been diverted from usable cash into the restricted tank." : "Processor reserve: held cash is real, but it is not legally available for payroll.");
      return;
    }
    if (id === "covenant") {
      showToast(props.raidActive && props.branch === "baseline" ? "Covenant failed: the credit barrier is closed before payroll." : `Credit bridge open: ${Math.round(props.covenantHeadroomRatio * 100)}% covenant headroom remains.`);
      return;
    }
    if (id === "payroll") {
      showToast(props.raidActive && props.branch === "baseline" ? "Day 28 payroll is unfunded. Trace the red pulses backward to find why." : "Payroll neighborhood funded: people, benefits and withholding settle on Day 28.");
      return;
    }
    props.onAskDirector();
    showToast("Oracle invoked. It will explain the failure chain without touching the ledger.");
  }, [financialMapOpen, forgeOpen, objective.target, onboardingOpen, props, showToast]);

  useEffect(() => {
    interactRef.current = interact;
  }, [interact]);

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null) {
      return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(target.tagName);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setForgeOpen(false);
        setFinancialMapOpen(false);
        setOnboardingOpen(false);
        heldKeys.current.clear();
        return;
      }
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(key)) {
        event.preventDefault();
        heldKeys.current.add(key);
      }
      if (key === "e" && !event.repeat) {
        event.preventDefault();
        interactRef.current();
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      heldKeys.current.delete(event.key.toLowerCase());
    }
    function onBlur() {
      heldKeys.current.clear();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const movePlayer = useCallback((direction: MoveDirection, distance = 0.82) => {
    const delta: Record<MoveDirection, [number, number]> = {
      north: [0, -distance],
      south: [0, distance],
      west: [-distance, 0],
      east: [distance, 0],
    };
    const nextX = MathUtils.clamp(player.current.x + delta[direction][0], -WORLD_LIMIT_X, WORLD_LIMIT_X);
    const nextZ = MathUtils.clamp(player.current.z + delta[direction][1], -WORLD_LIMIT_Z, WORLD_LIMIT_Z);
    if (canStandAt(nextX, nextZ)) {
      player.current.x = nextX;
      player.current.z = nextZ;
    }
    if (playerGroup.current) {
      playerGroup.current.position.copy(player.current);
      playerGroup.current.rotation.y =
        direction === "north" ? Math.PI : direction === "south" ? 0 : direction === "west" ? -Math.PI / 2 : Math.PI / 2;
    }
    updateNearby();
  }, [updateNearby]);

  useFrame((state, delta) => {
    const keys = heldKeys.current;
    let x = 0;
    let z = 0;
    if (!blockingPanelOpen) {
      if (keys.has("a") || keys.has("arrowleft")) x -= 1;
      if (keys.has("d") || keys.has("arrowright")) x += 1;
      if (keys.has("w") || keys.has("arrowup")) z -= 1;
      if (keys.has("s") || keys.has("arrowdown")) z += 1;
    }
    const isMoving = x !== 0 || z !== 0;
    if (isMoving) {
      const magnitude = Math.hypot(x, z) || 1;
      const speed = keys.has("shift") ? 5.6 : 3.65;
      const nextX = MathUtils.clamp(player.current.x + (x / magnitude) * speed * delta, -WORLD_LIMIT_X, WORLD_LIMIT_X);
      const nextZ = MathUtils.clamp(player.current.z + (z / magnitude) * speed * delta, -WORLD_LIMIT_Z, WORLD_LIMIT_Z);
      if (canStandAt(nextX, player.current.z)) player.current.x = nextX;
      if (canStandAt(player.current.x, nextZ)) player.current.z = nextZ;
      if (playerGroup.current) playerGroup.current.rotation.y = Math.atan2(x, z);
    }
    if (playerGroup.current) playerGroup.current.position.copy(player.current);
    if (movingRef.current !== isMoving) {
      movingRef.current = isMoving;
      setMoving(isMoving);
    }
    updateNearby();

    if (!blockingPanelOpen) {
      intelPositions.forEach((position, index) => {
        const id = `intel-${index}`;
        if (
          !collectedIntelRef.current.has(id) &&
          Math.hypot(player.current.x - position[0], player.current.z - position[2]) < 0.72
        ) {
          collectedIntelRef.current.add(id);
          setCollectedIntel(Array.from(collectedIntelRef.current));
          setIntelCount(collectedIntelRef.current.size);
          showToast(`${["Customer purchase order", "Processor reserve rule", "Credit agreement term", "Payroll roster"][index]} collected · evidence ${collectedIntelRef.current.size}/4`);
        }
      });
    }

    cameraTarget.current.set(
      overviewMode ? 0 : player.current.x + 9.2,
      overviewMode ? 19.5 : 8.8,
      overviewMode ? 14.5 : player.current.z + 10.4,
    );
    state.camera.position.lerp(cameraTarget.current, 1 - Math.exp(-delta * 4.2));
    state.camera.lookAt(overviewMode ? 0 : player.current.x, overviewMode ? 0 : 0.55, overviewMode ? 0 : player.current.z);
  });

  const objectiveLandmark = landmarks[objective.target];
  const guideToObjective = useCallback(() => {
    const target = landmarks[objective.target];
    player.current.set(target.x, 0, target.z + 1.1);
    if (playerGroup.current) playerGroup.current.position.copy(player.current);
    heldKeys.current.clear();
    setOverviewMode(false);
    updateNearby();
    showToast(`Tally guided you to ${target.label}. Press E when you are ready.`);
  }, [objective.target, showToast, updateNearby]);
  const promptLabel = nearby === "northstar"
    ? "E · SCAN RECEIVABLE"
    : nearby === "rift"
      ? props.raidActive ? "E · CONTAIN RAID" : "E · LAUNCH RAID"
      : nearby === "forge"
        ? "E · OPEN ACTION FORGE"
        : nearby === "processor"
          ? "E · INSPECT RESTRICTED CASH"
          : nearby === "covenant"
            ? "E · CHECK CREDIT GATE"
            : nearby === "payroll"
              ? "E · CHECK PAYROLL"
        : nearby === "oracle"
          ? "E · ASK GPT ORACLE"
          : null;
  const nearbyMeaning = nearby === "northstar"
    ? "Invoice promise · amount, arrival day and payment probability"
    : nearby === "processor"
      ? "Cash availability · unrestricted versus legally held reserve"
      : nearby === "covenant"
        ? "Credit eligibility · headroom controls whether the revolver can be drawn"
        : nearby === "payroll"
          ? "Hard-priority obligation · real people must be paid on Day 28"
          : nearby === "rift"
            ? "Controlled stress test · expose or contain the four-link failure chain"
            : nearby === "forge"
              ? "Countermeasure decision · change timing, credit or cash preservation"
              : nearby === "oracle"
                ? "Causal explanation · GPT advises but never edits the ledger"
                : "";

  return (
    <>
      <color attach="background" args={[daylight ? "#aee5f5" : "#07181e"]} />
      <fog attach="fog" args={[daylight ? "#c9edf5" : "#07181e", 26, 52]} />
      <ambientLight intensity={daylight ? 1.45 : 0.76} color={daylight ? "#ffffff" : "#c4ece7"} />
      <hemisphereLight args={[daylight ? "#f8ffff" : "#d9f8f2", daylight ? "#7ebf8a" : "#092027", daylight ? 1.75 : 1.05]} />
      <directionalLight castShadow position={[-7, 15, 8]} intensity={daylight ? 3.4 : 2.4} color="#fff1ce" shadow-mapSize-width={1536} shadow-mapSize-height={1536} shadow-camera-left={-17} shadow-camera-right={17} shadow-camera-top={13} shadow-camera-bottom={-13} />
      <pointLight position={[0, 2, -4.4]} color={props.raidActive ? "#ff7868" : "#5ee6d5"} intensity={props.raidActive ? 20 : 5} distance={10} />
      {daylight && (
        <mesh position={[-13, 13, -20]}>
          <sphereGeometry args={[1.7, 20, 20]} />
          <meshBasicMaterial color="#ffe89a" />
        </mesh>
      )}
      <VoxelGround daylight={daylight} raidActive={failurePathOpen} />
      <TreasuryReservoir ratio={props.liquidityRatio} daylight={daylight} showLabel={false} />
      <ProcessorReservePlant raidActive={failurePathOpen} daylight={daylight} showLabel={!blockingPanelOpen && nearby === "processor"} />
      <CovenantBank frozen={failurePathOpen} headroom={props.covenantHeadroomRatio} daylight={daylight} showLabel={!blockingPanelOpen && nearby === "covenant"} />
      <PaymentPriorityBoulevard raidActive={failurePathOpen} daylight={daylight} />
      <RunwayClocktower day={props.day} daylight={daylight} showLabel={false} />
      <EntityBoundaryCheckpoint daylight={daylight} />
      <PayrollHabitat daylight={daylight} atRisk={failurePathOpen} showLabel={!blockingPanelOpen && nearby === "payroll"} />
      <RaidRift active={props.raidActive && !complete} contained={complete} daylight={daylight} showLabel={!blockingPanelOpen && nearby === "rift"} />
      <ActionForge fortified={props.branch === "fortified"} daylight={daylight} selectedAction={props.actions.find((action) => action.status === "simulated")?.id} showLabel={!blockingPanelOpen && nearby === "forge"} />
      <OracleSpire loading={props.directorLoading} headline={props.directorHeadline} daylight={daylight} showLabel={!blockingPanelOpen && nearby === "oracle"} />
      {props.receivables[0] && <RevenueHarbor item={props.receivables[0]} selected={props.receivables[0].id === props.selectedId} daylight={daylight} raidActive={failurePathOpen} showLabel={!blockingPanelOpen && nearby === "northstar"} onInspect={() => {
        props.onSelect(props.receivables[0].id);
        showToast(`Northstar: ${Math.round(props.receivables[0].paymentProbability * 100)}% payment probability · $${Math.round(props.receivables[0].amount / 1000)}K expected Day ${props.receivables[0].dueDay}.`);
      }} />}
      {props.receivables.slice(1).map((item, offset) => {
        const index = offset + 1;
        return (
        <ReceivableTower
          key={item.id}
          item={item}
          index={index}
          selected={item.id === props.selectedId}
          daylight={daylight}
          showLabel={false}
          onInspect={() => {
            props.onSelect(item.id);
            showToast(`${item.customer}: ${Math.round(item.paymentProbability * 100)}% payment probability.`);
          }}
        />
        );
      })}
      {[1, 2, 3, 4].map((index) => (
        <CashFlowOrb
          key={index}
          from={[receivablePositions[index][0], 0.3, receivablePositions[index][1]]}
          to={[-2.15, 0.3, 5.75]}
          index={index}
        />
      ))}
      {intelPositions.map((position, index) => (
        <IntelShard key={index} index={index} position={position} collected={collectedIntel.includes(`intel-${index}`)} />
      ))}
      <FailureChain active={failurePathOpen} contained={props.branch === "fortified" || complete} />
      <ObjectiveBeacon target={objective.target} complete={complete || blockingPanelOpen} />
      <Line
        points={[
          [landmarks.northstar.x, 0.12, landmarks.northstar.z],
          [-4.3, 0.12, -5.6],
          [landmarks.rift.x, 0.12, landmarks.rift.z],
          [7.0, 0.12, -3.4],
          [landmarks.forge.x, 0.12, landmarks.forge.z],
        ]}
        color={props.raidActive ? "#ff6255" : props.branch === "fortified" ? "#527de0" : daylight ? "#779995" : "#365b62"}
        lineWidth={props.raidActive ? 3.6 : 1.1}
        transparent
        opacity={props.raidActive ? 0.9 : 0.42}
      />
      <group ref={playerGroup} position={[-10.2, 0, -3.25]}>
        <VoxelAvatar moving={moving} />
        <TallyBot daylight={daylight} />
      </group>

      {!complete && !blockingPanelOpen && nearby !== objective.target && (
        <Html center position={[objectiveLandmark.x, 4.2, objectiveLandmark.z]} distanceFactor={8} zIndexRange={[14, 6]}>
          <div className="objective-marker">
            <span>OBJECTIVE {props.missionStep + 1}/4</span>
            <strong>{objectiveLandmark.label}</strong>
            <small>FOLLOW THE MINT BEAM</small>
          </div>
        </Html>
      )}

      <Html fullscreen zIndexRange={[100, 100]}>
        <div className={`open-world-hud ${daylight ? "is-day" : "is-night"} ${forgeOpen ? "is-decision-open" : ""}`} aria-live="polite">
          {forgeOpen && (
            <>
              <button className="world-modal-scrim" type="button" onClick={() => setForgeOpen(false)} aria-label="Close Treasury Action Lab" />
              <section className="forge-menu forge-menu--modal" role="dialog" aria-modal="true" aria-labelledby="forge-decision-title">
                <div className="forge-menu-head">
                  <div>
                    <span>OBJECTIVE 3/4 · TREASURY ACTION LAB</span>
                    <strong id="forge-decision-title">Choose one visible defense route</strong>
                    <p>Compare impact, deadline and guardrail. The selected bay will light up in the world.</p>
                  </div>
                  <button type="button" onClick={() => setForgeOpen(false)} aria-label="Close Action Lab">×</button>
                </div>
                <div className="forge-options">
                  {props.actions.map((action, index) => {
                    const visual = actionWorldEffects[index] ?? actionWorldEffects[0];
                    return (
                      <button
                        key={action.id}
                        type="button"
                        className={`forge-option is-${visual.tone} ${action.status === "simulated" ? "is-committed" : ""}`}
                        onClick={() => {
                          props.onSimulateAction(action.id);
                          setForgeOpen(false);
                          showToast(`${action.title} committed. Watch the red chain turn blue.`);
                        }}
                        disabled={action.status === "simulated"}
                      >
                        <i>{index + 1}</i>
                        <span className="forge-option-copy">
                          <em>{visual.label}</em>
                          <strong>{action.title}</strong>
                          <small>{action.impact} · deadline {action.deadline}</small>
                          <p>{visual.world}</p>
                          <b>GUARDRAIL · {action.guardrail}</b>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="forge-menu-foot"><span>Simulation changes the scenario branch; it never books imaginary cash.</span><kbd>ESC</kbd></div>
              </section>
            </>
          )}
          <div className="world-utility">
            <button type="button" onClick={() => setDaylight((value) => !value)} aria-label="Switch the world between day and night">
              {daylight ? "SUN · DAY" : "MOON · NIGHT"}
            </button>
            <button type="button" onClick={() => setOverviewMode((value) => !value)}>{overviewMode ? "FOLLOW PLAYER" : "CITY OVERVIEW"}</button>
            <button type="button" onClick={() => { setOnboardingOpen(false); setFinancialMapOpen(true); }}>FINANCIAL MAP</button>
            <button type="button" onClick={() => {
              props.onAskDirector();
              showToast("GPT-5.6 Raid Director invoked with ledger-authoritative evidence.");
            }}>ASK GPT-5.6</button>
            <button type="button" onClick={() => { setFinancialMapOpen(false); setOnboardingOpen(true); }}>HOW TO PLAY</button>
          </div>
          <div className={`world-quest ${complete ? "is-complete" : ""}`}>
            <span>{complete ? "DISTRICT SECURED" : objective.label}</span>
            <strong>{complete ? "Payroll runway secured" : objective.title}</strong>
            <p>{complete ? "Free-roam the district, visit the Oracle, or replay for a stronger score." : objective.instruction}</p>
            {!complete && !blockingPanelOpen && (
              <button type="button" onClick={guideToObjective}>GUIDE ME TO OBJECTIVE</button>
            )}
            {complete && <button type="button" onClick={props.onReset}>REPLAY RAID</button>}
          </div>
          <div className="world-scoreboard">
            <div><span>SCORE</span><strong>{props.score}</strong></div>
            <div><span>COMMAND</span><strong>{props.commandPoints} CP</strong></div>
            <div className={`is-${props.threat.toLowerCase()}`}><span>THREAT</span><strong>{props.threat}</strong></div>
            <div className="is-intel"><span>EVIDENCE</span><strong>{intelCount}/4</strong></div>
          </div>
          {!blockingPanelOpen && (
            <aside className={`world-factor-chain ${failurePathOpen ? "is-active" : ""}`} aria-label="Live financial failure chain">
              <span>LIVE CASH CAUSAL CHAIN</span>
              <ol>
                <li className={failurePathOpen ? "is-danger" : ""}><b>1</b><p><strong>Invoice timing</strong><small>$880K crate: {failurePathOpen ? "Day 17 → 29" : "flow restored"}</small></p></li>
                <li className={failurePathOpen ? "is-danger" : ""}><b>2</b><p><strong>Cash availability</strong><small>{failurePathOpen ? "$180K moves into restricted tank" : "reserve remains bounded"}</small></p></li>
                <li className={failurePathOpen ? "is-danger" : ""}><b>3</b><p><strong>Credit eligibility</strong><small>Covenant barrier {failurePathOpen ? "closes" : "stays open"}</small></p></li>
                <li className={failurePathOpen ? "is-danger" : ""}><b>4</b><p><strong>Payment priority</strong><small>Day 28 payroll {failurePathOpen ? "shortfalls" : "settles"}</small></p></li>
              </ol>
            </aside>
          )}
          {!blockingPanelOpen && !complete && (
            <div className="world-tally-tip">
              <i aria-hidden="true">T</i>
              <p><span>TALLY EXPLAINS</span>{objective.why}</p>
            </div>
          )}
          {promptLabel && !blockingPanelOpen && (
            <button className="world-interact-prompt world-interact-banner" type="button" onClick={interact}>
              <kbd>E</kbd>
              <span><strong>{promptLabel.replace("E · ", "")}</strong><small>{nearbyMeaning}</small></span>
            </button>
          )}
          {toast && <div className="world-toast">{toast}</div>}
          <div className="world-controls" aria-label="Character controls">
            <div className="control-pad">
              <button type="button" className="move-north" aria-label="Move north" onClick={() => movePlayer("north")}>W</button>
              <button type="button" aria-label="Move west" onClick={() => movePlayer("west")}>A</button>
              <button type="button" aria-label="Move south" onClick={() => movePlayer("south")}>S</button>
              <button type="button" aria-label="Move east" onClick={() => movePlayer("east")}>D</button>
            </div>
            <button type="button" className="control-interact" onClick={interact}>
              <kbd>E</kbd><span>INTERACT</span>
            </button>
          </div>
          <div className="world-compass-card" aria-hidden="true">
            <span>N</span><i /><small>WASD MOVE · SHIFT SPRINT · E INTERACT</small>
          </div>
          {financialMapOpen && (
            <section className="world-financial-map" aria-labelledby="financial-map-title">
              <div className="financial-map-head">
                <div><span>THE DISTRICT IS THE MODEL</span><h2 id="financial-map-title">Read the world from left to right</h2></div>
                <button type="button" onClick={() => setFinancialMapOpen(false)} aria-label="Close financial map">×</button>
              </div>
              <div className="financial-map-chain">
                <article><i>01</i><strong>Invoice Harbor</strong><p>Crate size = amount<br />Clock = collection day<br />Color = payment risk</p></article>
                <b aria-hidden="true">→</b>
                <article><i>02</i><strong>Settlement Canal</strong><p>Moving coins = cleared cash<br />Water direction = settlement<br />Delay stops the flow</p></article>
                <b aria-hidden="true">→</b>
                <article><i>03</i><strong>Reserve Lock</strong><p>Aqua tank = usable<br />Purple tank = restricted<br />Gate = processor rule</p></article>
                <b aria-hidden="true">→</b>
                <article><i>04</i><strong>Covenant Bank</strong><p>Gauge = headroom<br />Barrier = draw eligibility<br />Bridge = revolver capacity</p></article>
                <b aria-hidden="true">→</b>
                <article><i>05</i><strong>Payroll Homes</strong><p>People = obligation<br />Clock = Day 28 deadline<br />Red windows = shortfall</p></article>
              </div>
              <div className="financial-dimension-grid">
                <span><b>AMOUNT</b>crate/building size</span>
                <span><b>TIME</b>clock + moving vehicle</span>
                <span><b>PROBABILITY</b>cargo color/status</span>
                <span><b>AVAILABILITY</b>water versus locked tank</span>
                <span><b>CREDIT</b>headroom gauge + barrier</span>
                <span><b>PRIORITY</b>numbered payment avenue</span>
                <span><b>BOUNDARY</b>entity/currency checkpoint</span>
                <span><b>EVIDENCE</b>four source documents</span>
              </div>
              <div className="financial-map-rule"><strong>Core rule</strong><p>An invoice is not liquidity. Liquidity is cash that has settled, is unrestricted, and remains eligible before the highest-priority payment deadline.</p></div>
              <button className="financial-map-close" type="button" onClick={() => { setFinancialMapOpen(false); setOverviewMode(true); }}>SEE THE WHOLE CHAIN FROM ABOVE</button>
            </section>
          )}
          {onboardingOpen && (
            <section className="world-onboarding" aria-labelledby="world-onboarding-title">
              <div className="onboarding-guide"><i>T</i><span>TALLY · TREASURY GUIDE</span></div>
              <h2 id="world-onboarding-title">Follow money from promise to payroll.</h2>
              <p>
                You do not need a finance manual. Every object has one meaning, every red pulse has one cause,
                and every mission stop changes something visible in the city.
              </p>
              <div className="world-meaning-grid">
                <div><i>1</i><span><strong>Scan the invoice crates</strong><small>Learn amount, arrival day and probability</small></span></div>
                <div><i>2</i><span><strong>Release the risk storm</strong><small>Watch restricted cash and credit gates fail</small></span></div>
                <div><i>3</i><span><strong>Build one defense route</strong><small>Accelerate cash, draw credit or preserve cash</small></span></div>
                <div><i>4</i><span><strong>Protect payroll homes</strong><small>Break every red link before Day 28</small></span></div>
              </div>
              <div className="onboarding-legend"><span><i className="is-gold" />Gold crate = receivable promise</span><span><i className="is-aqua" />Aqua water = usable cash</span><span><i className="is-purple" />Purple tank = restricted cash</span><span><i className="is-red" />Red pulse = failure propagation</span></div>
              <div className="onboarding-controls">
                <span><kbd>W A S D</kbd> MOVE</span>
                <span><kbd>SHIFT</kbd> SPRINT</span>
                <span><kbd>E</kbd> INTERACT</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnboardingOpen(false);
                  setOverviewMode(false);
                  showToast("Walk a few steps into the mint ring beside the red invoice clock, then press E.");
                }}
              >
                START AT THE INVOICE HARBOR <span aria-hidden="true">→</span>
              </button>
              <small>Optional evidence files are real source types: customer PO, reserve rule, credit term and payroll roster.</small>
            </section>
          )}
        </div>
      </Html>
      <Preload all />
    </>
  );
}

export function TreasuryWorld(props: TreasuryWorldProps) {
  return (
    <div className="treasury-world treasury-open-world" role="application" aria-label="Playable open-world corporate treasury district">
      <Canvas
        shadows
        dpr={[1, 1.6]}
        camera={{ position: [-1, 9.4, 12.8], fov: 48, near: 0.1, far: 90 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.tabIndex = 0;
          gl.domElement.setAttribute("aria-label", "Treasury District game world. Use W A S D to move and E to interact.");
          gl.domElement.addEventListener(
            "webglcontextlost",
            (event) => {
              event.preventDefault();
              props.onFailure?.("The browser lost its WebGL context. The playable 2D district is still available.");
            },
            { once: true },
          );
          props.onReady?.();
        }}
      >
        <Suspense fallback={null}>
          <WorldScene {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}
