import {
  casting,
  SKILL_TO_ABILITY,
  type CharacterSheet as Hero,
  type Library,
  type Draft,
  type AbilityKey,
  type SkillKey,
} from "@chronicle/shared";
import { ensure } from "../rng/seededRng";

export type FeatOptions = Pick<
  Draft,
  "featAbility" | "featSelections" | "featClassId"
>;
export const featAbilities: Record<string, AbilityKey[]> = {
  feat_1: ["CHA"],
  feat_2: ["STR", "DEX"],
  feat_8: ["INT", "WIS"],
  feat_12: ["STR", "CON"],
  feat_13: ["STR", "DEX"],
  feat_14: ["STR", "DEX"],
  feat_15: ["STR"],
  feat_22: ["STR", "DEX"],
  feat_24: ["STR"],
  feat_31: ["INT"],
  feat_37: ["CON"],
  feat_40: ["STR", "DEX", "CON", "INT", "WIS", "CHA"],
  feat_42: ["INT"],
};
export const featCasters = [
  "bard",
  "cleric",
  "druid",
  "sorcerer",
  "warlock",
  "wizard",
];
export const featLanguages = [
  "Великаний",
  "Гномий",
  "Гоблинский",
  "Дварфский",
  "Орочий",
  "Полуросликов",
  "Эльфийский",
  "Бездны",
  "Глубинная речь",
  "Драконий",
  "Инфернальный",
  "Небесный",
  "Первичный",
  "Сильван",
  "Подземный",
];
export function featSpellChoices(l: Library, id: string, cls: string) {
  return l.spells.filter(
    (s) =>
      s.classes.includes(cls) &&
      (id === "feat_35"
        ? s.ritual && s.level === 1
        : id === "feat_26"
          ? !!s.attackType && !s.level
          : s.level <= 1),
  );
}
export function acquire(h: Hero, l: Library, id: string, options: FeatOptions) {
  ensure(
    l.feats.some((t) => t.id === id) && !h.featIds.includes(id),
    "Черта недоступна",
  );
  const a = h.abilities,
    b = h.spellcasting;
  const prerequisite: Record<string, boolean> = {
    feat_5: a.STR >= 13,
    feat_10: a.CHA >= 13,
    feat_14: h.armorProficiencies.includes("light"),
    feat_15: h.armorProficiencies.includes("medium"),
    feat_23: h.armorProficiencies.includes("medium"),
    feat_24: h.armorProficiencies.includes("heavy"),
    feat_29: a.DEX >= 13,
    feat_34: a.DEX >= 13,
    feat_35: Math.max(a.INT, a.WIS) >= 13,
  };
  ensure(prerequisite[id] !== false, "Не выполнены требования черты");
  if (["feat_4", "feat_26", "feat_36"].includes(id))
    ensure(
      b.knownCantripIds.length ||
        b.knownSpellIds.length ||
        b.preparedSpellIds.length ||
        b.alwaysPreparedSpellIds.length,
      "Нужно знать хотя бы одно заклинание",
    );
  const stats = featAbilities[id],
    k = options.featAbility ?? stats?.[0];
  if (stats) {
    ensure(k && stats.includes(k), "Выберите характеристику для черты");
    if (k === "STR" && typeof h.moduleExtensions?.naturalStr === "number")
      h.moduleExtensions.naturalStr = Math.min(
        20,
        h.moduleExtensions.naturalStr + 1,
      );
    else a[k] = Math.min(20, a[k] + 1);
    if (id === "feat_40" && !h.savingThrowProficiencies.includes(k))
      h.savingThrowProficiencies.push(k);
  }
  const armor: Record<string, string[]> = {
    feat_13: ["light"],
    feat_14: ["medium", "shield"],
    feat_15: ["heavy"],
  };
  for (const part of armor[id] ?? [])
    if (!h.armorProficiencies.includes(part)) h.armorProficiencies.push(part);
  const selection = options.featSelections ?? [];
  ensure(new Set(selection).size === selection.length, "Повтор в выборе черты");
  if (id === "feat_22") {
    ensure(selection.length === 4, "Выберите четыре вида оружия");
    for (const weapon of selection) {
      ensure(l.equipment.some((t) => t.id === weapon && t.weaponData));
      h.weaponProficiencies.push(weapon);
    }
  }
  if (id === "feat_30") {
    ensure(selection.length === 3, "Выберите три навыка");
    for (const skill of selection) {
      ensure(
        Object.hasOwn(SKILL_TO_ABILITY, skill) &&
          !h.skillProficiencies[skill as SkillKey],
        "Навык уже освоен",
      );
      h.skillProficiencies[skill as SkillKey] = 1;
    }
  }
  if (id === "feat_42") {
    ensure(
      selection.length === 3 &&
        selection.every(
          (t) => featLanguages.includes(t) && !h.languages.includes(t),
        ),
      "Выберите три новых языка",
    );
    h.languages.push(...selection);
  }
  if (id === "feat_32") {
    if (typeof h.moduleExtensions?.naturalSpeed === "number")
      h.moduleExtensions.naturalSpeed += 10;
    else h.speed.walk += 10;
  }
  if (id === "feat_6")
    h.resources.push({
      id: "luck",
      nameRu: "Удача",
      sourceFeatureId: id,
      max: 3,
      current: 3,
      rechargeOn: "long_rest",
    });
  if (["feat_26", "feat_33", "feat_35"].includes(id)) {
    const cls = options.featClassId ?? "wizard";
    ensure(featCasters.includes(cls));
    const spells = featSpellChoices(l, id, cls).filter((s) =>
      selection.includes(s.id),
    );
    const cantrips = spells.filter((t) => !t.level),
      first = spells.filter((t) => t.level);
    ensure(
      cantrips.length === (id === "feat_33" ? 2 : id === "feat_26" ? 1 : 0) &&
        first.length === (id === "feat_35" ? 2 : id === "feat_33" ? 1 : 0),
      "Проверьте выбор заклинаний для черты",
    );
    for (const s of spells) {
      ensure(
        !b.knownCantripIds.includes(s.id) && !b.knownSpellIds.includes(s.id),
        "Заклинание уже известно",
      );
      h.moduleExtensions = {
        ...h.moduleExtensions,
        ["casting_" + s.id]: casting[cls],
      };
      if (!s.level) b.knownCantripIds.push(s.id);
      else if (id === "feat_35") {
        h.moduleExtensions["ritual_" + s.id] = true;
        b.knownSpellIds.push(s.id);
      } else {
        b.alwaysPreparedSpellIds.push(s.id);
        h.resources.push({
          id: "initiate_" + s.id,
          nameRu: s.nameRu,
          sourceFeatureId: id,
          max: 1,
          current: 1,
          rechargeOn: "long_rest",
        });
      }
    }
    b.spellcastingAbility ??= casting[cls];
  }
  h.featIds.push(id);
}
