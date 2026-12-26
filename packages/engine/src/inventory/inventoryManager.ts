import {
  mod,
  instance,
  type CharacterSheet as Hero,
  type ItemTemplate,
  type EquipmentSlotMap,
  type InventoryItemInstance,
  type Library,
} from "@chronicle/shared";
import { ensure, SeededRng } from "../rng/seededRng";
import { d } from "../rng/diceParser";
import { heal } from "../rules/rules";
import { add, remove } from "../conditions/conditionEngine";
export const money = (h: Hero) =>
  h.currency.pp * 1000 +
  h.currency.gp * 100 +
  h.currency.ep * 50 +
  h.currency.sp * 10 +
  h.currency.cp;
export function pay(h: Hero, gp: number) {
  const n = money(h) - Math.round(gp * 100);
  ensure(n >= 0, "Недостаточно монет");
  h.currency = {
    pp: 0,
    gp: Math.floor(n / 100),
    ep: 0,
    sp: Math.floor((n % 100) / 10),
    cp: n % 10,
  };
}
export function grant(h: Hero, t: ItemTemplate) {
  let i = h.inventory.length;
  while (h.inventory.some((v) => v.instanceId === h.id + "_" + i)) i++;
  const it = instance(t, h.id + "_" + i);
  it.isIdentified = !t.requiresAttunement;
  h.inventory.push(it);
  return it;
}
export function recalculate(h: Hero, items: ItemTemplate[]) {
  const worn = Object.values(h.equipped)
    .map((id) => h.inventory.find((i) => i.instanceId === id))
    .map((i) =>
      items.find(
        (t) =>
          t.id === i?.templateId && (!t.requiresAttunement || i?.isAttuned),
      ),
    )
    .filter((t) => t !== undefined);
  const previous = h.moduleExtensions;
  const naturalStr = Number(previous?.naturalStr ?? h.abilities.STR),
    naturalSpeed = Number(previous?.naturalSpeed ?? h.speed.walk);
  h.abilities.STR = Math.max(
    naturalStr,
    ...worn.map((t) => t.passiveBonuses?.setAbilityScore?.STR ?? 0),
  );
  h.speed.walk = Math.max(
    naturalSpeed,
    ...worn.map((t) => t.passiveBonuses?.minWalkSpeed ?? 0),
  );
  h.moduleExtensions = {
    ...previous,
    naturalStr: h.abilities.STR !== naturalStr ? naturalStr : undefined,
    naturalSpeed: h.speed.walk !== naturalSpeed ? naturalSpeed : undefined,
    jumpMultiplier: Math.max(
      1,
      ...worn.map((t) => t.passiveBonuses?.jumpMultiplier ?? 1),
    ),
  };
  const a = worn.find((t) => t.category === "armor")?.armorData,
    dex = mod(h.abilities.DEX);
  h.calculatedAc =
    (a
      ? a.baseAc +
        (a.magicAcBonus ?? 0) +
        (a.dexCap === 0
          ? 0
          : Math.min(
              dex,
              a.dexCap === 2 && h.featIds.includes("feat_23")
                ? 3
                : (a.dexCap ?? 10),
            ))
      : 10 +
        dex +
        (h.classes.some((c) => c.classId === "monk")
          ? mod(h.abilities.WIS)
          : h.classes.some((c) => c.classId === "barbarian")
            ? mod(h.abilities.CON)
            : 0)) +
    Number(
      h.featIds.includes("feat_16") &&
        !!h.equipped.offHand &&
        !!h.equipped.mainHand &&
        worn.filter((t) => t.weaponData?.proficiencyGroup.endsWith("_melee"))
          .length === 2,
    ) +
    Number(!!a && h.featureIds.includes("defense")) +
    worn.reduce(
      (n, t) =>
        n +
        (t.passiveBonuses?.acBonus ?? 0) +
        (t.category === "shield" ? 2 : 0),
      0,
    );
  h.moduleExtensions = {
    ...h.moduleExtensions,
    saveBonus: worn.reduce((n, t) => n + (t.passiveBonuses?.saveBonus ?? 0), 0),
  };
}
export function equip(
  h: Hero,
  it: InventoryItemInstance,
  slot: keyof EquipmentSlotMap,
  items: ItemTemplate[],
) {
  const t = items.find((t) => t.id === it.templateId);
  ensure(t && h.inventory.includes(it));
  ensure(
    slot === "armor"
      ? t.category === "armor"
      : slot === "shield"
        ? t.category === "shield"
        : slot === "mainHand" || slot === "offHand"
          ? !!t.weaponData || ["staff", "wand"].includes(t.category)
          : slot.startsWith("ring")
            ? t.category === "ring"
            : t.category === "wondrous",
  );
  for (const k of Object.keys(h.equipped) as (keyof EquipmentSlotMap)[])
    if (h.equipped[k] === it.instanceId) delete h.equipped[k];
  h.equipped[slot] = it.instanceId;
  recalculate(h, items);
}
export function charge(
  r: SeededRng,
  it: InventoryItemInstance,
  t: ItemTemplate,
  n: number,
) {
  ensure(
    t.charges &&
      it.templateId === t.id &&
      (!t.requiresAttunement || it.isAttuned) &&
      it.chargesRemaining !== undefined &&
      n > 0 &&
      n <= it.chargesRemaining,
  );
  it.chargesRemaining -= n;
  if (
    !it.chargesRemaining &&
    t.charges.destroyOnLastChargeRoll1 &&
    d(r, "d20") === 1
  )
    it.quantity = 0;
}
export function consume(h: Hero, it: InventoryItemInstance) {
  ensure(it.quantity > 0);
  if (!--it.quantity) h.inventory = h.inventory.filter((i) => i !== it);
}
export function potion(
  r: SeededRng,
  h: Hero,
  target: Hero,
  it: InventoryItemInstance,
  t: ItemTemplate,
) {
  const e = t.consumableEffect;
  ensure(e && t.id === it.templateId);
  consume(h, it);
  if (e.healingDice) heal(target, d(r, e.healingDice));
  if (e.grantCondition)
    add(target, e.grantCondition, (e.durationMinutes ?? 1) * 10);
  if (e.removeExhaustionAndDiseases) {
    target.exhaustionLevel = 0;
    remove(target, "poisoned");
    target.moduleExtensions = { ...target.moduleExtensions, vitality: 1440 };
  }
  if (e.grantFlySpeedEqualWalk) {
    target.speed.fly = target.speed.walk;
    target.moduleExtensions = { ...target.moduleExtensions, flight: 60 };
  }
}
export function rest(
  r: SeededRng,
  h: Hero,
  long: boolean,
  dice = 0,
  identify?: string,
  attune?: string,
  fed = true,
) {
  ensure(!(identify && attune), "Выберите опознание или настройку");
  if (h.deathSaves.failures === 3) return;
  if (identify || attune) {
    const it = h.inventory.find((i) => i.instanceId === (identify ?? attune));
    ensure(it);
    if (identify) it.isIdentified = true;
    else {
      ensure(
        it.isIdentified && !it.isAttuned && h.attunedItemInstanceIds.length < 3,
        "Нельзя настроиться",
      );
      it.isAttuned = true;
      h.attunedItemInstanceIds.push(it.instanceId);
    }
  }
  if (long) {
    if (typeof h.moduleExtensions?.undrainedMaxHp === "number") {
      h.maxHp = h.moduleExtensions.undrainedMaxHp;
      delete h.moduleExtensions.undrainedMaxHp;
    }
    if (fed && h.exhaustionLevel > 0) h.exhaustionLevel--;
    heal(h, h.maxHp);
    let n = Math.max(1, Math.floor(h.totalLevel / 2));
    for (const pool of h.hitDice) {
      const recovered = Math.min(n, pool.total - pool.remaining);
      pool.remaining += recovered;
      n -= recovered;
    }
    for (const slot of h.spellcasting.slots) slot.current = slot.max;
  } else
    for (let i = 0; i < dice; i++) {
      const pool = h.hitDice.find((p) => p.remaining > 0);
      ensure(pool, "Нет Костей Хитов");
      pool.remaining--;
      heal(
        h,
        Math.max(
          h.featIds.includes("feat_37")
            ? Math.max(2, mod(h.abilities.CON) * 2)
            : 1,
          (Number(h.moduleExtensions?.vitality) > 0
            ? pool.dieSize
            : r.nextInt(1, pool.dieSize)) + mod(h.abilities.CON),
        ),
      );
    }
  const pact = h.spellcasting.pactMagic;
  if (pact) pact.current = pact.max;
  for (const res of h.resources)
    if (
      res.rechargeOn === "short_rest" ||
      (long && res.rechargeOn === "long_rest")
    )
      res.current = res.max;
  h.conditions = h.conditions.filter((c) => c.durationType !== "until_rest");
}
export function burden(str: number, weight: number) {
  return {
    penalty: weight > 10 * str ? 20 : weight > 5 * str ? 10 : 0,
    over: weight > 15 * str,
    disadvantage: weight > 10 * str,
  };
}
export const recoverArrows = (used: number) => Math.floor(used / 2);
export const torchTime = (minutes: number) => Math.max(0, 60 - minutes);
export function madness(
  r: SeededRng,
  h: Hero,
  t: Library["madness_tables"][number],
) {
  const n = d(r, "d100"),
    row = t.rows.find((x) => n >= x.from && n <= x.to)!;
  h.madness.push({
    tier: t.tier,
    descriptionRu: row.descriptionRu,
    remainingMinutes:
      t.tier === "short"
        ? d(r, "d10")
        : t.tier === "long"
          ? d(r, "d10") * 600
          : undefined,
  });
}
