import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import {
  createFallbackRaidBrief,
  RaidBriefSchema,
  RaidDirectorInputSchema,
} from "@/lib/agent-tools";

export const runtime = "edge";

const RAID_DIRECTOR_PROMPT = [
  "You are the Raid Director for Treasury Raid, an adversarial corporate-liquidity digital twin.",
  "Work only from the supplied engine-authoritative metrics and evidence.",
  "Do not invent balances, probabilities, contract terms, approvals, or settlements.",
  "Distinguish a proposal from an executed action.",
  "Explain the smallest causal chain that matters, then recommend bounded, reversible actions.",
  "Hard constraints outrank every soft objective: payroll, statutory obligations, covenants, critical services, entity restrictions, and the day 92-365 shadow tail.",
  "A credit line is cash only after eligibility, notice, lender acceptance, and settlement.",
  "Return the exact structured format requested.",
].join(" ");

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = RaidDirectorInputSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Raid input failed strict validation.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({
      source: "deterministic-fallback",
      model: null,
      brief: createFallbackRaidBrief(parsed.data),
    });
  }

  try {
    const client = new OpenAI({ apiKey });
    const response = await client.responses.parse({
      model: process.env.OPENAI_MODEL ?? "gpt-5.6-sol",
      reasoning: { effort: "high" },
      instructions: RAID_DIRECTOR_PROMPT,
      input: JSON.stringify(parsed.data),
      text: {
        format: zodTextFormat(RaidBriefSchema, "treasury_raid_brief"),
      },
    });

    if (!response.output_parsed) {
      throw new Error("GPT-5.6 returned no parsed raid brief.");
    }

    return Response.json({
      source: "openai-responses",
      model: response.model,
      responseId: response.id,
      brief: response.output_parsed,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown OpenAI error";
    return Response.json({
      source: "deterministic-fallback",
      model: null,
      warning: message,
      brief: createFallbackRaidBrief(parsed.data),
    });
  }
}
