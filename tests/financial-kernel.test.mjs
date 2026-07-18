import assert from "node:assert/strict";
import test from "node:test";

import {
  LedgerInvariantError,
  applyJournalEntry,
  calculateFacilityAvailability,
  cashPosition,
  cashPositionsByBoundary,
  createFacilityDrawSettlement,
  createLedger,
  createObligationSettlement,
  createReceivableSettlement,
  orderSettlementEvents,
  settleEvents,
  validateSettlementEvent,
} from "../lib/ledger.ts";
import {
  COVENANT_FORMULA_FIXTURES,
  createCovenantFixtures,
  evaluateCovenant,
  evaluateCovenants,
} from "../lib/covenants.ts";

const START = "2026-07-20T00:00:00.000Z";
const DAY_2 = "2026-07-21T10:00:00.000Z";

function account(id, accountClass, role, options = {}) {
  return {
    id,
    entityId: options.entityId ?? "entity.us",
    currency: options.currency ?? "USD",
    name: id,
    accountClass,
    role,
    ...(options.overdraftLimitMinor === undefined
      ? {}
      : { overdraftLimitMinor: options.overdraftLimitMinor }),
    ...(options.cashRestriction ? { cashRestriction: options.cashRestriction } : {}),
  };
}

const coreAccounts = Object.freeze([
  account("cash.operating", "asset", "cash"),
  account("cash.restricted", "asset", "cash", {
    cashRestriction: {
      restricted: true,
      permittedUses: ["payroll", "restriction_release"],
      releaseAt: "2026-08-01T00:00:00.000Z",
    },
  }),
  account("ar.trade", "asset", "receivable"),
  account("ap.trade", "liability", "payable"),
  account("debt.revolver", "liability", "debt"),
  account("equity.opening", "equity", "equity"),
]);

function coreLedger() {
  return createLedger({
    asOf: START,
    accounts: coreAccounts,
    openingBalances: {
      "cash.operating": 100_000,
      "cash.restricted": 20_000,
      "ar.trade": 50_000,
      "ap.trade": -120_000,
      "debt.revolver": 0,
      "equity.opening": -50_000,
    },
  });
}

function receivable() {
  return {
    id: "ar.001",
    entityId: "entity.us",
    counterpartyId: "customer.a",
    currency: "USD",
    originalAmountMinor: 50_000,
    outstandingAmountMinor: 50_000,
    issuedAt: START,
    dueAt: DAY_2,
    expectedCollectionAt: DAY_2,
    collectionProbabilityBps: 8_500,
    status: "open",
  };
}

function obligation(amount = 120_000, obligationClass = "statutory", purpose = "tax_payment") {
  return {
    id: `ob.${obligationClass}`,
    entityId: "entity.us",
    counterpartyId: "authority.a",
    currency: "USD",
    originalAmountMinor: amount,
    outstandingAmountMinor: amount,
    dueAt: DAY_2,
    obligationClass,
    purpose,
    status: "open",
  };
}

test("91-day ledger settles deterministic timestamp/priority order and chains audit evidence", () => {
  const collection = createReceivableSettlement(receivable(), {
    eventId: "event.collection",
    journalEntryId: "journal.collection",
    effectiveAt: DAY_2,
    amountMinor: 40_000,
    cashAccountId: "cash.operating",
    receivableAccountId: "ar.trade",
    sequence: 99,
  });
  const taxPayment = createObligationSettlement(obligation(), {
    eventId: "event.tax",
    journalEntryId: "journal.tax",
    effectiveAt: DAY_2,
    amountMinor: 120_000,
    cashAccountId: "cash.operating",
    obligationAccountId: "ap.trade",
    sequence: 1,
  });

  const ordered = orderSettlementEvents([taxPayment, collection]);
  assert.deepEqual(ordered.map((event) => event.id), ["event.collection", "event.tax"]);

  const run = settleEvents(coreLedger(), [taxPayment, collection]);
  assert.equal(run.halted, false);
  assert.deepEqual(run.settledEventIds, ["event.collection", "event.tax"]);
  assert.equal(run.ledger.balances["cash.operating"], 20_000);
  assert.equal(run.ledger.balances["ar.trade"], 10_000);
  assert.equal(run.ledger.balances["ap.trade"], 0);
  assert.equal(cashPosition(run.ledger), 20_000);
  assert.equal(cashPosition(run.ledger, { includeRestricted: true }), 40_000);
  assert.equal(run.ledger.auditTrail.length, 2);
  assert.equal(run.ledger.auditTrail[1].previousTraceHash, run.ledger.auditTrail[0].traceHash);
  assert.notEqual(run.ledger.auditTrail[0].traceHash, run.ledger.auditTrail[1].traceHash);
  assert.deepEqual(run.ledger.processedEventIds, ["event.collection", "event.tax"]);
});

test("journal invariants reject unbalanced lines, wrong entity/currency, duplicates, and horizon overflow", () => {
  const ledger = coreLedger();
  const baseEntry = {
    id: "journal.bad",
    effectiveAt: DAY_2,
    memo: "invalid",
    source: { type: "manual", id: "source.1" },
    lines: [
      {
        accountId: "cash.operating",
        entityId: "entity.us",
        currency: "USD",
        debitMinor: 1_000,
        creditMinor: 0,
      },
      {
        accountId: "equity.opening",
        entityId: "entity.us",
        currency: "USD",
        debitMinor: 0,
        creditMinor: 999,
      },
    ],
  };
  assert.throws(
    () => applyJournalEntry(ledger, baseEntry),
    (error) => error instanceof LedgerInvariantError && error.code === "UNBALANCED_ENTRY",
  );
  assert.throws(
    () => applyJournalEntry(ledger, {
      ...baseEntry,
      id: "journal.boundary",
      lines: [
        { ...baseEntry.lines[0], entityId: "entity.wrong" },
        { ...baseEntry.lines[1], creditMinor: 1_000 },
      ],
    }),
    (error) => error instanceof LedgerInvariantError && error.code === "BOUNDARY_MISMATCH",
  );
  assert.throws(
    () => applyJournalEntry(ledger, {
      ...baseEntry,
      id: "journal.future",
      effectiveAt: "2026-10-19T00:00:00.000Z",
      lines: [baseEntry.lines[0], { ...baseEntry.lines[1], creditMinor: 1_000 }],
    }),
    (error) => error instanceof LedgerInvariantError && error.code === "OUTSIDE_HORIZON",
  );

  const collection = createReceivableSettlement(receivable(), {
    eventId: "event.duplicate",
    journalEntryId: "journal.duplicate",
    effectiveAt: DAY_2,
    amountMinor: 1_000,
    cashAccountId: "cash.operating",
    receivableAccountId: "ar.trade",
    sequence: 1,
  });
  assert.throws(
    () => orderSettlementEvents([collection, collection]),
    (error) => error instanceof LedgerInvariantError && error.code === "DUPLICATE_EVENT",
  );
});

test("settlement kind cannot disguise economically different journal semantics", () => {
  const collection = createReceivableSettlement(receivable(), {
    eventId: "event.semantic",
    journalEntryId: "journal.semantic",
    effectiveAt: DAY_2,
    amountMinor: 1_000,
    cashAccountId: "cash.operating",
    receivableAccountId: "ar.trade",
    sequence: 1,
  });
  const disguised = { ...collection, kind: "facility_draw" };
  assert.throws(
    () => validateSettlementEvent(coreLedger(), disguised),
    (error) => error instanceof LedgerInvariantError && error.code === "INVALID_ENTRY",
  );
});

test("each legal-entity/currency boundary must balance independently", () => {
  const accounts = [
    account("us.cash", "asset", "cash"),
    account("us.due.to", "liability", "intercompany"),
    account("eu.cash", "asset", "cash", { entityId: "entity.eu", currency: "EUR" }),
    account("eu.due.from", "asset", "intercompany", { entityId: "entity.eu", currency: "EUR" }),
    account("eu.equity", "equity", "equity", { entityId: "entity.eu", currency: "EUR" }),
  ];
  const ledger = createLedger({
    asOf: START,
    accounts,
    openingBalances: { "eu.cash": 20_000, "eu.equity": -20_000 },
  });
  const invalidCrossNetting = {
    id: "journal.cross-net",
    effectiveAt: DAY_2,
    memo: "Invalid cross-boundary netting",
    source: { type: "manual", id: "cross" },
    lines: [
      { accountId: "us.cash", entityId: "entity.us", currency: "USD", debitMinor: 10_000, creditMinor: 0 },
      { accountId: "eu.cash", entityId: "entity.eu", currency: "EUR", debitMinor: 0, creditMinor: 10_000 },
    ],
  };
  assert.throws(
    () => applyJournalEntry(ledger, invalidCrossNetting),
    (error) => error instanceof LedgerInvariantError && error.code === "UNBALANCED_ENTRY",
  );

  const validFourLine = {
    ...invalidCrossNetting,
    id: "journal.intercompany",
    memo: "Balanced intercompany posting with explicit due-to/due-from",
    lines: [
      invalidCrossNetting.lines[0],
      { accountId: "us.due.to", entityId: "entity.us", currency: "USD", debitMinor: 0, creditMinor: 10_000 },
      { accountId: "eu.due.from", entityId: "entity.eu", currency: "EUR", debitMinor: 10_000, creditMinor: 0 },
      invalidCrossNetting.lines[1],
    ],
  };
  const posted = applyJournalEntry(ledger, validFourLine);
  assert.equal(posted.balances["us.cash"], 10_000);
  assert.equal(posted.balances["eu.cash"], 10_000);
  assert.throws(() => cashPosition(posted), /cannot net legal-entity\/currency boundaries/);
  assert.deepEqual(cashPositionsByBoundary(posted), {
    "entity.us/USD": 10_000,
    "entity.eu/EUR": 10_000,
  });
});

test("cash cannot go negative without explicit overdraft support and rejected posting is atomic", () => {
  const ledger = coreLedger();
  const tooLarge = createObligationSettlement(obligation(100_001), {
    eventId: "event.overdraw",
    journalEntryId: "journal.overdraw",
    effectiveAt: DAY_2,
    amountMinor: 100_001,
    cashAccountId: "cash.operating",
    obligationAccountId: "ap.trade",
    sequence: 1,
  });
  const run = settleEvents(ledger, [tooLarge]);
  assert.equal(run.halted, true);
  assert.equal(run.rejected[0].code, "UNSUPPORTED_NEGATIVE_CASH");
  assert.strictEqual(run.ledger, ledger);
  assert.equal(run.ledger.auditTrail.length, 0);

  const overdraftAccounts = [
    account("cash.od", "asset", "cash", { overdraftLimitMinor: 5_000 }),
    account("equity.od", "equity", "equity"),
  ];
  const odLedger = createLedger({ asOf: START, accounts: overdraftAccounts });
  const entry = (amount, id) => ({
    id,
    effectiveAt: DAY_2,
    memo: id,
    source: { type: "manual", id },
    lines: [
      { accountId: "equity.od", entityId: "entity.us", currency: "USD", debitMinor: amount, creditMinor: 0 },
      { accountId: "cash.od", entityId: "entity.us", currency: "USD", debitMinor: 0, creditMinor: amount },
    ],
  });
  assert.equal(applyJournalEntry(odLedger, entry(5_000, "journal.od.ok")).balances["cash.od"], -5_000);
  assert.throws(
    () => applyJournalEntry(odLedger, entry(5_001, "journal.od.fail")),
    (error) => error instanceof LedgerInvariantError && error.code === "UNSUPPORTED_NEGATIVE_CASH",
  );
});

test("restricted cash enforces use-of-funds and contractual release date", () => {
  const ledger = coreLedger();
  const restrictedPayment = (purpose, effectiveAt, id) => ({
    id,
    effectiveAt,
    memo: id,
    purpose,
    source: { type: "manual", id },
    lines: [
      { accountId: "ap.trade", entityId: "entity.us", currency: "USD", debitMinor: 5_000, creditMinor: 0 },
      { accountId: "cash.restricted", entityId: "entity.us", currency: "USD", debitMinor: 0, creditMinor: 5_000 },
    ],
  });
  assert.throws(
    () => applyJournalEntry(ledger, restrictedPayment("supplier_payment", DAY_2, "journal.restricted.bad")),
    (error) => error instanceof LedgerInvariantError && error.code === "RESTRICTED_CASH_VIOLATION",
  );
  assert.equal(
    applyJournalEntry(ledger, restrictedPayment("payroll", DAY_2, "journal.restricted.payroll"))
      .balances["cash.restricted"],
    15_000,
  );
  assert.throws(
    () => applyJournalEntry(
      ledger,
      restrictedPayment("restriction_release", DAY_2, "journal.restricted.early-release"),
    ),
    (error) => error instanceof LedgerInvariantError && error.code === "RESTRICTED_CASH_VIOLATION",
  );
});

function facility(overrides = {}) {
  return {
    id: "facility.abl",
    entityId: "entity.us",
    currency: "USD",
    committedLimitMinor: 1_000_000,
    drawnPrincipalMinor: 300_000,
    lettersOfCreditMinor: 100_000,
    borrowingBase: {
      eligibleReceivablesMinor: 800_000,
      receivablesAdvanceRateBps: 8_000,
      eligibleInventoryMinor: 200_000,
      inventoryAdvanceRateBps: 5_000,
      otherEligibleCollateralMinor: 50_000,
      reservesMinor: 40_000,
    },
    availability: "active",
    conditionsPrecedentSatisfied: true,
    representationsTrue: true,
    crossDefaultTriggered: false,
    maturityAt: "2027-07-20T00:00:00.000Z",
    ...overrides,
  };
}

test("facility drawable amount is capped by commitment, utilization, borrowing base, and default state", () => {
  const available = calculateFacilityAvailability(facility(), DAY_2);
  assert.deepEqual(available, {
    facilityId: "facility.abl",
    drawableMinor: 350_000,
    commitmentAvailabilityMinor: 600_000,
    borrowingBaseAvailabilityMinor: 350_000,
    netBorrowingBaseMinor: 750_000,
    blocked: false,
    blockingReasons: [],
  });
  const blocked = calculateFacilityAvailability(
    facility({ crossDefaultTriggered: true, representationsTrue: false }),
    DAY_2,
  );
  assert.equal(blocked.drawableMinor, 0);
  assert.equal(blocked.blocked, true);
  assert.deepEqual(blocked.blockingReasons, [
    "representations_not_true",
    "cross_default_triggered",
  ]);
  assert.equal(
    calculateFacilityAvailability(facility(), "2027-07-20T00:00:00.000Z").drawableMinor,
    0,
  );

  assert.throws(
    () => createFacilityDrawSettlement(facility(), {
      eventId: "event.draw.too-large",
      journalEntryId: "journal.draw.too-large",
      effectiveAt: DAY_2,
      amountMinor: 350_001,
      cashAccountId: "cash.operating",
      facilityLiabilityAccountId: "debt.revolver",
      sequence: 1,
    }),
    /no greater than drawable amount 350000/,
  );
  const draw = createFacilityDrawSettlement(facility(), {
    eventId: "event.draw",
    journalEntryId: "journal.draw",
    effectiveAt: DAY_2,
    amountMinor: 350_000,
    cashAccountId: "cash.operating",
    facilityLiabilityAccountId: "debt.revolver",
    sequence: 1,
  });
  const posted = settleEvents(coreLedger(), [draw]).ledger;
  assert.equal(posted.balances["cash.operating"], 450_000);
  assert.equal(posted.balances["debt.revolver"], -350_000);
});

function covenantInput(overrides = {}) {
  return {
    asOf: DAY_2,
    unrestrictedCashMinor: 100_000,
    restrictedCashMinor: 500_000,
    eligibleUndrawnLiquidityMinor: 350_000,
    fundedDebtMinor: 600_000,
    covenantEbitdaMinor: 200_000,
    cashTaxesMinor: 20_000,
    unfundedCapitalExpendituresMinor: 30_000,
    distributionsMinor: 10_000,
    cashInterestMinor: 20_000,
    scheduledPrincipalMinor: 30_000,
    leasePaymentsMinor: 10_000,
    otherFixedChargesMinor: 10_000,
    cashAvailableForDebtServiceMinor: 120_000,
    currentAssetsMinor: 300_000,
    currentLiabilitiesMinor: 150_000,
    netBorrowingBaseMinor: 750_000,
    facilityUtilizationMinor: 400_000,
    ...overrides,
  };
}

test("covenant fixtures calculate disclosed formulas and economically meaningful headroom", () => {
  const definitions = createCovenantFixtures({
    effectiveAt: START,
    minimumLiquidityMinor: 400_000,
    maximumNetLeverageRatio: 3,
    minimumFixedChargeCoverageRatio: 1.5,
    minimumDebtServiceCoverageRatio: 1.25,
    minimumCurrentRatio: 1.5,
    minimumBorrowingBaseExcessMinor: 100_000,
  });
  const results = evaluateCovenants(definitions, covenantInput());
  assert.equal(results.length, 6);
  assert.deepEqual(
    results.map((result) => [result.kind, result.status, result.value, result.headroom]),
    [
      ["minimum_liquidity", "pass", 450_000, 50_000],
      ["maximum_net_leverage", "pass", 2.5, 0.5],
      ["minimum_fixed_charge_coverage", "pass", 2, 0.5],
      ["minimum_debt_service_coverage", "pass", 2.4, 1.15],
      ["minimum_current_ratio", "pass", 2, 0.5],
      ["minimum_borrowing_base_excess", "pass", 350_000, 250_000],
    ],
  );
  assert.match(COVENANT_FORMULA_FIXTURES.maximumNetLeverage, /funded debt/);
  assert.equal(results[0].components.recognizedRestrictedCashMinor, 0);

  const leverage = definitions.find((item) => item.kind === "maximum_net_leverage");
  const negativeEbitda = evaluateCovenant(leverage, covenantInput({ covenantEbitdaMinor: -1 }));
  assert.equal(negativeEbitda.status, "breach");
  assert.equal(negativeEbitda.value, Number.POSITIVE_INFINITY);
  assert.equal(negativeEbitda.headroom, Number.NEGATIVE_INFINITY);
});

test("zero-denominator covenant policy is explicit rather than silently dividing by zero", () => {
  const definition = {
    id: "covenant.dscr.review",
    name: "DSCR requiring review",
    kind: "minimum_debt_service_coverage",
    effectiveAt: START,
    thresholdRatio: 1.25,
    zeroDebtServicePolicy: "not_measurable",
  };
  const result = evaluateCovenant(definition, covenantInput({
    cashInterestMinor: 0,
    scheduledPrincipalMinor: 0,
  }));
  assert.equal(result.status, "not_measurable");
  assert.equal(result.value, null);
  assert.equal(result.headroom, null);
});
