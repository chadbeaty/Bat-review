import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { env } from "../env";
import { AiResponseSchema, type AiQuest } from "./schema";

/*
  AI provider abstraction. The app talks to `QuestProvider`; swapping vendors means adding one implementation here,
  nothing else changes. Today: Anthropic Claude with structured outputs (the response is guaranteed to match the
  schema), plus a "none" provider that makes the route fall back to the hand-written library.
  Model is set by AI_MODEL (default claude-opus-5-5). For lower cost, set AI_MODEL=claude-haiku-5-5 (see docs/COSTS.md).
*/

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number };
export type ProviderResult = { quests: AiQuest[]; usage: Usage; model: string; provider: string };

export interface QuestProvider {
  name: string;
  model: string;
  generate(system: string, user: string, maxQuests: number): Promise<ProviderResult>;
}

/** $ per million tokens. Keep in step with the provider's price list. */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

export function costUsd(model: string, u: Usage): number {
  const p = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead) / 1_000_000;
}

class AnthropicProvider implements QuestProvider {
  name = "anthropic";
  model = env.AI_MODEL;
  private client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 45_000, maxRetries: 1 });

  async generate(system: string, user: string): Promise<ProviderResult> {
    const response = await this.client.messages.parse({
      model: this.model,
      max_tokens: 8000,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
      output_config: { format: zodOutputFormat(AiResponseSchema), effort: "low" },
    });
    if (response.stop_reason === "refusal") throw new Error("refused");
    const parsed = response.parsed_output;
    if (!parsed) throw new Error(`unparsed (${response.stop_reason})`);
    return {
      quests: parsed.quests,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
      },
      model: this.model,
      provider: this.name,
    };
  }
}

export function getProvider(): QuestProvider | null {
  if (env.AI_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY) return new AnthropicProvider();
  return null;
}
