import {
  mod,
  SKILL_TO_ABILITY,
  type CharacterSheet as Hero,
  type AbilityKey,
  type SkillKey,
  type RollMode,
  type DamageDefense,
  type DamageType,
  type DiceRollRecord,
} from "@chronicle/shared";
import { SeededRng, ensure } from "../rng/seededRng";
import { roll } from "../rng/diceParser";
import { status, add, remove, has } from "../conditions/conditionEngine";
export const pb = (level: number) => 2 + Math.floor((level - 1) / 4);
export const mode = (adv: number, dis: number): RollMode =>
  adv && !dis ? "advantage" : dis && !adv ? "disadvantage" : "normal";
export const passive = (bonus: number, m: RollMode = "normal") =>
  10 + bonus + (m === "normal" ? 0 : m === "advantage" ? 5 : -5);
export const group = (successes: boolean[]) =>
  successes.filter(Boolean).length >= Math.ceil(successes.length / 2);
export const contest = (a: number, b: number) => Math.sign(a - b);
export function check(
  r: SeededRng,
  h: Hero,
  stat: AbilityKey | SkillKey,
  dc: number,
  save = false,
  m: RollMode = "normal",
  reason = "Проверка",
) {
  const skill = Object.hasOwn(SKILL_TO_ABILITY, stat)
      ? (stat as SkillKey)
      : undefined,
    ability = skill ? SKILL_TO_ABILITY[skill] : (stat as AbilityKey);
  const state = status(h, h.exhaustionLevel);
  const trained = save
    ? Number(h.savingThrowProficiencies.includes(ability))
    : skill
      ? h.skillProficiencies[skill]
      : 0;
  const bonus =
    mod(h.abilities[ability]) +
    Math.floor(h.proficiencyBonus * trained) +
    (save ? Number(h.moduleExtensions?.saveBonus ?? 0) : 0);
  const penalty =
    (!!h.moduleExtensions?.heavyLoad &&
      ["STR", "DEX", "CON"].includes(ability)) ||
    (save
      ? state.savePenalty || (ability === "DEX" && has(h, "restrained"))
      : state.checkPenalty);
  const result = roll(
    r,
    "1d20" + (bonus >= 0 ? "+" : "") + bonus,
    mode(+(m === "advantage"), +(m === "disadvantage") + Number(penalty)),
    h,
    reason,
    h.raceId === "halfling",
  );
  result.targetDcOrAc = dc;
  result.outcome =
    (save && state.frozen && ["STR", "DEX"].includes(ability)) ||
    result.total < dc
      ? "failure"
      : "success";
  return result;
}
export const concentrationDc = (amount: number) =>
  Math.max(10, Math.floor(amount / 2));
export const attack = (
  natural: number,
  bonus: number,
  ac: number,
  crit = 20,
) => ({
  hit: natural >= crit || (natural !== 1 && natural + bonus >= ac),
  critical: natural >= crit,
});
type Defense = {
  damageImmunities: DamageDefense[];
  damageResistances: DamageDefense[];
  damageVulnerabilities: DamageType[];
};
export function adjusted(
  h: Defense,
  amount: number,
  type: DamageType,
  magic = false,
  silver = false,
  adamantine = false,
  resistAll = false,
) {
  const match = (x: DamageDefense) =>
    x.type === type &&
    (!x.condition ||
      (!magic &&
        !(
          (silver && x.condition === "nonmagical_nonsilvered") ||
          (adamantine && x.condition === "nonmagical_nonadamantine")
        )));
  if (h.damageImmunities.some(match)) return 0;
  return Math.max(
    0,
    Math.floor(
      amount / (resistAll || h.damageResistances.some(match) ? 2 : 1),
    ) * (h.damageVulnerabilities.includes(type) ? 2 : 1),
  );
}
export const resetDeath = (h: Hero, stabilized = false) => {
  h.deathSaves = { successes: 0, failures: 0, stabilized };
};
export function heal(h: Hero, n: number) {
  if (n <= 0 || h.deathSaves.failures === 3) return;
  h.currentHp = Math.min(
    Math.floor(h.maxHp * status(h, h.exhaustionLevel).health),
    h.currentHp + n,
  );
  remove(h, "unconscious");
  resetDeath(h);
}
export function deathSave(h: Hero, n: number) {
  ensure(!h.currentHp && !h.deathSaves.stabilized && h.deathSaves.failures < 3);
  const a = h.deathSaves;
  if (n === 20) heal(h, 1);
  else if (n < 10)
    a.failures = Math.min(3, a.failures + (n === 1 ? 2 : 1)) as 1 | 2 | 3;
  else if (++a.successes === 3) resetDeath(h, true);
}
export function damageHero(
  r: SeededRng,
  h: Hero,
  amount: number,
  type: DamageType,
  critical = false,
  magic = false,
  nonlethal = false,
) {
  const damage = adjusted(
    h,
    amount,
    type,
    magic,
    false,
    false,
    has(h, "petrified"),
  );
  let save: DiceRollRecord | undefined;
  if (!damage) return { damage, save };
  if (h.spellcasting.concentration) {
    save = check(
      r,
      h,
      "CON",
      concentrationDc(damage),
      true,
      h.featIds.includes("feat_4") ? "advantage" : "normal",
      "Концентрация",
    );
    if (save.outcome === "failure") delete h.spellcasting.concentration;
  }
  const remaining = Math.max(0, damage - h.tempHp);
  h.tempHp = Math.max(0, h.tempHp - damage);
  if (!remaining) return { damage, save };
  const over = remaining - h.currentHp;
  if (over >= 0) {
    if (nonlethal) resetDeath(h, true);
    else if (over >= h.maxHp) h.deathSaves.failures = 3;
    else if (h.currentHp === 0) {
      h.deathSaves.stabilized = false;
      h.deathSaves.failures = Math.min(
        3,
        h.deathSaves.failures + (critical ? 2 : 1),
      ) as 1 | 2 | 3;
    }
    add(h, "unconscious");
    add(h, "prone");
  }
  h.currentHp = Math.max(0, -over);
  return { damage, save };
}
