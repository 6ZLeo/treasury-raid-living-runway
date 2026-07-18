import assert from "node:assert/strict";
import test from "node:test";

import {
  DEMO_COMPANY,
  DEMO_DAILY_BUCKETS,
  buildDemoDailyBuckets,
} from "../lib/demo-data.ts";
import {
  HIDDEN_RAID_SCENARIO,
  runMonteCarlo,
  simulatePath,
} from "../lib/simulation.ts";
import { findMinimumViableBankruptcy } from "../lib/mvb.ts";

test("demo company has a 91-day primary grid and an explicit 92–365 shadow tail", () => {
  assert.equal(DEMO_DAILY_BUCKETS.length, 365);
  assert.equal(DEMO_DAILY_BUCKETS.filter((bucket) => bucket.inPrimaryHorizon).length, 91);
  assert.equal(DEMO_DAILY_BUCKETS.at(-1)?.day, 365);
  assert.deepEqual(buildDemoDailyBuckets(DEMO_COMPANY), DEMO_DAILY_BUCKETS);
});

test("deterministic path is reproducible for an identical seed and scenario", () => {
  const options = { seed: "audit-42", stochasticMode: "none", includeShadowTail: false };
  const left = simulatePath(DEMO_COMPANY, options);
  const right = simulatePath(DEMO_COMPANY, options);
  assert.deepEqual(left, right);
  assert.equal(left.survivesPrimaryHorizon, true);
  assert.equal(left.days.length, 91);
});

test("the hidden raid creates the intended delay → reserve → covenant → payroll chain", () => {
  const baseline = simulatePath(DEMO_COMPANY, {
    seed: 42,
    stochasticMode: "none",
    includeShadowTail: false,
  });
  const raid = simulatePath(DEMO_COMPANY, {
    seed: 42,
    scenario: HIDDEN_RAID_SCENARIO,
    stochasticMode: "none",
    includeShadowTail: false,
  });
  const day27 = raid.days[26];
  const day28 = raid.days[27];

  assert.equal(baseline.survivesPrimaryHorizon, true);
  assert.equal(raid.survivesPrimaryHorizon, false);
  assert.equal(raid.collectionDays["ar-northstar-renewal"], 29);
  assert.equal(day27.covenantEvent?.status, "freeze");
  assert.equal(day27.availableRevolverCents, 0);
  assert.equal(raid.firstPaymentDefaultDay, 28);
  const payroll = day28.events.find((event) => event.id === "payroll-2");
  assert.ok((payroll?.paymentShortfallCents ?? 0) > 0);
  assert.ok(day28.netLiquidityCents < 0);
});

test("Monte Carlo uses a seeded correlated process and returns ordered risk quantiles", () => {
  const options = {
    seed: "mc-reproducibility",
    paths: 64,
    includeShadowTail: false,
  };
  const left = runMonteCarlo(DEMO_COMPANY, options);
  const right = runMonteCarlo(DEMO_COMPANY, options);
  assert.deepEqual(left, right);
  assert.ok(left.survivalProbability >= 0 && left.survivalProbability <= 1);
  assert.ok(left.covenantFreezeProbability >= 0 && left.covenantFreezeProbability <= 1);
  assert.ok(left.minimumNetLiquidityCents.p05 <= left.minimumNetLiquidityCents.p50);
  assert.ok(left.minimumNetLiquidityCents.p50 <= left.minimumNetLiquidityCents.p95);
  assert.ok(left.expectedShortfallCents >= 0);
});

test("MVB search finds a payroll-day attack with a verified deletion-minimal certificate", () => {
  const result = findMinimumViableBankruptcy({ seed: 42 });
  assert.ok(result, "the disclosed demo attack grid should contain a viable payroll raid");
  assert.equal(result.certificate.failureDay, 28);
  assert.equal(result.certificate.minimalityVerified, true);
  assert.ok(result.vector.northstarDelayDays > 0);
  assert.ok(result.vector.processorReserveIncreaseCents > 0);
  assert.ok(result.vector.covenantAdvanceDays > 0);
  assert.equal(result.certificate.deletionChecks.length, 3);
  assert.ok(result.certificate.deletionChecks.every((check) => check.avoidsTargetBreachWithoutLever));
  assert.match(result.certificate.searchScope, /day-28 critical-payment breach/);
});

