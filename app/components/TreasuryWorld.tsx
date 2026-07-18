"use client";

import { Suspense, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import {
  Float,
  Html,
  Line,
  OrbitControls,
  Preload,
  RoundedBox,
} from "@react-three/drei";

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

export type TreasuryWorldProps = {
  receivables: ReceivableNode[];
  selectedId: string;
  onSelect: (id: string) => void;
  day: number;
  branch: WorldBranch;
  raidActive: boolean;
  liquidityRatio: number;
  covenantHeadroomRatio: number;
  onReady?: () => void;
  onFailure?: (message: string) => void;
};

const branchColors: Record<WorldBranch, string> = {
  baseline: "#5ee6d5",
  fortified: "#88a8ff",
  efficient: "#dfbf6b",
};

function Island() {
  const grid = useMemo(() => {
    const lines: [number, number, number][][] = [];
    for (let i = -5; i <= 5; i += 1) {
      lines.push([
        [-5.2, 0.05, i],
        [5.2, 0.05, i],
      ]);
      lines.push([
        [i, 0.05, -5.2],
        [i, 0.05, 5.2],
      ]);
    }
    return lines;
  }, []);

  return (
    <group position={[0, -0.8, 0]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[7, 5.6, 0.72, 8]} />
        <meshStandardMaterial color="#142a35" roughness={0.82} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.38, 0]} receiveShadow>
        <cylinderGeometry args={[6.72, 6.72, 0.08, 8]} />
        <meshStandardMaterial color="#173440" roughness={0.72} />
      </mesh>
      {grid.map((points, index) => (
        <Line
          key={index}
          points={points}
          color="#2b5360"
          transparent
          opacity={0.32}
          lineWidth={0.7}
          position={[0, 0.44, 0]}
        />
      ))}
    </group>
  );
}

function Reservoir({ ratio, color }: { ratio: number; color: string }) {
  const level = Math.max(0.2, Math.min(1, ratio));
  return (
    <Float speed={1.1} rotationIntensity={0.03} floatIntensity={0.1}>
      <group position={[-3.9, 0.1, 1.9]}>
        <mesh castShadow>
          <cylinderGeometry args={[1.22, 1.42, 1.2, 12]} />
          <meshStandardMaterial color="#173e4b" roughness={0.5} metalness={0.15} />
        </mesh>
        <mesh position={[0, -0.43 + level * 0.86, 0]}>
          <cylinderGeometry args={[1.12, 1.12, 0.14, 32]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.4}
            transparent
            opacity={0.88}
          />
        </mesh>
        <Html center position={[0, 1.15, 0]} distanceFactor={12}>
          <div className="world-label">
            <span>TREASURY RESERVOIR</span>
            <strong>{Math.round(level * 100)}% reachable</strong>
          </div>
        </Html>
      </group>
    </Float>
  );
}

function Citadel({ ratio, raidActive }: { ratio: number; raidActive: boolean }) {
  const shieldColor =
    ratio < 0.18 || raidActive ? "#ff7a68" : ratio < 0.32 ? "#dfbf6b" : "#88a8ff";
  return (
    <group position={[3.8, 0.25, 2.15]}>
      <RoundedBox args={[2.3, 1.35, 1.7]} radius={0.13} smoothness={3} castShadow>
        <meshStandardMaterial color="#243a57" metalness={0.35} roughness={0.45} />
      </RoundedBox>
      {[[-0.78, 0.9], [0.78, 0.9]].map((position, index) => (
        <mesh key={index} position={[position[0], position[1], 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.39, 1.35, 6]} />
          <meshStandardMaterial color="#365170" roughness={0.48} />
        </mesh>
      ))}
      <mesh position={[0, 0.45, 0.95]}>
        <ringGeometry args={[1.12, 1.2, 32]} />
        <meshBasicMaterial color={shieldColor} transparent opacity={0.8} />
      </mesh>
      <Html center position={[0, 1.8, 0]} distanceFactor={12}>
        <div className="world-label world-label--right">
          <span>DEBT CITADEL</span>
          <strong>{Math.round(ratio * 100)}% covenant air</strong>
        </div>
      </Html>
    </group>
  );
}

function PayrollHabitat() {
  return (
    <group position={[3.7, -0.02, -2.5]}>
      {[[-0.8, 0], [0, 0.18], [0.82, -0.08]].map((position, index) => (
        <RoundedBox
          key={index}
          args={[0.95, 0.72 + index * 0.18, 1]}
          radius={0.12}
          smoothness={3}
          position={[position[0], 0.45 + index * 0.1, position[1]]}
          castShadow
        >
          <meshStandardMaterial color={index === 1 ? "#e9dfc4" : "#b9c7c0"} />
        </RoundedBox>
      ))}
      <Html center position={[0, 1.65, 0]} distanceFactor={12}>
        <div className="world-label world-label--ivory">
          <span>PAYROLL HABITAT</span>
          <strong>protected obligation</strong>
        </div>
      </Html>
    </group>
  );
}

function ReceivableTower({
  item,
  index,
  selected,
  onSelect,
  day,
}: {
  item: ReceivableNode;
  index: number;
  selected: boolean;
  onSelect: () => void;
  day: number;
}) {
  const angle = -2.35 + index * 0.47;
  const radius = 3.35 + (index % 2) * 0.55;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const height = 0.85 + Math.min(item.amount / 240000, 2.4);
  const risk =
    item.status === "critical" || (day > item.dueDay && item.status !== "healthy");
  const color = risk ? "#ff7a68" : item.status === "watch" ? "#dfbf6b" : "#5ee6d5";

  return (
    <group position={[x, 0.1, z]}>
      <Html center position={[0, height / 2, 0]}>
        <button
          type="button"
          className="sr-only"
          onClick={onSelect}
          aria-label={"Inspect receivable from " + item.customer}
        >
          Inspect {item.customer}
        </button>
      </Html>
      <RoundedBox
        args={[0.72, height, 0.72]}
        radius={0.08}
        smoothness={3}
        position={[0, height / 2, 0]}
        castShadow
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
        onPointerEnter={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerLeave={() => {
          document.body.style.cursor = "default";
        }}
      >
        <meshStandardMaterial
          color={selected ? "#f4f0e7" : color}
          emissive={color}
          emissiveIntensity={selected ? 0.55 : 0.13}
          metalness={0.15}
          roughness={0.5}
        />
      </RoundedBox>
      <mesh position={[0, height + 0.12, 0]} rotation={[0, 0, Math.PI / 4]}>
        <octahedronGeometry args={[selected ? 0.23 : 0.15, 0]} />
        <meshBasicMaterial color={selected ? "#ffffff" : color} />
      </mesh>
      {selected && (
        <Html center position={[0, height + 0.72, 0]} distanceFactor={11}>
          <div className="world-label world-label--selected">
            <span>{item.customer.toUpperCase()}</span>
            <strong>
              {"$"}{Math.round(item.amount / 1000)}K · day {item.dueDay}
            </strong>
          </div>
        </Html>
      )}
    </group>
  );
}

function FaultLine({ active }: { active: boolean }) {
  const points: [number, number, number][] = [
    [-5.4, 0.14, -1.15],
    [-3.5, 0.2, -0.72],
    [-1.9, 0.14, -1.22],
    [-0.1, 0.19, -0.7],
    [1.8, 0.16, -1.42],
    [4.9, 0.2, -0.95],
  ];
  return (
    <Line
      points={points}
      color={active ? "#ff7a68" : "#42616d"}
      lineWidth={active ? 4 : 1.4}
      transparent
      opacity={active ? 0.95 : 0.32}
    />
  );
}

function WorldScene(props: TreasuryWorldProps) {
  const branchColor = branchColors[props.branch];
  return (
    <>
      <color attach="background" args={["#07141b"]} />
      <fog attach="fog" args={["#07141b", 13, 28]} />
      <ambientLight intensity={0.75} color="#d6eeea" />
      <directionalLight
        castShadow
        position={[6, 10, 7]}
        intensity={2.1}
        color="#fff0d1"
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <pointLight position={[-6, 3, -3]} color={branchColor} intensity={15} distance={12} />
      <Island />
      <Reservoir ratio={props.liquidityRatio} color={branchColor} />
      <Citadel ratio={props.covenantHeadroomRatio} raidActive={props.raidActive} />
      <PayrollHabitat />
      {props.receivables.map((item, index) => (
        <ReceivableTower
          key={item.id}
          item={item}
          index={index}
          selected={item.id === props.selectedId}
          onSelect={() => props.onSelect(item.id)}
          day={props.day}
        />
      ))}
      <FaultLine active={props.raidActive} />
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={9}
        maxDistance={17}
        minPolarAngle={0.55}
        maxPolarAngle={1.3}
        target={[0, 0.1, 0]}
      />
      <Preload all />
    </>
  );
}

export function TreasuryWorld(props: TreasuryWorldProps) {
  return (
    <div className="treasury-world" role="img" aria-label="Interactive corporate liquidity city">
      <Canvas
        shadows
        dpr={[1, 1.65]}
        camera={{ position: [9.5, 8.2, 10.5], fov: 42 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            "webglcontextlost",
            (event) => {
              event.preventDefault();
              props.onFailure?.(
                "The browser lost its WebGL context. The full 2D twin remains operational.",
              );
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
      <div className="world-compass" aria-hidden="true">
        <i />
        <span>DRAG TO ORBIT</span>
      </div>
    </div>
  );
}
