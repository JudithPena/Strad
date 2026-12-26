import {
  AiDmTurnResponseSchema,
  type AiDmTurnResponse,
  type LlmProviderConfig,
} from "@chronicle/shared";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
export interface LlmAdapter {
  generate: (system: string, prompt: string) => Promise<string>;
}
const { $schema, ...schema } = zodToJsonSchema(AiDmTurnResponseSchema, {
  $refStrategy: "none",
});
export async function repairJsonRetry(
  adapter: LlmAdapter,
  system: string,
  prompt: string,
): Promise<AiDmTurnResponse> {
  for (let i = 0; i < 2; i++) {
    const text = await adapter.generate(system, prompt);
    try {
      const clean = text
        .trim()
        .replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi, "")
        .replace(/,\s*([}\]])/g, "$1");
      return AiDmTurnResponseSchema.parse(JSON.parse(clean));
    } catch (e) {
      system +=
        "\nИсправь формат. Нужен только объект JSON. " +
        (e instanceof z.ZodError
          ? e.issues
              .slice(0, 3)
              .map((t) => t.path.join("."))
              .join(", ")
          : "Проверь скобки.");
    }
  }
  throw Error("Ошибка формата ответа");
}
export class MockLlmAdapter implements LlmAdapter {
  prompts: string[] = [];
  constructor(public replies: string[]) {}
  async generate(system: string, prompt: string) {
    this.prompts.push(system + prompt);
    return this.replies.shift() ?? "";
  }
}
const base = {
  openai: "https://api.openai.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  ollama: "http://localhost:11434/v1",
  openai_compatible: "",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  anthropic: "https://api.anthropic.com/v1",
};
export function provider(
  config: LlmProviderConfig,
  secret?: string,
): LlmAdapter | undefined {
  const { provider, model, temperature, maxOutputTokens, timeoutMs } = config;
  if (!secret && !["ollama", "openai_compatible"].includes(provider)) return;
  if (provider === "openai_compatible" && !config.baseUrl) return;
  const url = (config.baseUrl || base[provider]).replace(/\/$/, "");
  return {
    async generate(system, prompt) {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      let body: unknown,
        endpoint = url;
      if (provider === "anthropic") {
        endpoint += "/messages";
        headers["x-api-key"] = secret!;
        headers["anthropic-version"] = "2023-06-01";
        body = {
          model,
          system,
          temperature,
          max_tokens: maxOutputTokens,
          messages: [{ role: "user", content: prompt }],
          tools: [{ name: "submit_dm_turn", input_schema: schema }],
          tool_choice: { type: "tool", name: "submit_dm_turn" },
        };
      } else if (provider === "gemini") {
        endpoint += "/models/" + encodeURIComponent(model) + ":generateContent";
        headers["x-goog-api-key"] = secret!;
        body = {
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens,
            responseMimeType: "application/json",
            responseJsonSchema: schema,
          },
        };
      } else {
        endpoint += "/chat/completions";
        if (secret) headers.Authorization = "Bearer " + secret;
        if (provider === "openrouter") {
          headers["HTTP-Referer"] = "http://localhost:5173";
          headers["X-Title"] = "Chronicle5e";
        }
        const compatible =
          provider === "ollama" || provider === "openai_compatible";
        body = {
          model,
          temperature,
          max_tokens: maxOutputTokens,
          messages: [
            {
              role: "system",
              content:
                system +
                (compatible ? "\nСхема JSON " + JSON.stringify(schema) : ""),
            },
            { role: "user", content: prompt },
          ],
          response_format: compatible
            ? { type: "json_object" }
            : {
                type: "json_schema",
                json_schema: { name: "submit_dm_turn", schema },
              },
        };
      }
      const response = await fetch(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(Math.min(timeoutMs, 25000)),
      });
      if (!response.ok) throw Error("Провайдер недоступен");
      const data: unknown = await response.json();
      if (provider === "anthropic")
        return JSON.stringify(
          z
            .object({
              content: z.array(
                z.object({ type: z.string(), input: z.unknown() }),
              ),
            })
            .parse(data)
            .content.find((c) => c.type === "tool_use")?.input,
        );
      if (provider === "gemini")
        return z
          .object({
            candidates: z.array(
              z.object({
                content: z.object({
                  parts: z.array(z.object({ text: z.string() })),
                }),
              }),
            ),
          })
          .parse(data).candidates[0]!.content.parts[0]!.text;
      return z
        .object({
          choices: z.array(
            z.object({ message: z.object({ content: z.string() }) }),
          ),
        })
        .parse(data).choices[0]!.message.content;
    },
  };
}
