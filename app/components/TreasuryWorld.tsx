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

type LandmarkId = "northstar" | "rift" | "forge" | "oracle";
type MoveDirection = "north" | "south" | "west" | "east";

const WORLD_LIMIT_X = 8.4;
const WORLD_LIMIT_Z = 6.25;
const INTERACTION_RADIUS = 2.15;

const landmarks: Record<LandmarkId, { x: number; z: number; label: string }> = {
  northstar: { x: -5.35, z: -3.75, label: "NORTHSTAR AR TOWER" },
  rift: { x: 0, z: -4.35, label: "MVB RAID RIFT" },
  forge: { x: 5.2, z: -0.8, label: "ACTION FORGE" },
  oracle: { x: -4.65, z: 3.75, label: "GPT ORACLE" },
};

const missionCopy = [
  {
    label: "01 · SCOUT",
    title: "Inspect money that has not arrived",
    instruction: "Follow the mint beam to the cargo tower. Enter its ring and press E to scan the invoice.",
    why: "Receivables are promises, not usable cash. The red clock means this $880K may arrive after payroll.",
    target: "northstar" as LandmarkId,
  },
  {
    label: "02 · RAID",
    title: "Release a controlled risk storm",
    instruction: "Walk along the red fault road to the storm gate. Press E to reveal how failure spreads.",
    why: "The storm combines a late receipt, processor reserve and early covenant test—the smallest plausible failure chain.",
    target: "rift" as LandmarkId,
  },
  {
    label: "03 · COUNTERPLAY",
    title: "Build one affordable defense",
    instruction: "Follow the blue workshop beacon. Press E at the Forge, compare three actions and commit one.",
    why: "Every defense trades cost, time and flexibility. The Forge changes the scenario branch, never the real ledger.",
    target: "forge" as LandmarkId,
  },
  {
    label: "04 · CONTAIN",
    title: "Return and stop the storm",
    instruction: "Follow the now-blue route back to the storm gate. Press E to prove payroll survives.",
    why: "Containment succeeds only when the fortified branch closes the verified Day 28 failure path.",
    target: "rift" as LandmarkId,
  },
] as const;

const receivablePositions: [number, number][] = [
  [-5.35, -3.75],
  [-6.7, -1.9],
  [-5.5, 0.1],
  [1.9, 3.95],
  [3.45, 4.25],
  [5.1, 3.85],
];

const intelPositions: [number, number, number][] = [
  [-3.25, 0.62, -4.05],
  [1.55, 0.62, -3.32],
  [3.9, 0.62, -1.7],
  [-3.35, 0.62, 2.55],
];

function VoxelGround({ daylight }: { daylight: boolean }) {
  const grid = useMemo(() => {
    const lines: [number, number, number][][] = [];
    for (let x = -8; x <= 8; x += 1) {
      lines.push([
        [x, 0.04, -6],
        [x, 0.04, 6],
      ]);
    }
    for (let z = -6; z <= 6; z += 1) {
      lines.push([
        [-8, 0.04, z],
        [8, 0.04, z],
      ]);
    }
    return lines;
  }, []);

  const cityBlocks = useMemo(() => {
    const blocks: { key: string; x: number; z: number; tone: string }[] = [];
    for (let x = -8; x <= 8; x += 1) {
      for (let z = -6; z <= 6; z += 1) {
        const road = Math.abs(x) <= 1 || z === -4 || z === 1 || (x <= -4 && z <= 1);
        blocks.push({
          key: `${x}:${z}`,
          x,
          z,
          tone: daylight
            ? road
              ? "#d7e1df"
              : (x + z) % 3 === 0
                ? "#a8d7bd"
                : "#b8dfc8"
            : road
              ? "#17343b"
              : (x + z) % 3 === 0
                ? "#163d38"
                : "#12342f",
        });
      }
    }
    return blocks;
  }, [daylight]);

  return (
    <group>
      {cityBlocks.map((block) => (
        <mesh key={block.key} position={[block.x, -0.13, block.z]} receiveShadow>
          <boxGeometry args={[0.94, 0.22, 0.94]} />
          <meshStandardMaterial color={block.tone} roughness={0.9} />
        </mesh>
      ))}
      {grid.map((points, index) => (
        <Line
          key={index}
          points={points}
          color={daylight ? "#8fb0aa" : "#2e5b5e"}
          transparent
          opacity={0.24}
          lineWidth={0.55}
        />
      ))}
      <mesh position={[0, -0.52, 0]} receiveShadow>
        <boxGeometry args={[18, 0.7, 14]} />
        <meshStandardMaterial color={daylight ? "#8fb9a7" : "#0b2228"} roughness={0.96} />
      </mesh>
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
    <group ref={bot} position={[0.95, 1.28, 0.72]}>
      <mesh castShadow>
        <boxGeometry args={[0.44, 0.38, 0.42]} />
        <meshStandardMaterial color={daylight ? "#ffffff" : "#b9d9d6"} roughness={0.48} />
      </mesh>
      <mesh position={[-0.12, 0.04, -0.22]}>
        <boxGeometry args={[0.07, 0.07, 0.03]} />
        <meshBasicMaterial color="#087b72" />
      </mesh>
      <mesh position={[0.12, 0.04, -0.22]}>
        <boxGeometry args={[0.07, 0.07, 0.03]} />
        <meshBasicMaterial color="#087b72" />
      </mesh>
      <mesh position={[0, -0.22, 0]}>
        <cylinderGeometry args={[0.1, 0.18, 0.2, 8]} />
        <meshStandardMaterial color="#59d9c7" emissive="#59d9c7" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.31, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.24, 6]} />
        <meshStandardMaterial color="#315d66" />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <sphereGeometry args={[0.07, 10, 10]} />
        <meshBasicMaterial color="#ff8b70" />
      </mesh>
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
}: {
  position: [number, number, number];
  collected: boolean;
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
      <mesh rotation={[0, Math.PI / 4, Math.PI / 4]} castShadow>
        <octahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial color="#f0bf3c" emissive="#f0bf3c" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.36, 20]} />
        <meshBasicMaterial color="#f0bf3c" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function ReceivableTower({
  item,
  index,
  selected,
  onInspect,
  daylight,
}: {
  item: ReceivableNode;
  index: number;
  selected: boolean;
  onInspect: () => void;
  daylight: boolean;
}) {
  const [x, z] = receivablePositions[index] ?? [0, 0];
  const height = 1.25 + Math.min(item.amount / 430000, 2.05);
  const tone = item.status === "critical" ? "#ff7868" : item.status === "watch" ? "#e3c35f" : "#56dfc9";

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]} castShadow onClick={onInspect}>
        <boxGeometry args={[0.92, height, 0.92]} />
        <meshStandardMaterial
          color={selected ? "#ffffff" : tone}
          emissive={tone}
          emissiveIntensity={selected ? 0.42 : 0.08}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[0, 0.12, -0.78]} castShadow>
        <boxGeometry args={[1.35, 0.22, 0.62]} />
        <meshStandardMaterial color={daylight ? "#e8efec" : "#17333a"} roughness={0.82} />
      </mesh>
      {index === 0 && [[-0.38, 0.4], [0.05, 0.4], [0.45, 0.4], [0.25, 0.78]].map(([crateX, crateY], crateIndex) => (
        <mesh key={crateIndex} position={[crateX, crateY, -0.84]} castShadow>
          <boxGeometry args={[0.34, 0.34, 0.34]} />
          <meshStandardMaterial color={crateIndex === 3 ? "#ff8a70" : "#e5b65d"} roughness={0.8} />
        </mesh>
      ))}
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
      {(index === 0 || selected) && (
        <Html center position={[0, height + 0.72, 0]} distanceFactor={10}>
          <button className="world-place-label" type="button" onClick={onInspect}>
            <span>{index === 0 ? "MONEY OWED · NOT CASH YET" : item.status.toUpperCase()}</span>
            <strong>{item.customer} Invoice Dock</strong>
            <small>${Math.round(item.amount / 1000)}K expected · arrives Day {item.dueDay}</small>
          </button>
        </Html>
      )}
    </group>
  );
}

function TreasuryReservoir({ ratio, daylight }: { ratio: number; daylight: boolean }) {
  const level = Math.max(0.1, Math.min(1, ratio));
  return (
    <group position={[-1.85, 0, 3.72]}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[2.5, 1.4, 2.1]} />
        <meshStandardMaterial color={daylight ? "#d8eeeb" : "#17434c"} roughness={0.6} transparent opacity={0.9} />
      </mesh>
      <mesh position={[-1.58, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.18, 0.18, 1.25, 12]} />
        <meshStandardMaterial color={daylight ? "#6f979a" : "#315660"} metalness={0.28} />
      </mesh>
      {[[-0.85, -0.62], [0.85, -0.62], [-0.85, 0.62], [0.85, 0.62]].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.8, z]}>
          <boxGeometry args={[0.1, 1.35, 0.1]} />
          <meshStandardMaterial color={daylight ? "#83aaa8" : "#2e5860"} />
        </mesh>
      ))}
      <mesh position={[0, 0.16 + level * 0.9, 0]}>
        <boxGeometry args={[2.2, 0.18, 1.8]} />
        <meshStandardMaterial color="#5ee6d5" emissive="#5ee6d5" emissiveIntensity={0.35} />
      </mesh>
      <Html center position={[0, 1.85, 0]} distanceFactor={11}>
        <div className="world-place-label is-static">
          <span>USABLE MONEY · SETTLED + ELIGIBLE</span>
          <strong>Treasury Cash Reservoir</strong>
          <small>Water level = {Math.round(level * 100)}% reachable liquidity</small>
        </div>
      </Html>
    </group>
  );
}

function PayrollHabitat({ daylight }: { daylight: boolean }) {
  return (
    <group position={[5.6, 0, -4.25]}>
      {[[-0.65, 0.86], [0, 1.25], [0.65, 0.94]].map(([x, height], index) => (
        <group key={index} position={[x, 0, 0]}>
          <mesh position={[0, height / 2, 0]} castShadow>
            <boxGeometry args={[0.55, height, 1.15]} />
            <meshStandardMaterial color={index === 1 ? "#fff1c9" : daylight ? "#f6faf7" : "#b7c9c1"} roughness={0.76} />
          </mesh>
          <mesh position={[0, height + 0.18, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.58, 0.42, 4]} />
            <meshStandardMaterial color={index === 1 ? "#e86958" : "#5a8da1"} />
          </mesh>
          <mesh position={[0, 0.36, -0.59]}>
            <boxGeometry args={[0.18, 0.34, 0.04]} />
            <meshStandardMaterial color="#315d66" />
          </mesh>
        </group>
      ))}
      {[-0.75, -0.25, 0.25, 0.75].map((x, index) => (
        <group key={x} position={[x, 0, 0.92 + (index % 2) * 0.18]}>
          <mesh position={[0, 0.45, 0]}><sphereGeometry args={[0.11, 10, 10]} /><meshStandardMaterial color="#efc5a1" /></mesh>
          <mesh position={[0, 0.23, 0]}><boxGeometry args={[0.2, 0.3, 0.15]} /><meshStandardMaterial color={index % 2 ? "#5aa69c" : "#557ab8"} /></mesh>
        </group>
      ))}
      <Html center position={[0, 1.8, 0]} distanceFactor={11}>
        <div className="world-place-label is-static is-payroll">
          <span>PEOPLE MUST BE PAID</span>
          <strong>Payroll Neighborhood</strong>
          <small>Day 28 settlement · protected, cannot defer</small>
        </div>
      </Html>
    </group>
  );
}

function RaidRift({ active, contained, daylight }: { active: boolean; contained: boolean; daylight: boolean }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = clock.elapsedTime * (active ? 1.6 : 0.45);
  });
  const tone = contained ? "#5ee6d5" : active ? "#ff7868" : "#bf715e";

  return (
    <group position={[landmarks.rift.x, 0.06, landmarks.rift.z]}>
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
      <Html center position={[0, 2.05, 0]} distanceFactor={10}>
        <div className={`world-place-label is-static ${active ? "is-danger" : ""}`}>
          <span>{active ? "RISK STORM ACTIVE" : contained ? "STORM CONTAINED" : "CONTROLLED STRESS TEST"}</span>
          <strong>Minimum-Viable-Bankruptcy Storm Gate</strong>
          <small>{active ? "red lightning = failure spreading toward payroll" : "press E here to test the weakest chain"}</small>
        </div>
      </Html>
    </group>
  );
}

function ActionForge({ fortified, daylight }: { fortified: boolean; daylight: boolean }) {
  const hammer = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (hammer.current) hammer.current.rotation.z = -0.5 + Math.sin(clock.elapsedTime * 2.2) * 0.32;
  });
  return (
    <group position={[landmarks.forge.x, 0, landmarks.forge.z]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[2.1, 1.1, 1.7]} />
        <meshStandardMaterial color={fortified ? "#5d7fc3" : daylight ? "#dce7ec" : "#36525d"} roughness={0.52} metalness={0.2} />
      </mesh>
      <group ref={hammer} position={[0.78, 1.55, 0]}>
        <mesh position={[0, -0.34, 0]}><boxGeometry args={[0.11, 0.72, 0.11]} /><meshStandardMaterial color="#8b623e" /></mesh>
        <mesh position={[0, 0.02, 0]}><boxGeometry args={[0.62, 0.24, 0.28]} /><meshStandardMaterial color="#647987" metalness={0.45} /></mesh>
      </group>
      <mesh position={[-0.72, 1.08, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.48, 0.28, 8]} />
        <meshStandardMaterial color="#506570" metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.22, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial color="#88a8ff" emissive="#88a8ff" emissiveIntensity={fortified ? 0.72 : 0.28} />
      </mesh>
      <Html center position={[0, 2.12, 0]} distanceFactor={10}>
        <div className="world-place-label is-static is-forge">
          <span>{fortified ? "DEFENSE BUILT" : "BUILD A COUNTERMOVE"}</span>
          <strong>Treasury Action Workshop</strong>
          <small>hammer = turn timing, credit and cost into one safe action</small>
        </div>
      </Html>
    </group>
  );
}

function OracleSpire({ loading, headline, daylight }: { loading?: boolean; headline?: string | null; daylight: boolean }) {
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
      <Html center position={[0, 3.05, 0]} distanceFactor={10}>
        <div className="world-place-label is-static is-oracle">
          <span>{loading ? "ORACLE REASONING…" : "ASK WHY · OPTIONAL"}</span>
          <strong>GPT-5.6 Analysis Observatory</strong>
          <small>{headline ?? "explains the causal chain; cannot move or invent money"}</small>
        </div>
      </Html>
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
  const player = useRef(new Vector3(-5.35, 0, -1.7));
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
  const [intelCount, setIntelCount] = useState(0);
  const [collectedIntel, setCollectedIntel] = useState<string[]>([]);
  const collectedIntelRef = useRef(new Set<string>());
  const [toast, setToast] = useState("");
  const toastDeadline = useRef<number | null>(null);
  const cameraTarget = useRef(new Vector3());
  const complete = props.missionStep >= missionCopy.length;
  const objective = missionCopy[Math.min(props.missionStep, missionCopy.length - 1)] ?? missionCopy[3];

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
      setForgeOpen(true);
      showToast("Action Forge open. Commit one bounded defense.");
      return;
    }
    props.onAskDirector();
    showToast("Oracle invoked. It will explain the failure chain without touching the ledger.");
  }, [objective.target, onboardingOpen, props, showToast]);

  useEffect(() => {
    interactRef.current = interact;
  }, [interact]);

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null) {
      return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(target.tagName);
    }
    function onKeyDown(event: KeyboardEvent) {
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
    player.current.x = MathUtils.clamp(player.current.x + delta[direction][0], -WORLD_LIMIT_X, WORLD_LIMIT_X);
    player.current.z = MathUtils.clamp(player.current.z + delta[direction][1], -WORLD_LIMIT_Z, WORLD_LIMIT_Z);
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
    if (!onboardingOpen) {
      if (keys.has("a") || keys.has("arrowleft")) x -= 1;
      if (keys.has("d") || keys.has("arrowright")) x += 1;
      if (keys.has("w") || keys.has("arrowup")) z -= 1;
      if (keys.has("s") || keys.has("arrowdown")) z += 1;
    }
    const isMoving = x !== 0 || z !== 0;
    if (isMoving) {
      const magnitude = Math.hypot(x, z) || 1;
      const speed = keys.has("shift") ? 5.6 : 3.65;
      player.current.x = MathUtils.clamp(player.current.x + (x / magnitude) * speed * delta, -WORLD_LIMIT_X, WORLD_LIMIT_X);
      player.current.z = MathUtils.clamp(player.current.z + (z / magnitude) * speed * delta, -WORLD_LIMIT_Z, WORLD_LIMIT_Z);
      if (playerGroup.current) playerGroup.current.rotation.y = Math.atan2(x, z);
    }
    if (playerGroup.current) playerGroup.current.position.copy(player.current);
    if (movingRef.current !== isMoving) {
      movingRef.current = isMoving;
      setMoving(isMoving);
    }
    updateNearby();

    if (!onboardingOpen) {
      intelPositions.forEach((position, index) => {
        const id = `intel-${index}`;
        if (
          !collectedIntelRef.current.has(id) &&
          Math.hypot(player.current.x - position[0], player.current.z - position[2]) < 0.72
        ) {
          collectedIntelRef.current.add(id);
          setCollectedIntel(Array.from(collectedIntelRef.current));
          setIntelCount(collectedIntelRef.current.size);
          showToast(`Evidence shard ${collectedIntelRef.current.size}/4 collected · +25 discovery bonus`);
        }
      });
    }

    cameraTarget.current.set(player.current.x + 6.8, 6.7, player.current.z + 7.6);
    state.camera.position.lerp(cameraTarget.current, 1 - Math.exp(-delta * 4.2));
    state.camera.lookAt(player.current.x, 0.55, player.current.z);
  });

  const objectiveLandmark = landmarks[objective.target];
  const promptLabel = nearby === "northstar"
    ? "E · SCAN RECEIVABLE"
    : nearby === "rift"
      ? props.raidActive ? "E · CONTAIN RAID" : "E · LAUNCH RAID"
      : nearby === "forge"
        ? "E · OPEN ACTION FORGE"
        : nearby === "oracle"
          ? "E · ASK GPT ORACLE"
          : null;

  return (
    <>
      <color attach="background" args={[daylight ? "#cfecef" : "#07181e"]} />
      <fog attach="fog" args={[daylight ? "#cfecef" : "#07181e", 14, 27]} />
      <ambientLight intensity={daylight ? 1.35 : 0.76} color={daylight ? "#ffffff" : "#c4ece7"} />
      <hemisphereLight args={[daylight ? "#f8ffff" : "#d9f8f2", daylight ? "#89b89d" : "#092027", daylight ? 1.6 : 1.05]} />
      <directionalLight castShadow position={[6, 10, 5]} intensity={daylight ? 3.2 : 2.4} color="#fff1ce" shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <pointLight position={[0, 2, -4.4]} color={props.raidActive ? "#ff7868" : "#5ee6d5"} intensity={props.raidActive ? 20 : 5} distance={10} />
      {daylight && (
        <mesh position={[-8, 9, -14]}>
          <sphereGeometry args={[1.2, 20, 20]} />
          <meshBasicMaterial color="#ffe89a" />
        </mesh>
      )}
      <VoxelGround daylight={daylight} />
      <TreasuryReservoir ratio={props.liquidityRatio} daylight={daylight} />
      <PayrollHabitat daylight={daylight} />
      <RaidRift active={props.raidActive} contained={complete} daylight={daylight} />
      <ActionForge fortified={props.branch === "fortified"} daylight={daylight} />
      <OracleSpire loading={props.directorLoading} headline={props.directorHeadline} daylight={daylight} />
      {props.receivables.map((item, index) => (
        <ReceivableTower
          key={item.id}
          item={item}
          index={index}
          selected={item.id === props.selectedId}
          daylight={daylight}
          onInspect={() => {
            props.onSelect(item.id);
            showToast(`${item.customer}: ${Math.round(item.paymentProbability * 100)}% payment probability.`);
          }}
        />
      ))}
      {[1, 2, 3].map((index) => (
        <CashFlowOrb
          key={index}
          from={[receivablePositions[index][0], 0.3, receivablePositions[index][1]]}
          to={[-1.85, 0.3, 3.72]}
          index={index}
        />
      ))}
      {intelPositions.map((position, index) => (
        <IntelShard key={index} position={position} collected={collectedIntel.includes(`intel-${index}`)} />
      ))}
      <ObjectiveBeacon target={objective.target} complete={complete} />
      <Line
        points={[
          [-5.35, 0.09, -3.75],
          [-2.8, 0.09, -4.1],
          [0, 0.09, -4.35],
          [2.4, 0.09, -2.8],
          [5.2, 0.09, -0.8],
        ]}
        color={props.raidActive ? "#ff6255" : props.branch === "fortified" ? "#527de0" : daylight ? "#779995" : "#365b62"}
        lineWidth={props.raidActive ? 3.6 : 1.1}
        transparent
        opacity={props.raidActive ? 0.9 : 0.42}
      />
      <group ref={playerGroup} position={[-5.35, 0, -1.7]}>
        <VoxelAvatar moving={moving} />
        <TallyBot daylight={daylight} />
        {promptLabel && (
          <Html center position={[0, 2.65, 0]} distanceFactor={8}>
            <button className="world-interact-prompt" type="button" onClick={interact}>
              <kbd>E</kbd><strong>{promptLabel.replace("E · ", "")}</strong>
            </button>
          </Html>
        )}
      </group>

      {!complete && (
        <Html center position={[objectiveLandmark.x, 4.2, objectiveLandmark.z]} distanceFactor={8}>
          <div className="objective-marker">
            <span>OBJECTIVE {props.missionStep + 1}/4</span>
            <strong>{objectiveLandmark.label}</strong>
            <small>{nearby === objective.target ? "YOU ARE IN RANGE" : "FOLLOW THE BEAM"}</small>
          </div>
        </Html>
      )}

      {forgeOpen && (
        <Html center position={[landmarks.forge.x, 3.2, landmarks.forge.z]} distanceFactor={7.2}>
          <section className="forge-menu" aria-label="Action Forge countermeasures">
            <div className="forge-menu-head">
              <div><span>IN-WORLD DECISION</span><strong>Choose one defense</strong></div>
              <button type="button" onClick={() => setForgeOpen(false)} aria-label="Close Action Forge">×</button>
            </div>
            {props.actions.map((action, index) => (
              <button
                key={action.id}
                type="button"
                className={action.status === "simulated" ? "is-committed" : ""}
                onClick={() => {
                  props.onSimulateAction(action.id);
                  setForgeOpen(false);
                  showToast(`${action.title} committed. A fortified route is now open.`);
                }}
                disabled={action.status === "simulated"}
              >
                <i>{index + 1}</i>
                <span><strong>{action.title}</strong><small>{action.impact} · {action.deadline}</small></span>
              </button>
            ))}
            <p>Ledger guardrails stay hard constraints. Simulated cash is never booked cash.</p>
          </section>
        </Html>
      )}

      <Html fullscreen>
        <div className={`open-world-hud ${daylight ? "is-day" : "is-night"}`} aria-live="polite">
          <div className="world-utility">
            <button type="button" onClick={() => setDaylight((value) => !value)} aria-label="Switch the world between day and night">
              {daylight ? "☀ DAY" : "☾ NIGHT"}
            </button>
            <button type="button" onClick={() => setOnboardingOpen(true)}>？ GUIDE</button>
          </div>
          <div className={`world-quest ${complete ? "is-complete" : ""}`}>
            <span>{complete ? "DISTRICT SECURED" : objective.label}</span>
            <strong>{complete ? "Payroll runway secured" : objective.title}</strong>
            <p>{complete ? "Free-roam the district, visit the Oracle, or replay for a stronger score." : objective.instruction}</p>
            {complete && <button type="button" onClick={props.onReset}>REPLAY RAID</button>}
          </div>
          <div className="world-scoreboard">
            <div><span>SCORE</span><strong>{props.score}</strong></div>
            <div><span>COMMAND</span><strong>{props.commandPoints} CP</strong></div>
            <div className={`is-${props.threat.toLowerCase()}`}><span>THREAT</span><strong>{props.threat}</strong></div>
            <div className="is-intel"><span>EVIDENCE</span><strong>{intelCount}/4</strong></div>
          </div>
          {!onboardingOpen && !complete && (
            <div className="world-tally-tip">
              <i aria-hidden="true">T</i>
              <p><span>TALLY EXPLAINS</span>{objective.why}</p>
            </div>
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
          {onboardingOpen && (
            <section className="world-onboarding" aria-labelledby="world-onboarding-title">
              <div className="onboarding-guide"><i>T</i><span>TALLY · TREASURY GUIDE</span></div>
              <h2 id="world-onboarding-title">Your mission: keep real people paid.</h2>
              <p>
                This district is a living cash-flow model. Walk through it like a game: read what
                each place means, follow the mint beacon and press E when you enter a glowing ring.
              </p>
              <div className="world-meaning-grid">
                <div><i>▦</i><span><strong>Invoice cargo</strong><small>Money promised, not cash yet</small></span></div>
                <div><i>≈</i><span><strong>Water reservoir</strong><small>Cash the company can actually use</small></span></div>
                <div><i>⌂</i><span><strong>Payroll homes</strong><small>People who must be paid on Day 28</small></span></div>
                <div><i>ϟ</i><span><strong>Red storm</strong><small>A failure chain moving toward payroll</small></span></div>
              </div>
              <div className="onboarding-controls">
                <span><kbd>W A S D</kbd> MOVE</span>
                <span><kbd>SHIFT</kbd> SPRINT</span>
                <span><kbd>E</kbd> INTERACT</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnboardingOpen(false);
                  showToast("Start inside the glowing ring: press E to scan Northstar's invoice cargo.");
                }}
              >
                START AT THE INVOICE DOCK <span aria-hidden="true">→</span>
              </button>
              <small>You can reopen this guide at any time. Gold shards are optional evidence collectibles.</small>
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
        camera={{ position: [1.45, 6.7, 6.05], fov: 47, near: 0.1, far: 60 }}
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
