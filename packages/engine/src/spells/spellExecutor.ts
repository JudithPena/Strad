import type {
  CharacterSheet as Hero,
  SpellTemplate as Spell,
} from "@chronicle/shared";
import { ensure, SeededRng } from "../rng/seededRng";
import { d } from "../rng/diceParser";
export type CastTurn = { action?: boolean; bonus?: boolean; leveled?: boolean };
export function cast(
  h: Hero,
  s: Spell,
  level: number,
  turn: CastTurn = {},
  ritual = false,
  pact = false,
  components = false,
) {
  const b = h.spellcasting,
    bonus = s.actionCost === "bonus_action";
  ensure(
    s.level <= 5 &&
      level >= s.level &&
      level <= 5 &&
      Number.isInteger(level) &&
      (s.level !== 0 || level === 0),
  );
  ensure(
    [
      ...b.preparedSpellIds,
      ...b.knownCantripIds,
      ...b.alwaysPreparedSpellIds,
      ...(ritual ||
      h.classes.some((c) =>
        ["sorcerer", "bard", "warlock", "ranger"].includes(c.classId),
      )
        ? b.knownSpellIds
        : []),
    ].includes(s.id),
    "Заклинание не подготовлено",
  );
  ensure(
    bonus
      ? !turn.bonus && !turn.leveled
      : !turn.action && (!turn.bonus || (!level && s.actionCost === "action")),
    "Нарушена экономика заклинаний",
  );
  if (components && s.components.materialCostGp)
    ensure(
      h.inventory.some((t) => t.nameRu === s.components.materialDescriptionRu),
      "Нет компонента",
    );
  if (ritual)
    ensure(
      s.ritual &&
        h.classes.some((c) =>
          ["wizard", "cleric", "druid", "bard"].includes(c.classId),
        ),
    );
  else if (level) {
    const slot = pact ? b.pactMagic : b.slots.find((t) => t.level === level);
    ensure(
      slot && slot.current > 0 && (!pact || level === b.pactMagic?.slotLevel),
      "Нет ячеек этого круга",
    );
    slot.current--;
  }
  if (bonus) turn.bonus = true;
  else {
    turn.action = true;
    turn.leveled = level > 0;
  }
  const previous = s.concentration ? b.concentration : undefined;
  if (s.concentration)
    b.concentration = {
      spellId: s.id,
      spellNameRu: s.nameRu,
      affectedEntityIds: [],
    };
  return {
    minutes: ritual ? 10 : 0,
    previous,
    hybrid: s.resolutionMode === "hybrid_ai_adjudicated",
  };
}
export function spellRoll(r: SeededRng, s: Spell, level: number, h: Hero) {
  const formula = s.healingFormula ?? s.damageFormula;
  if (!formula) return 0;
  let total = d(r, formula);
  if (!s.level && h.totalLevel >= 5) total += d(r, formula);
  for (let n = s.level; n < level; n++)
    if (s.upcastScaling?.extraDicePerSlot)
      total += d(r, s.upcastScaling.extraDicePerSlot);
  if (s.healingFormula)
    total +=
      (h.spellcasting.spellAttackBonus ?? h.proficiencyBonus) -
      h.proficiencyBonus +
      (h.featureIds.includes("life_domain") ? 2 + level : 0);
  return Math.max(0, total);
}
export function missiles(r: SeededRng, level: number, shield: boolean) {
  return shield
    ? 0
    : Array.from({ length: level + 2 }, () => d(r, "d4+1")).reduce(
        (a, b) => a + b,
        0,
      );
}
export function sleep<
  T extends { currentHp: number; undead?: boolean; immune?: boolean },
>(targets: T[], pool: number) {
  const affected: T[] = [];
  for (const target of targets
    .filter((t) => t.currentHp > 0 && !t.undead && !t.immune)
    .sort((a, b) => a.currentHp - b.currentHp)) {
    if (target.currentHp > pool) break;
    pool -= target.currentHp;
    affected.push(target);
  }
  return affected;
}
export function scroll(
  r: SeededRng,
  item: { quantity: number },
  level: number,
  known: number,
  bonus: number,
  onList: boolean,
) {
  ensure(item.quantity > 0 && onList);
  item.quantity--;
  return level <= known || d(r, "d20") + bonus >= 10 + level;
}
