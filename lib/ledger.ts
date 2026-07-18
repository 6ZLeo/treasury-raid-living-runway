import type {
  AccountId,
  CreditFacility,
  FacilityAvailability,
  IsoTimestamp,
  JournalEntry,
  LedgerAccount,
  MinorUnits,
  Obligation,
  Receivable,
  SettlementEvent,
} from "./domain.ts";
import {
  SETTLEMENT_PRIORITY,
  assertBasisPoints,
  assertCurrencyCode,
  assertMinorUnits,
  assertNonNegativeMinorUnits,
  obligationSettlementPriority,
  timestampMillis,
} from "./domain.ts";

const DAY_MILLIS = 86_400_000;

export type LedgerErrorCode =
  | "INVALID_ENTRY"
  | "UNBALANCED_ENTRY"
  | "BOUNDARY_MISMATCH"
  | "OUTSIDE_HORIZON"
  | "CHRONOLOGY_VIOLATION"
  | "DUPLICATE_ENTRY"
  | "DUPLICATE_EVENT"
  | "UNSUPPORTED_NEGATIVE_CASH"
  | "RESTRICTED_CASH_VIOLATION";

export class LedgerInvariantError extends Error {
  readonly code: LedgerErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: LedgerErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "LedgerInvariantError";
    this.code = code;
    this.details = Object.freeze({ ...details });
  }
}

export interface AccountTransition {
  accountId: AccountId;
  debitMinor: MinorUnits;
  creditMinor: MinorUnits;
  beforeMinor: MinorUnits;
  afterMinor: MinorUnits;
}

export interface AuditRecord {
  ordinal: number;
  eventId?: string;
  entryId: string;
  effectiveAt: IsoTimestamp;
  sourceType: JournalEntry["source"]["type"];
  sourceId: string;
  memo: string;
  transitions: readonly AccountTransition[];
  previousTraceHash: string;
  traceHash: string;
}

export interface LedgerState {
  asOf: IsoTimestamp;
  horizonDays: number;
  horizonEndsAt: IsoTimestamp;
  accounts: readonly LedgerAccount[];
  balances: Readonly<Record<AccountId, MinorUnits>>;
  auditTrail: readonly AuditRecord[];
  processedEventIds: readonly string[];
}

export interface CreateLedgerInput {
  asOf: IsoTimestamp;
  horizonDays?: number;
  accounts: readonly LedgerAccount[];
  /** Signed debit-minus-credit book balances. Opening balances must balance. */
  openingBalances?: Readonly<Record<AccountId, MinorUnits>>;
}

export interface RejectedSettlement {
  eventId: string;
  effectiveAt: IsoTimestamp;
  code: LedgerErrorCode | "UNKNOWN";
  message: string;
}

export interface SettlementRun {
  ledger: LedgerState;
  orderedEventIds: readonly string[];
  settledEventIds: readonly string[];
  rejected: readonly RejectedSettlement[];
  halted: boolean;
}

function boundaryKey(entityId: string, currency: string): string {
  return `${entityId}\u0000${currency}`;
}

function accountIndex(accounts: readonly LedgerAccount[]): Map<AccountId, LedgerAccount> {
  const index = new Map<AccountId, LedgerAccount>();
  for (const account of accounts) {
    if (index.has(account.id)) {
      throw new TypeError(`duplicate account id: ${account.id}`);
    }
    if (!account.id || !account.entityId || !account.name) {
      throw new TypeError("account id, entity id, and name are required");
    }
    assertCurrencyCode(account.currency);
    if (account.role === "cash") {
      assertNonNegativeMinorUnits(account.overdraftLimitMinor ?? 0, `${account.id}.overdraftLimitMinor`);
      if (account.cashRestriction?.restricted && account.overdraftLimitMinor) {
        throw new TypeError(`restricted cash account ${account.id} cannot have an overdraft`);
      }
    } else if (account.cashRestriction || account.overdraftLimitMinor !== undefined) {
      throw new TypeError(`cash controls may only be configured on cash account ${account.id}`);
    }
    index.set(account.id, account);
  }
  return index;
}

function assertOpeningBalancesBalance(
  accounts: readonly LedgerAccount[],
  balances: Readonly<Record<AccountId, MinorUnits>>,
): void {
  const index = accountIndex(accounts);
  const totals = new Map<string, number>();
  for (const [accountId, amount] of Object.entries(balances)) {
    assertMinorUnits(amount, `openingBalances.${accountId}`);
    const account = index.get(accountId);
    if (!account) throw new TypeError(`opening balance references unknown account: ${accountId}`);
    const key = boundaryKey(account.entityId, account.currency);
    const total = (totals.get(key) ?? 0) + amount;
    assertMinorUnits(total, `opening boundary total ${key}`);
    totals.set(key, total);
  }
  for (const [key, total] of totals) {
    if (total !== 0) {
      throw new LedgerInvariantError(
        "UNBALANCED_ENTRY",
        `opening balances do not balance for ${key.replace("\u0000", "/")}`,
        { boundary: key, differenceMinor: total },
      );
    }
  }
}

function assertSupportedCashBalances(
  accounts: readonly LedgerAccount[],
  balances: Readonly<Record<AccountId, MinorUnits>>,
): void {
  for (const account of accounts) {
    if (account.role !== "cash") continue;
    const balance = balances[account.id] ?? 0;
    const floor = -(account.overdraftLimitMinor ?? 0);
    if (balance < floor) {
      throw new LedgerInvariantError(
        "UNSUPPORTED_NEGATIVE_CASH",
        `cash account ${account.id} would be ${balance}, below supported floor ${floor}`,
        { accountId: account.id, balanceMinor: balance, supportedFloorMinor: floor },
      );
    }
  }
}

export function createLedger(input: CreateLedgerInput): LedgerState {
  const start = timestampMillis(input.asOf, "asOf");
  const horizonDays = input.horizonDays ?? 91;
  if (!Number.isInteger(horizonDays) || horizonDays <= 0) {
    throw new RangeError("horizonDays must be a positive integer");
  }
  accountIndex(input.accounts);
  const balances: Record<AccountId, MinorUnits> = {};
  for (const account of input.accounts) balances[account.id] = 0;
  for (const [accountId, amount] of Object.entries(input.openingBalances ?? {})) {
    balances[accountId] = amount;
  }
  assertOpeningBalancesBalance(input.accounts, balances);
  assertSupportedCashBalances(input.accounts, balances);
  return {
    asOf: input.asOf,
    horizonDays,
    horizonEndsAt: new Date(start + horizonDays * DAY_MILLIS).toISOString(),
    accounts: Object.freeze([...input.accounts]),
    balances: Object.freeze({ ...balances }),
    auditTrail: Object.freeze([]),
    processedEventIds: Object.freeze([]),
  };
}

function assertWithinHorizon(ledger: LedgerState, effectiveAt: IsoTimestamp): number {
  const time = timestampMillis(effectiveAt, "effectiveAt");
  if (time < timestampMillis(ledger.asOf) || time >= timestampMillis(ledger.horizonEndsAt)) {
    throw new LedgerInvariantError(
      "OUTSIDE_HORIZON",
      `${effectiveAt} is outside [${ledger.asOf}, ${ledger.horizonEndsAt})`,
      { effectiveAt, asOf: ledger.asOf, horizonEndsAt: ledger.horizonEndsAt },
    );
  }
  return time;
}

export function validateJournalEntry(ledger: LedgerState, entry: JournalEntry): void {
  const effectiveTime = assertWithinHorizon(ledger, entry.effectiveAt);
  if (!entry.id || !entry.memo || !entry.source?.id || !entry.source?.type) {
    throw new LedgerInvariantError("INVALID_ENTRY", "entry id, memo, and source are required");
  }
  if (entry.lines.length < 2) {
    throw new LedgerInvariantError("INVALID_ENTRY", "a journal entry requires at least two lines");
  }
  if (ledger.auditTrail.some((record) => record.entryId === entry.id)) {
    throw new LedgerInvariantError("DUPLICATE_ENTRY", `journal entry already posted: ${entry.id}`);
  }
  const previous = ledger.auditTrail.at(-1);
  if (previous && effectiveTime < timestampMillis(previous.effectiveAt)) {
    throw new LedgerInvariantError(
      "CHRONOLOGY_VIOLATION",
      `entry ${entry.id} precedes the last posted entry`,
      { previousEffectiveAt: previous.effectiveAt, effectiveAt: entry.effectiveAt },
    );
  }

  const accounts = accountIndex(ledger.accounts);
  const totals = new Map<string, { debit: number; credit: number }>();
  for (const [lineIndex, line] of entry.lines.entries()) {
    assertNonNegativeMinorUnits(line.debitMinor, `line ${lineIndex} debit`);
    assertNonNegativeMinorUnits(line.creditMinor, `line ${lineIndex} credit`);
    if ((line.debitMinor === 0) === (line.creditMinor === 0)) {
      throw new LedgerInvariantError(
        "INVALID_ENTRY",
        `line ${lineIndex} must have exactly one positive debit or credit`,
      );
    }
    const account = accounts.get(line.accountId);
    if (!account) {
      throw new LedgerInvariantError("BOUNDARY_MISMATCH", `unknown account: ${line.accountId}`);
    }
    if (account.entityId !== line.entityId || account.currency !== line.currency) {
      throw new LedgerInvariantError(
        "BOUNDARY_MISMATCH",
        `line ${lineIndex} does not match account entity/currency boundary`,
        {
          accountId: line.accountId,
          expectedEntityId: account.entityId,
          actualEntityId: line.entityId,
          expectedCurrency: account.currency,
          actualCurrency: line.currency,
        },
      );
    }
    const key = boundaryKey(line.entityId, line.currency);
    const total = totals.get(key) ?? { debit: 0, credit: 0 };
    total.debit += line.debitMinor;
    total.credit += line.creditMinor;
    assertMinorUnits(total.debit, `debits for ${key}`);
    assertMinorUnits(total.credit, `credits for ${key}`);
    totals.set(key, total);

    const restriction = account.cashRestriction;
    if (account.role === "cash" && line.creditMinor > 0 && restriction?.restricted) {
      if (!entry.purpose || !restriction.permittedUses.includes(entry.purpose)) {
        throw new LedgerInvariantError(
          "RESTRICTED_CASH_VIOLATION",
          `restricted cash ${account.id} cannot fund purpose ${entry.purpose ?? "(missing)"}`,
          { accountId: account.id, purpose: entry.purpose, permittedUses: restriction.permittedUses },
        );
      }
      if (
        entry.purpose === "restriction_release" &&
        restriction.releaseAt &&
        effectiveTime < timestampMillis(restriction.releaseAt)
      ) {
        throw new LedgerInvariantError(
          "RESTRICTED_CASH_VIOLATION",
          `restricted cash ${account.id} cannot be released before ${restriction.releaseAt}`,
          { accountId: account.id, releaseAt: restriction.releaseAt },
        );
      }
    }
  }
  for (const [key, total] of totals) {
    if (total.debit !== total.credit) {
      throw new LedgerInvariantError(
        "UNBALANCED_ENTRY",
        `journal entry is not balanced within ${key.replace("\u0000", "/")}`,
        { boundary: key, debitMinor: total.debit, creditMinor: total.credit },
      );
    }
  }
}

function traceHash(payload: string): string {
  // FNV-1a is an audit-corruption checksum, not a security signature.
  let hash = 0x811c9dc5;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function applyJournalEntry(
  ledger: LedgerState,
  entry: JournalEntry,
  eventId?: string,
): LedgerState {
  validateJournalEntry(ledger, entry);
  if (eventId && ledger.processedEventIds.includes(eventId)) {
    throw new LedgerInvariantError("DUPLICATE_EVENT", `settlement event already processed: ${eventId}`);
  }

  const balances: Record<AccountId, MinorUnits> = { ...ledger.balances };
  const aggregate = new Map<AccountId, { debit: number; credit: number }>();
  for (const line of entry.lines) {
    const amount = aggregate.get(line.accountId) ?? { debit: 0, credit: 0 };
    amount.debit += line.debitMinor;
    amount.credit += line.creditMinor;
    assertMinorUnits(amount.debit, `${line.accountId} aggregate debit`);
    assertMinorUnits(amount.credit, `${line.accountId} aggregate credit`);
    aggregate.set(line.accountId, amount);
  }

  const transitions: AccountTransition[] = [];
  for (const [accountId, amount] of aggregate) {
    const beforeMinor = balances[accountId] ?? 0;
    const afterMinor = beforeMinor + amount.debit - amount.credit;
    assertMinorUnits(afterMinor, `${accountId} resulting balance`);
    balances[accountId] = afterMinor;
    transitions.push({
      accountId,
      debitMinor: amount.debit,
      creditMinor: amount.credit,
      beforeMinor,
      afterMinor,
    });
  }
  assertSupportedCashBalances(ledger.accounts, balances);

  const previousTraceHash = ledger.auditTrail.at(-1)?.traceHash ?? "00000000";
  const ordinal = ledger.auditTrail.length + 1;
  const canonicalTrace = JSON.stringify({
    ordinal,
    eventId: eventId ?? null,
    entryId: entry.id,
    effectiveAt: entry.effectiveAt,
    source: entry.source,
    purpose: entry.purpose ?? null,
    transitions,
    previousTraceHash,
  });
  const record: AuditRecord = Object.freeze({
    ordinal,
    eventId,
    entryId: entry.id,
    effectiveAt: entry.effectiveAt,
    sourceType: entry.source.type,
    sourceId: entry.source.id,
    memo: entry.memo,
    transitions: Object.freeze(transitions),
    previousTraceHash,
    traceHash: traceHash(canonicalTrace),
  });

  return {
    ...ledger,
    balances: Object.freeze(balances),
    auditTrail: Object.freeze([...ledger.auditTrail, record]),
    processedEventIds: eventId
      ? Object.freeze([...ledger.processedEventIds, eventId])
      : ledger.processedEventIds,
  };
}

export function orderSettlementEvents(events: readonly SettlementEvent[]): readonly SettlementEvent[] {
  const ids = new Set<string>();
  for (const event of events) {
    if (ids.has(event.id)) {
      throw new LedgerInvariantError("DUPLICATE_EVENT", `duplicate settlement event: ${event.id}`);
    }
    ids.add(event.id);
    timestampMillis(event.effectiveAt, `${event.id}.effectiveAt`);
    if (!Number.isSafeInteger(event.priority) || !Number.isSafeInteger(event.sequence)) {
      throw new TypeError(`event ${event.id} priority and sequence must be safe integers`);
    }
    if (event.journalEntry.effectiveAt !== event.effectiveAt) {
      throw new LedgerInvariantError(
        "INVALID_ENTRY",
        `event ${event.id} and journal ${event.journalEntry.id} effective timestamps differ`,
      );
    }
  }
  return Object.freeze(
    [...events].sort((left, right) =>
      timestampMillis(left.effectiveAt) - timestampMillis(right.effectiveAt) ||
      left.priority - right.priority ||
      left.sequence - right.sequence ||
      left.id.localeCompare(right.id),
    ),
  );
}

export function validateSettlementEvent(ledger: LedgerState, event: SettlementEvent): void {
  const accounts = accountIndex(ledger.accounts);
  const roles = event.journalEntry.lines.map((line) => {
    const account = accounts.get(line.accountId);
    if (!account) {
      throw new LedgerInvariantError("BOUNDARY_MISMATCH", `unknown account: ${line.accountId}`);
    }
    return { role: account.role, movement: line.debitMinor - line.creditMinor, account };
  });
  const onlyRoles = (...allowed: LedgerAccount["role"][]) =>
    roles.every(({ role }) => allowed.includes(role));
  const movementFor = (role: LedgerAccount["role"]) =>
    roles.filter((item) => item.role === role).reduce((sum, item) => sum + item.movement, 0);
  const invalid = (message: string): never => {
    throw new LedgerInvariantError(
      "INVALID_ENTRY",
      `settlement ${event.id} has invalid ${event.kind} posting semantics: ${message}`,
    );
  };

  switch (event.kind) {
    case "receivable_collection":
      if (
        !onlyRoles("cash", "receivable") ||
        roles.some((item) => item.role === "cash" ? item.movement <= 0 : item.movement >= 0)
      ) {
        invalid("collection must debit cash and credit receivables only");
      }
      break;
    case "obligation_payment": {
      const permitted = ["cash", "payable", "debt", "tax", "payroll", "expense"] satisfies LedgerAccount["role"][];
      const noncashDebit = roles
        .filter((item) => item.role !== "cash")
        .reduce((sum, item) => sum + item.movement, 0);
      if (
        !onlyRoles(...permitted) || noncashDebit <= 0 ||
        roles.some((item) => item.role === "cash" ? item.movement >= 0 : item.movement <= 0)
      ) {
        invalid("payment must credit cash and debit an obligation or direct expense account");
      }
      break;
    }
    case "facility_draw":
      if (
        !onlyRoles("cash", "debt") ||
        roles.some((item) => item.role === "cash" ? item.movement <= 0 : item.movement >= 0)
      ) {
        invalid("draw must debit cash and credit facility debt only");
      }
      break;
    case "facility_repayment":
      if (
        !onlyRoles("cash", "debt") ||
        roles.some((item) => item.role === "cash" ? item.movement >= 0 : item.movement <= 0)
      ) {
        invalid("repayment must credit cash and debit facility debt only");
      }
      break;
    case "cash_transfer":
      if (!onlyRoles("cash") || movementFor("cash") !== 0) {
        invalid("cash transfer must contain only offsetting cash lines");
      }
      break;
    case "restriction_release": {
      const restrictedReduction = roles.some(({ account, movement }) =>
        Boolean(account.cashRestriction?.restricted) && movement < 0,
      );
      const unrestrictedIncrease = roles.some(({ account, movement }) =>
        !account.cashRestriction?.restricted && movement > 0,
      );
      if (
        !onlyRoles("cash") || movementFor("cash") !== 0 ||
        !restrictedReduction || !unrestrictedIncrease ||
        event.journalEntry.purpose !== "restriction_release"
      ) {
        invalid("release must move restricted cash to unrestricted cash using the release purpose");
      }
      break;
    }
    case "manual_journal":
      break;
  }
}

export function settleEvents(
  initialLedger: LedgerState,
  events: readonly SettlementEvent[],
  options: { rejectionPolicy?: "halt" | "continue" } = {},
): SettlementRun {
  const ordered = orderSettlementEvents(events);
  const orderedEventIds = ordered.map((event) => event.id);
  const settledEventIds: string[] = [];
  const rejected: RejectedSettlement[] = [];
  let ledger = initialLedger;
  let halted = false;

  for (const event of ordered) {
    try {
      if (ledger.processedEventIds.includes(event.id)) {
        throw new LedgerInvariantError("DUPLICATE_EVENT", `event already processed: ${event.id}`);
      }
      validateSettlementEvent(ledger, event);
      ledger = applyJournalEntry(ledger, event.journalEntry, event.id);
      settledEventIds.push(event.id);
    } catch (error) {
      const invariant = error instanceof LedgerInvariantError ? error : null;
      rejected.push({
        eventId: event.id,
        effectiveAt: event.effectiveAt,
        code: invariant?.code ?? "UNKNOWN",
        message: error instanceof Error ? error.message : String(error),
      });
      if ((options.rejectionPolicy ?? "halt") === "halt") {
        halted = true;
        break;
      }
    }
  }
  return {
    ledger,
    orderedEventIds: Object.freeze(orderedEventIds),
    settledEventIds: Object.freeze(settledEventIds),
    rejected: Object.freeze(rejected),
    halted,
  };
}

export function createReceivableSettlement(
  receivable: Receivable,
  input: {
    eventId: string;
    journalEntryId: string;
    effectiveAt: IsoTimestamp;
    amountMinor: MinorUnits;
    cashAccountId: AccountId;
    receivableAccountId: AccountId;
    sequence: number;
  },
): SettlementEvent {
  assertNonNegativeMinorUnits(receivable.originalAmountMinor, "original receivable amount");
  assertNonNegativeMinorUnits(receivable.outstandingAmountMinor, "outstanding receivable amount");
  if (receivable.outstandingAmountMinor > receivable.originalAmountMinor) {
    throw new RangeError("outstanding receivable cannot exceed original receivable");
  }
  assertNonNegativeMinorUnits(input.amountMinor, "collection amount");
  if (input.amountMinor === 0 || input.amountMinor > receivable.outstandingAmountMinor) {
    throw new RangeError("collection amount must be positive and no greater than outstanding receivable");
  }
  return {
    id: input.eventId,
    kind: "receivable_collection",
    effectiveAt: input.effectiveAt,
    priority: SETTLEMENT_PRIORITY.inbound,
    sequence: input.sequence,
    sourceReference: receivable.id,
    journalEntry: {
      id: input.journalEntryId,
      effectiveAt: input.effectiveAt,
      memo: `Collect receivable ${receivable.id}`,
      purpose: "customer_collection",
      source: { type: "payment", id: receivable.id },
      lines: [
        {
          accountId: input.cashAccountId,
          entityId: receivable.entityId,
          currency: receivable.currency,
          debitMinor: input.amountMinor,
          creditMinor: 0,
          counterpartyId: receivable.counterpartyId,
          receivableId: receivable.id,
        },
        {
          accountId: input.receivableAccountId,
          entityId: receivable.entityId,
          currency: receivable.currency,
          debitMinor: 0,
          creditMinor: input.amountMinor,
          counterpartyId: receivable.counterpartyId,
          receivableId: receivable.id,
        },
      ],
    },
  };
}

export function createObligationSettlement(
  obligation: Obligation,
  input: {
    eventId: string;
    journalEntryId: string;
    effectiveAt: IsoTimestamp;
    amountMinor: MinorUnits;
    cashAccountId: AccountId;
    obligationAccountId: AccountId;
    sequence: number;
  },
): SettlementEvent {
  assertNonNegativeMinorUnits(obligation.originalAmountMinor, "original obligation amount");
  assertNonNegativeMinorUnits(obligation.outstandingAmountMinor, "outstanding obligation amount");
  if (obligation.outstandingAmountMinor > obligation.originalAmountMinor) {
    throw new RangeError("outstanding obligation cannot exceed original obligation");
  }
  assertNonNegativeMinorUnits(input.amountMinor, "payment amount");
  if (input.amountMinor === 0 || input.amountMinor > obligation.outstandingAmountMinor) {
    throw new RangeError("payment amount must be positive and no greater than outstanding obligation");
  }
  return {
    id: input.eventId,
    kind: "obligation_payment",
    effectiveAt: input.effectiveAt,
    priority: obligationSettlementPriority(obligation.obligationClass),
    sequence: input.sequence,
    sourceReference: obligation.id,
    journalEntry: {
      id: input.journalEntryId,
      effectiveAt: input.effectiveAt,
      memo: `Pay obligation ${obligation.id}`,
      purpose: obligation.purpose,
      source: { type: "payment", id: obligation.id },
      lines: [
        {
          accountId: input.obligationAccountId,
          entityId: obligation.entityId,
          currency: obligation.currency,
          debitMinor: input.amountMinor,
          creditMinor: 0,
          counterpartyId: obligation.counterpartyId,
          obligationId: obligation.id,
        },
        {
          accountId: input.cashAccountId,
          entityId: obligation.entityId,
          currency: obligation.currency,
          debitMinor: 0,
          creditMinor: input.amountMinor,
          counterpartyId: obligation.counterpartyId,
          obligationId: obligation.id,
        },
      ],
    },
  };
}

function advanceAmount(amountMinor: number, rateBps: number): number {
  assertNonNegativeMinorUnits(amountMinor, "eligible collateral");
  assertBasisPoints(rateBps, "advance rate");
  // Quotient/remainder avoids an intermediate amount × bps overflow.
  const quotient = Math.floor(amountMinor / 10_000);
  const remainder = amountMinor % 10_000;
  const result = quotient * rateBps + Math.floor((remainder * rateBps) / 10_000);
  assertNonNegativeMinorUnits(result, "advanced collateral amount");
  return result;
}

export function calculateFacilityAvailability(
  facility: CreditFacility,
  asOf: IsoTimestamp,
): FacilityAvailability {
  const nonnegativeFields: Array<[number, string]> = [
    [facility.committedLimitMinor, "committedLimitMinor"],
    [facility.drawnPrincipalMinor, "drawnPrincipalMinor"],
    [facility.lettersOfCreditMinor ?? 0, "lettersOfCreditMinor"],
  ];
  for (const [value, label] of nonnegativeFields) assertNonNegativeMinorUnits(value, label);

  const usedMinor = facility.drawnPrincipalMinor + (facility.lettersOfCreditMinor ?? 0);
  assertNonNegativeMinorUnits(usedMinor, "facility utilization");
  const commitmentAvailabilityMinor = Math.max(0, facility.committedLimitMinor - usedMinor);
  const reasons: string[] = [];
  if (facility.availability !== "active") reasons.push(`facility_${facility.availability}`);
  if (!facility.conditionsPrecedentSatisfied) reasons.push("conditions_precedent_unsatisfied");
  if (!facility.representationsTrue) reasons.push("representations_not_true");
  if (facility.crossDefaultTriggered) reasons.push("cross_default_triggered");
  if (facility.lenderDiscretionaryBlock) reasons.push("lender_discretionary_block");
  if (timestampMillis(asOf, "asOf") >= timestampMillis(facility.maturityAt, "maturityAt")) {
    reasons.push("facility_matured");
  }

  let netBorrowingBaseMinor: number | null = null;
  let borrowingBaseAvailabilityMinor: number | null = null;
  if (facility.borrowingBase) {
    const base = facility.borrowingBase;
    assertNonNegativeMinorUnits(base.reservesMinor, "borrowing base reserves");
    assertNonNegativeMinorUnits(
      base.otherEligibleCollateralMinor ?? 0,
      "other eligible collateral",
    );
    const gross =
      advanceAmount(base.eligibleReceivablesMinor, base.receivablesAdvanceRateBps) +
      advanceAmount(base.eligibleInventoryMinor, base.inventoryAdvanceRateBps) +
      (base.otherEligibleCollateralMinor ?? 0);
    assertNonNegativeMinorUnits(gross, "gross borrowing base");
    netBorrowingBaseMinor = Math.max(0, gross - base.reservesMinor);
    borrowingBaseAvailabilityMinor = Math.max(0, netBorrowingBaseMinor - usedMinor);
  }

  const collateralCappedAvailability = borrowingBaseAvailabilityMinor ?? commitmentAvailabilityMinor;
  const drawableMinor = reasons.length > 0
    ? 0
    : Math.min(commitmentAvailabilityMinor, collateralCappedAvailability);
  return Object.freeze({
    facilityId: facility.id,
    drawableMinor,
    commitmentAvailabilityMinor,
    borrowingBaseAvailabilityMinor,
    netBorrowingBaseMinor,
    blocked: reasons.length > 0,
    blockingReasons: Object.freeze(reasons),
  });
}

export function createFacilityDrawSettlement(
  facility: CreditFacility,
  input: {
    eventId: string;
    journalEntryId: string;
    effectiveAt: IsoTimestamp;
    amountMinor: MinorUnits;
    cashAccountId: AccountId;
    facilityLiabilityAccountId: AccountId;
    sequence: number;
  },
): SettlementEvent {
  const availability = calculateFacilityAvailability(facility, input.effectiveAt);
  assertNonNegativeMinorUnits(input.amountMinor, "facility draw amount");
  if (input.amountMinor === 0 || input.amountMinor > availability.drawableMinor) {
    throw new RangeError(
      `facility draw must be positive and no greater than drawable amount ${availability.drawableMinor}`,
    );
  }
  return {
    id: input.eventId,
    kind: "facility_draw",
    effectiveAt: input.effectiveAt,
    priority: SETTLEMENT_PRIORITY.facilityFunding,
    sequence: input.sequence,
    sourceReference: facility.id,
    journalEntry: {
      id: input.journalEntryId,
      effectiveAt: input.effectiveAt,
      memo: `Draw facility ${facility.id}`,
      purpose: "facility_funding",
      source: { type: "facility", id: facility.id },
      lines: [
        {
          accountId: input.cashAccountId,
          entityId: facility.entityId,
          currency: facility.currency,
          debitMinor: input.amountMinor,
          creditMinor: 0,
        },
        {
          accountId: input.facilityLiabilityAccountId,
          entityId: facility.entityId,
          currency: facility.currency,
          debitMinor: 0,
          creditMinor: input.amountMinor,
        },
      ],
    },
  };
}

export function cashPosition(
  ledger: LedgerState,
  filter: { entityId?: string; currency?: string; includeRestricted?: boolean } = {},
): MinorUnits {
  let total = 0;
  const boundaries = new Set<string>();
  for (const account of ledger.accounts) {
    if (account.role !== "cash") continue;
    if (filter.entityId && account.entityId !== filter.entityId) continue;
    if (filter.currency && account.currency !== filter.currency) continue;
    if (!filter.includeRestricted && account.cashRestriction?.restricted) continue;
    boundaries.add(boundaryKey(account.entityId, account.currency));
    total += ledger.balances[account.id] ?? 0;
    assertMinorUnits(total, "cash position");
  }
  if (boundaries.size > 1) {
    throw new TypeError(
      "cashPosition cannot net legal-entity/currency boundaries; specify entityId and currency or use cashPositionsByBoundary",
    );
  }
  return total;
}

export function cashPositionsByBoundary(
  ledger: LedgerState,
  options: { includeRestricted?: boolean } = {},
): Readonly<Record<string, MinorUnits>> {
  const positions: Record<string, MinorUnits> = {};
  for (const account of ledger.accounts) {
    if (account.role !== "cash") continue;
    if (!options.includeRestricted && account.cashRestriction?.restricted) continue;
    const key = `${account.entityId}/${account.currency}`;
    positions[key] = (positions[key] ?? 0) + (ledger.balances[account.id] ?? 0);
    assertMinorUnits(positions[key], `cash position ${key}`);
  }
  return Object.freeze(positions);
}
