# Treasury Raid: The Living Runway

**Let AI bankrupt your digital twin—before reality bankrupts your company.**

Treasury Raid is a playable, adversarial corporate-liquidity digital twin built
for OpenAI Build Week. It turns a 91-day event ledger into a semantic 3D treasury
city, searches for the smallest plausible shock chain that creates a hard
failure, and lets the player negotiate and simulate bounded countermeasures.

![Treasury Raid: The Living Runway](public/og-day.png)

This is not a 13-week spreadsheet wrapped in game graphics. The core product
loop is:

1. Reconstruct a timestamped, double-entry liquidity state.
2. Simulate correlated settlement, collection, reserve and funding uncertainty.
3. Search for a deletion-minimal attack vector.
4. Explain the causal chain with GPT-5.6 without allowing the model to alter
   balances, journals, settlements or covenant results.
5. Play counterfactual branches and turn the winning branch into an action pack.

## Live product

- [Play Treasury Raid](https://treasury-raid-living-runway.zleo666666.chatgpt.site)
- [Watch the 2:53 demo](https://vimeo.com/1212049064)
- [View the Devpost project](https://devpost.com/software/treasury-raid-the-living-runway)

The Raid Director works in deterministic fallback mode when OPENAI_API_KEY is
absent. Configure the key and optionally OPENAI_MODEL to enable live structured
GPT-5.6 reasoning. The default model is gpt-5.6-sol.

## Financial kernel

- Integer minor-unit money and explicit-offset timestamps.
- Entity × currency double-entry balance constraints.
- Restricted cash, release dates, use-of-funds and overdraft floors.
- Deterministic settlement priority and chained audit checksums.
- Borrowing-base and facility availability with commitment, LC, reserves,
  conditions precedent, representations, maturity and default blocks.
- Six disclosed covenant evaluators with explicit denominator policies.
- No cross-entity or cross-currency cash netting.

## Risk and reverse-stress engine

- 91-day primary horizon plus a day 92–365 shadow tail.
- Seeded correlated Monte Carlo paths with survival, quantiles, covenant-freeze
  probability and expected shortfall.
- Minimum Viable Bankruptcy exhaustive search over a disclosed finite attack
  space.
- Deletion tests proving every active lever is necessary for the target breach.

The seeded demo finds this shortest verified chain:

> Northstar settles 12 days late → processor reserve rises by $180K → the
> covenant test advances two days → borrowing availability freezes → payroll is
> short by $180K on day 28.

## Product surfaces

- Semantic low-poly 3D treasury city with clickable receivable towers.
- Always-available 2D continuity twin with WebGL capability detection, renderer
  deadline, context-loss recovery and manual 3D retry.
- Four-step Scout → Raid → Counterplay → Win onboarding loop.
- Stateful Guided Raid HUD with threat, command points, score, completion and replay.
- Legibility-first light theme with a persistent dark war-room alternative.
- Created by [ZLeo](https://github.com/6ZLeo).
- Timeline scrubber tied to deterministic daily engine state.
- Baseline, fortified and efficient immutable branches.
- Minimum Viable Bankruptcy attack certificate.
- Counterparty CFO negotiation encounter.
- GPT-5.6 Raid Director with strict structured output.
- Action pack with owner, deadline, cash impact, dependency and guardrail.
- Accessible 2D evidence register.

## Run locally

Requires Node.js 22.13 or newer.

    npm install
    npm run dev

Validation:

    npm test
    npm run lint

npm test executes the financial ledger and covenant tests, risk/MVB tests,
the production build, server-rendered experience checks and the Raid Director
fallback contract.

## Design and theory

- [Financial twin design](docs/treasury_raid_financial_twin_design.md)
- [Data dictionary and factor coverage](docs/treasury_raid_data_dictionary.md)
- [Build plan and acceptance gates](docs/treasury_raid_build_plan.md)
- [Theory-consistency and completeness audit](docs/treasury_raid_design_audit.md)

The design draws on liquidity-at-risk, working-capital mechanics,
borrowing-base lending, covenant slack, structural credit default logic,
reverse stress testing, real options, robust optimization and evidence-aware
decision support. Definitions are versioned because actual loan documents and
entity restrictions override generic industry conventions.

## AI boundary

GPT-5.6 is the Raid Director, NPC negotiator and action author. The deterministic
engine remains authoritative for money, accounting identities, contract
eligibility, settlement, covenant evaluation and failure. Tool inputs use strict
schemas; proposals are never represented as executed cash.
