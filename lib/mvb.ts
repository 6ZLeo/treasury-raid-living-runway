import { DEMO_COMPANY, type Cents, type DemoCompany } from "./demo-data";
import {
  simulatePath,
  type CashEvent,
  type RaidScenario,
  type SimulationPath,
} from "./simulation";

export interface AttackVector {
  northstarDelayDays: number;
  processorReserveIncreaseCents: Cents;
  /** Number of days that the contractual test is advanced. */
  covenantAdvanceDays: number;
}

export interface MvbSearchOptions {
  company?: DemoCompany;
  seed?: number | string;
  /** The search is exhaustive over these finite, disclosed action spaces. */
  delayDays?: readonly number[];
  reserveIncreaseCents?: readonly Cents[];
  covenantAdvanceDays?: readonly number[];
  /**
   * Critical-service breach deadline.  The demo asks the reverse-stress
   * question "what is the least severe credible route to miss day-28 payroll?"
   * rather than allowing a later, unrelated tail failure to win the search.
   */
  failureByDay?: number;
  /** Merge a non-attack scenario, for example an industry-specific stress. */
  baseScenario?: RaidScenario;
}

export interface MinimalityCheck {
  lever: "northstarDelayDays" | "processorReserveIncreaseCents" | "covenantAdvanceDays";
  removedValue: number;
  survivesPrimaryHorizonWithoutLever: boolean;
  avoidsTargetBreachWithoutLever: boolean;
  firstPaymentDefaultDayWithoutLever?: number;
  minimumNetLiquidityWithoutLeverCents: Cents;
}

export interface AttackCertificate {
  searchScope: string;
  rootCauseChain: string[];
  failureDay: number;
  paymentShortfallCents: Cents;
  firstCovenantFreezeDay?: number;
  collectionDay: number;
  northstarEligibleAtCovenantTest: boolean;
  covenantLiquidityAtFreezeCents?: Cents;
  minimumNetLiquidityCents: Cents;
  deletionChecks: MinimalityCheck[];
  minimalityVerified: boolean;
}

export interface MvbResult {
  vector: AttackVector;
  scenario: RaidScenario;
  plausibilityCost: number;
  simulation: SimulationPath;
  certificate: AttackCertificate;
  candidatesEvaluated: number;
}

const DEFAULT_DELAY_DAYS = [0, 4, 8, 12, 16, 20] as const;
const DEFAULT_RESERVE_INCREASE_CENTS = [
  0,
  5_000_000,
  10_000_000,
  15_000_000,
  18_000_000,
  20_000_000,
  22_000_000,
] as const;
const DEFAULT_COVENANT_ADVANCE_DAYS = [0, 1, 2, 3] as const;

const vectorsEqual = (left: AttackVector, right: AttackVector): boolean =>
  left.northstarDelayDays === right.northstarDelayDays &&
  left.processorReserveIncreaseCents === right.processorReserveIncreaseCents &&
  left.covenantAdvanceDays === right.covenantAdvanceDays;

/**
 * A transparent plausibility penalty.  It is not a probability: it simply
 * orders feasible raids by less severe / less assumption-heavy shocks.
 */
export function attackPlausibilityCost(vector: AttackVector): number {
  return (
    vector.northstarDelayDays / 12 +
    (vector.processorReserveIncreaseCents / 22_000_000) * 0.9 +
    (vector.covenantAdvanceDays / 3) * 0.6
  );
}

export function scenarioFromAttackVector(
  vector: AttackVector,
  baseScenario: RaidScenario = {},
): RaidScenario {
  return {
    ...baseScenario,
    id: "mvb-candidate",
    label: "Minimum viable bankruptcy candidate",
    customerDelayDays: {
      ...(baseScenario.customerDelayDays ?? {}),
      "northstar-industrial": vector.northstarDelayDays,
    },
    processorReserveIncreaseCents:
      (baseScenario.processorReserveIncreaseCents ?? 0) + vector.processorReserveIncreaseCents,
    covenantTestShiftDays:
      (baseScenario.covenantTestShiftDays ?? 0) - vector.covenantAdvanceDays,
  };
}

function deterministicPath(
  company: DemoCompany,
  scenario: RaidScenario,
  seed: number | string | undefined,
): SimulationPath {
  return simulatePath(company, {
    seed,
    scenario,
    stochasticMode: "none",
    includeShadowTail: false,
    autoDrawRevolver: true,
  });
}

function activeLevers(vector: AttackVector): Array<keyof AttackVector> {
  return (Object.keys(vector) as Array<keyof AttackVector>).filter((key) => vector[key] > 0);
}

function removeLever(vector: AttackVector, lever: keyof AttackVector): AttackVector {
  return { ...vector, [lever]: 0 };
}

function firstDefaultEvent(path: SimulationPath, failureByDay: number): CashEvent | undefined {
  return path.paymentDefaultEvents.find((event) => event.day <= failureByDay);
}

function buildCertificate(
  company: DemoCompany,
  vector: AttackVector,
  simulation: SimulationPath,
  options: Required<Pick<MvbSearchOptions, "delayDays" | "reserveIncreaseCents" | "covenantAdvanceDays">> &
    Required<Pick<MvbSearchOptions, "failureByDay">> & Pick<MvbSearchOptions, "seed" | "baseScenario">,
): AttackCertificate {
  const defaultEvent = firstDefaultEvent(simulation, options.failureByDay);
  if (!defaultEvent?.paymentShortfallCents) {
    throw new Error("Cannot issue an MVB certificate without a primary-horizon payment default.");
  }
  const freezeDay = simulation.firstCovenantFreezeDay;
  const freezeState = freezeDay ? simulation.days.find((state) => state.day === freezeDay) : undefined;
  const northstar = company.receivables.find(
    (receivable) => receivable.customerId === "northstar-industrial",
  );
  if (!northstar) {
    throw new Error("MVB search requires the Northstar receivable in the supplied company.");
  }
  const collectionDay = simulation.collectionDays[northstar.id];
  const deletionChecks: MinimalityCheck[] = activeLevers(vector).map((lever) => {
    const without = removeLever(vector, lever);
    const withoutPath = deterministicPath(
      company,
      scenarioFromAttackVector(without, options.baseScenario),
      options.seed,
    );
    return {
      lever,
      removedValue: vector[lever],
      survivesPrimaryHorizonWithoutLever: withoutPath.survivesPrimaryHorizon,
      avoidsTargetBreachWithoutLever: firstDefaultEvent(withoutPath, options.failureByDay) === undefined,
      ...(withoutPath.firstPaymentDefaultDay
        ? { firstPaymentDefaultDayWithoutLever: withoutPath.firstPaymentDefaultDay }
        : {}),
      minimumNetLiquidityWithoutLeverCents: withoutPath.minimumNetLiquidityCents,
    };
  });
  const rootCauseChain = [
    `Northstar's $${(northstar.amountCents / 100).toLocaleString("en-US")} collection moves from day ${northstar.dueDay} to day ${collectionDay}.`,
    `At the advanced covenant test, the invoice is ${northstar.ageAtStartDays + (freezeDay ?? 0)} days old and no longer supports the borrowing base.`,
    `The processor reserve diverts $${(vector.processorReserveIncreaseCents / 100).toLocaleString("en-US")} of unrestricted cash before payroll.`,
    "The springing minimum-liquidity covenant freezes new revolver draws before the payroll payment order.",
    `Payroll cannot settle in full on day ${defaultEvent.day}; the payment shortfall is $${(defaultEvent.paymentShortfallCents / 100).toLocaleString("en-US")}.`,
  ];
  return {
    searchScope: `Exhaustive product grid to a day-${options.failureByDay} critical-payment breach: delay=[${options.delayDays.join(",")}], reserve cents=[${options.reserveIncreaseCents.join(",")}], covenant advance=[${options.covenantAdvanceDays.join(",")}].`,
    rootCauseChain,
    failureDay: defaultEvent.day,
    paymentShortfallCents: defaultEvent.paymentShortfallCents,
    ...(freezeDay ? { firstCovenantFreezeDay: freezeDay } : {}),
    collectionDay,
    northstarEligibleAtCovenantTest: (freezeState?.eligibleReceivablesCents ?? 0) >= northstar.amountCents,
    ...(freezeState?.covenantEvent
      ? { covenantLiquidityAtFreezeCents: freezeState.covenantEvent.testLiquidityCents }
      : {}),
    minimumNetLiquidityCents: simulation.minimumNetLiquidityCents,
    deletionChecks,
    minimalityVerified: deletionChecks.length > 0 && deletionChecks.every((check) => check.avoidsTargetBreachWithoutLever),
  };
}

/**
 * Finds the least severe failure route in a disclosed finite attack space.
 * This is deliberately called "best-known", not globally minimal: a real
 * deployment should add industry-specific levers and probability calibration.
 */
export function findMinimumViableBankruptcy(options: MvbSearchOptions = {}): MvbResult | undefined {
  const company = options.company ?? DEMO_COMPANY;
  const delayDays = [...(options.delayDays ?? DEFAULT_DELAY_DAYS)].sort((left, right) => left - right);
  const reserveIncreaseCents = [...(options.reserveIncreaseCents ?? DEFAULT_RESERVE_INCREASE_CENTS)].sort(
    (left, right) => left - right,
  );
  const covenantAdvanceDays = [...(options.covenantAdvanceDays ?? DEFAULT_COVENANT_ADVANCE_DAYS)].sort(
    (left, right) => left - right,
  );
  const failureByDay = Math.min(company.horizonDays, Math.max(1, options.failureByDay ?? 28));
  const allVectors: AttackVector[] = [];
  for (const delay of delayDays) {
    for (const reserve of reserveIncreaseCents) {
      for (const advance of covenantAdvanceDays) {
        allVectors.push({
          northstarDelayDays: delay,
          processorReserveIncreaseCents: reserve,
          covenantAdvanceDays: advance,
        });
      }
    }
  }
  allVectors.sort((left, right) => {
    const costGap = attackPlausibilityCost(left) - attackPlausibilityCost(right);
    if (costGap !== 0) return costGap;
    // Stable tie-break makes the MVB certificate reproducible.
    if (left.northstarDelayDays !== right.northstarDelayDays) return left.northstarDelayDays - right.northstarDelayDays;
    if (left.processorReserveIncreaseCents !== right.processorReserveIncreaseCents) {
      return left.processorReserveIncreaseCents - right.processorReserveIncreaseCents;
    }
    return left.covenantAdvanceDays - right.covenantAdvanceDays;
  });
  let candidatesEvaluated = 0;
  for (const vector of allVectors) {
    candidatesEvaluated += 1;
    const scenario = scenarioFromAttackVector(vector, options.baseScenario);
    const simulation = deterministicPath(company, scenario, options.seed);
    if (!firstDefaultEvent(simulation, failureByDay)) continue;
    const certificate = buildCertificate(company, vector, simulation, {
      seed: options.seed,
      baseScenario: options.baseScenario,
      delayDays,
      reserveIncreaseCents,
      covenantAdvanceDays,
      failureByDay,
    });
    // The product only presents a minimal raid when every active lever is
    // necessary.  Continue searching if a lower-dimensional failure exists.
    if (!certificate.minimalityVerified) continue;
    return {
      vector,
      scenario,
      plausibilityCost: attackPlausibilityCost(vector),
      simulation,
      certificate,
      candidatesEvaluated,
    };
  }
  return undefined;
}

/** Useful for UI editing: checks that a candidate is unchanged under equality. */
export function sameAttackVector(left: AttackVector, right: AttackVector): boolean {
  return vectorsEqual(left, right);
}
