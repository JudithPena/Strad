import { test, expect } from "vitest";
import { type Draft, mod } from "@chronicle/shared";
import { lib, hero } from "./fixtures";
import {
  acquire,
  builder,
  featSpellChoices,
  cast,
  rest,
  SeededRng,
  standard,
  recalculate,
  type FeatOptions,
} from "../src";
const variant = (id: number, opts: FeatOptions = {}) => {
  const draft: Draft = {
    raceId: "human",
    subraceId: "variant",
    classId: "fighter",
    featId: "feat_" + id,
    stats: standard,
    method: "standard",
    backgroundId: "soldier",
    skills: [],
    kit: "a",
    spells: [],
    name: "Мара",
    alignment: "N",
    hook: "",
    ...opts,
  };
  return builder(lib, draft, 42);
};
test.each([
  [1, "CHA"],
  [2, "STR"],
  [8, "INT"],
  [12, "STR"],
  [13, "STR"],
  [14, "STR"],
  [15, "STR"],
  [24, "STR"],
  [31, "INT"],
  [37, "CON"],
  [40, "STR"],
] as const)("Черта %i изменяет %s ровно один раз", (id, stat) => {
  const h = variant(id);
  const before = variant(3);
  expect(h.abilities[stat]).toBe(before.abilities[stat] + 1);
  expect(() => acquire(h, lib, "feat_" + id, {})).toThrow();
});
test("Пересчёт при получении черты, требования и выбор", () => {
  const h = variant(8, { featAbility: "WIS" });
  expect(h.abilities.WIS).toBe(11);
  expect(h.senses.passiveInvestigation).toBe(15 + mod(h.abilities.INT));
  expect(h.senses.passivePerception).toBe(15 + mod(h.abilities.WIS));
  expect(variant(37).maxHp).toBe(12);
  expect(variant(18).maxHp).toBe(13);
  expect(
    variant(40, { featAbility: "DEX" }).savingThrowProficiencies,
  ).toContain("DEX");
  expect(variant(32).speed.walk).toBe(40);
  expect(variant(6).resources.find((t) => t.id === "luck")?.current).toBe(3);
  expect(() => variant(4)).toThrow();
  expect(() => variant(10)).toThrow();
  expect(() => variant(8, { featAbility: "CHA" })).toThrow();
  expect(
    variant(30, { featSelections: ["history", "stealth", "perception"] })
      .skillProficiencies.stealth,
  ).toBe(1);
  expect(
    variant(42, { featSelections: ["Гномий", "Орочий", "Драконий"] }).languages,
  ).toContain("Орочий");
  const wizard = hero(4);
  expect(() => acquire(wizard, lib, "feat_15", {})).toThrow();
  acquire(wizard, lib, "feat_13", {});
  acquire(wizard, lib, "feat_14", {});
  acquire(wizard, lib, "feat_15", {});
  expect(wizard.armorProficiencies).toEqual([
    "light",
    "medium",
    "shield",
    "heavy",
  ]);
});
test("Мастер средних доспехов и два оружия", () => {
  const h = hero(1);
  h.inventory[2]!.templateId = lib.equipment.find(
    (t) => t.armorData?.armorClassCategory === "medium",
  )!.id;
  recalculate(h, lib.equipment);
  const ac = h.calculatedAc;
  acquire(h, lib, "feat_23", {});
  recalculate(h, lib.equipment);
  expect(h.calculatedAc).toBe(ac + 1);
  const dual = hero(3);
  dual.equipped.offHand = dual.inventory[2]!.instanceId;
  const old = dual.calculatedAc;
  acquire(dual, lib, "feat_16", {});
  recalculate(dual, lib.equipment);
  expect(dual.calculatedAc).toBe(old + 1);
});
test("Посвящённый в магию получает два заговора и одно применение до отдыха", () => {
  const list = featSpellChoices(lib, "feat_33", "wizard");
  const first = list.find((t) => t.level === 1 && t.actionCost === "action")!;
  const ids = [
    first.id,
    ...list
      .filter((t) => !t.level)
      .slice(0, 2)
      .map((t) => t.id),
  ];
  expect(() => variant(33, { featSelections: ids.slice(0, 2) })).toThrow();
  const h = variant(33, { featSelections: ids });
  expect(h.spellcasting.knownCantripIds).toHaveLength(2);
  cast(h, first, 1);
  expect(() => cast(h, first, 1)).toThrow();
  rest(new SeededRng(4), h, true);
  expect(() => cast(h, first, 1)).not.toThrow();
});
test("Ритуальная книга даёт возможность обойтись без ячеек", () => {
  const h = hero(3),
    list = featSpellChoices(lib, "feat_35", "wizard").slice(0, 2);
  acquire(h, lib, "feat_35", { featSelections: list.map((t) => t.id) });
  expect(cast(h, list[0]!, 1, {}, true).minutes).toBe(10);
  expect(() => cast(h, list[0]!, 1)).toThrow();
});
