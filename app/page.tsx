import type { Metadata } from "next";
import { TreasuryRaidClient } from "./components/TreasuryRaidClient";

export const metadata: Metadata = {
  title: { absolute: "Treasury Raid — The Living Runway" },
  description:
    "A playable, adversarial 91-day corporate liquidity twin that finds the smallest plausible chain capable of breaking the company.",
};

export default function Home() {
  return <TreasuryRaidClient />;
}
