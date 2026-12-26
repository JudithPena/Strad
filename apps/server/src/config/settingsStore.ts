import type { Repository } from "../db/repository";
import {
  LlmProviderTypeSchema,
  LlmProviderConfigSchema,
  type LlmProviderConfig,
} from "@chronicle/shared";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import fs from "node:fs";
import { z } from "zod";
import { provider } from "@chronicle/ai-dm";
const input = z
  .object({
    provider: LlmProviderTypeSchema,
    model: z.string().trim().min(1).max(150),
    apiKey: z.string().max(1024).optional(),
    disabled: z.boolean().optional(),
  })
  .strict();
export class SettingsStore {
  private key: Buffer;
  constructor(
    private repo: Repository,
    temporary: boolean,
  ) {
    const path = "storage/settings.key";
    if (!temporary && !fs.existsSync(path))
      fs.writeFileSync(path, randomBytes(32), { mode: 0o600, flag: "wx" });
    this.key = temporary ? randomBytes(32) : fs.readFileSync(path);
  }
  private load() {
    const row = this.repo.db
      .prepare<[], { value_json: string }>(
        "SELECT value_json FROM app_settings WHERE key='llm'",
      )
      .get();
    const data = row
      ? input.parse(JSON.parse(row.value_json))
      : input.parse({
          provider: process.env.LLM_PROVIDER || "openai",
          model: process.env.LLM_MODEL || "gpt-4.1-mini",
        });
    const prefix = data.provider.toUpperCase();
    let secret = process.env[prefix + "_API_KEY"];
    if (data.apiKey) {
      const b = Buffer.from(data.apiKey, "base64"),
        dec = createDecipheriv("aes-256-gcm", this.key, b.subarray(0, 12));
      dec.setAuthTag(b.subarray(12, 28));
      secret = Buffer.concat([
        dec.update(b.subarray(28)),
        dec.final(),
      ]).toString();
    }
    const config: LlmProviderConfig = LlmProviderConfigSchema.parse({
      model: data.model,
      provider: data.provider,
      temperature: 0.7,
      maxOutputTokens: 1800,
      timeoutMs: 25000,
      enableCombatBossFlavor: false,
      enableCompanionBanter: true,
      baseUrl: process.env[prefix + "_BASE_URL"] || undefined,
    });
    return { config, secret, stored: !!data.apiKey, disabled: !!data.disabled };
  }
  get() {
    const { config, secret, disabled } = this.load();
    return {
      provider: config.provider,
      model: config.model,
      hasApiKey: !!secret,
      last4: secret && secret.length > 8 ? secret.slice(-4) : undefined,
      disabled,
      active: !disabled && !!provider(config, secret),
    };
  }
  adapter() {
    const { config, secret, disabled } = this.load();
    return disabled ? undefined : provider(config, secret);
  }
  reset() {
    this.repo.db.prepare("DELETE FROM app_settings WHERE key='llm'").run();
    return this.get();
  }
  set(body: unknown) {
    const data = input.parse(body);
    const previous = this.load();
    if (
      data.apiKey === undefined &&
      previous.stored &&
      previous.config.provider === data.provider
    )
      data.apiKey = previous.secret;
    if (data.apiKey) {
      const iv = randomBytes(12),
        cipher = createCipheriv("aes-256-gcm", this.key, iv);
      const bytes = Buffer.concat([cipher.update(data.apiKey), cipher.final()]);
      data.apiKey = Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString(
        "base64",
      );
    }
    this.repo.db
      .prepare("INSERT OR REPLACE INTO app_settings VALUES('llm',?,?)")
      .run(JSON.stringify(data), new Date().toISOString());
    return this.get();
  }
}
