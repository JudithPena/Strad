import { expect, test } from "vitest";
import { hero, lib, pack } from "../fixtures";
import * as e from "../../src";
import { plugins } from "../../../../modules/lmop/scripts";
import { adjacent } from "../../src/combat/tacticalAi";
function setup(id = "road_1", seed = 42) {
  const s = e.init(
    "test",
    "Приключение",
    pack,
    lib,
    [0, 1, 3, 4].map(hero),
    seed,
  );
  const c = e.context(s, pack, lib, plugins);
  s.room = id;
  e.start(c, e.encounter(c)!);
  return c;
}
test("Сетка, препятствия, укрытия, крупные существа", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.thorgrim!,
    a = e.at(u),
    g = e.arena(),
    end = { x: a.x + 2, y: a.y };
  expect(e.distance(a, { x: a.x + 2, y: a.y - 2 })).toBe(10);
  expect(
    pack.battlemaps.find((b) => b.id === "bm_wave_echo_cave")
      ?.subGridMultiplier,
  ).toBe(2);
  const mid = { x: a.x + 1, y: a.y };
  g.terrainCells[e.key(mid)] = ["difficult"];
  expect(e.step(a, mid, g, u, [], false)).toBe(10);
  g.terrainCells[e.key(mid)] = ["wall"];
  expect(
    e.path(g, u, end, [])?.path.some((p) => p.x === mid.x && p.y === mid.y),
  ).toBe(false);
  expect(e.cover(a, end, g)).toBe(Infinity);
  delete g.terrainCells[e.key(mid)];
  for (const [flag, value] of [
    ["half_cover", 2],
    ["three_quarters_cover", 5],
  ] as const) {
    g.terrainCells[e.key(end)] = [flag];
    expect(e.cover(a, end, g)).toBe(value);
  }
  const foe = { ...u, faction: "enemy" as const, gridX: mid.x };
  expect(e.step(a, mid, g, u, [foe], false)).toBe(Infinity);
  expect(e.step(a, mid, g, u, [foe], false, true)).toBe(10);
});
test("Области заклинаний", () => {
  const o = { x: 0, y: 0 };
  expect(e.area(o, "sphere", 20)).toHaveLength(49);
  expect(e.area(o, "cube", 15)).toHaveLength(9);
  expect(e.area(o, "line", 100)).toHaveLength(20);
  for (const n of [15, 30]) {
    expect(e.inside({ x: n / 5, y: 1 }, o, "cone", n)).toBe(true);
    expect(e.inside({ x: 1, y: 2 }, o, "cone", n)).toBe(false);
  }
});
test("Скрытность, порядок и разделение движения", () => {
  const c = setup(),
    b = c.s.combat!,
    arr = b.turnOrder.map((id) => b.combatants[id]!.initiative);
  expect(arr).toEqual(arr.slice().sort((a, b) => b - a));
  expect(e.units(b).some((u) => u.isSurprised)).toBe(true);
  const u = b.combatants.milo!,
    t = b.combatants.enemy_4!;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  u.isSurprised = false;
  u.gridX = 9;
  u.gridY = 4;
  t.gridX = 11;
  t.gridY = 4;
  b.combatants.thorgrim!.gridX = 11;
  b.combatants.thorgrim!.gridY = 3;
  expect(adjacent(u, t, e.units(b))).toBe(true);
  e.intent(c, { type: "move", path: [{ x: 10, y: 4 }] });
  e.intent(c, {
    type: "attack",
    weaponOrActionId: "main",
    targetCombatantId: t.combatantId,
  });
  e.intent(c, { type: "move", path: [{ x: 9, y: 4 }] });
  expect(u.remainingMovementFt).toBe(15);
});
test.each([false, true])("Отход и провокация %s", (disengage) => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.thorgrim!,
    t = b.combatants.enemy_4!;
  u.gridX = 10;
  u.gridY = 5;
  u.isDisengaging = disengage;
  e.move(c, u, [{ x: 9, y: 5 }]);
  expect(t.hasUsedReaction).toBe(!disengage);
});
test("Деление, дыхание, отход, волна и кузница", () => {
  const c = setup("we_18"),
    b = c.s.combat!,
    u = b.combatants.enemy_4!;
  e.hurt(c, u, 5, "slashing");
  expect(b.turnOrder.length).toBe(6);
  expect(u.maxHp).toBe(22);
  const t = setup("tt_7"),
    v = t.s.combat!.combatants.enemy_4!;
  t.s.combat!.turnIndex = t.s.combat!.turnOrder.indexOf(v.combatantId);
  e.auto(t);
  expect(v.monsterCooldowns?.breath).toBe(true);
  e.hurt(t, v, 68, "force");
  expect(t.s.flags.venomfang_defeated).toBe(true);
  const f = setup("ch_7");
  delete f.s.combat;
  e.invoke(f, pack.scripts.flood!);
  e.invoke(f, pack.scripts.flood!);
  expect(() => e.invoke(f, pack.scripts.flood!)).toThrow();
  e.invoke(f, pack.scripts.empower!, "milo");
  expect(f.s.party[2]!.moduleExtensions?.empoweredUntil).toBeGreaterThan(
    f.s.time,
  );
});
test("Щит прерывает урон", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.aelarion!;
  u.isSurprised = false;
  b.pendingReaction = {
    triggerCombatantId: "enemy_4",
    reactorId: u.combatantId,
    triggerType: "spell_shield",
    incomingDamage: 6,
  };
  e.react(c, true);
  expect([
    u.currentHp,
    u.ac,
    c.s.party[3]!.spellcasting.slots[0]!.current,
  ]).toEqual([8, 17, 1]);
});
test.each(["road_1", "ch_8"])("20 детерминированных симуляций %s", (id) => {
  let max = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const c = setup(id, seed);
    let turns = 0;
    while (!e.resolve(c)) {
      const start = performance.now();
      if (c.s.combat!.pendingReaction) e.react(c, true);
      else e.auto(c);
      max = Math.max(max, performance.now() - start);
      if (++turns > 500) throw Error(id + " " + seed);
    }
    expect(c.s.log.some((t) => t.kind === "COMBAT_ENDED")).toBe(true);
  }
  console.log(id, Math.round(max * 100) / 100);
  expect(max).toBeLessThan(50);
});

test("Ловкий побег и пленение четвёртого гоблина", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.enemy_4!;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  e.auto(c);
  expect(u.hasUsedBonusAction).toBe(true);
  for (const t of e
    .units(b)
    .filter((v) => v.faction === "enemy")
    .slice(0, 3))
    e.hurt(c, t, 10, "slashing");
  const last = b.combatants.enemy_7!;
  e.hurt(c, last, 10, "bludgeoning", false, false, true);
  expect(e.has(last, "unconscious") && last.monsterCooldowns?.stabilized).toBe(
    true,
  );
  expect(e.resolve(c)).toBe(true);
});
test("Стойкость нежити и перезарядка", () => {
  const c = setup("tt_3"),
    u = c.s.combat!.combatants.enemy_4!;
  u.currentHp = 1;
  c.r = new (class extends e.SeededRng {
    override nextInt() {
      return 20;
    }
  })(0);
  e.hurt(c, u, 2, "slashing");
  expect(u.currentHp).toBe(1);
  e.hurt(c, u, 2, "radiant");
  expect(u.currentHp).toBe(0);
  const a = setup("tt_7"),
    b = a.s.combat!,
    v = b.combatants.enemy_4!;
  v.monsterCooldowns!.breath = true;
  a.r = new (class extends e.SeededRng {
    override nextInt() {
      return 5;
    }
  })(0);
  b.turnIndex =
    (b.turnOrder.indexOf(v.combatantId) + b.turnOrder.length - 1) %
    b.turnOrder.length;
  e.current(b).isSurprised = true;
  e.auto(a);
  expect(v.monsterCooldowns?.breath).toBe(false);
});
test("Тактика стаи формирует преимущество", () => {
  const c = setup("ch_3"),
    b = c.s.combat!,
    u = b.combatants.enemy_4!,
    t = b.combatants.enemy_5!;
  const victim = b.combatants.thorgrim!;
  for (const v of e.units(b))
    if (v !== victim && v.kind === "pc") v.currentHp = 0;
  u.gridX = victim.gridX + 1;
  u.gridY = victim.gridY;
  t.gridX = u.gridX;
  t.gridY = u.gridY + 1;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  e.auto(c);
  expect(c.s.log.find((l) => l.kind === "ATTACK")?.roll?.mode).toBe(
    "advantage",
  );
});

test.each([42, 1, 3, 4, 17, 99])(
  "Все встречи модуля разрешаются без зависания, seed %i",
  (seed) => {
    for (const enc of pack.encounters) {
      const c = setup(enc.roomId!, seed);
      let count = 0;
      while (c.s.combat && !e.resolve(c)) {
        if (++count > 250) throw Error("Превышен предел ходов " + enc.id);
        if (c.s.combat.pendingReaction) e.react(c, true);
        else e.auto(c);
      }
      expect(
        c.s.log.some((t) => t.kind === "COMBAT_ENDED"),
        enc.id,
      ).toBe(true);
    }
  },
  60000,
);
test("Скрытая атака плута при союзнике рядом и обычной атаке", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.milo!,
    target = b.combatants.enemy_4!;
  b.turnIndex = b.turnOrder.indexOf("milo");
  u.isSurprised = false;
  u.gridX = 10;
  u.gridY = 5;
  b.combatants.thorgrim!.gridX = 11;
  b.combatants.thorgrim!.gridY = 4;
  target.ac = 1;
  e.intent(c, {
    type: "attack",
    weaponOrActionId: "main",
    targetCombatantId: target.combatantId,
  });
  expect(c.s.log.some((t) => t.kind === "SNEAK_ATTACK")).toBe(true);
});

test("Нельзя подменить расстояние до цели точкой под ногами", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.thorgrim!,
    t = b.combatants.milo!;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  u.isSurprised = false;
  t.gridX = 17;
  t.gridY = 11;
  const spellId = lib.spells.find((s) => s.nameRu === "Лечение ран")!.id;
  expect(() =>
    e.intent(c, {
      type: "cast_spell",
      spellId,
      slotLevel: 1,
      targetPoint: e.at(u),
      targetIds: [t.combatantId],
    }),
  ).toThrow("Вне дистанции");
  expect(c.s.party[0]!.spellcasting.slots[0]!.current).toBe(2);
});
test("Три цели Благословения и завершение старого эффекта концентрации", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.thorgrim!,
    t = b.combatants.milo!;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  u.isSurprised = false;
  const cast = (name: string, targetIds: string[]) =>
    e.intent(c, {
      type: "cast_spell",
      spellId: lib.spells.find((s) => s.nameRu === name)!.id,
      slotLevel: 1,
      targetIds,
    });
  cast("Благословение", ["thorgrim", "milo", "roland"]);
  expect(e.units(b).filter((v) => v.monsterCooldowns?.blessed)).toHaveLength(3);
  b.cast = {};
  u.hasUsedAction = false;
  cast("Щит веры", ["milo"]);
  expect(t.monsterCooldowns?.blessed).toBe(false);
  expect(t.ac).toBe(c.s.party[2]!.calculatedAc + 2);
});
test("Боец без магии может применить палочку и не получает бесплатного заклинания", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.roland!,
    h = c.s.party[1]!;
  b.turnIndex = b.turnOrder.indexOf(u.combatantId);
  u.isSurprised = false;
  const it = e.grant(
    h,
    pack.moduleItems.find((t) => t.category === "wand")!,
  );
  e.equip(h, it, "mainHand", e.items(c));
  const spellId = lib.spells.find((t) => t.nameRu === "Волшебная стрела")!.id;
  const use = (slotLevel: number) =>
    e.intent(
      c,
      { type: "cast_spell", slotLevel, spellId, targetIds: ["enemy_4"] },
      it.instanceId,
    );
  expect(() => use(4)).toThrow();
  expect(it.chargesRemaining).toBe(7);
  use(3);
  expect(it.chargesRemaining).toBe(4);
  expect(u.hasUsedAction).toBe(true);
  expect(b.combatants.enemy_4!.currentHp).toBe(0);
});

test.each([false, true])(
  "Возвращение через час зависит от освящения останков %s",
  (purify) => {
    const c = setup("we_12");
    for (const t of e.units(c.s.combat!).filter((t) => t.faction === "enemy"))
      e.hurt(c, t, 1000, "radiant");
    expect(e.resolve(c)).toBe(true);
    if (purify) {
      const h = c.s.party[0]!;
      const water = e.grant(
        h,
        lib.equipment.find((t) => t.nameRu.startsWith("Святая вода"))!,
      );
      e.interact(c, "remains", h);
      expect(h.inventory.includes(water)).toBe(false);
    }
    e.clock(c, 59);
    expect(e.encounter(c)).toBeUndefined();
    e.clock(c, 1);
    if (purify) expect(e.encounter(c)).toBeUndefined();
    else {
      expect(
        e.encounter(c)?.enemySpawns.map((t) => t.monsterTemplateId),
      ).toEqual(["flameskull"]);
      expect(e.encounter(c)?.xpRewardTotal).toBe(0);
    }
  },
);
test("Отражение расходует реакцию и меняет цель атакующего заклинания", () => {
  const c = setup("we_15"),
    b = c.s.combat!,
    t = b.combatants.enemy_4!,
    h = b.combatants.aelarion!;
  b.turnIndex = b.turnOrder.indexOf("aelarion");
  h.isSurprised = false;
  t.ac = 30;
  t.gridX = h.gridX + 1;
  t.gridY = h.gridY;
  const spell = lib.spells.find((s) => s.nameRu === "Огненный снаряд")!;
  expect(c.s.party[3]!.spellcasting.knownCantripIds).toContain(spell.id);
  e.intent(c, {
    type: "cast_spell",
    slotLevel: 0,
    spellId: spell.id,
    targetIds: [t.combatantId],
  });
  expect(t.hasUsedReaction).toBe(true);
  expect(
    c.s.log.some((t) => t.kind === "REACTION" && t.text.includes("отражает")),
  ).toBe(true);
});
test("Кровопийца прекращает пить кровь после действия жертвы", () => {
  const c = setup("we_3"),
    b = c.s.combat!,
    t = b.combatants.enemy_4!,
    h = b.combatants.milo!;
  t.monsterCooldowns!.attached_milo = true;
  expect(e.parasites(b, h)).toHaveLength(1);
  b.turnIndex = b.turnOrder.indexOf("milo");
  h.isSurprised = false;
  e.intent(c, { type: "use_feature", featureId: "detach" });
  expect(h.hasUsedAction).toBe(true);
  expect(e.parasites(b, h)).toHaveLength(0);
});
test("Снижение урона тяжёлым доспехом не защищает от магии", () => {
  const c = setup(),
    b = c.s.combat!,
    t = b.combatants.thorgrim!,
    h = c.s.party[0]!;
  h.featIds.push("feat_24");
  const hp = t.currentHp;
  e.hurt(c, t, 5, "slashing");
  expect(t.currentHp).toBe(hp - 2);
  e.hurt(c, t, 5, "slashing", false, true);
  expect(t.currentHp).toBe(hp - 7);
});
test("Мощный выстрел меняет бросок атаки и урон", () => {
  const c = setup(),
    b = c.s.combat!,
    u = b.combatants.roland!,
    t = b.combatants.enemy_4!,
    h = c.s.party[1]!;
  h.featIds.push("feat_27");
  u.isSurprised = false;
  b.turnIndex = b.turnOrder.indexOf("roland");
  t.ac = 1;
  e.intent(c, {
    type: "attack",
    targetCombatantId: t.combatantId,
    weaponOrActionId: "power",
  });
  expect(
    c.s.log.find((t) => t.kind === "ATTACK")?.roll?.modifiers[0]?.value,
  ).toBe(2);
  expect(
    c.s.log.find((t) => t.text === "Урон оружием")?.roll?.formula,
  ).toContain("+10");
});
