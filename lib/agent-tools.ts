import { z } from "zod";

export const BranchIdSchema = z.enum(["baseline", "fortified", "efficient"]);

export const TwinMetricSchema = z.object({
  availableLiquidity: z.number(),
  minimumLiquidity: z.number(),
  minimumLiquidityDay: z.number().int().min(0).max(365),
  survivalProbability: z.number().min(0).max(1),
  covenantHeadroom: z.number(),
  resilienceDistance: z.number().nonnegative(),
  expectedShortfall: z.number(),
});

export const ShockSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  magnitude: z.number(),
  onsetDay: z.number().int().min(0).max(365),
  evidence: z.enum(["observed", "calibrated", "expert", "hypothetical"]),
});

export const RaidDirectorInputSchema = z.object({
  branch: BranchIdSchema,
  day: z.number().int().min(0).max(365),
  metrics: TwinMetricSchema,
  activeShocks: z.array(ShockSchema).max(12),
  selectedReceivable: z
    .object({
      id: z.string(),
      customer: z.string(),
      amount: z.number(),
      dueDay: z.number().int(),
      paymentProbability: z.number().min(0).max(1),
      evidenceConfidence: z.number().min(0).max(1),
    })
    .nullable()
    .optional(),
  constraints: z.array(z.string()).max(12).default([]),
});

const ActionSchema = z.object({
  id: z.string(),
  owner: z.string(),
  deadline: z.string(),
  action: z.string(),
  cashImpact: z.string(),
  dependency: z.string(),
  guardrail: z.string(),
});

export const RaidBriefSchema = z.object({
  verdict: z.enum(["stable", "exposed", "breach"]),
  headline: z.string(),
  causalChain: z.array(z.string()).min(2).max(6),
  hiddenAssumption: z.string(),
  recommendedActions: z.array(ActionSchema).min(2).max(5),
  newWeakestPoint: z.string(),
  evidenceCaveat: z.string(),
});

export type RaidDirectorInput = z.infer<typeof RaidDirectorInputSchema>;
export type RaidBrief = z.infer<typeof RaidBriefSchema>;

type StrictFunctionTool = {
  type: "function";
  name: string;
  description: string;
  strict: true;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: false;
  };
};

export const TREASURY_TOOL_CONTRACTS: StrictFunctionTool[] = [
  {
    type: "function",
    name: "get_twin_summary",
    description:
      "Return ledger-authoritative liquidity, covenant, survival and data-quality metrics for one immutable simulation run.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        runId: { type: "string" },
        asOfDay: { type: "integer", minimum: 0, maximum: 365 },
      },
      required: ["runId", "asOfDay"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "inspect_receivable",
    description:
      "Inspect one receivable's amount, payment-time distribution, dispute state, evidence lineage and downstream covenant path.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        runId: { type: "string" },
        receivableId: { type: "string" },
      },
      required: ["runId", "receivableId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "run_scenario",
    description:
      "Create a simulation-only branch with bounded shocks and actions. This never mutates real balances or executes money movement.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        parentRunId: { type: "string" },
        shockIds: {
          type: "array",
          items: { type: "string" },
          maxItems: 12,
        },
        actionIds: {
          type: "array",
          items: { type: "string" },
          maxItems: 12,
        },
        seed: { type: "integer" },
      },
      required: ["parentRunId", "shockIds", "actionIds", "seed"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "check_covenant",
    description:
      "Evaluate a versioned covenant formula against a simulation path and return headroom, test date, evidence and any draw-freeze effect.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        runId: { type: "string" },
        facilityId: { type: "string" },
        testDay: { type: "integer", minimum: 0, maximum: 365 },
      },
      required: ["runId", "facilityId", "testDay"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "compare_branches",
    description:
      "Compare immutable branches on hard failures, liquidity, expected shortfall, resilience distance, NPV cost and relationship guardrails.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        runIds: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 5,
        },
      },
      required: ["runIds"],
      additionalProperties: false,
    },
  },
];

export function createFallbackRaidBrief(input: RaidDirectorInput): RaidBrief {
  const breached =
    input.metrics.minimumLiquidity < 0 || input.metrics.covenantHeadroom < 0;
  const selected = input.selectedReceivable;
  const customer = selected?.customer ?? "the concentrated enterprise customer";
  const amount = selected
    ? "$" + Math.round(selected.amount / 1_000).toLocaleString() + "k"
    : "the largest receipt";

  return {
    verdict: breached ? "breach" : "exposed",
    headline: breached
      ? "A timing chain reaches a hard breach on day " +
        input.metrics.minimumLiquidityDay +
        "."
      : "The runway survives, but one correlated timing chain remains inside the defensive perimeter.",
    causalChain: [
      customer + " shifts " + amount + " beyond the covenant observation window.",
      "The processor raises its reserve while the receipt is still in transit.",
      "Borrowing-base availability contracts before payroll settlement.",
      breached
        ? "Available liquidity crosses zero on day " +
          input.metrics.minimumLiquidityDay +
          "."
        : "The remaining buffer becomes dependent on one unverified assumption.",
    ],
    hiddenAssumption:
      "The weekly view assumes cash arriving later in the week can fund obligations that settle earlier.",
    recommendedActions: [
      {
        id: "action-customer-prepay",
        owner: "Head of Finance",
        deadline: "Within 24 hours",
        action:
          "Offer a bounded 0.8% discount for a documented partial prepayment before the covenant test.",
        cashImpact: "Pulls $420k into the protected settlement window.",
        dependency: "Customer CFO approval and signed amendment.",
        guardrail: "Discount cost capped; no automatic revenue recognition.",
      },
      {
        id: "action-draw-early",
        owner: "Treasurer",
        deadline: "Before day 18 cutoff",
        action:
          "Submit an early revolver draw while eligibility and borrowing-base headroom remain valid.",
        cashImpact: "Adds up to $600k reachable cash subject to lender acceptance.",
        dependency: "Covenant certificate and draw notice.",
        guardrail: "Term sheet or verbal consent is not treated as settled cash.",
      },
      {
        id: "action-capex-option",
        owner: "COO",
        deadline: "Within 48 hours",
        action:
          "Exercise the reversible option to defer the non-maintenance data-center expansion.",
        cashImpact: "Preserves $185k without interrupting contracted service.",
        dependency: "Vendor cancellation window.",
        guardrail: "Maintenance capacity and customer SLAs remain hard constraints.",
      },
    ],
    newWeakestPoint:
      "After this defense, the minimum cut moves from customer timing to cloud-supplier concentration.",
    evidenceCaveat:
      "This brief is deterministic fallback guidance. Live GPT-5.6 analysis requires OPENAI_API_KEY; ledger and covenant numbers remain engine-authoritative in both modes.",
  };
}
