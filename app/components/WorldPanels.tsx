"use client";

import type { ReceivableNode, WorldBranch } from "./TreasuryWorld";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export type AttackStep = {
  id: string;
  timing: string;
  label: string;
  effect: string;
  probability: string;
};

export type ActionItem = {
  id: string;
  title: string;
  owner: string;
  impact: string;
  deadline: string;
  guardrail: string;
  status: "ready" | "proposed" | "simulated";
};

export function NodeDossier({
  node,
  day,
  onNegotiate,
}: {
  node: ReceivableNode;
  day: number;
  onNegotiate?: () => void;
}) {
  const overdue = Math.max(0, day - node.dueDay);
  return (
    <section className="dossier card-surface" aria-labelledby="dossier-title">
      <div className="panel-kicker">SELECTED CASH NODE</div>
      <div className="dossier-heading">
        <div>
          <h2 id="dossier-title">{node.customer}</h2>
          <p>Invoice {node.id}</p>
        </div>
        <span className={"risk-chip risk-chip--" + node.status}>{node.status}</span>
      </div>
      <div className="dossier-amount">{usd.format(node.amount)}</div>
      <div className="probability-track" aria-label="Payment probability">
        <span style={{ width: String(node.paymentProbability * 100) + "%" }} />
      </div>
      <dl className="dossier-grid">
        <div>
          <dt>Payment probability</dt>
          <dd>{Math.round(node.paymentProbability * 100)}%</dd>
        </div>
        <div>
          <dt>Evidence confidence</dt>
          <dd>{Math.round(node.evidenceConfidence * 100)}%</dd>
        </div>
        <div>
          <dt>Contract due</dt>
          <dd>Day {node.dueDay}</dd>
        </div>
        <div>
          <dt>Current state</dt>
          <dd>{overdue > 0 ? String(overdue) + "d overdue" : "Not yet due"}</dd>
        </div>
      </dl>
      <div className="evidence-box">
        <span>Evidence trail</span>
        <p>ERP invoice · signed acceptance · payer email · bank settlement history</p>
      </div>
      {onNegotiate && (
        <button className="button button--light button--full" type="button" onClick={onNegotiate}>
          Open CFO negotiation
          <span aria-hidden="true">↗</span>
        </button>
      )}
    </section>
  );
}

export function AttackCertificate({
  active,
  steps,
  distance,
  failureDay,
}: {
  active: boolean;
  steps: AttackStep[];
  distance: number;
  failureDay: number;
}) {
  return (
    <section className={"attack-certificate card-surface " + (active ? "is-active" : "")}>
      <div className="certificate-head">
        <div>
          <div className="panel-kicker">MINIMUM VIABLE BANKRUPTCY</div>
          <h2>{active ? "Attack certificate found" : "Adversarial path is contained"}</h2>
        </div>
        <div className="resilience-orb">
          <small>distance</small>
          <strong>{distance.toFixed(1)}</strong>
        </div>
      </div>
      <p className="certificate-summary">
        {active
          ? "Three individually plausible shocks form the shortest verified chain to a hard liquidity failure."
          : "The current branch survives every searched shock chain within the raid budget."}
      </p>
      <ol className="attack-chain">
        {steps.map((step, index) => (
          <li key={step.id}>
            <span className="chain-number">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <strong>{step.label}</strong>
              <p>{step.effect}</p>
            </div>
            <div className="chain-meta">
              <span>{step.timing}</span>
              <small>{step.probability}</small>
            </div>
          </li>
        ))}
      </ol>
      <div className="certificate-proof">
        <span>VERIFIED FAILURE BOUNDARY</span>
        <strong>Day {failureDay} · payroll settlement window</strong>
        <small>Removing any single shock prevents failure. Certificate is 1-minimal.</small>
      </div>
    </section>
  );
}

export function ActionPack({
  actions,
  onSimulate,
}: {
  actions: ActionItem[];
  onSimulate?: (id: string) => void;
}) {
  return (
    <section className="action-pack card-surface">
      <div className="section-title">
        <div>
          <div className="panel-kicker">EXECUTABLE ACTION PACK</div>
          <h2>Countermoves with owners and guardrails</h2>
        </div>
        <span className="verified-chip">ledger-safe</span>
      </div>
      <div className="action-list">
        {actions.map((action) => (
          <article key={action.id} className="action-card">
            <div className="action-state">
              <i className={"state-dot state-dot--" + action.status} />
              {action.status}
            </div>
            <h3>{action.title}</h3>
            <dl>
              <div>
                <dt>Owner</dt>
                <dd>{action.owner}</dd>
              </div>
              <div>
                <dt>Expected lift</dt>
                <dd>{action.impact}</dd>
              </div>
              <div>
                <dt>Decision by</dt>
                <dd>{action.deadline}</dd>
              </div>
            </dl>
            <p className="guardrail">{action.guardrail}</p>
            {onSimulate && (
              <button type="button" onClick={() => onSimulate(action.id)}>
                Simulate on branch <span aria-hidden="true">→</span>
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export function AuditTable({
  receivables,
  selectedId,
  onSelect,
}: {
  receivables: ReceivableNode[];
  selectedId: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <section className="audit-table card-surface" aria-labelledby="audit-table-title">
      <div className="section-title">
        <div>
          <div className="panel-kicker">2D AUDIT MODE</div>
          <h2 id="audit-table-title">Receivables evidence register</h2>
        </div>
        <span className="table-count">{receivables.length} nodes</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Node</th>
              <th>Counterparty</th>
              <th>Amount</th>
              <th>Due</th>
              <th>Probability</th>
              <th>Confidence</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {receivables.map((item) => (
              <tr
                key={item.id}
                className={selectedId === item.id ? "is-selected" : ""}
                onClick={onSelect ? () => onSelect(item.id) : undefined}
              >
                <td>{onSelect ? <button type="button">{item.id}</button> : item.id}</td>
                <td>{item.customer}</td>
                <td>{usd.format(item.amount)}</td>
                <td>Day {item.dueDay}</td>
                <td>{Math.round(item.paymentProbability * 100)}%</td>
                <td>{Math.round(item.evidenceConfidence * 100)}%</td>
                <td><span className={"risk-chip risk-chip--" + item.status}>{item.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function BranchLegend({ branch }: { branch: WorldBranch }) {
  const copy: Record<WorldBranch, string> = {
    baseline: "Current operating policy",
    fortified: "Survival-first counterfactual",
    efficient: "Lower carry-cost counterfactual",
  };
  return (
    <div className={"branch-legend branch-legend--" + branch}>
      <i />
      <span>{copy[branch]}</span>
    </div>
  );
}
