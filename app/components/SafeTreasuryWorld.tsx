"use client";

import {
  Component,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { TreasuryWorld, type TreasuryWorldProps } from "./TreasuryWorld";

type WorldMode = "checking" | "three-dimensional" | "continuity";

type WorldBoundaryProps = {
  children: ReactNode;
  onFailure: (message: string) => void;
};

type WorldBoundaryState = {
  failed: boolean;
};

class WorldErrorBoundary extends Component<WorldBoundaryProps, WorldBoundaryState> {
  state: WorldBoundaryState = { failed: false };

  static getDerivedStateFromError(): WorldBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    const message = error instanceof Error ? error.message : "Unknown 3D rendering error";
    console.error("Treasury World switched to continuity mode.", message, info.componentStack);
    this.props.onFailure(message);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ??
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!context) return false;
    const extension = context.getExtension("WEBGL_lose_context");
    extension?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function ContinuityWorld({
  props,
  mode,
  reason,
  onRetry,
}: {
  props: TreasuryWorldProps;
  mode: WorldMode;
  reason: string;
  onRetry: () => void;
}) {
  const branchColor =
    props.branch === "fortified"
      ? "#88a8ff"
      : props.branch === "efficient"
        ? "#dfbf6b"
        : "#5ee6d5";
  const selected =
    props.receivables.find((item) => item.id === props.selectedId) ?? props.receivables[0];
  const waterStyle = {
    "--liquidity-level": String(Math.round(props.liquidityRatio * 100)) + "%",
    "--branch-color": branchColor,
  } as CSSProperties;
  const complete = props.missionStep >= 4;
  const fallbackMission = [
    ["01 · SCOUT", "Scan the Northstar cargo: amount, arrival clock and payment risk."],
    ["02 · RAID", "Release invoice → reserve → covenant → payroll failure propagation."],
    ["03 · COUNTERPLAY", "Build one route that restores usable cash before Day 28."],
    ["04 · CONTAIN", "Seal the stress-test gate and verify payroll settlement."],
  ][Math.min(props.missionStep, 3)];

  return (
    <div
      className="continuity-world continuity-world--day"
      data-world-mode="continuity"
      role="region"
      aria-label="Two-dimensional corporate liquidity twin"
    >
      <div className="continuity-notice">
        <div>
          <span>{mode === "checking" ? "3D CAPABILITY CHECK" : "2D CONTINUITY MODE"}</span>
          <p>{reason}</p>
        </div>
        {mode === "continuity" && (
          <button type="button" onClick={onRetry}>
            Retry 3D
          </button>
        )}
      </div>

      <div className="continuity-map" style={waterStyle}>
        <div className="continuity-grid" aria-hidden="true" />
        <section className="continuity-reservoir">
          <div className="reservoir-gauge">
            <i />
          </div>
          <span>USABLE LIQUIDITY RESERVOIR</span>
          <strong>{Math.round(props.liquidityRatio * 100)}% reachable</strong>
        </section>

        <section
          className={
            "continuity-citadel " +
            (props.covenantHeadroomRatio < 0.18 || props.raidActive ? "is-exposed" : "")
          }
        >
          <div className="citadel-shield"><i /></div>
          <span>COVENANT CREDIT BANK</span>
          <strong>{Math.round(props.covenantHeadroomRatio * 100)}% headroom · draw gate</strong>
        </section>

        <section className="continuity-payroll">
          <div><i /><i /><i /></div>
          <span>DAY 28 PAYROLL NEIGHBORHOOD</span>
          <strong>people · hard-priority obligation</strong>
        </section>

        <div className="continuity-receivables" aria-label="Receivable towers">
          {props.receivables.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                "continuity-tower continuity-tower--" +
                item.status +
                (item.id === props.selectedId ? " is-selected" : "")
              }
              style={{ height: String(54 + Math.min(item.amount / 13000, 70)) + "px" }}
              onClick={() => props.onSelect(item.id)}
              aria-label={"Inspect " + item.customer}
            >
              <i />
              <span>{item.customer.split(" ")[0]}</span>
            </button>
          ))}
        </div>

        <div className={"continuity-fault " + (props.raidActive ? "is-active" : "")}>
          <i /><i /><i /><i />
        </div>

        <div className="continuity-selection">
          <span>SELECTED NODE</span>
          <strong>{selected.customer}</strong>
          <small>Day {selected.dueDay} · {Math.round(selected.paymentProbability * 100)}% payment probability</small>
        </div>
      </div>

        <section className="continuity-mission" aria-live="polite">
          <span>{complete ? "DISTRICT SECURED" : fallbackMission[0]}</span>
          <strong>{complete ? "Payroll runway secured" : fallbackMission[1]}</strong>
          {props.missionStep === 0 && (
            <button type="button" onClick={() => props.onSelect(props.receivables[0].id)}>
              SCAN NORTHSTAR
            </button>
          )}
          {(props.missionStep === 1 || props.missionStep === 3) && (
            <button type="button" onClick={props.onLaunchRaid}>
              {props.raidActive ? "SEAL THE RIFT" : "RELEASE THE RAID"}
            </button>
          )}
          {props.missionStep === 2 && (
            <div className="continuity-action-forge">
              {props.actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => props.onSimulateAction(action.id)}
                  disabled={action.status === "simulated"}
                >
                  {action.title} · {action.impact}
                </button>
              ))}
            </div>
          )}
          {complete && <button type="button" onClick={props.onReset}>REPLAY RAID</button>}
          <button
            className="continuity-oracle"
            type="button"
            onClick={props.onAskDirector}
            disabled={props.directorLoading}
          >
            {props.directorLoading ? "ORACLE REASONING…" : "VISIT GPT ORACLE"}
          </button>
        </section>

      <div className="continuity-legend">
        <span><i className="legend-cash" /> aqua = usable cash</span>
        <span><i className="legend-watch" /> gold = timing risk</span>
        <span><i className="legend-fail" /> red = failure propagation</span>
        <strong>The same mission remains fully playable without WebGL.</strong>
      </div>
    </div>
  );
}

export function SafeTreasuryWorld(props: TreasuryWorldProps) {
  const [mode, setMode] = useState<WorldMode>("checking");
  const [reason, setReason] = useState(
    "The auditable 2D twin is available while this browser is checked for WebGL.",
  );
  const [attempt, setAttempt] = useState(0);
  const timeoutRef = useRef<number | null>(null);

  const clearDeadline = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const enterContinuityMode = useCallback(
    (message: string) => {
      clearDeadline();
      setReason(message);
      setMode("continuity");
    },
    [clearDeadline],
  );

  const markReady = useCallback(() => {
    clearDeadline();
    setMode("three-dimensional");
  }, [clearDeadline]);

  useEffect(() => {
    clearDeadline();
    const capabilityCheck = window.setTimeout(() => {
      const requestedMode = new URLSearchParams(window.location.search).get("world");
      if (requestedMode === "2d") {
        enterContinuityMode(
          "2D continuity mode was selected explicitly. Every mission and ledger control remains operational.",
        );
        return;
      }

      if (!supportsWebGL()) {
        enterContinuityMode(
          "WebGL or hardware acceleration is unavailable. The full 2D twin remains operational.",
        );
        return;
      }

      setMode("three-dimensional");
      timeoutRef.current = window.setTimeout(() => {
        enterContinuityMode(
          "The 3D renderer did not become ready in time. The full 2D twin remains operational.",
        );
      }, 8000);
    }, 0);

    return () => {
      window.clearTimeout(capabilityCheck);
      clearDeadline();
    };
  }, [attempt, clearDeadline, enterContinuityMode]);

  function retry3D() {
    setReason("Rechecking WebGL. The auditable 2D twin remains available.");
    setMode("checking");
    setAttempt((value) => value + 1);
  }

  if (mode !== "three-dimensional") {
    return (
      <ContinuityWorld
        props={props}
        mode={mode}
        reason={reason}
        onRetry={retry3D}
      />
    );
  }

  return (
    <WorldErrorBoundary key={attempt} onFailure={enterContinuityMode}>
      <TreasuryWorld
        {...props}
        onReady={markReady}
        onFailure={enterContinuityMode}
      />
    </WorldErrorBoundary>
  );
}
