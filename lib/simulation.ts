import {
  DEMO_COMPANY,
  isWeekend,
  type Cents,
  type DemoCompany,
  type Receivable,
  type ScheduledCashFlow,
} from "./demo-data";

export interface RaidScenario {
  id?: string;
  label?: string;
  /** Additional collection days by customer or receivable id. */
  customerDelayDays?: Readonly<Record<string, number>>;
  /** Extra cash transferred into the processor's restricted reserve on day 26. */
  processorReserveIncreaseCents?: Cents;
  /** Negative numbers advance covenant tests; -3 moves day 30 to day 27. */
  covenantTestShiftDays?: number;
}

export interface CorrelatedShockFactors {
  /** Demand softness changes the small recurring subscription cash inflow. */
  demand: number;
  /** Common late-payment factor used by every receivable. */
  collections: number;
  /** Common payment-rail factor that can increase a variable reserve. */
  paymentRail: number;
  /** Funding stress is reported and reserved for future pricing/renewal logic. */
  funding: number;
}

export interface SimulationOptions {
  seed?: number | string;
  scenario?: RaidScenario;
  /** `none` gives a deterministic audit path; `correlated` enables Monte Carlo risk. */
  stochasticMode?: "none" | "correlated";
  /** Simulates all 365 days when true; primary risk measures still use days 1–91. */
  includeShadowTail?: boolean;
  autoDrawRevolver?: boolean;
  targetCashBufferCents?: Cents;
}

export interface CashEvent {
  day: number;
  id: string;
  kind: string;
  counterparty: string;
  amountCents: Cents;
  cashEffectCents: Cents;
  description: string;
  paymentShortfallCents?: Cents;
}

export interface CovenantEvent {
  day: number;
  testLiquidityCents: Cents;
  minimumLiquidityCents: Cents;
  availableRevolverCents: Cents;
  status: "pass" | "freeze" | "already_frozen";
}

export interface RevolverStatus {
  eligibleReceivablesCents: Cents;
  borrowingBaseCents: Cents;
  commitmentHeadroomCents: Cents;
  collateralHeadroomCents: Cents;
  availableForDrawCents: Cents;
}

export interface DailySimulationState {
  day: number;
  inPrimaryHorizon: boolean;
  openingCashCents: Cents;
  closingCashCents: Cents;
  restrictedCashCents: Cents;
  unpaidObligationsCents: Cents;
  netLiquidityCents: Cents;
  availableLiquidityCents: Cents;
  revolverDrawnCents: Cents;
  availableRevolverCents: Cents;
  eligibleReceivablesCents: Cents;
  borrowingBaseCents: Cents;
  covenantFrozen: boolean;
  covenantEvent?: CovenantEvent;
  events: CashEvent[];
}

export interface SimulationPath {
  seed: number;
  scenario: RaidScenario;
  shockFactors: CorrelatedShockFactors;
  days: DailySimulationState[];
  collectionDays: Readonly<Record<string, number>>;
  paymentDefaultEvents: CashEvent[];
  covenantEvents: CovenantEvent[];
  firstPaymentDefaultDay?: number;
  firstCovenantFreezeDay?: number;
  survivesPrimaryHorizon: boolean;
  survivesShadowTail: boolean;
  minimumCashCents: Cents;
  /** Cash minus unpaid obligations; negative means a payment shortfall. */
  minimumNetLiquidityCents: Cents;
  /** Cash plus legally drawable revolver capacity, never assuming a frozen line. */
  minimumAvailableLiquidityCents: Cents;
}

export interface QuantileSummary {
  p05: Cents;
  p50: Cents;
  p95: Cents;
}

export interface MonteCarloResult {
  seed: number;
  paths: number;
  scenario: RaidScenario;
  survivalProbability: number;
  shadowTailSurvivalProbability: number;
  paymentDefaultProbability: number;
  covenantFreezeProbability: number;
  minimumNetLiquidityCents: QuantileSummary;
  minimumAvailableLiquidityCents: QuantileSummary;
  /** Average of the worst 5% positive payment shortfalls in the primary horizon. */
  expectedShortfallCents: Cents;
  expectedFirstPaymentDefaultDay?: number;
  representativePath: SimulationPath;
}

export interface MonteCarloOptions extends Omit<SimulationOptions, "seed"> {
  seed?: number | string;
  paths?: number;
}

interface RandomSource {
  next(): number;
  normal(): number;
}

const ZERO_SHOCKS: CorrelatedShockFactors = {
  demand: 0,
  collections: 0,
  paymentRail: 0,
  funding: 0,
};

const cents = (value: number): Cents => Math.round(value);
const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export function hashSeed(seed: number | string = 20_260_718): number {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return Math.trunc(seed) >>> 0;
  }
  const text = String(seed);
  let hash = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

/** A compact deterministic PRNG; no ambient Math.random is used anywhere. */
export function createSeededRandom(seed: number | string = 20_260_718): RandomSource {
  let state = hashSeed(seed) || 0x6d2b79f5;
  let spare: number | undefined;
  const next = (): number => {
    state += 0x6d2b79f5;
    let result = state;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    next,
    normal(): number {
      if (spare !== undefined) {
        const result = spare;
        spare = undefined;
        return result;
      }
      const u = Math.max(Number.EPSILON, next());
      const v = next();
      const magnitude = Math.sqrt(-2 * Math.log(u));
      const angle = 2 * Math.PI * v;
      spare = magnitude * Math.sin(angle);
      return magnitude * Math.cos(angle);
    },
  };
}

export function drawCorrelatedShockFactors(random: RandomSource): CorrelatedShockFactors {
  // A one-factor covariance structure gives delayed collections, rail stress,
  // and funding stress realistic co-movement instead of independent dice rolls.
  const macro = random.normal();
  const collectionSpecific = random.normal();
  const railSpecific = random.normal();
  const fundingSpecific = random.normal();
  const demandSpecific = random.normal();
  return {
    demand: clamp(0.58 * macro + 0.815 * demandSpecific, -3, 3),
    collections: clamp(0.68 * macro + 0.733 * collectionSpecific, -3, 3),
    paymentRail: clamp(0.52 * macro + 0.854 * railSpecific, -3, 3),
    funding: clamp(0.62 * macro + 0.785 * fundingSpecific, -3, 3),
  };
}

function resolvedScenario(scenario: RaidScenario | undefined): RaidScenario {
  return {
    id: scenario?.id ?? "baseline",
    label: scenario?.label ?? "Baseline",
    customerDelayDays: scenario?.customerDelayDays ?? {},
    processorReserveIncreaseCents: Math.max(
      0,
      scenario?.processorReserveIncreaseCents ?? 0,
    ),
    covenantTestShiftDays: scenario?.covenantTestShiftDays ?? 0,
  };
}

function scenarioDelayDays(receivable: Receivable, scenario: RaidScenario): number {
  const delays = scenario.customerDelayDays ?? {};
  return Math.max(0, delays[receivable.id] ?? delays[receivable.customerId] ?? 0);
}

function collectionDayFor(
  receivable: Receivable,
  scenario: RaidScenario,
  shocks: CorrelatedShockFactors,
  random: RandomSource,
  stochasticMode: "none" | "correlated",
): number {
  const deterministicDelay = receivable.normalDelayDays + scenarioDelayDays(receivable, scenario);
  if (stochasticMode === "none") {
    return receivable.dueDay + deterministicDelay;
  }
  const idiosyncratic = random.normal() * receivable.collectionVolatilityDays;
  const common = shocks.collections * receivable.collectionsBeta * receivable.collectionVolatilityDays;
  // We allow modest early payment but prevent a collection before the invoice exists.
  return Math.max(
    receivable.issuedDay,
    receivable.dueDay + deterministicDelay + Math.round(clamp(common + idiosyncratic, -3, 30)),
  );
}

function ageOf(receivable: Receivable, day: number): number {
  if (receivable.issuedDay > 0) {
    return receivable.ageAtStartDays + Math.max(0, day - receivable.issuedDay);
  }
  return receivable.ageAtStartDays + day;
}

export function calculateRevolverStatus(
  company: DemoCompany,
  day: number,
  drawnCents: Cents,
  collectionDays: Readonly<Record<string, number>>,
): RevolverStatus {
  const eligibleReceivablesCents = company.receivables
    .filter(
      (receivable) =>
        receivable.eligibleForBorrowingBase &&
        receivable.issuedDay <= day &&
        (collectionDays[receivable.id] ?? receivable.dueDay) > day &&
        ageOf(receivable, day) < company.revolver.ineligibleAtAgeDays,
    )
    .reduce((sum, receivable) => sum + receivable.amountCents, 0);
  const borrowingBaseCents = cents(eligibleReceivablesCents * company.revolver.advanceRate);
  const commitmentHeadroomCents = Math.max(0, company.revolver.commitmentCents - drawnCents);
  const collateralHeadroomCents = Math.max(0, borrowingBaseCents - drawnCents);
  return {
    eligibleReceivablesCents,
    borrowingBaseCents,
    commitmentHeadroomCents,
    collateralHeadroomCents,
    availableForDrawCents: Math.min(commitmentHeadroomCents, collateralHeadroomCents),
  };
}

function explicitFlowsForDay(company: DemoCompany, day: number): ScheduledCashFlow[] {
  const fixedFlows = company.scheduledCashFlows.filter((flow) => flow.day === day);
  if (day <= company.horizonDays) {
    return fixedFlows;
  }
  const tail: ScheduledCashFlow[] = [...fixedFlows];
  if (day >= 103 && (day - 103) % 15 === 0) {
    tail.push({
      id: `tail-payroll-${day}`,
      day,
      kind: "payroll",
      amountCents: -76_000_000,
      counterparty: "Employees",
      description: "Shadow-tail semi-monthly payroll",
      priority: 90,
    });
  }
  if (day >= 108 && (day - 108) % 30 === 0) {
    tail.push({
      id: `tail-ap-${day}`,
      day,
      kind: "accounts_payable",
      amountCents: -25_000_000,
      counterparty: "Strategic vendors",
      description: "Shadow-tail vendor settlement",
      priority: 30,
    });
  }
  if (day >= 113 && (day - 113) % 30 === 0) {
    tail.push({
      id: `tail-tax-${day}`,
      day,
      kind: "tax",
      amountCents: -15_000_000,
      counterparty: "Tax authority",
      description: "Shadow-tail tax payment",
      priority: 45,
    });
  }
  return tail;
}

function covenantTestDays(company: DemoCompany, scenario: RaidScenario): Set<number> {
  const shift = scenario.covenantTestShiftDays ?? 0;
  return new Set(
    company.revolver.covenantTestDays
      .map((day) => day + shift)
      .filter((day) => day >= 1 && day <= company.shadowTailEndDay),
  );
}

function quantile(sorted: number[], probability: number): Cents {
  if (sorted.length === 0) return 0;
  const index = (sorted.length - 1) * probability;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sorted[low];
  return cents(sorted[low] * (high - index) + sorted[high] * (index - low));
}

function primaryDays(path: SimulationPath, company: DemoCompany): DailySimulationState[] {
  return path.days.filter((day) => day.day <= company.horizonDays);
}

/**
 * Runs one auditable path.  Deterministic cash mechanics and legal draw
 * constraints decide the result; stochastic factors only affect collection
 * timing and small operating-flow variability.
 */
export function simulatePath(
  company: DemoCompany = DEMO_COMPANY,
  options: SimulationOptions = {},
): SimulationPath {
  const seed = hashSeed(options.seed);
  const random = createSeededRandom(seed);
  const scenario = resolvedScenario(options.scenario);
  const stochasticMode = options.stochasticMode ?? "correlated";
  const shocks =
    stochasticMode === "none" ? { ...ZERO_SHOCKS } : drawCorrelatedShockFactors(random);
  const collectionDays: Record<string, number> = Object.fromEntries(
    company.receivables.map((receivable) => [
      receivable.id,
      collectionDayFor(receivable, scenario, shocks, random, stochasticMode),
    ]),
  );
  const testDays = covenantTestDays(company, scenario);
  const finalDay = options.includeShadowTail === false ? company.horizonDays : company.shadowTailEndDay;
  const autoDraw = options.autoDrawRevolver ?? true;
  const targetCashBufferCents = Math.max(0, options.targetCashBufferCents ?? 0);

  let cashCents = company.startingUnrestrictedCashCents;
  let restrictedCashCents = company.processorReserve.initialRestrictedCashCents;
  let revolverDrawnCents = company.revolver.openingDrawnCents;
  let unpaidObligationsCents = 0;
  let covenantFrozen = false;
  let firstCovenantFreezeDay: number | undefined;
  let firstPaymentDefaultDay: number | undefined;
  let minimumCashCents = cashCents;
  let minimumNetLiquidityCents = cashCents;
  let minimumAvailableLiquidityCents = cashCents;
  const days: DailySimulationState[] = [];
  const paymentDefaultEvents: CashEvent[] = [];
  const covenantEvents: CovenantEvent[] = [];

  for (let day = 1; day <= finalDay; day += 1) {
    const events: CashEvent[] = [];
    const openingCashCents = cashCents;
    const normalReceipt = isWeekend(day)
      ? company.weekendOperatingReceiptCents
      : company.weekdayOperatingReceiptCents;
    const demandMultiplier =
      stochasticMode === "none" ? 1 : clamp(1 + shocks.demand * 0.025, 0.88, 1.12);
    const operatingReceipt = cents(normalReceipt * demandMultiplier);
    const operatingExpense = cents(
      company.dailyOperatingExpenseCents *
        (stochasticMode === "none" ? 1 : clamp(1 + Math.max(0, shocks.funding) * 0.012, 1, 1.06)),
    );

    const settleIncoming = (
      id: string,
      kind: string,
      amountCents: Cents,
      counterparty: string,
      description: string,
    ): void => {
      if (amountCents === 0) return;
      cashCents += amountCents;
      events.push({ day, id, kind, counterparty, amountCents, cashEffectCents: amountCents, description });
    };

    const settleOutflow = (
      id: string,
      kind: string,
      amountCents: Cents,
      counterparty: string,
      description: string,
    ): void => {
      const dueCents = Math.abs(amountCents);
      let paymentShortfallCents = 0;
      if (cashCents < dueCents && autoDraw && !covenantFrozen) {
        const status = calculateRevolverStatus(company, day, revolverDrawnCents, collectionDays);
        const desiredDraw = dueCents - cashCents + targetCashBufferCents;
        const drawCents = Math.min(desiredDraw, status.availableForDrawCents);
        if (drawCents > 0) {
          revolverDrawnCents += drawCents;
          cashCents += drawCents;
          events.push({
            day,
            id: `revolver-draw-${id}`,
            kind: "revolver_draw",
            counterparty: "Lead bank",
            amountCents: drawCents,
            cashEffectCents: drawCents,
            description: `Automatic draw to settle ${id}`,
          });
        }
      }
      if (cashCents >= dueCents) {
        cashCents -= dueCents;
      } else {
        paymentShortfallCents = dueCents - cashCents;
        cashCents = 0;
        unpaidObligationsCents += paymentShortfallCents;
      }
      const event: CashEvent = {
        day,
        id,
        kind,
        counterparty,
        amountCents: -dueCents,
        cashEffectCents: -(dueCents - paymentShortfallCents),
        description,
        ...(paymentShortfallCents > 0 ? { paymentShortfallCents } : {}),
      };
      events.push(event);
      if (paymentShortfallCents > 0) {
        paymentDefaultEvents.push(event);
        firstPaymentDefaultDay ??= day;
      }
    };

    // Cash-in events are processed before the day’s scheduled disbursements.
    settleIncoming("daily-operating-receipt", "operating_receipt", operatingReceipt, "Subscription book", "Recurring subscription and services receipts");
    for (const receivable of company.receivables) {
      if (collectionDays[receivable.id] === day) {
        settleIncoming(receivable.id, "receivable_collection", receivable.amountCents, receivable.customerName, `Collection of ${receivable.id}`);
      }
    }
    if (day === company.processorReserve.baselineReleaseDay) {
      const release = Math.min(restrictedCashCents, company.processorReserve.baselineReleaseCents);
      restrictedCashCents -= release;
      settleIncoming("processor-reserve-release", "processor_reserve_release", release, "Payment processor", "Baseline release of restricted reserve");
    }

    const operatingExpenseFlow: ScheduledCashFlow = {
      id: "daily-operating-expense",
      day,
      kind: "accounts_payable",
      amountCents: -operatingExpense,
      counterparty: "Operating suppliers",
      description: "Cloud, software, rent and ordinary operating expense",
      priority: 20,
    };
    const preTestFlows = [operatingExpenseFlow, ...explicitFlowsForDay(company, day)].filter(
      (flow) => flow.priority < 50,
    );
    for (const flow of preTestFlows.sort((left, right) => left.priority - right.priority)) {
      settleOutflow(flow.id, flow.kind, flow.amountCents, flow.counterparty, flow.description);
    }

    if (day === company.processorReserve.raidIncreaseDay) {
      const forcedReserve = Math.min(
        company.processorReserve.maxRaidIncreaseCents,
        scenario.processorReserveIncreaseCents ?? 0,
      );
      const stochasticReserve =
        stochasticMode === "none"
          ? 0
          : cents(Math.max(0, shocks.paymentRail) * 1_500_000);
      const reserveIncrease = forcedReserve + stochasticReserve;
      if (reserveIncrease > 0) {
        settleOutflow(
          "processor-reserve-increase",
          "processor_reserve",
          -reserveIncrease,
          "Payment processor",
          "Processor rolling-reserve increase",
        );
        restrictedCashCents += reserveIncrease - (events.at(-1)?.paymentShortfallCents ?? 0);
      }
    }

    let covenantEvent: CovenantEvent | undefined;
    if (testDays.has(day)) {
      const status = calculateRevolverStatus(company, day, revolverDrawnCents, collectionDays);
      const testLiquidityCents = cashCents + (covenantFrozen ? 0 : status.availableForDrawCents);
      if (covenantFrozen) {
        covenantEvent = {
          day,
          testLiquidityCents,
          minimumLiquidityCents: company.revolver.minimumLiquidityCents,
          availableRevolverCents: 0,
          status: "already_frozen",
        };
      } else if (testLiquidityCents < company.revolver.minimumLiquidityCents) {
        covenantFrozen = true;
        firstCovenantFreezeDay ??= day;
        covenantEvent = {
          day,
          testLiquidityCents,
          minimumLiquidityCents: company.revolver.minimumLiquidityCents,
          availableRevolverCents: status.availableForDrawCents,
          status: "freeze",
        };
      } else {
        covenantEvent = {
          day,
          testLiquidityCents,
          minimumLiquidityCents: company.revolver.minimumLiquidityCents,
          availableRevolverCents: status.availableForDrawCents,
          status: "pass",
        };
      }
      covenantEvents.push(covenantEvent);
    }

    const postTestFlows = explicitFlowsForDay(company, day).filter((flow) => flow.priority >= 50);
    if (day % 30 === 0) {
      const interestCents = cents((revolverDrawnCents * company.revolver.annualInterestRate * 30) / 365);
      postTestFlows.push({
        id: `revolver-interest-${day}`,
        day,
        kind: "debt_interest",
        amountCents: -interestCents,
        counterparty: "Lead bank",
        description: "Monthly revolver interest payment",
        priority: 55,
      });
    }
    for (const flow of postTestFlows.sort((left, right) => left.priority - right.priority)) {
      settleOutflow(flow.id, flow.kind, flow.amountCents, flow.counterparty, flow.description);
    }

    const status = calculateRevolverStatus(company, day, revolverDrawnCents, collectionDays);
    const availableRevolverCents = covenantFrozen ? 0 : status.availableForDrawCents;
    const netLiquidityCents = cashCents - unpaidObligationsCents;
    const availableLiquidityCents = cashCents + availableRevolverCents;
    minimumCashCents = Math.min(minimumCashCents, cashCents);
    minimumNetLiquidityCents = Math.min(minimumNetLiquidityCents, netLiquidityCents);
    minimumAvailableLiquidityCents = Math.min(minimumAvailableLiquidityCents, availableLiquidityCents);
    days.push({
      day,
      inPrimaryHorizon: day <= company.horizonDays,
      openingCashCents,
      closingCashCents: cashCents,
      restrictedCashCents,
      unpaidObligationsCents,
      netLiquidityCents,
      availableLiquidityCents,
      revolverDrawnCents,
      availableRevolverCents,
      eligibleReceivablesCents: status.eligibleReceivablesCents,
      borrowingBaseCents: status.borrowingBaseCents,
      covenantFrozen,
      ...(covenantEvent ? { covenantEvent } : {}),
      events,
    });
  }

  const provisional: SimulationPath = {
    seed,
    scenario,
    shockFactors: shocks,
    days,
    collectionDays,
    paymentDefaultEvents,
    covenantEvents,
    ...(firstPaymentDefaultDay ? { firstPaymentDefaultDay } : {}),
    ...(firstCovenantFreezeDay ? { firstCovenantFreezeDay } : {}),
    survivesPrimaryHorizon: true,
    survivesShadowTail: paymentDefaultEvents.length === 0,
    minimumCashCents,
    minimumNetLiquidityCents,
    minimumAvailableLiquidityCents,
  };
  const primaryDefault = primaryDays(provisional, company).some((state) => state.unpaidObligationsCents > 0);
  return {
    ...provisional,
    survivesPrimaryHorizon: !primaryDefault,
  };
}

/**
 * Monte Carlo risk summary.  The model is pathwise deterministic for a given
 * seed, allowing a result to be reproduced exactly in a demo or test.
 */
export function runMonteCarlo(
  company: DemoCompany = DEMO_COMPANY,
  options: MonteCarloOptions = {},
): MonteCarloResult {
  const paths = Math.max(1, Math.floor(options.paths ?? 512));
  const baseSeed = hashSeed(options.seed);
  const scenario = resolvedScenario(options.scenario);
  const simulations: SimulationPath[] = [];
  for (let index = 0; index < paths; index += 1) {
    simulations.push(
      simulatePath(company, {
        ...options,
        seed: (baseSeed + Math.imul(index + 1, 0x9e3779b1)) >>> 0,
        scenario,
        stochasticMode: options.stochasticMode ?? "correlated",
        includeShadowTail: options.includeShadowTail ?? true,
      }),
    );
  }
  const primaryMinNetLiquidity = simulations
    .map((path) => Math.min(...primaryDays(path, company).map((state) => state.netLiquidityCents)))
    .sort((left, right) => left - right);
  const primaryMinAvailableLiquidity = simulations
    .map((path) => Math.min(...primaryDays(path, company).map((state) => state.availableLiquidityCents)))
    .sort((left, right) => left - right);
  const worstCount = Math.max(1, Math.ceil(paths * 0.05));
  const expectedShortfallCents = cents(
    primaryMinNetLiquidity
      .slice(0, worstCount)
      .reduce((sum, value) => sum + Math.max(0, -value), 0) / worstCount,
  );
  const survivingPrimary = simulations.filter((path) => path.survivesPrimaryHorizon).length;
  const survivingTail = simulations.filter((path) => path.survivesShadowTail).length;
  const defaulted = simulations.filter((path) => !path.survivesPrimaryHorizon);
  const defaultDays = defaulted
    .map((path) => path.firstPaymentDefaultDay)
    .filter((day): day is number => day !== undefined);
  return {
    seed: baseSeed,
    paths,
    scenario,
    survivalProbability: survivingPrimary / paths,
    shadowTailSurvivalProbability: survivingTail / paths,
    paymentDefaultProbability: defaulted.length / paths,
    covenantFreezeProbability:
      simulations.filter((path) => path.firstCovenantFreezeDay !== undefined && path.firstCovenantFreezeDay <= company.horizonDays).length /
      paths,
    minimumNetLiquidityCents: {
      p05: quantile(primaryMinNetLiquidity, 0.05),
      p50: quantile(primaryMinNetLiquidity, 0.5),
      p95: quantile(primaryMinNetLiquidity, 0.95),
    },
    minimumAvailableLiquidityCents: {
      p05: quantile(primaryMinAvailableLiquidity, 0.05),
      p50: quantile(primaryMinAvailableLiquidity, 0.5),
      p95: quantile(primaryMinAvailableLiquidity, 0.95),
    },
    expectedShortfallCents,
    ...(defaultDays.length > 0
      ? { expectedFirstPaymentDefaultDay: defaultDays.reduce((sum, day) => sum + day, 0) / defaultDays.length }
      : {}),
    representativePath: simulatePath(company, {
      ...options,
      seed: baseSeed,
      scenario,
      stochasticMode: options.stochasticMode ?? "correlated",
      includeShadowTail: options.includeShadowTail ?? true,
    }),
  };
}

/** The three-link hidden raid used in the product reveal and MVB search. */
export const HIDDEN_RAID_SCENARIO: RaidScenario = {
  id: "hidden-northstar-payroll-raid",
  label: "Northstar delay + reserve trap + covenant timing",
  customerDelayDays: { "northstar-industrial": 12 },
  processorReserveIncreaseCents: 22_000_000,
  covenantTestShiftDays: -3,
};
