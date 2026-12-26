import {
  mod,
  type CombatActionIntent as Intent,
  type CombatantState as Unit,
  type DamageType,
  type EncounterDefinition,
  type CharacterSheet as Hero,
  type SpellTemplate,
  type DamageTypeSchema,
} from "@chronicle/shared";
import {
  type Context,
  type Battle,
  room,
  log,
  items,
  invoke,
} from "../campaign/state";
import { light, lightRadius } from "../campaign/supplies";
import { ensure } from "../rng/seededRng";
import { roll, d, criticalDice } from "../rng/diceParser";
import {
  attack,
  adjusted,
  damageHero,
  heal,
  deathSave,
  check,
  mode,
} from "../rules/rules";
import { has, status, add, remove } from "../conditions/conditionEngine";
import { itemSpells, useSource } from "../spells/itemCasting";
import { potion, recoverArrows } from "../inventory/inventoryManager";
import {
  cast,
  combatSpell,
  spellBonus,
  targetLimit,
  missiles,
  sleep,
  spellRoll,
} from "../spells/spellExecutor";
import {
  arena,
  withZones,
  cubeOrigin,
  distance,
  gap,
  cover,
  at,
  inside,
  sight,
  step,
  within,
  key,
  directions,
  type Point,
} from "../spatial/gridGeometry";
import { choose, approach, adjacent } from "./tacticalAi";
export const units = (b: Battle) => Object.values(b.combatants);
export const current = (b: Battle) => b.combatants[b.turnOrder[b.turnIndex]!]!;
export const grid = (c: Context) =>
  withZones(
    c.m.battlemaps.find((g) => g.id === c.s.combat?.battlemapId) ??
      arena(c.m.arenas[c.s.combat!.battlemapId]),
    c.s.combat?.activeZones ?? [],
  );
const hero = (c: Context, u: Unit) =>
  c.s.party.find((h) => h.id === u.sourceId);
const monster = (c: Context, u: Unit) =>
  c.m.moduleMonsters.find((m) => m.id === u.sourceId);
const special = (c: Context, u: Unit, k: string) =>
  c.m.enemyFeatures[u.sourceId]?.includes(k);
function sync(u: Unit, h: Hero) {
  u.currentHp = h.currentHp;
  u.tempHp = h.tempHp;
  u.conditions = h.conditions;
}
const sightCache = new WeakMap<
  ReturnType<typeof grid>,
  Map<string, string[]>
>();
function observe(...args: Parameters<typeof sight>) {
  const [p, g, light, darkvision] = args;
  let memo = sightCache.get(g);
  if (!memo) {
    memo = new Map();
    sightCache.set(g, memo);
  }
  const id = [key(p), light, darkvision].join("/");
  let seen = memo.get(id);
  if (!seen) {
    seen = sight(...args);
    if (memo.size >= 256) memo.clear();
    memo.set(id, seen);
  }
  return seen;
}
export function reveal(c: Context) {
  const b = c.s.combat!,
    g = grid(c);
  b.visibleCells = [
    ...new Set(
      units(b)
        .filter((u) => u.faction === "party" && u.currentHp > 0)
        .flatMap((u) =>
          observe(
            at(u),
            g,
            room(c).lighting === "darkness"
              ? (u.lightRadiusDimFt ?? lightRadius(c))
              : 60,
            hero(c, u)?.senses.darkvision,
          ),
        ),
    ),
  ];
  b.exploredCells = [...new Set(b.exploredCells.concat(b.visibleCells))];
}
export function start(c: Context, e: EncounterDefinition) {
  const { s, m, r } = c;
  ensure(!s.combat && s.party.some((h) => h.currentHp > 0));
  light(c);
  const ambush = e.defeatFallbackHook === "robbed" ? d(r, "1d20") + 6 : 0;
  const b: Battle = {
    combatId: "fight_" + s.turn,
    battlemapId: e.battlemapId,
    encounterId: e.id,
    status: "active",
    round: 1,
    turnIndex: 0,
    turnOrder: [],
    combatants: {},
    activeZones: [],
    visibleCells: [],
    exploredCells: [],
    cast: {},
    extra: 0,
    shots: {},
  };
  for (let i = 0; i < s.party.length + e.enemySpawns.length; i++) {
    const h = s.party[i],
      spawn = e.enemySpawns[i - s.party.length],
      t = m.moduleMonsters.find((t) => t.id === spawn?.monsterTemplateId);
    const combatantId = h?.id ?? "enemy_" + i,
      point = e.partyEntryCells[i],
      dex = h?.abilities.DEX ?? t!.abilities.DEX,
      size = h?.size ?? t!.size,
      maxHp = h?.maxHp ?? spawn?.hpOverride ?? t!.maxHp,
      speedFt = h
        ? Math.max(
            0,
            h.speed.walk - Number(h.moduleExtensions?.weightPenalty ?? 0),
          ) * status(h, h.exhaustionLevel).speed
        : (t!.speed.fly ?? t!.speed.walk);
    const u: Unit = {
      combatantId,
      sourceId: h?.id ?? t!.id,
      nameRu: h?.name ?? spawn?.customNameRu ?? t!.nameRu,
      kind: h ? "pc" : "monster",
      faction: h ? "party" : "enemy",
      size,
      gridX: h ? point!.x : spawn!.gridX,
      gridY: h ? point!.y : spawn!.gridY,
      footprintCells: size === "large" ? 2 : size === "huge" ? 3 : 1,
      elevationFt: 0,
      initiative: d(r, "1d20") + (h?.initiativeBonus ?? mod(dex)),
      initiativeTieBreakerDex: dex,
      isSurprised:
        !!h &&
        h.senses.passivePerception < ambush &&
        !h.featIds.includes("feat_3"),
      maxHp,
      currentHp: h?.currentHp ?? maxHp,
      tempHp: h?.tempHp ?? 0,
      ac:
        h &&
        Number(h.moduleExtensions?.mageArmorUntil) > s.time &&
        !h.equipped.armor
          ? Math.max(h.calculatedAc, 13 + mod(h.abilities.DEX))
          : (h?.calculatedAc ?? t!.ac),
      speedFt,
      remainingMovementFt: speedFt,
      hasUsedAction: false,
      hasUsedBonusAction: false,
      hasUsedReaction: false,
      hasUsedFreeObjectInteraction: false,
      isDodging: false,
      isDisengaging: false,
      isHidden: false,
      conditions: h?.conditions ?? [],
      monsterCooldowns: {},
      monsterUsesLeft: {},
    };
    if (
      h &&
      room(c).lighting === "darkness" &&
      !lightRadius(c) &&
      !h.senses.darkvision
    )
      u.monsterCooldowns!.unlit = true;
    if (h && Number(h.moduleExtensions?.lightUntil) > s.time) {
      u.lightRadiusBrightFt = 20;
      u.lightRadiusDimFt = 40;
    }
    if (
      h &&
      Number(h.moduleExtensions?.invisibleUntil) > s.time &&
      s.party.some(
        (owner) =>
          owner.id === h.moduleExtensions?.invisibleBy &&
          owner.spellcasting.concentration?.spellNameRu === "Невидимость",
      )
    )
      add(
        u,
        "invisible",
        Math.floor((Number(h.moduleExtensions?.invisibleUntil) - s.time) * 10),
        String(h.moduleExtensions?.invisibleBy),
      );
    b.combatants[combatantId] = u;
  }
  b.turnOrder = units(b)
    .sort(
      (a, b) =>
        b.initiative - a.initiative ||
        b.initiativeTieBreakerDex - a.initiativeTieBreakerDex,
    )
    .map((u) => u.combatantId);
  s.combat = b;
  log(c, "COMBAT_STARTED", "Начинается бой. " + e.nameRu);
  reveal(c);
  begin(c);
}
export function parasites(b: Battle, u: Unit) {
  return units(b).filter(
    (t) => t.currentHp > 0 && t.monsterCooldowns?.["attached_" + u.combatantId],
  );
}
function begin(c: Context) {
  const b = c.s.combat!,
    u = current(b),
    h = hero(c, u);
  if (h) {
    sync(u, h);
    if (!u.currentHp && !h.deathSaves.stabilized && h.deathSaves.failures < 3) {
      const result = roll(c.r, "d20", "normal", h, "Спасбросок от смерти");
      deathSave(h, result.total);
      sync(u, h);
      log(c, "DICE_ROLLED", u.nameRu + " бросает спасбросок от смерти", result);
    }
  }
  if (u.monsterCooldowns?.shield) {
    u.ac -= 5;
    u.monsterCooldowns.shield = false;
  }
  if (u.monsterCooldowns?.breath && d(c.r, "d6") >= 5)
    u.monsterCooldowns.breath = false;
  if (special(c, u, "attach")) {
    u.monsterCooldowns!.feeding = false;
    const host = units(b).find(
      (t) => u.monsterCooldowns?.["attached_" + t.combatantId],
    );
    if (host) {
      const key = "attached_" + host.combatantId;
      if (!host.currentHp) delete u.monsterCooldowns![key];
      else {
        const n = d(c.r, "d4+3");
        hurt(c, host, n, "necrotic");
        const drained = (u.monsterUsesLeft?.blood ?? 0) + n;
        u.monsterUsesLeft!.blood = drained;
        if (drained >= 10 || !host.currentHp) delete u.monsterCooldowns![key];
        u.monsterCooldowns!.feeding = true;
      }
    }
  }
  u.isDodging =
    u.isDisengaging =
    u.hasUsedAction =
    u.hasUsedBonusAction =
    u.hasUsedReaction =
    u.hasUsedFreeObjectInteraction =
      false;
  u.remainingMovementFt = Math.floor(u.speedFt * status(u).speed);
  if (u.monsterCooldowns?.chilled) {
    u.remainingMovementFt = Math.max(0, u.remainingMovementFt - 10);
    u.monsterCooldowns.chilled = false;
  }
  if (u.monsterCooldowns) {
    for (const k of Object.keys(u.monsterCooldowns))
      if (k.startsWith("turn_") || k === "ward") delete u.monsterCooldowns[k];
  }
  if (u.monsterUsesLeft) u.monsterUsesLeft.run = 0;
  if (Number(u.monsterUsesLeft?.calm) <= b.round)
    u.monsterCooldowns!.rage = false;
  b.cast = {};
  b.extra = 0;
  if (u.monsterCooldowns) u.monsterCooldowns.sneak = false;
}
function end(c: Context) {
  const b = c.s.combat!,
    u = current(b);
  u.isSurprised = false;
  u.conditions = u.conditions.filter(
    (t) => t.remainingRounds === undefined || --t.remainingRounds > 0,
  );
  const h = hero(c, u);
  if (h) {
    for (const effect of u.conditions) {
      const source = b.combatants[effect.sourceEntityId ?? ""];
      if (
        source &&
        effect.id === "paralyzed" &&
        special(c, source, "paralysis")
      ) {
        const v = check(c.r, h, "CON", 10, true);
        log(c, "DICE_ROLLED", "Спасбросок от паралича", v);
        if (v.outcome === "success") remove(u, "paralyzed");
      }
    }
    h.conditions = u.conditions;
  }
  if (++b.turnIndex >= b.turnOrder.length) {
    b.turnIndex = 0;
    b.round++;
    b.activeZones = b.activeZones.filter((z) => --z.remainingRounds > 0);
  }
  begin(c);
}
export function split(c: Context, u: Unit) {
  const b = c.s.combat!,
    id = u.combatantId + "_split";
  if (u.currentHp < 10 || u.size === "small") return;
  const n = directions
    .map((p) => ({ x: p.x + u.gridX, y: p.y + u.gridY }))
    .find(
      (p) =>
        within(p, grid(c)) &&
        !units(b).some(
          (v) =>
            v !== u &&
            gap(v, { ...u, footprintCells: 1, gridX: p.x, gridY: p.y }) === 0,
        ),
    );
  if (!n) return;
  u.size = u.size === "large" ? "medium" : "small";
  u.footprintCells = 1;
  u.maxHp = u.currentHp = Math.floor(u.currentHp / 2);
  b.combatants[id] = {
    ...structuredClone(u),
    combatantId: id,
    gridX: n.x,
    gridY: n.y,
  };
  b.turnOrder.push(id);
  log(c, "SPLIT", u.nameRu + " делится надвое.");
}
export function hurt(
  c: Context,
  u: Unit,
  amount: number,
  type: DamageType,
  crit = false,
  magic = false,
  capture = false,
) {
  const h = hero(c, u),
    t = monster(c, u),
    b = c.s.combat!;
  if (special(c, u, "split") && ["slashing", "lightning"].includes(type)) {
    split(c, u);
    return;
  }
  if (
    amount > 0 &&
    u.currentHp > 0 &&
    u.conditions.some((t) => t.sourceEffectName === "Усыпление")
  )
    remove(u, "unconscious");
  if (
    (u.monsterCooldowns?.ward || u.monsterCooldowns?.rage) &&
    ["piercing", "bludgeoning", "slashing"].includes(type)
  )
    amount = Math.floor(amount / 2);
  if (h) {
    h.conditions = u.conditions;
    if (
      !magic &&
      h.featIds.includes("feat_24") &&
      ["slashing", "bludgeoning", "piercing"].includes(type)
    ) {
      const armor = h.inventory.find((t) => t.instanceId === h.equipped.armor);
      if (
        items(c).some(
          (t) =>
            t.id === armor?.templateId &&
            t.armorData?.armorClassCategory === "heavy",
        )
      )
        amount = Math.max(0, amount - 3);
    }
    const concentration = h.spellcasting.concentration;
    const outcome = damageHero(c.r, h, amount, type, crit, magic);
    if (concentration && !h.spellcasting.concentration)
      endEffect(b, h, concentration);
    amount = outcome.damage;
    sync(u, h);
    if (outcome.save)
      log(c, "DICE_ROLLED", "Проверка концентрации", outcome.save);
  } else {
    amount = adjusted(t!, amount, type, magic);
    u.currentHp = Math.max(0, u.currentHp - amount);
    if (
      !u.currentHp &&
      special(c, u, "fortitude") &&
      !crit &&
      type !== "radiant" &&
      d(c.r, "d20") + mod(t!.abilities.CON) >= 5 + amount
    )
      u.currentHp = 1;
    if (!u.currentHp && capture) {
      add(u, "unconscious");
      u.monsterCooldowns!.stabilized = true;
      c.s.flags["captured_" + c.s.room] = true;
      log(c, "CAPTURE", u.nameRu + " в плену.", undefined, u.combatantId);
    }
    if (
      t?.moraleThresholdHpRatio &&
      u.currentHp <= Math.floor(u.maxHp * t.moraleThresholdHpRatio)
    ) {
      const rule = c.m.encounters.find((e) => e.id === b.encounterId)
        ?.environmentalRules?.[0]?.scriptedTriggerKey;
      if (rule) invoke(c, rule, u.combatantId);
    }
  }
  log(
    c,
    "DAMAGE_APPLIED",
    u.nameRu + " теряет " + amount + " хитов.",
    undefined,
    u.combatantId,
  );
}
function equipped(c: Context, u: Unit) {
  const h = hero(c, u);
  const it = h?.inventory.find((i) => i.instanceId === h.equipped.mainHand);
  return it ? items(c).find((v) => v.id === it.templateId) : undefined;
}
function profile(c: Context, u: Unit, ranged: boolean) {
  const h = hero(c, u),
    monsterData = monster(c, u),
    t = equipped(c, u),
    w = t?.weaponData;
  if (h) {
    const rangedWeapon = !!w?.proficiencyGroup.endsWith("_ranged");
    const dex =
      rangedWeapon ||
      (w?.properties.includes("finesse") && h.abilities.DEX >= h.abilities.STR);
    const ability = mod(dex ? h.abilities.DEX : h.abilities.STR),
      buff = Number(Number(h.moduleExtensions?.empoweredUntil ?? 0) > c.s.time);
    const bonus =
      h.proficiencyBonus +
      ability +
      (w?.magicAttackBonus ?? 0) +
      buff +
      (rangedWeapon && h.featureIds.includes("archery") ? 2 : 0);
    const damage =
      ability +
      (w?.magicDamageBonus ?? 0) +
      buff +
      (!dex && !rangedWeapon && u.monsterCooldowns?.rage ? 2 : 0);
    return {
      bonus,
      formula:
        (w?.damageDice ?? (h.featIds.includes("feat_12") ? "1d4" : "1")) +
        (damage >= 0 ? "+" : "") +
        damage,
      range: w?.maxRangeFt ?? (w?.properties.includes("reach") ? 10 : 5),
      ranged: rangedWeapon,
      type: w?.damageType ?? ("bludgeoning" as const),
      magic: !!t?.isMagical || !!buff,
    };
  }
  const attacks = monsterData!.actions.flatMap((t) =>
    t.attack ? [t.attack] : [],
  );
  const a =
    attacks.find((t) =>
      ranged
        ? t.maxRangeFt || t.kind.startsWith("ranged")
        : t.kind.startsWith("melee"),
    ) ?? attacks[0];
  ensure(a, "Нет доступной атаки");
  return {
    bonus: a.toHit,
    formula: a.damageDice,
    range: a.maxRangeFt ?? a.reachFt ?? (a.kind.startsWith("ranged") ? 60 : 5),
    ranged: a.kind.startsWith("ranged"),
    type: a.damageType,
    magic: a.kind.endsWith("spell"),
  };
}
export function canHit(c: Context, u: Unit, t: Unit) {
  return (
    gap(u, t) <= profile(c, u, gap(u, t) > 5).range &&
    cover(at(u), at(t), grid(c)) !== Infinity
  );
}
function shieldItem(c: Context, h: Hero) {
  return itemSpells(h, items(c), c.l.spells).find(
    (t) => t.spell.nameRu === "Щит",
  );
}
function shieldAvailable(c: Context, u: Unit) {
  const h = hero(c, u);
  return (
    h &&
    !u.hasUsedReaction &&
    !u.isSurprised &&
    (shieldItem(c, h) ||
      (h.spellcasting.slots.some((t) => t.level === 1 && t.current > 0) &&
        h.spellcasting.preparedSpellIds.some(
          (id) => c.l.spells.find((s) => s.id === id)?.nameRu === "Щит",
        )))
  );
}
function polearm(c: Context, u: Unit) {
  return (
    hero(c, u)?.featIds.includes("feat_21") &&
    ["Боевой посох", "Глефа", "Алебарда", "Пика"].includes(
      equipped(c, u)?.nameRu ?? "",
    )
  );
}
function strike(
  c: Context,
  u: Unit,
  t: Unit,
  nonlethal = false,
  reaction = false,
  power = false,
  butt = false,
  charging = false,
) {
  const b = c.s.combat!,
    h = hero(c, u),
    dist = gap(u, t),
    p = profile(c, u, dist > 5),
    a = status(u, h?.exhaustionLevel),
    v = status(t),
    near = dist <= 5;
  ensure(
    t.currentHp > 0 &&
      t.faction !== u.faction &&
      a.charmedBy !== t.combatantId &&
      canHit(c, u, t),
    "Цель недоступна",
  );
  const weapon = equipped(c, u)?.weaponData;
  const melee =
    !p.ranged && dist <= (weapon?.properties.includes("reach") ? 10 : 5);
  const attacker = h?.featIds ?? [],
    defender = hero(c, t);
  if (melee && attacker.includes("feat_32"))
    u.monsterCooldowns!["turn_evade_" + t.combatantId] = true;
  if (power) {
    ensure(
      p.ranged
        ? attacker.includes("feat_27")
        : melee &&
            attacker.includes("feat_20") &&
            weapon?.properties.includes("heavy") &&
            !butt,
      "Подберите подходящее оружие для мощной атаки",
    );
    p.bonus -= 5;
  }
  if (butt) {
    ensure(
      melee && weapon && polearm(c, u) && equipped(c, u)?.nameRu !== "Пика",
    );
    p.formula = p.formula.replace(/^\d+d\d+/, "1d4");
    p.type = "bludgeoning";
  }
  if (p.ranged && h && c.s.settings.trackAmmunition) {
    const ammo = h.inventory.find(
      (i) =>
        c.l.equipment.find((t) => t.id === i.templateId)?.category ===
        "ammunition",
    );
    ensure(ammo && ammo.quantity > 0, "Боеприпасы закончились");
    ammo.quantity--;
    b.shots[h.id] = (b.shots[h.id] ?? 0) + 1;
  }
  const ally = adjacent(u, t, units(b)),
    adv = !!(
      ((a.invisible || u.isHidden) && !defender?.featIds.includes("feat_3")) ||
      (attacker.includes("feat_5") &&
        t.conditions.some(
          (cond) => cond.id === "grappled" && cond.sourceEntityId === h?.id,
        )) ||
      v.exposed ||
      t.monsterCooldowns?.lit ||
      t.monsterCooldowns?.unlit ||
      (has(t, "prone") && near) ||
      (ally &&
        (special(c, u, "pack") || c.s.settings.enableFlankingAdvantage)) ||
      t.monsterCooldowns?.help
    );
  const dis =
    a.attackPenalty ||
    !!h?.moduleExtensions?.heavyLoad ||
    u.monsterCooldowns?.unlit ||
    t.isDodging ||
    (v.invisible && !t.monsterCooldowns?.lit) ||
    (has(t, "prone") && !near) ||
    (p.ranged && near && !attacker.includes("feat_41")) ||
    (!!weapon?.normalRangeFt &&
      dist > weapon.normalRangeFt &&
      !attacker.includes("feat_27"));
  const m = mode(+adv, +dis);
  const result = roll(
    c.r,
    "1d20" + (p.bonus >= 0 ? "+" : "") + p.bonus,
    m,
    { id: u.combatantId, name: u.nameRu },
    "Атака",
    h?.raceId === "halfling",
  );
  if (u.monsterCooldowns?.turn_luck) {
    const alternative = d(c.r, "d20");
    result.rawRolls.push(alternative);
    const initial = result.keptRolls[0]!;
    result.total += Math.max(0, alternative - initial);
    result.keptRolls[0] = Math.max(initial, alternative);
    u.monsterCooldowns.turn_luck = false;
  }
  if (u.monsterCooldowns?.blessed) result.total += d(c.r, "d4");
  if (u.monsterCooldowns?.bane) result.total -= d(c.r, "d4");
  if (t.monsterCooldowns) t.monsterCooldowns.help = false;
  const ac =
      t.ac +
      (near || (p.ranged && attacker.includes("feat_27"))
        ? 0
        : cover(at(u), at(t), grid(c), units(b))),
    natural = result.keptRolls[0]!;
  const hit = attack(
    natural,
    result.total - natural,
    ac,
    h?.classes.some((c) => c.subclassId === "fighter_path_3") ? 19 : 20,
  );
  const crit = hit.critical || (v.autoCrit && near);
  result.targetDcOrAc = ac;
  result.outcome = !hit.hit ? "failure" : crit ? "critical_success" : "success";
  log(
    c,
    "ATTACK",
    u.nameRu +
      " → " +
      t.nameRu +
      " · " +
      (!hit.hit ? "промах" : crit ? "критическое попадание" : "попадание"),
    result,
  );
  if (hit.hit || !p.ranged || !attacker.includes("feat_34")) u.isHidden = false;
  if (
    !u.conditions.some(
      (t) =>
        t.id === "invisible" && t.sourceEffectName === "Высшая невидимость",
    )
  )
    remove(u, "invisible");
  if (!hit.hit) return;
  if (
    melee &&
    defender?.featIds.includes("feat_29") &&
    !t.hasUsedReaction &&
    !crit &&
    !t.isSurprised &&
    !v.disabled &&
    result.total < ac + defender.proficiencyBonus &&
    equipped(c, t)?.weaponData?.properties.includes("finesse")
  ) {
    t.hasUsedReaction = true;
    log(c, "REACTION", "Оборонительный дуэлянт парирует атаку.");
    return;
  }
  if (reaction && attacker.includes("feat_38")) t.remainingMovementFt = 0;
  let formula = p.formula + (power ? "+10" : "") + (charging ? "+5" : "");
  const rogue = h?.classes.find((t) => t.classId === "rogue");
  if (
    rogue &&
    !u.monsterCooldowns?.sneak &&
    (m === "advantage" || (ally && m !== "disadvantage")) &&
    (p.ranged || equipped(c, u)?.weaponData?.properties.includes("finesse"))
  ) {
    formula += "+" + Math.ceil(rogue.level / 2) + "d6";
    u.monsterCooldowns!.sneak = true;
    log(c, "SNEAK_ATTACK", "Скрытая атака");
  }
  if (
    (special(c, u, "martial") && ally) ||
    (special(c, u, "surprise") && t.isSurprised)
  )
    formula += "+2d6";
  const kind = monster(c, t)?.creatureType;
  const damage = roll(
    c.r,
    crit ? criticalDice(formula) : formula,
    "normal",
    { id: u.combatantId, name: u.nameRu },
    "Урон",
  );
  if (
    melee &&
    weapon &&
    attacker.includes("feat_11") &&
    !u.monsterCooldowns?.turn_savage
  ) {
    u.monsterCooldowns!.turn_savage = true;
    const rerolled = roll(
      c.r,
      crit
        ? criticalDice(butt ? "1d4" : weapon.damageDice)
        : butt
          ? "1d4"
          : weapon.damageDice,
      "normal",
      h,
      "Дикий атакующий",
    );
    const n = rerolled.keptRolls.length;
    const original = damage.keptRolls.slice(0, n).reduce((a, b) => a + b, 0);
    damage.rawRolls.push(...rerolled.rawRolls);
    if (rerolled.total > original) {
      damage.total += rerolled.total - original;
      damage.keptRolls.splice(0, n, ...rerolled.keptRolls);
    }
  }
  if (
    weapon &&
    weapon.extraDamageCondition === kind &&
    kind === "plant" &&
    !weapon.extraDamageDice
  ) {
    const size = Number(weapon.damageDice.split("d")[1]);
    if (size)
      damage.total += damage.keptRolls
        .slice(0, crit ? 2 : 1)
        .reduce((sum, n) => sum + size - n, 0);
  }
  log(c, "DICE_ROLLED", "Урон оружием", damage);
  if (!reaction && shieldAvailable(c, t) && !crit && result.total < ac + 5) {
    b.pendingReaction = {
      reactorId: t.combatantId,
      triggerType: "spell_shield",
      triggerCombatantId: u.combatantId,
      incomingAttackRoll: result.total,
      incomingDamage: damage.total,
    };
    b.pendingType = p.type;
    return;
  }
  hurt(c, t, damage.total, p.type, crit, p.magic, nonlethal && melee);
  if (melee && attacker.includes("feat_20") && (crit || !t.currentHp))
    u.monsterCooldowns!.turn_cleave = true;
  if (
    t.currentHp &&
    weapon?.extraDamageDice &&
    weapon.extraDamageType &&
    (!weapon.extraDamageCondition || weapon.extraDamageCondition === kind)
  )
    hurt(
      c,
      t,
      d(
        c.r,
        crit ? criticalDice(weapon.extraDamageDice) : weapon.extraDamageDice,
      ),
      weapon.extraDamageType,
      false,
      true,
      nonlethal && melee,
    );
  const target = hero(c, t);
  if (target && t.currentHp > 0) {
    if (
      special(c, u, "trip") &&
      check(c.r, target, "STR", 11, true).outcome === "failure"
    )
      add(t, "prone");
    if (
      special(c, u, "paralysis") &&
      target.raceId !== "elf" &&
      check(c.r, target, "CON", 10, true).outcome === "failure"
    ) {
      add(t, "paralyzed", 10, u.combatantId);
      target.conditions = t.conditions;
    }
    if (
      special(c, u, "drain") &&
      check(c.r, target, "CON", 13, true).outcome === "failure"
    ) {
      target.moduleExtensions = {
        ...target.moduleExtensions,
        undrainedMaxHp: target.moduleExtensions?.undrainedMaxHp ?? target.maxHp,
      };
      target.maxHp = t.maxHp = Math.max(0, target.maxHp - damage.total);
      target.currentHp = t.currentHp = Math.min(target.maxHp, t.currentHp);
      if (!t.maxHp) target.deathSaves.failures = 3;
    }
    if (special(c, u, "attach")) {
      u.monsterCooldowns!["attached_" + t.combatantId] = true;
      u.monsterUsesLeft!.blood = 0;
      log(c, "ATTACH", u.nameRu + " цепляется за " + t.nameRu + ".");
    }
    if (
      !reaction &&
      !t.hasUsedReaction &&
      target.spellcasting.knownSpellIds.some(
        (id) =>
          c.l.spells.find((s) => s.id === id)?.nameRu === "Адское возмездие",
      ) &&
      target.spellcasting.pactMagic?.current
    )
      b.pendingReaction = {
        reactorId: t.combatantId,
        triggerType: "hellish_rebuke",
        triggerCombatantId: u.combatantId,
      };
  }
}
export function move(c: Context, u: Unit, route: Point[], auto = false) {
  const b = c.s.combat!,
    phase = special(c, u, "phase"),
    g = phase ? { ...grid(c), terrainCells: {}, visionWalls: [] } : grid(c),
    all = units(b);
  ensure(route.length <= 100 && route.length > 0);
  for (const [i, p] of route.entries()) {
    const cost =
      step(
        at(u),
        p,
        g,
        u,
        all,
        i === route.length - 1 || auto,
        hero(c, u)?.raceId === "halfling",
      ) * (has(u, "prone") ? 2 : 1);
    if (auto && cost > u.remainingMovementFt) break;
    ensure(cost <= u.remainingMovementFt, "Нельзя пройти этим путём");
    const threat = all.find(
      (t) =>
        t.currentHp > 0 &&
        !t.isSurprised &&
        !t.hasUsedReaction &&
        !status(t).disabled &&
        t.faction !== u.faction &&
        (!u.isDisengaging || hero(c, t)?.featIds.includes("feat_38")) &&
        !u.monsterCooldowns?.["turn_evade_" + t.combatantId] &&
        gap(t, u) <= (polearm(c, t) ? profile(c, t, false).range : 5) &&
        canHit(c, t, u) &&
        gap(t, { ...u, gridX: p.x, gridY: p.y }) >
          (polearm(c, t) ? profile(c, t, false).range : 5),
    );
    if (threat) {
      if (threat.kind === "pc" && !auto) {
        b.pendingReaction = {
          triggerType: "opportunity_attack",
          reactorId: threat.combatantId,
          triggerCombatantId: u.combatantId,
        };
        return;
      }
      strike(c, threat, u, false, true);
      threat.hasUsedReaction = true;
      if (!u.currentHp || u.remainingMovementFt < cost) break;
    }
    const incoming = all.find(
      (t) =>
        t.currentHp > 0 &&
        t.faction !== u.faction &&
        !t.isSurprised &&
        !t.hasUsedReaction &&
        !status(t).disabled &&
        polearm(c, t) &&
        gap(t, u) > profile(c, t, false).range &&
        gap(t, { ...u, gridX: p.x, gridY: p.y }) <=
          profile(c, t, false).range &&
        (!u.isDisengaging || hero(c, t)?.featIds.includes("feat_38")),
    );
    if (u.monsterCooldowns?.turn_dash) {
      const left = u.monsterUsesLeft!;
      const dir = (p.x - u.gridX) * 3 + p.y - u.gridY;
      left.run = (left.direction === dir ? (left.run ?? 0) : 0) + 5;
      left.direction = dir;
    }
    for (const parasite of parasites(b, u)) {
      parasite.gridX = u.gridX;
      parasite.gridY = u.gridY;
    }
    u.gridX = p.x;
    u.gridY = p.y;
    u.remainingMovementFt -= cost;
    if (incoming && canHit(c, incoming, u)) {
      incoming.hasUsedReaction = true;
      strike(c, incoming, u, false, true);
      if (!u.currentHp || !u.remainingMovementFt) break;
    }
  }
}
export function react(c: Context, accept: boolean) {
  const b = c.s.combat!,
    p = b.pendingReaction;
  ensure(p);
  const u = b.combatants[p.reactorId]!,
    t = b.combatants[p.triggerCombatantId]!,
    h = hero(c, u)!;
  delete b.pendingReaction;
  if (accept) {
    ensure(!u.hasUsedReaction);
    u.hasUsedReaction = true;
    if (p.triggerType === "spell_shield") {
      const focus = shieldItem(c, h);
      if (focus) useSource(c, h, focus.it.instanceId, focus.spell, 1);
      else h.spellcasting.slots[0]!.current--;
      u.ac += 5;
      u.monsterCooldowns!.shield = true;
      log(c, "SPELL_CAST", "Щит отражает удар.");
    }
    if (p.triggerType === "hellish_rebuke") {
      h.spellcasting.pactMagic!.current--;
      hurt(c, t, d(c.r, "2d10"), "fire", false, true);
    }
    if (p.triggerType === "opportunity_attack") strike(c, u, t, false, true);
  } else if (p.triggerType === "spell_shield")
    hurt(c, u, p.incomingDamage!, b.pendingType as DamageType);
}
function endEffect(
  b: Battle,
  h: Hero,
  effect: NonNullable<Hero["spellcasting"]["concentration"]>,
) {
  b.activeZones = b.activeZones.filter(
    (z) => z.sourceCombatantId !== h.id || z.spellId !== effect.spellId,
  );
  for (const id of effect.affectedEntityIds) {
    const t = b.combatants[id];
    if (!t) continue;
    t.conditions = t.conditions.filter(
      (v) =>
        v.sourceEntityId !== h.id || v.sourceEffectName !== effect.spellNameRu,
    );
    const flags = t.monsterCooldowns!;
    switch (effect.spellNameRu) {
      case "Благословение":
        flags.blessed = false;
        break;
      case "Порча":
        flags.bane = false;
        break;
      case "Огонь фей":
        flags.lit = false;
        break;
      case "Щит веры":
        if (flags.faith) t.ac -= 2;
        flags.faith = false;
        break;
      case "Ускорение":
        if (flags.haste) {
          t.ac -= 2;
          t.speedFt = Math.floor(t.speedFt / 2);
        }
        flags.haste = false;
        break;
    }
  }
}
function spellAction(
  c: Context,
  u: Unit,
  h: Hero,
  a: Extract<Intent, { type: "cast_spell" }>,
  sourceId?: string,
) {
  const b = c.s.combat!,
    s = c.l.spells.find((s) => s.id === a.spellId);
  ensure(
    !c.m.ruleModifiers?.blockedPlaneTravel || s?.nameRu !== "Изгнание",
    "Переход на другой план здесь невозможен",
  );
  ensure(s && combatSpell(s), "Примените заклинание вне боя или опишите трюк");
  const bonus = s.actionCost === "bonus_action";
  ensure(bonus ? !u.hasUsedBonusAction : !u.hasUsedAction);
  const range =
    typeof s.rangeFeet === "number"
      ? s.rangeFeet * (s.attackType && h.featIds.includes("feat_26") ? 2 : 1)
      : s.rangeFeet === "touch"
        ? 5
        : s.rangeFeet === "self"
          ? 0
          : 500;
  const teleport = s.nameRu === "Туманный шаг";
  const focus =
    s.rangeFeet === "self"
      ? at(u)
      : (s.aoe || teleport) && a.targetPoint
        ? a.targetPoint
        : at(b.combatants[a.targetIds?.[0] ?? ""] ?? u);
  const center =
    s.rangeFeet === "self" && s.aoe?.shape === "cube"
      ? cubeOrigin(at(u), a.directionDeg ?? 0, s.aoe.sizeFeet)
      : focus;
  if (teleport)
    ensure(
      a.targetPoint &&
        b.visibleCells.includes(key(focus)) &&
        !units(b).some(
          (t) =>
            t.currentHp > 0 &&
            gap({ ...u, gridX: focus.x, gridY: focus.y }, t) === 0,
        ) &&
        !grid(c).terrainCells[key(focus)]?.some(
          (x) => x === "pit" || x === "wall",
        ),
      "Нужна свободная видимая клетка",
    );
  ensure(
    within(focus, grid(c)) &&
      distance(at(u), focus) <= range &&
      cover(at(u), focus, grid(c)) !== Infinity,
    "Вне дистанции",
  );
  const targets = s.aoe
    ? units(b).filter(
        (v) =>
          v.currentHp > 0 &&
          (s.nameRu !== "Духовные стражи" || v.faction !== u.faction) &&
          (!s.healingFormula || v.faction === u.faction) &&
          inside(
            at(v),
            center,
            s.aoe!.shape,
            s.aoe!.sizeFeet,
            a.directionDeg,
            s.aoe!.widthFeet,
          ),
      )
    : s.rangeFeet === "self" || teleport
      ? [u]
      : (a.targetIds ?? []).map((id) => b.combatants[id]!);
  ensure(
    targets.every(
      (t) =>
        !!t &&
        (s.aoe ||
          teleport ||
          t === u ||
          (gap(u, t) <= range &&
            cover(at(u), at(t), grid(c)) !== Infinity &&
            (!t.isHidden || t.faction === u.faction))),
    ) &&
      (s.aoe ||
        (targets.length > 0 &&
          targets.length <= targetLimit(s, a.slotLevel))) &&
      (s.nameRu === "Волшебная стрела" ||
        new Set(targets).size === targets.length),
    "Проверьте цели заклинания",
  );
  const result = sourceId
    ? useSource(c, h, sourceId, s, a.slotLevel)
    : cast(
        h,
        s,
        a.slotLevel,
        b.cast,
        false,
        !h.spellcasting.slots.some(
          (k) => k.level === a.slotLevel && k.current > 0,
        ) && !!h.spellcasting.pactMagic,
        c.s.settings.requireCostlySpellComponents,
      );
  if ("success" in result && !result.success) {
    u.hasUsedAction = true;
    return;
  }
  if (result.previous) endEffect(b, h, result.previous);
  if (s.concentration && h.spellcasting.concentration)
    h.spellcasting.concentration.affectedEntityIds = targets.map(
      (t) => t.combatantId,
    );
  if (bonus) u.hasUsedBonusAction = true;
  else u.hasUsedAction = true;
  log(
    c,
    "SPELL_CAST",
    h.name +
      " · " +
      s.nameRu +
      " " +
      (c.m.ruleModifiers?.cosmeticSpellOverrides?.[s.id] ?? ""),
  );
  if (teleport) {
    u.gridX = focus.x;
    u.gridY = focus.y;
    reveal(c);
    return;
  }
  if (s.nameRu === "Волшебная стрела" && targets.length > 1) {
    for (let i = 0; i < a.slotLevel + 2; i++) {
      const t = targets[i % targets.length]!;
      if (!t.monsterCooldowns?.shield)
        hurt(c, t, d(c.r, "d4+1"), "force", false, true);
    }
    return;
  }
  if (s.nameRu === "Усыпление") {
    for (const target of sleep(
      targets.map((t) => ({
        t,
        currentHp: t.currentHp,
        undead: monster(c, t)?.creatureType === "undead",
        immune: hero(c, t)?.raceId === "elf",
      })),
      d(c.r, 5 + (a.slotLevel - 1) * 2 + "d8"),
    )) {
      add(target.t, "unconscious", 10);
      target.t.conditions.find(
        (t) => t.id === "unconscious",
      )!.sourceEffectName = s.nameRu;
    }
    return;
  }
  if (s.aoe)
    b.activeZones.push({
      id: "zone_" + c.s.turn,
      nameRu: s.nameRu,
      sourceCombatantId: u.combatantId,
      shape: s.aoe.shape,
      originX: center.x,
      originY: center.y,
      directionDeg: a.directionDeg,
      radiusFt: s.aoe.sizeFeet,
      spellId: s.id,
      remainingRounds: s.concentration ? (s.durationRounds ?? 10) : 1,
      isHeavilyObscured: s.nameRu === "Туманное облако",
      isDifficultTerrain: ["Паутина", "Опутывание"].includes(s.nameRu),
    });
  for (let t of targets) {
    let target = hero(c, t);
    const save = s.saveAbility;
    let passed =
      !!save &&
      d(c.r, "d20") + mod((target ?? monster(c, t))!.abilities[save]) >=
        (("dc" in result && typeof result.dc === "number"
          ? result.dc
          : undefined) ?? 8 + spellBonus(h, s));
    const value = spellRoll(c.r, s, a.slotLevel, h);
    let missed =
      !!s.attackType &&
      d(c.r, "d20") + spellBonus(h, s) <
        t.ac +
          (h.featIds.includes("feat_26")
            ? 0
            : cover(at(u), at(t), grid(c), units(b)));
    if (
      (missed || passed) &&
      targets.length === 1 &&
      !s.aoe &&
      special(c, t, "reflect") &&
      !t.hasUsedReaction &&
      !status(t).disabled &&
      gap(t, u) <= 30
    ) {
      t.hasUsedReaction = true;
      log(
        c,
        "REACTION",
        t.nameRu + " отражает заклинание в сторону заклинателя.",
      );
      t = u;
      target = h;
      if (save)
        passed =
          check(c.r, h, save, 8 + spellBonus(h, s), true).outcome === "success";
      if (s.attackType) missed = d(c.r, "d20") + spellBonus(h, s) < u.ac;
    }
    if (missed) continue;
    const flags = t.monsterCooldowns!;
    if (!passed)
      for (const id of s.appliesConditions ?? []) {
        if (!has(t, id)) {
          add(t, id, s.durationRounds ?? 10, h.id);
          t.conditions.at(-1)!.sourceEffectName = s.nameRu;
          if (target) target.conditions = t.conditions;
        }
      }
    if (s.healingFormula && target) {
      heal(target, value);
      sync(t, target);
    } else if (s.nameRu === "Волшебная стрела")
      hurt(
        c,
        t,
        missiles(c.r, a.slotLevel, !!t.monsterCooldowns?.shield),
        "force",
        false,
        true,
      );
    else if (s.damageFormula) {
      hurt(
        c,
        t,
        passed ? (s.saveHalfOnSuccess ? Math.floor(value / 2) : 0) : value,
        s.damageType ?? "force",
        false,
        true,
      );
      if (s.nameRu === "Волна грома" && !passed && t.currentHp) {
        for (let i = 0; i < 2; i++) {
          const dest = {
            x: t.gridX + Math.sign(t.gridX - u.gridX),
            y: t.gridY + Math.sign(t.gridY - u.gridY),
          };
          if (step(at(t), dest, grid(c), t, units(b), true) === Infinity) break;
          t.gridX = dest.x;
          t.gridY = dest.y;
        }
      }
      if (s.nameRu === "Луч холода") flags.chilled = true;
    } else if (s.nameRu === "Порча" && !passed) flags.bane = true;
    else if (s.nameRu === "Огонь фей" && !passed) flags.lit = true;
    else if (s.nameRu === "Дубовая кора") t.ac = Math.max(t.ac, 16);
    else if (s.nameRu === "Доспех Агатиса") {
      t.tempHp = Math.max(t.tempHp, a.slotLevel * 5);
      h.tempHp = t.tempHp;
    } else if (s.nameRu === "Защита от оружия") flags.ward = true;
    else if (s.nameRu === "Ускорение" && !flags.haste) {
      flags.haste = true;
      t.speedFt *= 2;
      t.ac += 2;
    } else if (s.nameRu === "Малое восстановление") {
      const cond = t.conditions.find((v) =>
        ["poisoned", "blinded", "deafened", "paralyzed"].includes(v.id),
      );
      if (cond) remove(t, cond.id);
      if (target) target.conditions = t.conditions;
    } else if (s.nameRu === "Благословение") t.monsterCooldowns!.blessed = true;
    else if (s.nameRu === "Доспехи мага")
      t.ac = Math.max(t.ac, 13 + mod(t.initiativeTieBreakerDex));
    else if (s.nameRu === "Щит веры" && !flags.faith) {
      t.ac += 2;
      flags.faith = true;
    } else if (s.nameRu === "Свет") {
      t.lightRadiusBrightFt = 20;
      t.lightRadiusDimFt = 40;
    } else if (["Невидимость", "Высшая невидимость"].includes(s.nameRu)) {
      if (!has(t, "invisible")) {
        add(t, "invisible", s.durationRounds ?? 10, h.id);
        t.conditions.at(-1)!.sourceEffectName = s.nameRu;
      }
    } else if (
      s.nameRu === "Уход за умирающим" &&
      target &&
      target.currentHp === 0
    )
      target.deathSaves.stabilized = true;
    if (target) target.conditions = t.conditions;
  }
}

export function intent(c: Context, a: Intent, sourceId?: string) {
  const b = c.s.combat;
  ensure(b && !b.pendingReaction && b.status === "active");
  const u = current(b),
    h = hero(c, u);
  ensure(h && h.currentHp > 0 && !u.isSurprised && !status(u).disabled);
  if (a.type === "end_turn") {
    end(c);
    return;
  }
  if (a.type === "move") {
    move(c, u, a.path);
    reveal(c);
    return;
  }
  if (a.type === "stand_up") {
    const n = h.featIds.includes("feat_2") ? 5 : Math.floor(u.speedFt / 2);
    ensure(n && u.remainingMovementFt >= n && has(u, "prone"));
    remove(u, "prone");
    u.remainingMovementFt -= n;
    return;
  }
  if (a.type === "cast_spell") {
    ensure(!u.monsterCooldowns?.rage, "В ярости нельзя накладывать заклинания");
    spellAction(c, u, h, a, sourceId);
    return;
  }
  if (a.type === "use_feature") {
    if (a.featureId === "detach") {
      const parasite = parasites(b, u)[0];
      ensure(parasite && !u.hasUsedAction);
      u.hasUsedAction = true;
      delete parasite.monsterCooldowns!["attached_" + u.combatantId];
      log(c, "DETACH", h.name + " сбрасывает кровопийцу.");
      return;
    }
    const res = h.resources.find((r) => r.id === a.featureId);
    ensure(res && res.current > 0);
    if (res.id === "luck") {
      ensure(!u.monsterCooldowns?.turn_luck);
      u.monsterCooldowns!.turn_luck = true;
    } else if (res.id === "surge") {
      ensure(u.hasUsedAction);
      u.hasUsedAction = false;
    } else if (res.id === "hands") {
      ensure(!u.hasUsedAction);
      heal(h, 1);
      sync(u, h);
      u.hasUsedAction = true;
    } else {
      ensure(!u.hasUsedBonusAction);
      u.hasUsedBonusAction = true;
      if (res.id === "second_wind") {
        heal(
          h,
          d(c.r, "d10") + h.classes.find((v) => v.classId === "fighter")!.level,
        );
        sync(u, h);
      } else if (res.id === "rage") {
        ensure(!u.monsterCooldowns?.rage, "Ярость уже действует");
        if (h.spellcasting.concentration) {
          endEffect(b, h, h.spellcasting.concentration);
          delete h.spellcasting.concentration;
        }
        u.monsterCooldowns!.rage = true;
        u.monsterUsesLeft!.calm = b.round + 10;
      } else if (res.id === "ki") u.isDodging = true;
      else ensure(false, "Это умение применяется вне боя");
    }
    res.current--;
    return;
  }
  const rogue = h.classes.some((k) => k.classId === "rogue" && k.level >= 2);
  const quick =
    rogue &&
    !u.hasUsedBonusAction &&
    ["dash", "hide", "disengage"].includes(a.type);
  const bonusAttack =
    a.type === "attack" && u.hasUsedAction && !b.extra && !u.hasUsedBonusAction;
  const butt =
    bonusAttack &&
    u.monsterCooldowns?.turn_pole &&
    !u.monsterCooldowns.turn_cleave;
  const charge =
    bonusAttack &&
    u.monsterCooldowns?.turn_dash &&
    h.featIds.includes("feat_28");
  const bonusShove =
    a.type === "shove" &&
    u.monsterCooldowns?.turn_attack &&
    h.equipped.shield &&
    h.featIds.includes("feat_25") &&
    !u.hasUsedBonusAction;
  if (
    quick ||
    bonusShove ||
    (bonusAttack &&
      (butt ||
        charge ||
        u.monsterCooldowns?.turn_cleave ||
        u.monsterCooldowns?.turn_bolt))
  )
    u.hasUsedBonusAction = true;
  else if (a.type === "attack" && u.hasUsedAction && b.extra) {
    b.extra--;
  } else {
    ensure(!u.hasUsedAction, "Действие уже потрачено");
    u.hasUsedAction = true;
    if (
      a.type === "attack" &&
      h.classes.some(
        (k) =>
          ["fighter", "paladin", "ranger", "monk", "barbarian"].includes(
            k.classId,
          ) && k.level >= 5,
      )
    )
      b.extra = 1;
  }
  switch (a.type) {
    case "dash":
      u.monsterCooldowns!.turn_dash = true;
      u.monsterCooldowns!.turn_mobile = h.featIds.includes("feat_32");
      u.remainingMovementFt += u.speedFt * status(u).speed;
      break;
    case "disengage":
      u.isDisengaging = true;
      break;
    case "dodge":
      u.isDodging = true;
      break;
    case "hide":
      u.stealthRollTotal = check(c.r, h, "stealth", 10).total;
      u.isHidden = units(b)
        .filter((v) => v.faction === "enemy")
        .every(
          (v) => u.stealthRollTotal! >= monster(c, v)!.senses.passivePerception,
        );
      break;
    case "attack": {
      const t = b.combatants[a.targetCombatantId];
      ensure(t);
      if (charge) ensure(!profile(c, u, false).ranged && gap(u, t) <= 5);
      strike(
        c,
        u,
        t,
        a.nonLethal,
        false,
        a.weaponOrActionId === "power",
        !!butt,
        !!charge && Number(u.monsterUsesLeft?.run) >= 10,
      );
      if (!bonusAttack) {
        u.monsterCooldowns!.turn_attack = true;
        if (polearm(c, u) && equipped(c, u)?.nameRu !== "Пика")
          u.monsterCooldowns!.turn_pole = true;
        if (
          h.featIds.includes("feat_41") &&
          equipped(c, u)?.nameRu === "Арбалет, ручной"
        )
          u.monsterCooldowns!.turn_bolt = true;
      }
      break;
    }
    case "use_item": {
      const it = h.inventory.find((it) => it.instanceId === a.itemInstanceId),
        target = b.combatants[a.targetCombatantId ?? u.combatantId];
      ensure(it && target && gap(u, target) <= 5);
      const recipient = hero(c, target);
      ensure(recipient);
      potion(
        c.r,
        h,
        recipient,
        it,
        items(c).find((t) => t.id === it.templateId)!,
      );
      sync(target, recipient);
      break;
    }
    case "help":
    case "shove":
    case "grapple": {
      const t = b.combatants[a.targetCombatantId];
      ensure(t && gap(u, t) <= 5 && t.faction !== u.faction);
      if (a.type === "help") t.monsterCooldowns!.help = true;
      else if (
        check(c.r, h, "athletics", 10).total >
        d(c.r, "d20") + mod(monster(c, t)!.abilities.STR)
      ) {
        if (a.type === "shove" && a.mode === "push") {
          const p = {
            x: t.gridX + Math.sign(t.gridX - u.gridX),
            y: t.gridY + Math.sign(t.gridY - u.gridY),
          };
          ensure(step(at(t), p, grid(c), t, units(b), true) !== Infinity);
          t.gridX = p.x;
          t.gridY = p.y;
        } else add(t, a.type === "grapple" ? "grappled" : "prone", 2, h.id);
      }
      break;
    }
    case "improvise_ai_stunt":
      ensure(false, "Опишите трюк Мастеру");
  }
}
export function auto(c: Context, nonlethal = true) {
  const b = c.s.combat!,
    u = current(b),
    h = hero(c, u),
    m = monster(c, u);
  ensure(!b.pendingReaction);
  if (
    !u.currentHp ||
    u.isSurprised ||
    status(u).disabled ||
    u.monsterCooldowns?.feeding
  ) {
    end(c);
    return;
  }
  const g = grid(c),
    all = units(b),
    t = choose(
      u,
      all,
      g,
      m,
      c.s.party.filter((h) => h.spellcasting.concentration).map((h) => h.id),
    );
  if (!t) {
    end(c);
    return;
  }
  const feature = (key: string) => special(c, u, key);
  if (!u.hasUsedAction) {
    if (has(u, "prone")) {
      u.remainingMovementFt -= Math.floor(u.speedFt / 2);
      remove(u, "prone");
    }
    if (
      h &&
      !u.hasUsedBonusAction &&
      h.currentHp <= h.maxHp / 2 &&
      h.resources.some((r) => r.id === "second_wind" && r.current > 0)
    )
      intent(c, { type: "use_feature", featureId: "second_wind" });
    if (h && cover(at(u), at(t), g) !== Infinity) {
      const known = [
        ...h.spellcasting.knownCantripIds,
        ...h.spellcasting.preparedSpellIds,
        ...h.spellcasting.alwaysPreparedSpellIds,
      ];
      const find = (name: string) =>
        c.l.spells.find((s) => s.nameRu === name && known.includes(s.id));
      const friend = all.find(
        (v) =>
          v.kind === "pc" &&
          v.currentHp === 0 &&
          hero(c, v)!.deathSaves.failures < 3 &&
          gap(u, v) <= 5 &&
          cover(at(u), at(v), g) !== Infinity,
      );
      const slot = h.spellcasting.slots.findLast((s) => s.current > 0);
      const healing = friend && slot && find("Лечение ран");
      const capture =
        nonlethal &&
        all.filter((v) => v.faction === "enemy" && v.currentHp).length === 1 &&
        equipped(c, u)?.weaponData &&
        !profile(c, u, false).ranged;
      const spell =
        healing ||
        (!capture &&
          ((slot &&
            (find("Волшебная стрела") || find("Направленный снаряд"))) ||
            find("Огненный снаряд") ||
            find("Священное пламя")));
      if (
        spell &&
        (!b.cast.bonus || !spell.level) &&
        (healing ||
          (typeof spell.rangeFeet === "number" && gap(u, t) <= spell.rangeFeet))
      ) {
        spellAction(c, u, h, {
          type: "cast_spell",
          spellId: spell.id,
          slotLevel: spell.level ? slot!.level : 0,
          targetIds: [healing ? friend!.combatantId : t.combatantId],
        });
        end(c);
        return;
      }
    }
    if (!canHit(c, u, t)) {
      const pass = feature("phase")
        ? { ...g, terrainCells: {}, visionWalls: [] }
        : g;
      const steps = approach(u, t, all, pass);
      if (steps.length) move(c, u, steps, true);
    }
    if (!u.currentHp) {
      end(c);
      return;
    }
    const dist = gap(u, t);
    const power = (
      n: number,
      dc: number,
      stat: "CON" | "DEX",
      type: DamageType,
    ) => {
      const amount = d(c.r, n + "d6");
      const angle =
        (Math.atan2(t.gridY - u.gridY, t.gridX - u.gridX) * 180) / Math.PI;
      for (const v of all.filter(
        (v) =>
          v.currentHp &&
          v !== u &&
          (type === "fire"
            ? inside(at(v), at(t), "sphere", 20)
            : inside(at(v), at(u), "cone", 30, angle)),
      )) {
        const target = hero(c, v);
        const armor = target?.inventory.find(
          (t) => target.equipped.armor === t.instanceId,
        );
        const guarded =
          feature("breath") &&
          armor &&
          c.m.itemTraits[armor.templateId]?.includes("dragon_breath_advantage");
        const success = target
          ? check(
              c.r,
              target,
              stat,
              dc,
              true,
              guarded ||
                (type === "fire" &&
                  target.featIds.includes("feat_39") &&
                  gap(u, v) <= 5)
                ? "advantage"
                : "normal",
            ).outcome === "success"
          : d(c.r, "d20") + mod(monster(c, v)!.abilities[stat]) >= dc;
        if (
          success &&
          stat === "DEX" &&
          target?.featIds.includes("feat_25") &&
          target.equipped.shield &&
          !v.hasUsedReaction &&
          !status(v).disabled &&
          !v.isSurprised
        ) {
          v.hasUsedReaction = true;
          log(c, "REACTION", v.nameRu + " закрывается щитом.");
        } else hurt(c, v, success ? Math.floor(amount / 2) : amount, type);
      }
    };
    if (feature("breath") && dist <= 30 && !u.monsterCooldowns?.breath) {
      power(12, 14, "CON", "poison");
      u.monsterCooldowns!.breath = true;
      log(c, "BREATH", "Ядовитое дыхание!");
    } else if (feature("fireball") && !u.monsterCooldowns?.fireball) {
      power(8, 13, "DEX", "fire");
      u.monsterCooldowns!.fireball = true;
    } else if (
      feature("missiles") &&
      dist <= 120 &&
      (u.monsterUsesLeft?.slots ?? 3) > 0
    ) {
      u.monsterUsesLeft!.slots = (u.monsterUsesLeft?.slots ?? 3) - 1;
      const dmg = missiles(c.r, 1, !!t.monsterCooldowns?.shield);
      if (shieldAvailable(c, t)) {
        b.pendingReaction = {
          reactorId: t.combatantId,
          triggerCombatantId: u.combatantId,
          triggerType: "spell_shield",
          incomingDamage: dmg,
        };
        b.pendingType = "force";
      } else hurt(c, t, dmg, "force", false, true);
    } else if (feature("rays") && dist <= 90) {
      const first = d(c.r, "d4"),
        second = d(c.r, "d3");
      for (const ray of [first, second >= first ? second + 1 : second]) {
        if (!t.currentHp) break;
        const passed =
          check(
            c.r,
            hero(c, t)!,
            ray === 2 || ray === 4 ? "CON" : "WIS",
            13,
            true,
          ).outcome === "success";
        if (ray === 4)
          hurt(c, t, Math.floor(d(c.r, "3d10") / (passed ? 2 : 1)), "necrotic");
        else if (passed) continue;
        else
          add(
            t,
            ray === 1
              ? "incapacitated"
              : ray === 2
                ? "paralyzed"
                : "frightened",
            1,
            u.combatantId,
          );
      }
    } else if (feature("gaze") && dist <= 30) {
      const victim = hero(c, t)!;
      if (!u.monsterCooldowns?.insight) {
        u.monsterCooldowns!.insight = true;
        const defense = check(c.r, victim, "deception", 10);
        if (d(c.r, "d20") + 4 > defense.total)
          log(
            c,
            "INSIGHT",
            u.nameRu +
              " читает мысли. " +
              (victim.personality.campaignHook ||
                victim.personality.traits[0] ||
                "Чужой голос шепчет в голове."),
          );
      } else if (check(c.r, hero(c, t)!, "CON", 12, true).outcome === "failure")
        hurt(c, t, d(c.r, "3d6"), "necrotic");
    } else if (canHit(c, u, t)) {
      strike(c, u, t, nonlethal && !!h);
      if (t.currentHp && feature("multi") && !b.pendingReaction)
        strike(c, u, t);
      if (feature("nimble")) {
        u.hasUsedBonusAction = true;
        u.isDisengaging = true;
      }
    } else u.isDodging = true;
    u.hasUsedAction = true;
  }
  if (!b.pendingReaction) end(c);
}
export function resolve(c: Context) {
  const b = c.s.combat;
  if (!b) return false;
  const living = units(b).filter((v) => v.currentHp > 0);
  if (
    living.some((t) => t.faction === "party") &&
    living.some((t) => t.faction === "enemy")
  )
    return false;
  const win = living.some((t) => t.faction === "party");
  b.status = win ? "victory" : "defeat";
  const e = c.m.encounters.find((e) => e.id === b.encounterId);
  if (win) {
    const earned = e && !c.s.flags["revived_" + e.id] ? e.xpRewardTotal : 0;
    for (const flag of e?.victoryFlagsToSet ?? []) c.s.flags[flag] = true;
    if (e && units(b).some((u) => special(c, u, "reform")))
      c.s.flags["revive_" + e.id] = c.s.time + 60;
    for (const h of c.s.party) {
      h.xp += Math.floor(earned / c.s.party.length);
      const ammo = h.inventory.find(
        (i) =>
          c.l.equipment.find((t) => t.id === i.templateId)?.category ===
          "ammunition",
      );
      if (ammo) ammo.quantity += recoverArrows(b.shots[h.id] ?? 0);
    }
    log(c, "COMBAT_ENDED", "Победа! Получено опыта за бой — " + earned + ".");
  } else if (e?.defeatFallbackHook === "robbed") {
    c.s.time += 60;
    c.s.flags["clear_" + c.s.room] = true;
    for (const h of c.s.party) {
      h.deathSaves.failures = 0;
      heal(h, 1);
      h.currency.gp = 0;
    }
    log(
      c,
      "COMBAT_ENDED",
      "Через час вы приходите в себя у разграбленной повозки.",
    );
  } else {
    c.s.flags.defeated = true;
    log(c, "COMBAT_ENDED", "Отряд пал. Загрузите контрольную точку.");
  }
  delete c.s.combat;
  return true;
}
export function runEnemies(c: Context) {
  let cycles = 0;
  while (c.s.combat && !resolve(c) && !c.s.combat.pendingReaction) {
    const u = current(c.s.combat);
    if (u.kind === "pc" && u.currentHp && !u.isSurprised && !status(u).disabled)
      break;
    ensure(++cycles <= 500, "Бой не разрешён");
    auto(c);
  }
  if (c.s.combat) reveal(c);
}
