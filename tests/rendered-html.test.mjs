import assert from "node:assert/strict";
import test from "node:test";

async function worker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", String(process.pid) + "-" + String(Date.now()));
  return (await import(workerUrl.href)).default;
}

const environment = {
  ASSETS: {
    fetch: async () => new Response("Not found", { status: 404 }),
  },
};

const context = {
  waitUntil() {},
  passThroughOnException() {},
};

test("server-renders the complete Treasury Raid experience", async () => {
  const app = await worker();
  const response = await app.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    environment,
    context,
  );

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Treasury Raid — The Living Runway<\/title>/i);
  assert.match(html, /TREASURY RAID/);
  assert.match(html, /Find the smallest chain/);
  assert.match(html, /ENGINE AUTHORITATIVE/);
  assert.match(html, /data-theme="light"/);
  assert.match(html, /Switch between light and dark color themes/);
  assert.match(html, /RAID PROTOCOL/);
  assert.match(html, /Break the runway/);
  assert.match(html, /OPEN-WORLD TREASURY MISSION/);
  assert.match(html, /Enter Treasury District as the crisis controller/);
  assert.match(html, /Tally, your in-world guide/);
  assert.match(html, /day\/night switch/);
  assert.match(html, /PLAYABLE TREASURY DISTRICT/);
  assert.match(html, /WASD MOVE/);
  assert.match(html, /SCAN NORTHSTAR/);
  assert.match(html, /same mission remains fully playable without WebGL/);
  assert.match(html, /Designed &amp; built by/);
  assert.match(html, /https:\/\/github\.com\/6ZLeo/);
  assert.match(html, /MINIMUM VIABLE BANKRUPTCY/);
  assert.match(html, /2D AUDIT MODE/);
  assert.match(html, /3D CAPABILITY CHECK/);
  assert.match(html, /auditable 2D twin/);
  assert.match(html, /og-day\.png/);
  assert.doesNotMatch(html, /Materializing ledger geometry/);
  assert.doesNotMatch(html, /codex-preview/);
  assert.doesNotMatch(html, /Your site is taking shape/);
  assert.doesNotMatch(html, /react-loading-skeleton/);
});

test("Raid Director validates input and remains functional without an API key", async () => {
  const app = await worker();
  const response = await app.fetch(
    new Request("http://localhost/api/raid", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        branch: "baseline",
        day: 28,
        metrics: {
          availableLiquidity: 0,
          minimumLiquidity: -180000,
          minimumLiquidityDay: 28,
          survivalProbability: 0.1995,
          covenantHeadroom: -0.05625,
          resilienceDistance: 2.136,
          expectedShortfall: 475840,
        },
        activeShocks: [
          {
            id: "northstar-delay",
            label: "Northstar receipt shifts 12 days",
            magnitude: 12,
            onsetDay: 17,
            evidence: "calibrated",
          },
        ],
        selectedReceivable: null,
        constraints: ["Payroll cannot be delayed"],
      }),
    }),
    environment,
    context,
  );

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.source, "deterministic-fallback");
  assert.equal(payload.brief.verdict, "breach");
  assert.match(payload.brief.headline, /day 28/);
  assert.ok(payload.brief.recommendedActions.length >= 2);
});
