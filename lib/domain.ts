/**
 * Canonical, persistence-agnostic domain language for the Treasury Raid engine.
 * All monetary amounts are integer minor units (cents for USD), never floats.
 */

export type EntityId = string;
export type AccountId = string;
export type CounterpartyId = string;
export type ContractId = string;
export type ObligationId = string;
export type ReceivableId = string;
export type SettlementEventId = string;
export type JournalEntryId = string;
export type FacilityId = string;
export type CovenantId = string;
export type CurrencyCode = string;
export type IsoTimestamp = string;
export type MinorUnits = number;
export type BasisPoints = number;

export type AccountClass =
  | "asset"
  | "liability"
  | "equity"
  | "revenue"
  | "expense";

export type AccountRole =
  | "cash"
  | "receivable"
  | "payable"
  | "debt"
  | "intercompany"
  | "clearing"
  | "tax"
  | "payroll"
  | "inventory"
  | "equity"
  | "revenue"
  | "expense"
  | "other";

export interface LegalEntity {
  id: EntityId;
  legalName: string;
  functionalCurrency: CurrencyCode;
  jurisdiction?: string;
  parentEntityId?: EntityId;
}

export interface CashRestriction {
  restricted: boolean;
  /** Exact journal purposes for which a reduction of this cash is lawful. */
  permittedUses: readonly string[];
  restrictionSource?: string;
  releaseAt?: IsoTimestamp;
}

export interface LedgerAccount {
  id: AccountId;
  entityId: EntityId;
  currency: CurrencyCode;
  name: string;
  accountClass: AccountClass;
  role: AccountRole;
  /**
   * Maximum supported negative book balance for a cash account. Zero means no
   * overdraft. This is separate from a revolving credit facility.
   */
  overdraftLimitMinor?: MinorUnits;
  cashRestriction?: CashRestriction;
}

export type CounterpartyKind =
  | "customer"
  | "supplier"
  | "employee"
  | "bank"
  | "tax_authority"
  | "landlord"
  | "insurer"
  | "related_party"
  | "other";

export interface Counterparty {
  id: CounterpartyId;
  legalName: string;
  kind: CounterpartyKind;
  jurisdiction?: string;
  externalReference?: string;
  parentCounterpartyId?: CounterpartyId;
}

export type ContractKind =
  | "customer"
  | "supplier"
  | "employment"
  | "lease"
  | "tax"
  | "debt"
  | "insurance"
  | "intercompany"
  | "other";

export interface Contract {
  id: ContractId;
  entityId: EntityId;
  counterpartyId: CounterpartyId;
  kind: ContractKind;
  currency: CurrencyCode;
  effectiveAt: IsoTimestamp;
  expiresAt?: IsoTimestamp;
  governingLaw?: string;
  sourceDocumentId?: string;
  status: "draft" | "active" | "suspended" | "terminated" | "expired";
}

export type ObligationClass =
  | "statutory"
  | "payroll"
  | "debt_service"
  | "critical_supplier"
  | "contractual"
  | "discretionary";

export interface Obligation {
  id: ObligationId;
  entityId: EntityId;
  counterpartyId: CounterpartyId;
  contractId?: ContractId;
  currency: CurrencyCode;
  originalAmountMinor: MinorUnits;
  outstandingAmountMinor: MinorUnits;
  dueAt: IsoTimestamp;
  obligationClass: ObligationClass;
  purpose: string;
  status: "open" | "partially_paid" | "paid" | "disputed" | "waived";
  sourceDocumentId?: string;
}

export interface Receivable {
  id: ReceivableId;
  entityId: EntityId;
  counterpartyId: CounterpartyId;
  contractId?: ContractId;
  currency: CurrencyCode;
  originalAmountMinor: MinorUnits;
  outstandingAmountMinor: MinorUnits;
  issuedAt: IsoTimestamp;
  dueAt: IsoTimestamp;
  /** A modeled date is evidence, not a guarantee of collection. */
  expectedCollectionAt?: IsoTimestamp;
  collectionProbabilityBps?: BasisPoints;
  status: "open" | "partially_collected" | "collected" | "disputed" | "written_off";
  sourceDocumentId?: string;
}

export interface JournalLine {
  accountId: AccountId;
  entityId: EntityId;
  currency: CurrencyCode;
  debitMinor: MinorUnits;
  creditMinor: MinorUnits;
  counterpartyId?: CounterpartyId;
  contractId?: ContractId;
  obligationId?: ObligationId;
  receivableId?: ReceivableId;
  description?: string;
}

export interface JournalEntry {
  id: JournalEntryId;
  effectiveAt: IsoTimestamp;
  memo: string;
  /** Required when restricted cash is credited. */
  purpose?: string;
  source: {
    type: "opening" | "contract" | "invoice" | "payment" | "facility" | "manual" | "simulation";
    id: string;
  };
  lines: readonly JournalLine[];
}

export type SettlementKind =
  | "receivable_collection"
  | "obligation_payment"
  | "facility_draw"
  | "facility_repayment"
  | "cash_transfer"
  | "restriction_release"
  | "manual_journal";

/** Lower values settle first when effective timestamps are equal. */
export const SETTLEMENT_PRIORITY = Object.freeze({
  inbound: 100,
  facilityFunding: 200,
  restrictionRelease: 300,
  statutory: 400,
  payroll: 500,
  debtService: 600,
  criticalSupplier: 700,
  contractual: 800,
  discretionary: 900,
});

export interface SettlementEvent {
  id: SettlementEventId;
  kind: SettlementKind;
  effectiveAt: IsoTimestamp;
  priority: number;
  /** Stable source order; event id is the final deterministic tie-breaker. */
  sequence: number;
  journalEntry: JournalEntry;
  sourceReference?: string;
}

export interface BorrowingBase {
  eligibleReceivablesMinor: MinorUnits;
  receivablesAdvanceRateBps: BasisPoints;
  eligibleInventoryMinor: MinorUnits;
  inventoryAdvanceRateBps: BasisPoints;
  otherEligibleCollateralMinor?: MinorUnits;
  reservesMinor: MinorUnits;
}

export interface CreditFacility {
  id: FacilityId;
  entityId: EntityId;
  currency: CurrencyCode;
  committedLimitMinor: MinorUnits;
  drawnPrincipalMinor: MinorUnits;
  lettersOfCreditMinor?: MinorUnits;
  borrowingBase?: BorrowingBase;
  availability: "active" | "suspended" | "expired" | "terminated";
  conditionsPrecedentSatisfied: boolean;
  representationsTrue: boolean;
  crossDefaultTriggered: boolean;
  lenderDiscretionaryBlock?: boolean;
  maturityAt: IsoTimestamp;
}

export interface FacilityAvailability {
  facilityId: FacilityId;
  drawableMinor: MinorUnits;
  commitmentAvailabilityMinor: MinorUnits;
  borrowingBaseAvailabilityMinor: MinorUnits | null;
  netBorrowingBaseMinor: MinorUnits | null;
  blocked: boolean;
  blockingReasons: readonly string[];
}

export interface DomainCatalog {
  entities: readonly LegalEntity[];
  accounts: readonly LedgerAccount[];
  counterparties: readonly Counterparty[];
  contracts: readonly Contract[];
}

export function assertMinorUnits(value: number, label = "amount"): asserts value is MinorUnits {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in minor currency units`);
  }
}

export function assertNonNegativeMinorUnits(value: number, label = "amount"): void {
  assertMinorUnits(value, label);
  if (value < 0) throw new RangeError(`${label} must not be negative`);
}

export function assertBasisPoints(value: number, label = "basis points"): void {
  if (!Number.isInteger(value) || value < 0 || value > 10_000) {
    throw new RangeError(`${label} must be an integer from 0 through 10000`);
  }
}

export function timestampMillis(value: IsoTimestamp, label = "timestamp"): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new TypeError(`${label} must be an ISO-8601 timestamp with an explicit UTC offset`);
  }
  const millis = Date.parse(value);
  if (!Number.isFinite(millis)) throw new TypeError(`${label} must be a valid ISO timestamp`);
  return millis;
}

export function assertCurrencyCode(value: CurrencyCode): void {
  if (!/^[A-Z]{3}$/.test(value)) {
    throw new TypeError(`currency must be a three-letter uppercase ISO-style code: ${value}`);
  }
}

export function obligationSettlementPriority(obligationClass: ObligationClass): number {
  switch (obligationClass) {
    case "statutory": return SETTLEMENT_PRIORITY.statutory;
    case "payroll": return SETTLEMENT_PRIORITY.payroll;
    case "debt_service": return SETTLEMENT_PRIORITY.debtService;
    case "critical_supplier": return SETTLEMENT_PRIORITY.criticalSupplier;
    case "contractual": return SETTLEMENT_PRIORITY.contractual;
    case "discretionary": return SETTLEMENT_PRIORITY.discretionary;
  }
}
