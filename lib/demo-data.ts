/**
 * Canonical synthetic company used by the Treasury Raid demo.
 *
 * Every monetary value is an integer number of USD cents.  This module is
 * intentionally framework-free so it can be used by a worker, a route, or a
 * browser-side visualisation without changing the financial assumptions.
 */

export type Cents = number;

export type CashFlowKind =
  | "operating_receipt"
  | "accounts_payable"
  | "payroll"
  | "tax"
  | "processor_reserve"
  | "debt_interest"
  | "capex";

export interface ScheduledCashFlow {
  id: string;
  day: number;
  kind: CashFlowKind;
  /** Positive for cash in, negative for a contractual cash outflow. */
  amountCents: Cents;
  counterparty: string;
  description: string;
  /** Payroll is intentionally paid after an intraday covenant test. */
  priority: number;
}

export interface Receivable {
  id: string;
  customerId: string;
  customerName: string;
  amountCents: Cents;
  /** Day on which the invoice exists and may enter the borrowing base. */
  issuedDay: number;
  dueDay: number;
  /** Invoice age at day 0; used for borrowing-base eligibility. */
  ageAtStartDays: number;
  /** A deterministic extra delay can be applied by a raid scenario. */
  normalDelayDays: number;
  /** Idiosyncratic collection uncertainty in days. */
  collectionVolatilityDays: number;
  /** Sensitivity to the common collections shock. */
  collectionsBeta: number;
  /** Whether this AR can support the revolver borrowing base. */
  eligibleForBorrowingBase: boolean;
}

export interface ProcessorReserve {
  initialRestrictedCashCents: Cents;
  baselineReleaseDay: number;
  baselineReleaseCents: Cents;
  /** The demo's hidden raid increases the reserve before payroll. */
  raidIncreaseDay: number;
  maxRaidIncreaseCents: Cents;
}

export interface RevolverTerms {
  commitmentCents: Cents;
  openingDrawnCents: Cents;
  annualInterestRate: number;
  advanceRate: number;
  ineligibleAtAgeDays: number;
  /**
   * A springing minimum-liquidity covenant.  It is assessed only on the
   * listed test dates.  A breach freezes new draws; existing debt remains.
   */
  minimumLiquidityCents: Cents;
  covenantTestDays: number[];
  defaultCovenantTestShiftDays: number;
}

export interface DemoCompany {
  id: string;
  name: string;
  currency: "USD";
  horizonDays: number;
  shadowTailEndDay: number;
  startingUnrestrictedCashCents: Cents;
  receivables: Receivable[];
  scheduledCashFlows: ScheduledCashFlow[];
  processorReserve: ProcessorReserve;
  revolver: RevolverTerms;
  /**
   * Daily operating flows are calculated from these deterministic calendars.
   * They represent small subscriptions, cloud spend and ordinary suppliers;
   * material named invoices remain explicit above.
   */
  weekdayOperatingReceiptCents: Cents;
  weekendOperatingReceiptCents: Cents;
  dailyOperatingExpenseCents: Cents;
}

export interface DemoDailyBucket {
  day: number;
  inPrimaryHorizon: boolean;
  scheduledReceiptCents: Cents;
  scheduledOutflowCents: Cents;
  receivableDueCents: Cents;
  payrollCents: Cents;
  taxCents: Cents;
  processorReserveCents: Cents;
  covenantTestScheduled: boolean;
}

const C = (dollars: number): Cents => Math.round(dollars * 100);

/**
 * A deliberately plausible, concentrated B2B SaaS treasury profile.
 * Northstar is a large enterprise payer.  Its invoice is old enough to
 * become borrowing-base ineligible shortly before the day-28 payroll run if
 * collection is delayed.  That interaction is the basis of the hidden raid.
 */
export const DEMO_COMPANY: DemoCompany = {
  id: "asteria-cloud-2026q3",
  name: "Asteria Cloud Systems",
  currency: "USD",
  horizonDays: 91,
  shadowTailEndDay: 365,
  startingUnrestrictedCashCents: C(950_000),
  receivables: [
    {
      id: "ar-northstar-renewal",
      customerId: "northstar-industrial",
      customerName: "Northstar Industrial",
      amountCents: C(880_000),
      issuedDay: -58,
      dueDay: 17,
      ageAtStartDays: 63,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.2,
      collectionsBeta: 1.15,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-coreline-implementation",
      customerId: "coreline-health",
      customerName: "Coreline Health",
      amountCents: C(200_000),
      issuedDay: -7,
      dueDay: 18,
      ageAtStartDays: 34,
      normalDelayDays: 0,
      collectionVolatilityDays: 0.7,
      collectionsBeta: 0.55,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-multi-tenant-settlement",
      customerId: "multi-tenant-book",
      customerName: "Enterprise subscription book",
      amountCents: C(665_000),
      issuedDay: -4,
      dueDay: 25,
      ageAtStartDays: 27,
      normalDelayDays: 0,
      collectionVolatilityDays: 0.55,
      collectionsBeta: 0.42,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-umbrella-milestone",
      customerId: "umbrella-logistics",
      customerName: "Umbrella Logistics",
      amountCents: C(800_000),
      issuedDay: 0,
      dueDay: 46,
      ageAtStartDays: 22,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.1,
      collectionsBeta: 0.6,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-renewal-wave-2",
      customerId: "renewal-wave-2",
      customerName: "Renewal wave two",
      amountCents: C(740_000),
      issuedDay: 36,
      dueDay: 61,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.2,
      collectionsBeta: 0.63,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-renewal-wave-3",
      customerId: "renewal-wave-3",
      customerName: "Renewal wave three",
      amountCents: C(650_000),
      issuedDay: 43,
      dueDay: 68,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.2,
      collectionsBeta: 0.63,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-partner-settlement",
      customerId: "partner-settlement",
      customerName: "Channel partner settlement",
      amountCents: C(710_000),
      issuedDay: 61,
      dueDay: 86,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.2,
      collectionsBeta: 0.63,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-shadow-annual-renewal",
      customerId: "shadow-annual-renewal",
      customerName: "Annual renewal cohort",
      amountCents: C(740_000),
      issuedDay: 95,
      dueDay: 121,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.4,
      collectionsBeta: 0.7,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-shadow-enterprise-trueup",
      customerId: "shadow-enterprise-trueup",
      customerName: "Enterprise true-up cohort",
      amountCents: C(790_000),
      issuedDay: 185,
      dueDay: 211,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.5,
      collectionsBeta: 0.72,
      eligibleForBorrowingBase: true,
    },
    {
      id: "ar-shadow-q4-renewal",
      customerId: "shadow-q4-renewal",
      customerName: "Q4 renewal cohort",
      amountCents: C(900_000),
      issuedDay: 275,
      dueDay: 301,
      ageAtStartDays: 0,
      normalDelayDays: 0,
      collectionVolatilityDays: 1.5,
      collectionsBeta: 0.72,
      eligibleForBorrowingBase: true,
    },
  ],
  scheduledCashFlows: [
    {
      id: "ap-cloud-infrastructure",
      day: 8,
      kind: "accounts_payable",
      amountCents: -C(140_000),
      counterparty: "ComputeGrid",
      description: "Committed cloud infrastructure payable",
      priority: 30,
    },
    {
      id: "payroll-1",
      day: 12,
      kind: "payroll",
      amountCents: -C(725_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll, benefits and withholding remittance",
      priority: 90,
    },
    {
      id: "ap-product-contractors",
      day: 19,
      kind: "accounts_payable",
      amountCents: -C(280_000),
      counterparty: "Delivery partners",
      description: "Contracted implementation and product delivery cost",
      priority: 30,
    },
    {
      id: "tax-sales-payroll",
      day: 22,
      kind: "tax",
      amountCents: -C(90_000),
      counterparty: "Tax authority",
      description: "Sales and payroll tax remittance",
      priority: 45,
    },
    {
      id: "payroll-2",
      day: 28,
      kind: "payroll",
      amountCents: -C(720_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll; the hidden raid targets this date",
      priority: 90,
    },
    {
      id: "ap-quarterly-vendors",
      day: 39,
      kind: "accounts_payable",
      amountCents: -C(325_000),
      counterparty: "Strategic vendors",
      description: "Quarterly vendor settlement",
      priority: 30,
    },
    {
      id: "payroll-3",
      day: 43,
      kind: "payroll",
      amountCents: -C(740_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll, benefits and withholding remittance",
      priority: 90,
    },
    {
      id: "tax-quarterly",
      day: 53,
      kind: "tax",
      amountCents: -C(165_000),
      counterparty: "Tax authority",
      description: "Quarterly tax payment",
      priority: 45,
    },
    {
      id: "payroll-4",
      day: 58,
      kind: "payroll",
      amountCents: -C(740_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll, benefits and withholding remittance",
      priority: 90,
    },
    {
      id: "ap-annual-insurance",
      day: 68,
      kind: "accounts_payable",
      amountCents: -C(190_000),
      counterparty: "Insurance carrier",
      description: "Annual cyber and professional-liability insurance",
      priority: 30,
    },
    {
      id: "payroll-5",
      day: 73,
      kind: "payroll",
      amountCents: -C(755_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll, benefits and withholding remittance",
      priority: 90,
    },
    {
      id: "payroll-6",
      day: 88,
      kind: "payroll",
      amountCents: -C(755_000),
      counterparty: "Employees",
      description: "Semi-monthly payroll, benefits and withholding remittance",
      priority: 90,
    },
  ],
  processorReserve: {
    initialRestrictedCashCents: C(90_000),
    baselineReleaseDay: 63,
    baselineReleaseCents: C(30_000),
    raidIncreaseDay: 26,
    maxRaidIncreaseCents: C(260_000),
  },
  revolver: {
    commitmentCents: C(2_000_000),
    openingDrawnCents: C(400_000),
    annualInterestRate: 0.0925,
    advanceRate: 0.8,
    ineligibleAtAgeDays: 90,
    minimumLiquidityCents: C(800_000),
    covenantTestDays: [30, 60, 90, 180, 270, 360],
    defaultCovenantTestShiftDays: 0,
  },
  weekdayOperatingReceiptCents: C(40_000),
  weekendOperatingReceiptCents: C(12_000),
  dailyOperatingExpenseCents: C(27_000),
};

export function isWeekend(day: number): boolean {
  // Day 1 is a Monday in the deterministic demo calendar.
  const weekday = ((day - 1) % 7) + 1;
  return weekday === 6 || weekday === 7;
}

/**
 * Materialises the display grid.  It does not guess actual collections: those
 * are produced by the simulation from receivable states and shock factors.
 */
export function buildDemoDailyBuckets(
  company: DemoCompany = DEMO_COMPANY,
): DemoDailyBucket[] {
  const out: DemoDailyBucket[] = [];
  const finalDay = company.shadowTailEndDay;
  for (let day = 1; day <= finalDay; day += 1) {
    const flows = company.scheduledCashFlows.filter((flow) => flow.day === day);
    const receipts = company.receivables.filter((ar) => ar.dueDay === day);
    out.push({
      day,
      inPrimaryHorizon: day <= company.horizonDays,
      scheduledReceiptCents: isWeekend(day)
        ? company.weekendOperatingReceiptCents
        : company.weekdayOperatingReceiptCents,
      scheduledOutflowCents:
        company.dailyOperatingExpenseCents +
        flows
          .filter((flow) => flow.amountCents < 0)
          .reduce((sum, flow) => sum + Math.abs(flow.amountCents), 0),
      receivableDueCents: receipts.reduce((sum, ar) => sum + ar.amountCents, 0),
      payrollCents: flows
        .filter((flow) => flow.kind === "payroll")
        .reduce((sum, flow) => sum + Math.abs(flow.amountCents), 0),
      taxCents: flows
        .filter((flow) => flow.kind === "tax")
        .reduce((sum, flow) => sum + Math.abs(flow.amountCents), 0),
      processorReserveCents:
        day === company.processorReserve.raidIncreaseDay
          ? company.processorReserve.maxRaidIncreaseCents
          : 0,
      covenantTestScheduled: company.revolver.covenantTestDays.includes(day),
    });
  }
  return out;
}

export const DEMO_DAILY_BUCKETS = buildDemoDailyBuckets();
