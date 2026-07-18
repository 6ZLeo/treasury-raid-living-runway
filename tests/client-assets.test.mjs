import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const clientAssets = new URL("../dist/client/assets/", import.meta.url);

async function javascriptAssets() {
  return (await readdir(clientAssets)).filter((name) => name.endsWith(".js"));
}

test("every emitted client-side module dependency exists in the deployment bundle", async () => {
  const assets = await javascriptAssets();
  assert.ok(assets.length >= 4, "expected the vinext client runtime and product modules");

  for (const asset of assets) {
    const source = await readFile(new URL(asset, clientAssets), "utf8");
    const references = new Set();
    const patterns = [
      /from\s*["']\.\/([^"']+\.js)["']/g,
      /import\(\s*["']\.\/([^"']+\.js)["']\s*\)/g,
      /["']assets\/([^"']+\.js)["']/g,
    ];

    for (const pattern of patterns) {
      for (const match of source.matchAll(pattern)) references.add(match[1]);
    }

    for (const reference of references) {
      await assert.doesNotReject(
        access(new URL(reference, clientAssets)),
        asset + " references a missing deployment asset: " + reference,
      );
    }
  }
});

test("the treasury world is not hidden behind a next/dynamic loading boundary", async () => {
  const source = await readFile(
    new URL("../app/components/TreasuryRaidClient.tsx", import.meta.url),
    "utf8",
  );
  const safeWorld = await readFile(
    new URL("../app/components/SafeTreasuryWorld.tsx", import.meta.url),
    "utf8",
  );
  const openWorld = await readFile(
    new URL("../app/components/TreasuryWorld.tsx", import.meta.url),
    "utf8",
  );
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  const styles = await readFile(
    new URL("../app/treasury-world.css", import.meta.url),
    "utf8",
  );

  assert.doesNotMatch(source, /from\s+["']next\/dynamic["']/);
  assert.doesNotMatch(source, /Materializing ledger geometry/);
  assert.match(source, /<SafeTreasuryWorld/);
  assert.match(safeWorld, /2D CONTINUITY MODE/);
  assert.match(safeWorld, /Retry 3D/);
  assert.match(safeWorld, /supportsWebGL/);
  assert.match(safeWorld, /webglcontextlost|did not become ready in time/);
  assert.match(safeWorld, /continuity-world--day/);
  assert.match(source, /treasury-raid-theme/);
  assert.match(layout, /data-theme="light"/);
  assert.match(layout, /localStorage\.getItem\('treasury-raid-theme'\)/);
  assert.match(styles, /:root\[data-theme="dark"\]/);
  assert.match(styles, /\.theme-toggle/);
  assert.match(source, /const missionSteps/);
  assert.match(source, /function startGuidedRaid/);
  assert.match(source, /setMissionStep/);
  assert.match(openWorld, /VoxelAvatar/);
  assert.match(openWorld, /keydown/);
  assert.match(openWorld, /WASD MOVE · SHIFT SPRINT · E INTERACT/);
  assert.match(openWorld, /world-interact-prompt/);
  assert.match(openWorld, /Choose one visible defense route/);
  assert.match(openWorld, /blockingPanelOpen/);
  assert.match(openWorld, /zIndexRange=\{\[100, 100\]\}/);
  assert.match(openWorld, /world-interact-banner/);
  assert.match(openWorld, /GPT-5\.6 Analysis Observatory/);
  assert.match(openWorld, /function TallyBot/);
  assert.match(openWorld, /function CashFlowOrb/);
  assert.match(openWorld, /function IntelShard/);
  assert.match(openWorld, /useState\(true\)/);
  assert.match(openWorld, /Follow money from promise to payroll/);
  assert.match(openWorld, /REVENUE HARBOR · PROMISES ENTER HERE/);
  assert.match(openWorld, /Payroll Neighborhood/);
  assert.match(openWorld, /function ProcessorReservePlant/);
  assert.match(openWorld, /function CovenantBank/);
  assert.match(openWorld, /function PaymentPriorityBoulevard/);
  assert.match(openWorld, /function RunwayClocktower/);
  assert.match(openWorld, /function EntityBoundaryCheckpoint/);
  assert.match(openWorld, /function FailureChain/);
  assert.match(openWorld, /LIVE CASH CAUSAL CHAIN/);
  assert.match(openWorld, /Read the world from left to right/);
  assert.match(safeWorld, /SCAN NORTHSTAR/);
  assert.match(safeWorld, /RELEASE THE RAID/);
  assert.match(styles, /\.open-world-hud/);
  assert.match(styles, /\.open-world-hud\.is-day/);
  assert.match(styles, /\.world-onboarding/);
  assert.match(styles, /\.world-financial-map/);
  assert.match(styles, /\.world-factor-chain/);
  assert.match(styles, /\.financial-dimension-grid/);
  assert.match(styles, /\.world-modal-scrim/);
  assert.match(styles, /\.forge-menu--modal/);
  assert.match(styles, /\.is-decision-open \.world-quest/);
  assert.match(styles, /\.world-controls/);
  assert.match(styles, /Legibility floor/);
  assert.match(layout, /\/og-day\.png/);
});
