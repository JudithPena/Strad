import { z } from "zod";
import {
  CharacterSheetSchema,
  CombatStateSchema,
  RealismSettingsSchema,
  ProposedEngineToolCallSchema,
  DiceRollRecordSchema,
  AiDmTurnResponseSchema,
  type Pack,
  type Library,
} from "@chronicle/shared";
import { SeededRng, ensure } from "../rng/seededRng";
export const defaults: z.infer<typeof RealismSettingsSchema> = {
  progressionMode: "milestone",
  trackEncumbrance: false,
  trackAmmunition: false,
  trackRationsAndWater: false,
  trackLightSourcesAndTorches: false,
  requireCostlySpellComponents: false,
  enableDmgMadness: false,
  enableFlankingAdvantage: false,
  autoRollNpcDice: true,
  allowDeathSavesForAllies: false,
};
export const Game = z
  .object({
    id: z.string().min(1).max(80),
    moduleId: z.string(),
    name: z.string().min(1).max(80),
    party: CharacterSheetSchema.array().min(1).max(4),
    room: z.string(),
    flags: z.record(z.union([z.boolean(), z.string(), z.number()])),
    quests: z.record(z.enum(["active", "complete", "failed"])),
    reputation: z.record(z.number()),
    seed: z.number().int(),
    counter: z.number().int().nonnegative(),
    turn: z.number().int(),
    time: z.number(),
    level: z.number().int().min(1).max(10),
    settings: RealismSettingsSchema,
    combat: CombatStateSchema.extend({
      cast: z.object({
        action: z.boolean().optional(),
        bonus: z.boolean().optional(),
        leveled: z.boolean().optional(),
      }),
      shots: z.record(z.number()),
      extra: z.number(),
      pendingType: z.string().optional(),
    }).optional(),
    log: z
      .object({
        kind: z.string(),
        text: z.string(),
        turn: z.number(),
        roll: DiceRollRecordSchema.optional(),
        actor: z.string().optional(),
      })
      .array(),
    pending: ProposedEngineToolCallSchema.optional(),
    pendingChoice: z.string().optional(),
    input: z.string().optional(),
    lastRest: z.number().optional(),
    memory: z.string(),
    summary: z.string(),
    speech: AiDmTurnResponseSchema.omit({ proposedToolCalls: true }).optional(),
  })
  .strict();
export type Game = z.infer<typeof Game>;
export type Battle = NonNullable<Game["combat"]>;
export type Plugin = (ctx: Context, actorId?: string) => void;
export type Context = {
  s: Game;
  m: Pack;
  l: Library;
  r: SeededRng;
  plugins: Record<string, Plugin>;
};
export function context(
  s: Game,
  m: Pack,
  l: Library,
  plugins: Record<string, Plugin> = {},
): Context {
  return { s, m, l, r: new SeededRng(s.seed, s.counter), plugins };
}
export const room = ({ s, m }: Context) =>
  m.rooms.find((t) => t.id === s.room)!;
export const items = ({ m, l }: Context) => [
  ...m.moduleItems,
  ...m.variants,
  ...l.equipment,
];
export const allowed = (
  s: Game,
  required: string[] = [],
  forbidden: string[] = [],
) => required.every((k) => !!s.flags[k]) && !forbidden.some((k) => s.flags[k]);
export const log = (
  { s }: Context,
  kind: string,
  text: string,
  roll?: Game["log"][number]["roll"],
  actor?: string,
) => {
  s.log.push({ kind, text, turn: s.turn, roll, actor });
};
export function invoke(ctx: Context, id: string, actor?: string) {
  const fn = ctx.plugins[id];
  ensure(fn, "Нет обработчика сцены");
  fn(ctx, actor);
}
export function finish(ctx: Context) {
  ctx.s.counter = ctx.r.counter;
  ctx.s.turn++;
  return ctx.s;
}
