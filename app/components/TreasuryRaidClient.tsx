"use client";

import { useMemo, useState } from "react";
import type { RaidBrief } from "@/lib/agent-tools";
import { DEMO_COMPANY } from "@/lib/demo-data";
import { scenarioFromAttackVector } from "@/lib/mvb";
import { simulatePath } from "@/lib/simulation";
import type { ReceivableNode, WorldBranch } from "./TreasuryWorld";
import { SafeTreasuryWorld } from "./SafeTreasuryWorld";
import {
  ActionPack,
  AttackCertificate,
  AuditTable,
  BranchLegend,
  NodeDossier,
  type ActionItem,
  type AttackStep,
} from "./WorldPanels";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

const initialReceivables: ReceivableNode[] = [
  {
    id: "AR-1048",
    customer: "Northstar Industrial",
    amount: 880000,
    dueDay: 17,
    paymentProbability: 0.62,
    evidenceConfidence: 0.86,
    status: "critical",
  },
  {
    id: "AR-1051",
    customer: "Coreline Health",
    amount: 200000,
    dueDay: 18,
    paymentProbability: 0.78,
    evidenceConfidence: 0.91,
    status: "watch",
  },
  {
    id: "AR-1058",
    customer: "Enterprise subscription book",
    amount: 665000,
    dueDay: 25,
    paymentProbability: 0.93,
    evidenceConfidence: 0.96,
    status: "healthy",
  },
  {
    id: "AR-1062",
    customer: "Umbrella Logistics",
    amount: 800000,
    dueDay: 46,
    paymentProbability: 0.84,
    evidenceConfidence: 0.77,
    status: "watch",
  },
  {
    id: "AR-1067",
    customer: "Renewal wave two",
    amount: 740000,
    dueDay: 61,
    paymentProbability: 0.96,
    evidenceConfidence: 0.94,
    status: "healthy",
  },
  {
    id: "AR-1074",
    customer: "Renewal wave three",
    amount: 650000,
    dueDay: 68,
    paymentProbability: 0.89,
    evidenceConfidence: 0.82,
    status: "healthy",
  },
];

const profiles: Record<
  WorldBranch,
  {
    label: string;
    survival: number;
    raidSurvival: number;
    headroom: number;
    distance: number;
    shortfall: number;
    minDay: number;
    carryingCost: number;
  }
> = {
  baseline: {
    label: "Current policy",
    survival: 0.9575,
    raidSurvival: 0.1995,
    headroom: 0.4325,
    distance: 2.136,
    shortfall: 96414,
    minDay: 60,
    carryingCost: 92000,
  },
  fortified: {
    label: "Fortified",
    survival: 0.986,
    raidSurvival: 0.886,
    headroom: 0.62,
    distance: 3.7,
    shortfall: 86000,
    minDay: 41,
    carryingCost: 168000,
  },
  efficient: {
    label: "Efficient frontier",
    survival: 0.912,
    raidSurvival: 0.642,
    headroom: 0.23,
    distance: 2.4,
    shortfall: 261000,
    minDay: 36,
    carryingCost: 61000,
  },
};

const attackSteps: AttackStep[] = [
  {
    id: "shock-receipt",
    timing: "Day 17 → 29",
    label: "Anchor receipt slips 12 days",
    effect: "Northstar acceptance is valid, but AP batching moves $880K past the test.",
    probability: "calibrated",
  },
  {
    id: "shock-reserve",
    timing: "Day 26",
    label: "Processor reserve rises $180K",
    effect: "A correlated payment-rail holdback diverts unrestricted cash before payroll.",
    probability: "calibrated",
  },
  {
    id: "shock-covenant",
    timing: "Day 28",
    label: "Covenant test advances two days",
    effect: "The aged invoice leaves the borrowing base and freezes the revolver before payroll.",
    probability: "contractual",
  },
];

const initialActions: ActionItem[] = [
  {
    id: "customer-prepay",
    title: "Buy 12 days from Northstar",
    owner: "Head of Finance",
    impact: "+$420K before test",
    deadline: "24 hours",
    guardrail: "Discount ≤0.8%; no early revenue recognition.",
    status: "ready",
  },
  {
    id: "draw-early",
    title: "Draw while eligibility is open",
    owner: "Treasurer",
    impact: "+$600K reachable",
    deadline: "Day 18 cutoff",
    guardrail: "Only lender-accepted settlement counts as cash.",
    status: "proposed",
  },
  {
    id: "capex-option",
    title: "Exercise reversible capex deferral",
    owner: "COO",
    impact: "+$185K preserved",
    deadline: "48 hours",
    guardrail: "Customer SLA and maintenance remain hard constraints.",
    status: "ready",
  },
];

const missionSteps = [
  {
    id: "scout",
    label: "SCOUT",
    title: "Find the weak cash node",
    instruction: "Move the timeline or inspect a receivable tower.",
  },
  {
    id: "raid",
    label: "RAID",
    title: "Release the MVB adversary",
    instruction: "Launch the red MVB raid inside the treasury city.",
  },
  {
    id: "counter",
    label: "COUNTERPLAY",
    title: "Commit one ledger-safe defense",
    instruction: "Simulate an action or negotiate an earlier settlement.",
  },
  {
    id: "contain",
    label: "CONTAIN",
    title: "Close the failure path",
    instruction: "Return to the city and contain the active raid.",
  },
] as const;

type RaidResponse = {
  source: "openai-responses" | "deterministic-fallback";
  model: string | null;
  warning?: string;
  brief: RaidBrief;
};

const baselinePath = simulatePath(DEMO_COMPANY, {
  seed: 20260718,
  stochasticMode: "none",
  includeShadowTail: true,
});

const raidPath = simulatePath(DEMO_COMPANY, {
  seed: 20260718,
  stochasticMode: "none",
  includeShadowTail: true,
  scenario: scenarioFromAttackVector({
    northstarDelayDays: 12,
    processorReserveIncreaseCents: 18000000,
    covenantAdvanceDays: 2,
  }),
});

function MetricCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  tone: "aqua" | "blue" | "gold" | "coral";
}) {
  return (
    <article className={"metric-card metric-card--" + tone}>
      <div className="metric-label">
        <i />
        {label}
      </div>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

function Timeline({ day, onChange }: { day: number; onChange: (value: number) => void }) {
  const events = [
    { day: 18, label: "Northstar", tone: "coral" },
    { day: 21, label: "BB test", tone: "gold" },
    { day: 28, label: "Payroll", tone: "ivory" },
    { day: 44, label: "Tax", tone: "blue" },
    { day: 72, label: "Renewal", tone: "aqua" },
  ];
  return (
    <section className="timeline" aria-label="91-day simulation timeline">
      <div className="timeline-head">
        <span>DAY <strong>{day}</strong> / 91</span>
        <span>timestamped settlement view</span>
      </div>
      <div className="timeline-events" aria-hidden="true">
        {events.map((event) => (
          <i
            key={event.label}
            className={"event-pin event-pin--" + event.tone}
            style={{ left: String((event.day / 91) * 100) + "%" }}
          >
            <small>{event.label}</small>
          </i>
        ))}
      </div>
      <input
        aria-label="Simulation day"
        type="range"
        min="0"
        max="91"
        value={day}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="shadow-tail">
        <span style={{ width: String((91 / 365) * 100) + "%" }} />
        <p>Day 92–365 shadow tail watches annual covenant and refinancing cliffs</p>
      </div>
    </section>
  );
}

function MissionHud({
  step,
  score,
  commandPoints,
  threat,
  onReset,
}: {
  step: number;
  score: number;
  commandPoints: number;
  threat: "DORMANT" | "CRITICAL" | "CONTAINED" | "SECURED";
  onReset: () => void;
}) {
  const complete = step >= missionSteps.length;
  const current = missionSteps[Math.min(step, missionSteps.length - 1)] ?? missionSteps[3];

  return (
    <section
      className={"mission-hud " + (complete ? "is-complete" : "")}
      id="mission"
      aria-live="polite"
      aria-label="Guided raid mission status"
    >
      <div className="mission-brief">
        <span>{complete ? "MISSION CLEARED" : `GUIDED RAID · ${step + 1}/4`}</span>
        <strong>{complete ? "Payroll runway secured" : current.title}</strong>
        <p>
          {complete
            ? "The verified failure path is closed. Replay to beat the score with a cheaper defense."
            : current.instruction}
        </p>
      </div>

      <ol className="mission-progress">
        {missionSteps.map((item, index) => (
          <li
            key={item.id}
            className={
              index < step ? "is-done" : index === step && !complete ? "is-current" : ""
            }
          >
            <i>{index < step ? "✓" : index + 1}</i>
            <span>
              <small>{item.label}</small>
              <strong>{item.title}</strong>
            </span>
          </li>
        ))}
      </ol>

      <div className="mission-scoreboard">
        <div>
          <span>SCORE</span>
          <strong>{score}</strong>
        </div>
        <div>
          <span>COMMAND</span>
          <strong>{commandPoints} CP</strong>
        </div>
        <div className={"threat threat--" + threat.toLowerCase()}>
          <span>THREAT</span>
          <strong>{threat}</strong>
        </div>
        <button type="button" onClick={onReset}>{complete ? "PLAY AGAIN" : "RESET"}</button>
      </div>
    </section>
  );
}

function RaidDirector({
  response,
  loading,
  onRun,
}: {
  response: RaidResponse | null;
  loading: boolean;
  onRun: () => void;
}) {
  return (
    <section className="raid-director card-surface">
      <div className="director-head">
        <div className="director-mark" aria-hidden="true">R</div>
        <div>
          <div className="panel-kicker">GPT-5.6 RAID DIRECTOR</div>
          <h2>Explain the weak point. Author the counterplay.</h2>
        </div>
        <span className="director-status"><i /> strict tools</span>
      </div>
      {!response ? (
        <div className="director-empty">
          <p>
            The model receives ledger-authoritative metrics, not raw permission to invent or
            move money. It returns a structured causal brief and bounded actions.
          </p>
          <button className="button button--coral" type="button" onClick={onRun} disabled={loading}>
            {loading ? "Reasoning across the twin…" : "Ask the Raid Director"}
          </button>
        </div>
      ) : (
        <div className="director-brief">
          <div className="brief-source">
            <span>{response.source === "openai-responses" ? "LIVE MODEL" : "DETERMINISTIC DEMO"}</span>
            <small>{response.model ?? "engine fallback"}</small>
          </div>
          <h3>{response.brief.headline}</h3>
          <ol>
            {response.brief.causalChain.map((item, index) => (
              <li key={item}>
                <span>{index + 1}</span>
                {item}
              </li>
            ))}
          </ol>
          <blockquote>
            <span>HIDDEN ASSUMPTION</span>
            {response.brief.hiddenAssumption}
          </blockquote>
          <div className="director-footer">
            <p>{response.brief.newWeakestPoint}</p>
            <button type="button" onClick={onRun} disabled={loading}>Re-run ↻</button>
          </div>
        </div>
      )}
    </section>
  );
}

function NegotiationModal({
  node,
  onClose,
  onAccept,
}: {
  node: ReceivableNode;
  onClose: () => void;
  onAccept: (probability: number, amount: number) => void;
}) {
  const [offer, setOffer] = useState("balanced");
  const offers = {
    balanced: { probability: 0.88, amount: 420000, label: "0.8% · $420K by day 16" },
    aggressive: { probability: 0.94, amount: 680000, label: "1.2% · $680K by day 14" },
    relational: { probability: 0.81, amount: 310000, label: "No discount · split settlement" },
  };
  const selected = offers[offer as keyof typeof offers];
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="negotiation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="negotiation-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close">×</button>
        <div className="npc-row">
          <div className="npc-avatar">NH</div>
          <div>
            <span>COUNTERPARTY NPC · CUSTOMER CFO</span>
            <h2 id="negotiation-title">{node.customer}</h2>
          </div>
        </div>
        <div className="npc-message">
          “Acceptance is complete. Our next AP batch is late, but I can sponsor one exception if
          your proposal is narrow and documented.”
        </div>
        <fieldset className="offer-grid">
          <legend>Choose a bounded offer</legend>
          {Object.entries(offers).map(([id, item]) => (
            <label key={id} className={offer === id ? "is-selected" : ""}>
              <input
                type="radio"
                name="offer"
                value={id}
                checked={offer === id}
                onChange={() => setOffer(id)}
              />
              <strong>{item.label}</strong>
              <span>Settlement confidence {Math.round(item.probability * 100)}%</span>
            </label>
          ))}
        </fieldset>
        <div className="negotiation-impact">
          <span>SIMULATED RESPONSE</span>
          <strong>Likely accept</strong>
          <p>
            Pulls {usd.format(selected.amount)} into the covenant window. Nothing is booked until
            signed and settled.
          </p>
        </div>
        <button
          className="button button--coral button--full"
          type="button"
          onClick={() => onAccept(selected.probability, selected.amount)}
        >
          Add offer to fortified branch
        </button>
      </section>
    </div>
  );
}

export function TreasuryRaidClient() {
  const [branch, setBranch] = useState<WorldBranch>("baseline");
  const [day, setDay] = useState(12);
  const [raidActive, setRaidActive] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [missionStep, setMissionStep] = useState(0);
  const [selectedId, setSelectedId] = useState(initialReceivables[0].id);
  const [receivables, setReceivables] = useState(initialReceivables);
  const [actions, setActions] = useState(initialActions);
  const [response, setResponse] = useState<RaidResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [negotiating, setNegotiating] = useState(false);

  const profile = profiles[branch];
  const selected = receivables.find((item) => item.id === selectedId) ?? receivables[0];
  const path = raidActive ? raidPath : baselinePath;
  const dayState = path.days[Math.max(0, day - 1)] ?? path.days[0];
  const branchLiquidityAdjustment =
    branch === "fortified" ? 785000 : branch === "efficient" ? -120000 : 0;
  const availableLiquidity = Math.max(
    0,
    dayState.availableLiquidityCents / 100 + branchLiquidityAdjustment,
  );
  const survival = raidActive ? profile.raidSurvival : profile.survival;
  const headroom =
    profile.headroom - (raidActive ? (branch === "baseline" ? 0.48875 : 0.05) : 0);
  const liquidityRatio = Math.max(0.05, Math.min(1, availableLiquidity / 2300000));
  const failureDay = branch === "baseline" ? 28 : 61;
  const simulatedActions = actions.filter((item) => item.status === "simulated").length;
  const commandPoints = Math.max(0, 3 - simulatedActions);
  const score = Math.max(
    0,
    Math.round(
      survival * 500 + Math.max(headroom, 0) * 260 + profile.distance * 70 -
        profile.carryingCost / 2000,
    ),
  );
  const threat: "DORMANT" | "CRITICAL" | "CONTAINED" | "SECURED" =
    missionStep >= missionSteps.length
      ? "SECURED"
      : raidActive
        ? branch === "baseline"
          ? "CRITICAL"
          : "CONTAINED"
        : "DORMANT";

  const metricPayload = useMemo(
    () => ({
      availableLiquidity,
      minimumLiquidity: raidActive && branch === "baseline" ? -180000 : availableLiquidity * 0.18,
      minimumLiquidityDay: raidActive ? failureDay : profile.minDay,
      survivalProbability: survival,
      covenantHeadroom: headroom,
      resilienceDistance: profile.distance,
      expectedShortfall:
        raidActive && branch === "baseline" ? 475840.47 : profile.shortfall,
    }),
    [
      availableLiquidity,
      raidActive,
      branch,
      failureDay,
      profile.minDay,
      profile.distance,
      profile.shortfall,
      survival,
      headroom,
    ],
  );

  function startGuidedRaid() {
    setGameStarted(true);
    setMissionStep(0);
    setBranch("baseline");
    setDay(12);
    setRaidActive(false);
    setSelectedId(initialReceivables[0].id);
    setReceivables(initialReceivables);
    setActions(initialActions);
    setResponse(null);
    setNegotiating(false);
    window.requestAnimationFrame(() => {
      document.getElementById("mission")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function scoutDay(value: number) {
    setDay(value);
    if (gameStarted && value !== 12) setMissionStep((current) => Math.max(current, 1));
  }

  function scoutNode(id: string) {
    setSelectedId(id);
    if (gameStarted) setMissionStep((current) => Math.max(current, 1));
  }

  async function runDirector() {
    setLoading(true);
    setRaidActive(true);
    if (gameStarted) setMissionStep((current) => Math.max(current, 2));
    setDay((value) => Math.max(value, 21));
    try {
      const request = await fetch("/api/raid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch,
          day: Math.max(day, 21),
          metrics: metricPayload,
          activeShocks: attackSteps.map((step, index) => ({
            id: step.id,
            label: step.label,
            magnitude: index === 0 ? 12 : index === 1 ? 180000 : 2,
            onsetDay: [17, 26, 28][index],
            evidence: index === 2 ? "expert" : "calibrated",
          })),
          selectedReceivable: selected,
          constraints: [
            "Payroll cannot be delayed",
            "No cross-entity cash netting",
            "Only settled lender funds count as cash",
          ],
        }),
      });
      const data = (await request.json()) as RaidResponse;
      setResponse(data);
    } catch {
      setResponse(null);
    } finally {
      setLoading(false);
    }
  }

  function launchRaid() {
    const next = !raidActive;
    setRaidActive(next);
    if (gameStarted) {
      if (next) setMissionStep((current) => Math.max(current, 2));
      if (!next && branch === "fortified") {
        setMissionStep((current) => (current >= 3 ? 4 : current));
      }
    }
    setDay((value) => (value < 17 ? 21 : value));
    setResponse(null);
  }

  function simulateAction(id: string) {
    setBranch("fortified");
    setActions((items) =>
        items.map((item) => (item.id === id ? { ...item, status: "simulated" as const } : item)),
    );
    if (gameStarted) setMissionStep((current) => Math.max(current, 3));
  }

  function acceptOffer(probability: number, amount: number) {
    setReceivables((items) =>
      items.map((item) =>
        item.id === selectedId
          ? { ...item, paymentProbability: probability, status: "watch" as const }
          : item,
      ),
    );
    setActions((items) =>
      items.map((item) =>
        item.id === "customer-prepay"
          ? {
              ...item,
              status: "simulated" as const,
              impact: "+" + usd.format(amount) + " before test",
            }
          : item,
      ),
    );
    setBranch("fortified");
    if (gameStarted) setMissionStep((current) => Math.max(current, 3));
    setNegotiating(false);
  }

  function toggleTheme() {
    const root = document.documentElement;
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem("treasury-raid-theme", nextTheme);
    } catch {
      // The theme still switches when browser storage is unavailable.
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Treasury Raid home">
          <span className="brand-mark" aria-hidden="true">TR</span>
          <span>
            <strong>TREASURY RAID</strong>
            <small>THE LIVING RUNWAY</small>
          </span>
        </a>
        <nav aria-label="Primary">
          <a href="#play">How to play</a>
          <a href="#twin">Twin</a>
          <a href="#attack">Attack lab</a>
          <a href="#actions">Action pack</a>
          <a href="#audit">Audit</a>
        </nav>
        <div className="topbar-actions">
          <div className="system-status">
            <span><i /> ENGINE AUTHORITATIVE</span>
            <small>RUN TR-91-A7F2</small>
          </div>
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label="Switch between light and dark color themes"
            title="Switch color theme"
          >
            <span className="theme-toggle-glyph" aria-hidden="true"><i /></span>
            <span className="theme-label theme-label--light">LIGHT</span>
            <span className="theme-label theme-label--dark">DARK</span>
          </button>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span>91-DAY CORPORATE LIQUIDITY TWIN</span><i /></div>
          <h1>Find the smallest chain<br />that can break the company.</h1>
          <p>
            A playable treasury war room where every tower is a contract, every waterline is
            reachable cash, and every defense is tested against an adversarial future.
          </p>
        </div>
        <div className="hero-controls">
          <button className="mission-launcher" type="button" onClick={startGuidedRaid}>
            <span>NEW GUIDED MISSION</span>
            <strong>Stop the Day 28 payroll breach</strong>
            <small>4 moves · approximately 4 minutes</small>
            <i aria-hidden="true">START →</i>
          </button>
          <div className="branch-switcher" role="group" aria-label="Simulation branch">
            {(Object.keys(profiles) as WorldBranch[]).map((id) => (
              <button
                type="button"
                key={id}
                className={branch === id ? "is-active" : ""}
                onClick={() => {
                  setBranch(id);
                  setResponse(null);
                }}
              >
                <span>{profiles[id].label}</span>
                <small>{id === "baseline" ? "LIVE" : "BRANCH"}</small>
              </button>
            ))}
          </div>
          <BranchLegend branch={branch} />
        </div>
      </section>

      <section className="play-loop" id="play" aria-labelledby="play-loop-title">
        <div className="play-loop-intro">
          <span>RAID PROTOCOL</span>
          <h2 id="play-loop-title">Break the runway. Then beat your own attack.</h2>
          <p>
            Your score is not points. It is survival probability, covenant air and the smallest
            shock budget still capable of causing a hard failure.
          </p>
        </div>
        <ol>
          <li>
            <span>01 · SCOUT</span>
            <strong>Read the battlefield</strong>
            <p>Scrub 91 days and inspect contract towers for timing and evidence risk.</p>
          </li>
          <li>
            <span>02 · RAID</span>
            <strong>Release the adversary</strong>
            <p>Launch MVB to reveal the smallest verified chain that can break payroll.</p>
          </li>
          <li>
            <span>03 · COUNTERPLAY</span>
            <strong>Spend optionality</strong>
            <p>Negotiate, draw or defer on a fortified branch without corrupting the ledger.</p>
          </li>
          <li>
            <span>04 · WIN</span>
            <strong>Erase the certificate</strong>
            <p>Contain failure while improving survival, headroom and resilience distance.</p>
          </li>
        </ol>
        <button className="play-loop-cta" type="button" onClick={startGuidedRaid}>
          ENTER WAR ROOM <span aria-hidden="true">↓</span>
        </button>
      </section>

      {gameStarted && (
        <MissionHud
          step={missionStep}
          score={score}
          commandPoints={commandPoints}
          threat={threat}
          onReset={startGuidedRaid}
        />
      )}

      <section className="metric-ribbon" aria-label="Treasury metrics">
        <MetricCard
          label="REACHABLE LIQUIDITY"
          value={usd.format(availableLiquidity)}
          detail="settled + eligible, no double count"
          tone="aqua"
        />
        <MetricCard
          label="91-DAY SURVIVAL"
          value={String((survival * 100).toFixed(1)) + "%"}
          detail="2,000 correlated paths"
          tone="blue"
        />
        <MetricCard
          label="COVENANT HEADROOM"
          value={String(Math.round(headroom * 100)) + "%"}
          detail="versioned minimum-liquidity test"
          tone={headroom < 0 ? "coral" : "gold"}
        />
        <MetricCard
          label="RESILIENCE DISTANCE"
          value={profile.distance.toFixed(1)}
          detail="shock budget to first hard failure"
          tone={profile.distance < 2 ? "coral" : "aqua"}
        />
      </section>

      <section className="twin-section" id="twin">
        <Timeline day={day} onChange={scoutDay} />
        <div className="twin-layout">
          <div
            className={
              "world-frame " +
              (gameStarted && (missionStep === 0 || missionStep === 1 || missionStep === 3)
                ? "is-mission-target"
                : "")
            }
          >
            <div className="world-toolbar">
              <span><i /> SEMANTIC 3D TWIN</span>
              <div>
                <button
                  type="button"
                  className={
                    (raidActive ? "is-active " : "") +
                    (gameStarted && (missionStep === 1 || missionStep === 3)
                      ? "is-guided-target"
                      : "")
                  }
                  onClick={launchRaid}
                >
                  {raidActive ? "Contain raid" : "Launch MVB raid"}
                </button>
              </div>
            </div>
            {gameStarted && missionStep < 4 && (
              <div className="world-mission-prompt">
                <span>NEXT MOVE</span>
                <strong>{missionSteps[missionStep].instruction}</strong>
              </div>
            )}
            <SafeTreasuryWorld
              receivables={receivables}
              selectedId={selectedId}
              onSelect={scoutNode}
              day={day}
              branch={branch}
              raidActive={raidActive}
              liquidityRatio={liquidityRatio}
              covenantHeadroomRatio={Math.max(0.03, headroom)}
            />
            <div className="world-legend">
              <span><i className="legend-cash" /> cash / healthy</span>
              <span><i className="legend-watch" /> timing risk</span>
              <span><i className="legend-fail" /> failure path</span>
            </div>
          </div>
          <NodeDossier node={selected} day={day} onNegotiate={() => setNegotiating(true)} />
        </div>
      </section>

      <section className="attack-grid" id="attack">
        <AttackCertificate
          active={raidActive && branch === "baseline"}
          steps={attackSteps}
          distance={profile.distance}
          failureDay={failureDay}
        />
        <RaidDirector response={response} loading={loading} onRun={runDirector} />
      </section>

      <div id="actions" className={gameStarted && missionStep === 2 ? "is-mission-target" : ""}>
        <ActionPack actions={actions} onSimulate={simulateAction} />
      </div>

      <section className="model-strip">
        <div>
          <span>STATE MODEL</span>
          <strong>Event-sourced, double-entry</strong>
        </div>
        <i />
        <div>
          <span>UNCERTAINTY</span>
          <strong>Correlated timing + severity</strong>
        </div>
        <i />
        <div>
          <span>FAILURE ORACLE</span>
          <strong>Cash · covenant · settlement</strong>
        </div>
        <i />
        <div>
          <span>DECISION RULE</span>
          <strong>Hard constraints, then NPV</strong>
        </div>
      </section>

      <div id="audit">
        <AuditTable receivables={receivables} selectedId={selectedId} onSelect={scoutNode} />
      </div>

      <footer>
        <div className="brand brand--footer">
          <span className="brand-mark">TR</span>
          <span><strong>TREASURY RAID</strong><small>THE LIVING RUNWAY</small></span>
        </div>
        <p>
          Simulation is decision support, not a bank balance. Ledger, covenant formula versions,
          evidence lineage and model provenance are retained for every branch.
        </p>
        <div className="creator-credit">
          <span>BUILD WEEK · FINTECH / WORK &amp; PRODUCTIVITY</span>
          <a href="https://github.com/6ZLeo" target="_blank" rel="me noopener noreferrer">
            Designed &amp; built by <strong>ZLeo</strong> ↗
          </a>
        </div>
      </footer>

      {negotiating && (
        <NegotiationModal node={selected} onClose={() => setNegotiating(false)} onAccept={acceptOffer} />
      )}
    </main>
  );
}
