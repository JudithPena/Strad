import { z } from "zod";
import {
  CampaignPackManifestSchema,
  ItemTemplateSchema,
  SpellTemplateSchema,
  SkillKeySchema,
  AbilityKeySchema,
} from "./zod/contracts";
export const Entry = z.object({
  id: z.string().min(1),
  nameRu: z.string().min(1),
  descriptionRu: z.string().min(1),
  classId: z.string().optional(),
  progression: z.string().array().array().optional(),
  stages: z.string().array().optional(),
});
export const Spell = SpellTemplateSchema.extend({ active: z.boolean() });
export type Spell = z.infer<typeof Spell>;
export const Madness = z.object({
  tier: z.enum(["short", "long", "indefinite"]),
  rows: z
    .object({
      from: z.number(),
      to: z.number(),
      descriptionRu: z.string().min(1),
    })
    .array(),
});
export const Library = z.object({
  classes: Entry.array(),
  races: Entry.array(),
  subclasses: Entry.array(),
  backgrounds: Entry.array(),
  feats: Entry.array(),
  equipment: ItemTemplateSchema.array(),
  spells: Spell.array(),
  conditions: Entry.array(),
  madness_tables: Madness.array(),
});
export type Library = z.infer<typeof Library>;
const choice = z.object({
  id: z.string(),
  room: z.string(),
  nameRu: z.string(),
  textRu: z.string(),
  requires: z.string().array().optional(),
  exclude: z.string().array().optional(),
  flags: z.string().array().optional(),
  reputation: z.record(z.number().int()).optional(),
  unlock: z.string().array().optional(),
  items: z.string().array().optional(),
  scrolls: z.string().array().optional(),
  gold: z.number().optional(),
  goldPerHero: z.number().positive().optional(),
  quest: z.string().optional(),
  complete: z.string().optional(),
  skill: SkillKeySchema.optional(),
  dc: z.number().optional(),
  script: z.string().optional(),
  parley: z.boolean().optional(),
  preventReform: z.boolean().optional(),
  npc: z.string().optional(),
});
export type Choice = z.infer<typeof choice>;
export const Pack = CampaignPackManifestSchema.extend({
  choices: choice.array(),
  entry: z.record(z.string()),
  shops: z.record(z.string().array()),
  scripts: z.record(z.string()),
  itemTraits: z.record(z.string().array()).default({}),
  arenas: z.record(z.enum(["road", "street", "tower", "cave"])).default({}),
  protectedTerms: z.record(z.string().array()).default({}),
  art: z.string(),
  roaming: z.string().array(),
  epilogue: z.record(z.string()),
  variants: ItemTemplateSchema.array(),
  enemyFeatures: z.record(z.string().array()),
});
export type Pack = z.infer<typeof Pack>;
export const Draft = z.object({
  name: z.string().trim().min(1).max(50),
  raceId: z.string(),
  classId: z.string(),
  backgroundId: z.string(),
  subraceId: z.string().optional(),
  subclassId: z.string().optional(),
  featId: z.string().optional(),
  featAbility: AbilityKeySchema.optional(),
  featClassId: z.string().optional(),
  featSelections: z.string().array().max(4).optional(),
  stats: z.number().int().min(3).max(18).array().length(6),
  rollIndex: z.number().int().min(0).max(3).optional(),
  method: z.enum(["standard", "point", "rolled"]),
  bonus: AbilityKeySchema.array().optional(),
  skills: SkillKeySchema.array().max(6),
  spells: z.string().array().max(12),
  gear: z.string().array().max(50).optional(),
  kit: z.enum(["a", "b", "gold"]),
  hook: z.string().max(500),
  alignment: z.enum(["LG", "NG", "CG", "LN", "N", "CN", "LE", "NE", "CE"]),
  traits: z.string().max(500).optional(),
  portrait: z.number().int().min(0).max(11).optional(),
  ai: z.boolean().optional(),
});
export type Draft = z.infer<typeof Draft>;
