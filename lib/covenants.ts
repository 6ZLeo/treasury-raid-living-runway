import type { BasisPoints, CovenantId, IsoTimestamp, MinorUnits } from "./domain.ts";
import {
  assertBasisPoints,
  assertMinorUnits,
  assertNonNegativeMinorUnits,
  timestampMillis,
} from "./domain.ts";

interface CovenantBase {
  id: CovenantId;
  name: string;
  effectiveAt: IsoTimestamp;
  expiresAt?: IsoTimestamp;
}

export interface MinimumLiquidityCovenant extends CovenantBase {
  kind: "minimum_liquidity";
  thresholdMinor: MinorUnits;
  includeEligibleUndrawnLiquidity: boolean;
  /** Normally zero; nonzero only when documents expressly permit restricted cash. */
  restrictedCashRecognitionBps: BasisPoints;
}

export interface MaximumNetLeverageCovenant extends CovenantBase {
  kind: "maximum_net_leverage";
  thresholdRatio: number;
  /** Cash netting is capped at this amount; omit when all unrestricted cash is nettable. */
  cashNettingCapMinor?: MinorUnits;
}

export interface FixedChargeCoverageCovenant extends CovenantBase {
  kind: "minimum_fixed_charge_coverage";
  thresholdRatio: number;
  includeLeasePayments: boolean;
  includeDistributions: boolean;
  zeroFixedChargesPolicy: "pass_if_numerator_nonnegative" | "not_measurable";
}

export interface DebtServiceCoverageCovenant extends CovenantBase {
  kind: "minimum_debt_service_coverage";
  thresholdRatio: number;
  zeroDebtServicePolicy: "pass_if_cfads_nonnegative" | "not_measurable";
}

export interface CurrentRatioCovenant extends CovenantBase {
  kind: "minimum_current_ratio";
  thresholdRatio: number;
  zeroCurrentLiabilitiesPolicy: "pass_if_assets_nonnegative" | "not_measurable";
}

export interface BorrowingBaseExcessCovenant extends CovenantBase {
  kind: "minimum_borrowing_base_excess";
  thresholdMinor: MinorUnits;
}

export type CovenantDefinition =
  | MinimumLiquidityCovenant
  | MaximumNetLeverageCovenant
  | FixedChargeCoverageCovenant
  | DebtServiceCoverageCovenant
  | CurrentRatioCovenant
  | BorrowingBaseExcessCovenant;

/** Inputs must already use the measurement period and add-backs defined by the loan documents. */
export interface CovenantInputs {
  asOf: IsoTimestamp;
  unrestrictedCashMinor: MinorUnits;
  restrictedCashMinor: MinorUnits;
  eligibleUndrawnLiquidityMinor: MinorUnits;
  fundedDebtMinor: MinorUnits;
  covenantEbitdaMinor: MinorUnits;
  cashTaxesMinor: MinorUnits;
  unfundedCapitalExpendituresMinor: MinorUnits;
  distributionsMinor: MinorUnits;
  cashInterestMinor: MinorUnits;
  scheduledPrincipalMinor: MinorUnits;
  leasePaymentsMinor: MinorUnits;
  otherFixedChargesMinor: MinorUnits;
  cashAvailableForDebtServiceMinor: MinorUnits;
  currentAssetsMinor: MinorUnits;
  currentLiabilitiesMinor: MinorUnits;
  netBorrowingBaseMinor: MinorUnits;
  facilityUtilizationMinor: MinorUnits;
}

export type CovenantStatus = "pass" | "breach" | "not_measurable" | "not_effective";

export interface CovenantEvaluation {
  covenantId: CovenantId;
  kind: CovenantDefinition["kind"];
  status: CovenantStatus;
  value: number | null;
  threshold: number;
  unit: "minor_units" | "ratio";
  /** Positive is compliant cushion; negative is breach. Null if not measurable/effective. */
  headroom: number | null;
  numerator: number;
  denominator: number | null;
  formula: string;
  components: Readonly<Record<string, number>>;
  explanation: string;
}

export const COVENANT_FORMULA_FIXTURES = Object.freeze({
  minimumLiquidity:
    "unrestricted cash + eligible undrawn liquidity (if permitted) + restricted cash × contractual recognition rate",
  maximumNetLeverage:
    "max(0, funded debt - contractually nettable unrestricted cash) / covenant EBITDA",
  fixedChargeCoverage:
    "(covenant EBITDA - cash taxes - unfunded capex - included distributions) / (cash interest + scheduled principal + included lease payments + other fixed charges)",
  debtServiceCoverage:
    "cash available for debt service / (cash interest + scheduled principal)",
  currentRatio: "current assets / current liabilities",
  borrowingBaseExcess: "net borrowing base - facility utilization",
});

export interface CovenantFixtureThresholds {
  effectiveAt: IsoTimestamp;
  expiresAt?: IsoTimestamp;
  minimumLiquidityMinor: MinorUnits;
  maximumNetLeverageRatio: number;
  minimumFixedChargeCoverageRatio: number;
  minimumDebtServiceCoverageRatio: number;
  minimumCurrentRatio: number;
  minimumBorrowingBaseExcessMinor: MinorUnits;
}

/**
 * Creates explicit, editable loan-document fixtures. Thresholds are mandatory:
 * the engine never invents supposedly standard covenant levels.
 */
export function createCovenantFixtures(
  thresholds: CovenantFixtureThresholds,
): readonly CovenantDefinition[] {
  assertNonNegativeMinorUnits(thresholds.minimumLiquidityMinor, "minimum liquidity threshold");
  assertNonNegativeMinorUnits(
    thresholds.minimumBorrowingBaseExcessMinor,
    "minimum borrowing base excess threshold",
  );
  for (const [value, label] of [
    [thresholds.maximumNetLeverageRatio, "maximum net leverage"],
    [thresholds.minimumFixedChargeCoverageRatio, "minimum fixed charge coverage"],
    [thresholds.minimumDebtServiceCoverageRatio, "minimum debt service coverage"],
    [thresholds.minimumCurrentRatio, "minimum current ratio"],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) throw new RangeError(`${label} must be nonnegative`);
  }
  const base = { effectiveAt: thresholds.effectiveAt, expiresAt: thresholds.expiresAt };
  return Object.freeze([
    {
      ...base,
      id: "fixture.minimum_liquidity",
      name: "Minimum liquidity",
      kind: "minimum_liquidity",
      thresholdMinor: thresholds.minimumLiquidityMinor,
      includeEligibleUndrawnLiquidity: true,
      restrictedCashRecognitionBps: 0,
    },
    {
      ...base,
      id: "fixture.maximum_net_leverage",
      name: "Maximum net leverage",
      kind: "maximum_net_leverage",
      thresholdRatio: thresholds.maximumNetLeverageRatio,
    },
    {
      ...base,
      id: "fixture.minimum_fixed_charge_coverage",
      name: "Minimum fixed charge coverage",
      kind: "minimum_fixed_charge_coverage",
      thresholdRatio: thresholds.minimumFixedChargeCoverageRatio,
      includeLeasePayments: true,
      includeDistributions: true,
      zeroFixedChargesPolicy: "pass_if_numerator_nonnegative",
    },
    {
      ...base,
      id: "fixture.minimum_debt_service_coverage",
      name: "Minimum debt service coverage",
      kind: "minimum_debt_service_coverage",
      thresholdRatio: thresholds.minimumDebtServiceCoverageRatio,
      zeroDebtServicePolicy: "pass_if_cfads_nonnegative",
    },
    {
      ...base,
      id: "fixture.minimum_current_ratio",
      name: "Minimum current ratio",
      kind: "minimum_current_ratio",
      thresholdRatio: thresholds.minimumCurrentRatio,
      zeroCurrentLiabilitiesPolicy: "pass_if_assets_nonnegative",
    },
    {
      ...base,
      id: "fixture.minimum_borrowing_base_excess",
      name: "Minimum borrowing base excess",
      kind: "minimum_borrowing_base_excess",
      thresholdMinor: thresholds.minimumBorrowingBaseExcessMinor,
    },
  ] satisfies CovenantDefinition[]);
}

function recognizedAmount(amountMinor: number, recognitionBps: number): number {
  assertNonNegativeMinorUnits(amountMinor);
  assertBasisPoints(recognitionBps);
  const quotient = Math.floor(amountMinor / 10_000);
  const remainder = amountMinor % 10_000;
  const result = quotient * recognitionBps +
    Math.floor((remainder * recognitionBps) / 10_000);
  assertNonNegativeMinorUnits(result, "recognized amount");
  return result;
}

function assertInputs(input: CovenantInputs): void {
  timestampMillis(input.asOf, "covenant asOf");
  const nonnegative: Array<[number, string]> = [
    [input.unrestrictedCashMinor, "unrestrictedCashMinor"],
    [input.restrictedCashMinor, "restrictedCashMinor"],
    [input.eligibleUndrawnLiquidityMinor, "eligibleUndrawnLiquidityMinor"],
    [input.fundedDebtMinor, "fundedDebtMinor"],
    [input.cashTaxesMinor, "cashTaxesMinor"],
    [input.unfundedCapitalExpendituresMinor, "unfundedCapitalExpendituresMinor"],
    [input.distributionsMinor, "distributionsMinor"],
    [input.cashInterestMinor, "cashInterestMinor"],
    [input.scheduledPrincipalMinor, "scheduledPrincipalMinor"],
    [input.leasePaymentsMinor, "leasePaymentsMinor"],
    [input.otherFixedChargesMinor, "otherFixedChargesMinor"],
    [input.currentAssetsMinor, "currentAssetsMinor"],
    [input.currentLiabilitiesMinor, "currentLiabilitiesMinor"],
    [input.netBorrowingBaseMinor, "netBorrowingBaseMinor"],
    [input.facilityUtilizationMinor, "facilityUtilizationMinor"],
  ];
  for (const [value, label] of nonnegative) assertNonNegativeMinorUnits(value, label);
  assertMinorUnits(input.covenantEbitdaMinor, "covenantEbitdaMinor");
  assertMinorUnits(input.cashAvailableForDebtServiceMinor, "cashAvailableForDebtServiceMinor");
}

function activeAt(definition: CovenantDefinition, asOf: IsoTimestamp): boolean {
  const time = timestampMillis(asOf);
  const effective = timestampMillis(definition.effectiveAt);
  const expires = definition.expiresAt ? timestampMillis(definition.expiresAt) : null;
  if (expires !== null && expires <= effective) {
    throw new RangeError(`covenant ${definition.id} expiry must follow its effective timestamp`);
  }
  return time >= effective && (expires === null || time < expires);
}

function amountResult(
  definition: CovenantDefinition,
  value: number,
  threshold: number,
  minimum: boolean,
  formula: string,
  components: Record<string, number>,
): CovenantEvaluation {
  assertMinorUnits(value, "covenant value");
  const headroom = minimum ? value - threshold : threshold - value;
  assertMinorUnits(headroom, "covenant headroom");
  return {
    covenantId: definition.id,
    kind: definition.kind,
    status: headroom >= 0 ? "pass" : "breach",
    value,
    threshold,
    unit: "minor_units",
    headroom,
    numerator: value,
    denominator: null,
    formula,
    components: Object.freeze(components),
    explanation: headroom >= 0
      ? `Compliant with ${headroom} minor units of headroom.`
      : `Breached by ${Math.abs(headroom)} minor units.`,
  };
}

function ratioResult(
  definition: CovenantDefinition,
  numerator: number,
  denominator: number,
  threshold: number,
  minimum: boolean,
  formula: string,
  components: Record<string, number>,
  zeroPolicy: "pass" | "breach" | "not_measurable",
): CovenantEvaluation {
  assertMinorUnits(numerator, "covenant numerator");
  assertMinorUnits(denominator, "covenant denominator");
  if (denominator <= 0) {
    if (zeroPolicy === "not_measurable") {
      return {
        covenantId: definition.id,
        kind: definition.kind,
        status: "not_measurable",
        value: null,
        threshold,
        unit: "ratio",
        headroom: null,
        numerator,
        denominator,
        formula,
        components: Object.freeze(components),
        explanation: "The contractual denominator is non-positive; this definition requires review.",
      };
    }
    const status = zeroPolicy;
    return {
      covenantId: definition.id,
      kind: definition.kind,
      status,
      value: status === "pass" ? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY,
      threshold,
      unit: "ratio",
      headroom: status === "pass" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY,
      numerator,
      denominator,
      formula,
      components: Object.freeze(components),
      explanation: status === "pass"
        ? "No positive contractual denominator and the covenant policy treats this state as compliant."
        : "The denominator is non-positive and the covenant policy treats this state as a breach.",
    };
  }
  const value = numerator / denominator;
  const headroom = minimum ? value - threshold : threshold - value;
  return {
    covenantId: definition.id,
    kind: definition.kind,
    status: headroom >= 0 ? "pass" : "breach",
    value,
    threshold,
    unit: "ratio",
    headroom,
    numerator,
    denominator,
    formula,
    components: Object.freeze(components),
    explanation: headroom >= 0
      ? `Compliant with ${headroom.toFixed(4)}x of headroom.`
      : `Breached by ${Math.abs(headroom).toFixed(4)}x.`,
  };
}

export function evaluateCovenant(
  definition: CovenantDefinition,
  input: CovenantInputs,
): CovenantEvaluation {
  assertInputs(input);
  if (!definition.id || !definition.name) throw new TypeError("covenant id and name are required");
  if (!activeAt(definition, input.asOf)) {
    return {
      covenantId: definition.id,
      kind: definition.kind,
      status: "not_effective",
      value: null,
      threshold: "thresholdMinor" in definition ? definition.thresholdMinor : definition.thresholdRatio,
      unit: "thresholdMinor" in definition ? "minor_units" : "ratio",
      headroom: null,
      numerator: 0,
      denominator: null,
      formula: "Not calculated outside the covenant effective period.",
      components: Object.freeze({}),
      explanation: "Covenant is not effective at the measurement timestamp.",
    };
  }

  switch (definition.kind) {
    case "minimum_liquidity": {
      assertNonNegativeMinorUnits(definition.thresholdMinor, "minimum liquidity threshold");
      assertBasisPoints(definition.restrictedCashRecognitionBps);
      const recognizedRestrictedCashMinor = recognizedAmount(
        input.restrictedCashMinor,
        definition.restrictedCashRecognitionBps,
      );
      const recognizedUndrawnMinor = definition.includeEligibleUndrawnLiquidity
        ? input.eligibleUndrawnLiquidityMinor
        : 0;
      const value = input.unrestrictedCashMinor + recognizedUndrawnMinor + recognizedRestrictedCashMinor;
      return amountResult(
        definition,
        value,
        definition.thresholdMinor,
        true,
        COVENANT_FORMULA_FIXTURES.minimumLiquidity,
        {
          unrestrictedCashMinor: input.unrestrictedCashMinor,
          recognizedUndrawnMinor,
          recognizedRestrictedCashMinor,
        },
      );
    }

    case "maximum_net_leverage": {
      if (!Number.isFinite(definition.thresholdRatio) || definition.thresholdRatio < 0) {
        throw new RangeError("maximum net leverage threshold must be nonnegative");
      }
      if (definition.cashNettingCapMinor !== undefined) {
        assertNonNegativeMinorUnits(definition.cashNettingCapMinor, "cash netting cap");
      }
      const nettableCashMinor = Math.min(
        input.unrestrictedCashMinor,
        definition.cashNettingCapMinor ?? input.unrestrictedCashMinor,
      );
      const netDebtMinor = Math.max(0, input.fundedDebtMinor - nettableCashMinor);
      return ratioResult(
        definition,
        netDebtMinor,
        input.covenantEbitdaMinor,
        definition.thresholdRatio,
        false,
        COVENANT_FORMULA_FIXTURES.maximumNetLeverage,
        {
          fundedDebtMinor: input.fundedDebtMinor,
          nettableCashMinor,
          netDebtMinor,
          covenantEbitdaMinor: input.covenantEbitdaMinor,
        },
        "breach",
      );
    }

    case "minimum_fixed_charge_coverage": {
      if (!Number.isFinite(definition.thresholdRatio) || definition.thresholdRatio < 0) {
        throw new RangeError("minimum fixed charge coverage threshold must be nonnegative");
      }
      const includedDistributionsMinor = definition.includeDistributions ? input.distributionsMinor : 0;
      const includedLeasePaymentsMinor = definition.includeLeasePayments ? input.leasePaymentsMinor : 0;
      const numerator = input.covenantEbitdaMinor - input.cashTaxesMinor -
        input.unfundedCapitalExpendituresMinor - includedDistributionsMinor;
      const denominator = input.cashInterestMinor + input.scheduledPrincipalMinor +
        includedLeasePaymentsMinor + input.otherFixedChargesMinor;
      const passWithoutCharges = definition.zeroFixedChargesPolicy === "pass_if_numerator_nonnegative" &&
        numerator >= 0;
      return ratioResult(
        definition,
        numerator,
        denominator,
        definition.thresholdRatio,
        true,
        COVENANT_FORMULA_FIXTURES.fixedChargeCoverage,
        {
          covenantEbitdaMinor: input.covenantEbitdaMinor,
          cashTaxesMinor: input.cashTaxesMinor,
          unfundedCapitalExpendituresMinor: input.unfundedCapitalExpendituresMinor,
          includedDistributionsMinor,
          cashInterestMinor: input.cashInterestMinor,
          scheduledPrincipalMinor: input.scheduledPrincipalMinor,
          includedLeasePaymentsMinor,
          otherFixedChargesMinor: input.otherFixedChargesMinor,
        },
        definition.zeroFixedChargesPolicy === "not_measurable"
          ? "not_measurable"
          : passWithoutCharges ? "pass" : "breach",
      );
    }

    case "minimum_debt_service_coverage": {
      if (!Number.isFinite(definition.thresholdRatio) || definition.thresholdRatio < 0) {
        throw new RangeError("minimum debt service coverage threshold must be nonnegative");
      }
      const denominator = input.cashInterestMinor + input.scheduledPrincipalMinor;
      const passWithoutDebtService = definition.zeroDebtServicePolicy === "pass_if_cfads_nonnegative" &&
        input.cashAvailableForDebtServiceMinor >= 0;
      return ratioResult(
        definition,
        input.cashAvailableForDebtServiceMinor,
        denominator,
        definition.thresholdRatio,
        true,
        COVENANT_FORMULA_FIXTURES.debtServiceCoverage,
        {
          cashAvailableForDebtServiceMinor: input.cashAvailableForDebtServiceMinor,
          cashInterestMinor: input.cashInterestMinor,
          scheduledPrincipalMinor: input.scheduledPrincipalMinor,
        },
        definition.zeroDebtServicePolicy === "not_measurable"
          ? "not_measurable"
          : passWithoutDebtService ? "pass" : "breach",
      );
    }

    case "minimum_current_ratio": {
      if (!Number.isFinite(definition.thresholdRatio) || definition.thresholdRatio < 0) {
        throw new RangeError("minimum current ratio threshold must be nonnegative");
      }
      const passWithoutCurrentLiabilities =
        definition.zeroCurrentLiabilitiesPolicy === "pass_if_assets_nonnegative" &&
        input.currentAssetsMinor >= 0;
      return ratioResult(
        definition,
        input.currentAssetsMinor,
        input.currentLiabilitiesMinor,
        definition.thresholdRatio,
        true,
        COVENANT_FORMULA_FIXTURES.currentRatio,
        {
          currentAssetsMinor: input.currentAssetsMinor,
          currentLiabilitiesMinor: input.currentLiabilitiesMinor,
        },
        definition.zeroCurrentLiabilitiesPolicy === "not_measurable"
          ? "not_measurable"
          : passWithoutCurrentLiabilities ? "pass" : "breach",
      );
    }

    case "minimum_borrowing_base_excess": {
      assertNonNegativeMinorUnits(
        definition.thresholdMinor,
        "minimum borrowing base excess threshold",
      );
      const value = input.netBorrowingBaseMinor - input.facilityUtilizationMinor;
      return amountResult(
        definition,
        value,
        definition.thresholdMinor,
        true,
        COVENANT_FORMULA_FIXTURES.borrowingBaseExcess,
        {
          netBorrowingBaseMinor: input.netBorrowingBaseMinor,
          facilityUtilizationMinor: input.facilityUtilizationMinor,
        },
      );
    }
  }
}

export function evaluateCovenants(
  definitions: readonly CovenantDefinition[],
  input: CovenantInputs,
): readonly CovenantEvaluation[] {
  const ids = new Set<string>();
  return Object.freeze(definitions.map((definition) => {
    if (ids.has(definition.id)) throw new TypeError(`duplicate covenant id: ${definition.id}`);
    ids.add(definition.id);
    return Object.freeze(evaluateCovenant(definition, input));
  }));
}
