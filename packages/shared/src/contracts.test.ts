import { expect, test, expectTypeOf } from "vitest";
import {
  CampaignPackManifestSchema,
  AiDmTurnResponseSchema,
  CombatActionIntentSchema,
  type CampaignPackManifest,
  type AiDmTurnResponse,
} from "./index";
test("Совпадение контрактов и запрет лишних полей", () => {
  expectTypeOf(
    CampaignPackManifestSchema.parse,
  ).returns.toEqualTypeOf<CampaignPackManifest>();
  expectTypeOf(
    AiDmTurnResponseSchema.parse,
  ).returns.toEqualTypeOf<AiDmTurnResponse>();
  expect(
    CombatActionIntentSchema.safeParse({ type: "dash", damage: 100 }).success,
  ).toBe(false);
});
