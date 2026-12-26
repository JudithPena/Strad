import { expect, test } from "vitest";
import { mod, conditions } from "@chronicle/shared";
import { pack, hero, lib } from "./fixtures";
import * as e from "../src";
const rng = () => new e.SeededRng(42);
const spell = (name: string) => lib.spells.find((t) => t.nameRu === name)!;
test.each([
  "2к6 + 3",
  "1D20",
  "4d6kh3",
  "1к4−1",
  "к100",
  "2d20kl1",
  "2d6+1d4-1",
])("Воспроизводимость %s", (s) => {
  const r = rng(),
    a = e.roll(r, s);
  expect(a).toEqual(e.roll(rng(), s));
  expect(a.keptRolls.length).toBe(
    s.includes("kh") ? 3 : s.startsWith("2к") ? 2 : s.includes("1d4") ? 3 : 1,
  );
  expect(e.d(r, "d20")).toBe(
    e.d(new e.SeededRng(42, a.rawRolls.length), "d20"),
  );
});
test("Математика и особые броски", () => {
  expect(mod(7)).toBe(-2);
  expect(Array.from({ length: 20 }, (_, i) => e.pb(i + 1))).toEqual([
    2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
  ]);
  expect(e.mode(3, 1)).toBe("normal");
  expect(e.group([true, false, true])).toBe(true);
  expect(e.group([true, false, false])).toBe(false);
  expect(e.passive(3, "advantage")).toBe(18);
  expect(e.passive(3, "disadvantage")).toBe(8);
  class Fixed extends e.SeededRng {
    override nextInt() {
      return this.counter++ ? 20 : 1;
    }
  }
  const result = e.check(new Fixed(1), hero(3), "stealth", 30);
  expect(result.rawRolls).toEqual([1, 20]);
  expect(result.outcome).toBe("failure");
  expect(e.attack(20, -2, 30).critical).toBe(true);
});
test("Защиты существ и порядок урона", () => {
  const m = (id: string) => pack.moduleMonsters.find((m) => m.id === id)!;
  expect(e.adjusted(m("twig_blight"), 5, "fire")).toBe(10);
  expect(e.adjusted(m("wraith"), 9, "slashing")).toBe(4);
  expect(
    e.adjusted(m("wraith"), 9, "slashing", pack.variants[0]!.isMagical),
  ).toBe(9);
  const h = hero();
  h.tempHp = 2;
  h.damageVulnerabilities = ["poison"];
  expect(e.adjusted(h, -1, "poison")).toBe(0);
  e.damageHero(rng(), h, 7, "poison");
  expect(h.currentHp).toBe(7);
  expect(h.tempHp).toBe(0);
  h.damageImmunities = [{ type: "poison" }];
  expect(e.adjusted(h, 7, "poison")).toBe(0);
});
test("Плен, смерть и стабилизация", () => {
  const h = hero();
  e.damageHero(rng(), h, 11, "fire", false, false, true);
  expect(h.deathSaves.stabilized && e.has(h, "unconscious")).toBe(true);
  e.damageHero(rng(), h, 1, "slashing", true);
  expect(h.deathSaves.failures).toBe(2);
  e.deathSave(h, 20);
  expect(h.currentHp).toBe(1);
  e.damageHero(rng(), h, 1, "fire");
  e.deathSave(h, 1);
  expect(h.deathSaves.failures).toBe(2);
  e.damageHero(rng(), h, h.maxHp, "fire");
  expect(h.deathSaves.failures).toBe(3);
});
test("Все состояния и кумулятивное истощение", () => {
  const h = hero();
  expect(Object.keys(conditions)).toHaveLength(15);
  for (const id of Object.keys(conditions))
    if (id !== "exhaustion") {
      e.add(h, id as keyof typeof conditions & Parameters<typeof e.add>[1]);
      expect(h.conditions.at(-1)?.id).toBe(id);
    }
  expect(e.status(h).disabled).toBe(true);
  expect(e.check(rng(), h, "DEX", 1, true).outcome).toBe("failure");
  for (let i = 0; i <= 6; i++) {
    const s = e.status(hero(), i);
    expect([s.checkPenalty, s.speed, s.savePenalty, s.health, s.dead]).toEqual([
      i >= 1,
      i >= 5 ? 0 : i >= 2 ? 0.5 : 1,
      i >= 3,
      i >= 4 ? 0.5 : 1,
      i >= 6,
    ]);
  }
});
test("Концентрация, ритуал, реакция и свиток", () => {
  expect([1, 20, 27].map(e.concentrationDc)).toEqual([10, 10, 13]);
  const h = hero(),
    b = h.spellcasting;
  e.cast(h, spell("Благословение"), 1);
  expect(e.cast(h, spell("Щит веры"), 1).previous?.spellNameRu).toBe(
    "Благословение",
  );
  expect(e.cast(h, spell("Обнаружение магии"), 1, {}, true).minutes).toBe(10);
  expect(b.slots[0]?.current).toBe(0);
  expect(e.missiles(rng(), 1, true)).toBe(0);
  expect(e.missiles(rng(), 1, false)).toBeGreaterThanOrEqual(6);
  const it = { quantity: 1 };
  expect(e.scroll(rng(), it, 9, 1, -2, true)).toBe(false);
  expect(it.quantity).toBe(0);
});
test("Усыпление, нежить и бонусное заклинание", () => {
  expect(
    e.sleep(
      [
        { currentHp: 8 },
        { currentHp: 1, undead: true },
        { currentHp: 2 },
        { currentHp: 5 },
      ],
      7,
    ),
  ).toEqual([{ currentHp: 2 }, { currentHp: 5 }]);
  const turn = {},
    h = hero();
  h.spellcasting.preparedSpellIds.push(spell("Лечащее слово").id);
  e.cast(h, spell("Лечащее слово"), 1, turn);
  expect(() => e.cast(h, spell("Лечение ран"), 1, turn)).toThrow();
  e.cast(h, spell("Священное пламя"), 0, turn);
});
test("Герои, покупка, мультикласс и Договор", () => {
  expect(
    pack.pregeneratedCharacters.every(
      (h) => h.totalLevel === 1 && h.currentHp === h.maxHp,
    ),
  ).toBe(true);
  expect(e.pointCost(e.standard)).toBe(27);
  expect(e.pointCost([16])).toBe(Infinity);
  const h = hero();
  expect(() => e.levelUp(h, lib, rng(), { classId: "warlock" }, 2)).toThrow();
  e.levelUp(h, lib, rng(), { classId: "cleric" }, 2);
  expect(h.maxHp).toBe(19);
  h.abilities.CHA = 13;
  e.levelUp(
    h,
    lib,
    rng(),
    { classId: "warlock", subclassId: "warlock_path_1" },
    3,
  );
  expect(h.spellcasting.pactMagic?.max).toBe(1);
  expect(h.spellcasting.slots[0]?.max).toBe(3);
});
test.each([false, true])("Развитие с чертой %s", (feat) => {
  const h = hero();
  for (const level of [2, 3, 4])
    e.levelUp(
      h,
      lib,
      rng(),
      {
        classId: "cleric",
        ...(level === 4
          ? feat
            ? { featId: "feat_3" }
            : { asi: ["WIS", "WIS"] as "WIS"[] }
          : {}),
      },
      level,
    );
  expect(h.abilities.WIS).toBe(feat ? 16 : 18);
  expect(h.featIds.length).toBe(+feat);
});
test("Отдых, настройка и реализм", () => {
  const r = rng(),
    h = hero(1);
  h.resources[0]!.current = 0;
  h.currentHp = 1;
  e.rest(r, h, false, 1);
  expect(h.currentHp).toBeGreaterThan(1);
  expect(h.resources[0]!.current).toBe(1);
  h.exhaustionLevel = 2;
  e.rest(r, h, true);
  expect([h.currentHp, h.exhaustionLevel, h.hitDice[0]?.remaining]).toEqual([
    12, 1, 1,
  ]);
  for (let i = 0; i < 4; i++) {
    const it = e.grant(h, pack.moduleItems[5]!);
    expect(() =>
      e.rest(r, h, false, 0, it.instanceId, it.instanceId),
    ).toThrow();
    e.rest(r, h, false, 0, it.instanceId);
    const tune = () => e.rest(r, h, false, 0, undefined, it.instanceId);
    if (i === 3) expect(tune).toThrow();
    else tune();
  }
  expect(e.burden(10, 101).penalty).toBe(20);
  expect(e.recoverArrows(7)).toBe(3);
  expect(e.torchTime(61)).toBe(0);
  for (const table of lib.madness_tables) e.madness(r, h, table);
  expect(h.madness).toHaveLength(3);
});

test("Материалы оружия, нулевой урон и один провал от обычного попадания", () => {
  const h = hero(1);
  h.damageResistances = [
    { type: "slashing", condition: "nonmagical_nonsilvered" },
    { type: "piercing", condition: "nonmagical_nonadamantine" },
  ];
  expect(e.adjusted(h, 9, "slashing", false, true)).toBe(9);
  expect(e.adjusted(h, 9, "piercing", false, false, true)).toBe(9);
  expect(e.adjusted(h, 9, "slashing")).toBe(4);
  h.damageImmunities = [{ type: "fire" }];
  expect(e.damageHero(rng(), h, 99, "fire").damage).toBe(0);
  h.currentHp = 0;
  e.damageHero(rng(), h, 1, "cold");
  expect(h.deathSaves.failures).toBe(1);
  h.deathSaves.failures = 3;
  e.heal(h, 5);
  expect(h.currentHp).toBe(0);
});
test.each([false, true])(
  "Концентрация с временными хитами и Боевым заклинателем %s",
  (warCaster) => {
    const h = hero();
    h.featIds = warCaster ? ["feat_4"] : [];
    e.cast(h, spell("Благословение"), 1);
    h.tempHp = 100;
    const hit = e.damageHero(rng(), h, 61, "cold");
    expect(hit.save?.targetDcOrAc).toBe(30);
    expect(hit.save?.mode).toBe(warCaster ? "advantage" : "normal");
    expect(h.spellcasting.concentration).toBeUndefined();
    expect(h.tempHp).toBe(39);
    expect(h.currentHp).toBe(h.maxHp);
  },
);
test("Состязание характеристик, временные эффекты, пассивная проверка", () => {
  const h = hero();
  e.add(h, "poisoned", 3);
  expect(e.check(rng(), h, "STR", 15).mode).toBe("disadvantage");
  expect(h.conditions[0]?.remainingRounds).toBe(3);
  expect(e.passive(2)).toBe(12);
  expect([e.contest(12, 14), e.contest(12, 12), e.contest(12, 10)]).toEqual([
    -1, 0, 1,
  ]);
});
test("Подготовка, длительность ритуала и восстановление хитов", () => {
  const c = e.context(
      e.init("daily", "Отдых", pack, lib, [hero(), hero(4)], 41),
      pack,
      lib,
    ),
    h = c.s.party[0]!,
    target = c.s.party[1]!;
  const detect = spell("Обнаружение магии");
  expect(e.preparationLimit(h)).toBe(4);
  expect(() => e.prepare(c, h, [spell("Волшебная стрела").id])).toThrow();
  e.prepare(c, h, [detect.id]);
  expect(() => e.prepare(c, h, [])).toThrow();
  const start = c.s.time;
  e.exploreSpell(c, h, detect, { level: 1, ritual: true });
  expect(c.s.time - start).toBe(10);
  expect(h.spellcasting.slots[0]?.current).toBe(2);
  target.currentHp = 1;
  e.exploreSpell(c, h, spell("Лечение ран"), { targetId: target.id, level: 1 });
  expect(target.currentHp).toBeGreaterThan(1);
  expect(h.spellcasting.slots[0]?.current).toBe(1);
  expect(() =>
    e.exploreSpell(c, h, spell("Лечение ран"), { level: 1, ritual: true }),
  ).toThrow();
});

test("Сила от настроенных рукавиц и восстановление исходного значения при снятии", () => {
  const h = hero(3),
    base = h.abilities.STR;
  const t = pack.moduleItems.find(
    (t) => t.passiveBonuses?.setAbilityScore?.STR,
  )!;
  const it = e.grant(h, t);
  e.equip(h, it, "gloves", [...lib.equipment, t]);
  expect(h.abilities.STR).toBe(base);
  e.rest(rng(), h, false, 0, it.instanceId);
  e.rest(rng(), h, false, 0, undefined, it.instanceId);
  e.recalculate(h, [...lib.equipment, t]);
  expect(h.abilities.STR).toBe(19);
  delete h.equipped.gloves;
  e.recalculate(h, [...lib.equipment, t]);
  expect(h.abilities.STR).toBe(base);
});
test("При включении реализма разбираются наборы, факел сгорает, перегрузка мешает проверкам", () => {
  const c = e.context(
    e.init("travel", "Отряд", pack, lib, [hero(1)], 1, {
      trackEncumbrance: true,
      trackRationsAndWater: true,
      trackLightSourcesAndTorches: true,
    }),
    pack,
    lib,
  );
  const h = c.s.party[0]!,
    torch = h.inventory.find((t) => t.nameRu === "Факел")!;
  expect(torch.quantity).toBe(10);
  c.s.room = "ch_3";
  e.light(c);
  expect(torch.quantity).toBe(9);
  expect(e.lightRadius(c)).toBe(40);
  e.clock(c, 60);
  expect(e.lightRadius(c)).toBe(0);
  torch.quantity = 250;
  expect(e.load(c, h).over).toBe(true);
  expect(e.check(c.r, h, "athletics", 10).mode).toBe("disadvantage");
  expect(e.check(c.r, h, "WIS", 10).mode).toBe("normal");
});
