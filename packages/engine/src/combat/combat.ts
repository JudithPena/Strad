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
import { potion, recoverArrows } from "../inventory/inventoryManager";
import { cast, missiles, sleep, spellRoll } from "../spells/spellExecutor";
import {
  arena,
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
  c.m.battlemaps.find((g) => g.id === c.s.combat?.battlemapId) ?? arena();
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
export function reveal(c: Context) {
  const b = c.s.combat!,
    g = grid(c);
  b.visibleCells = [
    ...new Set(
      units(b)
        .filter((u) => u.faction === "party" && u.currentHp > 0)
        .flatMap((u) =>
          sight(
            at(u),
            g,
            room(c).lighting === "darkness" ? (u.lightRadiusDimFt ?? 40) : 60,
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
        ? h.speed.walk * status(h, h.exhaustionLevel).speed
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
      ac: h?.calculatedAc ?? t!.ac,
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
  const drain = u.monsterUsesLeft?.drain;
  if (drain && u.currentHp > 0) hurt(c, u, d(c.r, "d4+3"), "necrotic");
  u.isDodging =
    u.isDisengaging =
    u.hasUsedAction =
    u.hasUsedBonusAction =
    u.hasUsedReaction =
    u.hasUsedFreeObjectInteraction =
      false;
  u.remainingMovementFt = u.speedFt * status(u).speed;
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
  if (h) h.conditions = u.conditions;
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
  if (h) {
    h.conditions = u.conditions;
    const outcome = damageHero(c.r, h, amount, type, crit, magic);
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
      log(c, "CAPTURE", u.nameRu + " в плену.");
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
    const damage = ability + (w?.magicDamageBonus ?? 0) + buff;
    return {
      bonus,
      formula: (w?.damageDice ?? "1") + (damage >= 0 ? "+" : "") + damage,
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
function shieldAvailable(c: Context, u: Unit) {
  const h = hero(c, u);
  return (
    h &&
    !u.hasUsedReaction &&
    !u.isSurprised &&
    h.spellcasting.slots.some((t) => t.level === 1 && t.current > 0) &&
    h.spellcasting.preparedSpellIds.some(
      (id) => c.l.spells.find((s) => s.id === id)?.nameRu === "Щит",
    )
  );
}
function strike(
  c: Context,
  u: Unit,
  t: Unit,
  nonlethal = false,
  reaction = false,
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
  const melee = near && !p.ranged;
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
      a.invisible ||
      u.isHidden ||
      v.exposed ||
      (has(t, "prone") && near) ||
      (ally &&
        (special(c, u, "pack") || c.s.settings.enableFlankingAdvantage)) ||
      t.monsterCooldowns?.help
    );
  const dis =
    a.attackPenalty ||
    t.isDodging ||
    v.invisible ||
    (has(t, "prone") && !near) ||
    (p.ranged && near);
  const m = mode(+adv, +dis);
  const result = roll(
    c.r,
    "1d20" + (p.bonus >= 0 ? "+" : "") + p.bonus,
    m,
    { id: u.combatantId, name: u.nameRu },
    "Атака",
    h?.raceId === "halfling",
  );
  if (u.monsterCooldowns?.blessed) result.total += d(c.r, "d4");
  if (t.monsterCooldowns) t.monsterCooldowns.help = false;
  const ac = t.ac + (near ? 0 : cover(at(u), at(t), grid(c), units(b))),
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
  u.isHidden = false;
  remove(u, "invisible");
  if (!hit.hit) return;
  let formula = p.formula;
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
  const damage = roll(
    c.r,
    crit ? criticalDice(formula) : formula,
    "normal",
    { id: u.combatantId, name: u.nameRu },
    "Урон",
  );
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
    )
      add(t, "paralyzed", 2);
    if (
      special(c, u, "drain") &&
      check(c.r, target, "CON", 13, true).outcome === "failure"
    )
      target.maxHp = t.maxHp = Math.max(0, target.maxHp - damage.total);
    if (special(c, u, "attach")) t.monsterUsesLeft!.drain = 1;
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
    g = grid(c),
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
        gap(t, u) <= 5 &&
        gap(t, { ...u, gridX: p.x, gridY: p.y }) > 5,
    );
    if (threat && !u.isDisengaging) {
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
      if (!u.currentHp) break;
    }
    u.gridX = p.x;
    u.gridY = p.y;
    u.remainingMovementFt -= cost;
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
      h.spellcasting.slots[0]!.current--;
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
function spellAction(
  c: Context,
  u: Unit,
  h: Hero,
  a: Extract<Intent, { type: "cast_spell" }>,
) {
  const b = c.s.combat!,
    s = c.l.spells.find((s) => s.id === a.spellId);
  ensure(s && ["action", "bonus_action"].includes(s.actionCost));
  const bonus = s.actionCost === "bonus_action";
  ensure(bonus ? !u.hasUsedBonusAction : !u.hasUsedAction);
  const range =
    typeof s.rangeFeet === "number"
      ? s.rangeFeet
      : s.rangeFeet === "touch"
        ? 5
        : s.rangeFeet === "self"
          ? 0
          : 500;
  const center =
    s.rangeFeet === "self"
      ? at(u)
      : (a.targetPoint ?? at(b.combatants[a.targetIds?.[0] ?? ""] ?? u));
  ensure(
    within(center, grid(c)) &&
      Math.max(Math.abs(center.x - u.gridX), Math.abs(center.y - u.gridY)) *
        5 <=
        range &&
      cover(at(u), center, grid(c)) !== Infinity,
    "Вне дистанции",
  );
  const targets = s.aoe
    ? units(b).filter(
        (v) =>
          v.currentHp > 0 &&
          inside(
            at(v),
            center,
            s.aoe!.shape,
            s.aoe!.sizeFeet,
            a.directionDeg,
            s.aoe!.widthFeet,
          ),
      )
    : s.rangeFeet === "self"
      ? [u]
      : (a.targetIds ?? []).map((id) => b.combatants[id]!);
  ensure(
    targets.every((t) => !!t) &&
      targets.length > 0 &&
      (!s.aoe ? targets.length <= 1 : true),
  );
  cast(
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
  if (bonus) u.hasUsedBonusAction = true;
  else u.hasUsedAction = true;
  log(c, "SPELL_CAST", h.name + " · " + s.nameRu);
  if (s.nameRu === "Усыпление") {
    for (const target of sleep(
      targets.map((t) => ({
        t,
        currentHp: t.currentHp,
        undead: monster(c, t)?.creatureType === "undead",
        immune: hero(c, t)?.raceId === "elf",
      })),
      d(c.r, 5 + (a.slotLevel - 1) * 2 + "d8"),
    ))
      add(target.t, "unconscious", 10);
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
      remainingRounds: s.concentration ? 10 : 1,
      isDifficultTerrain: s.nameRu === "Паутина",
    });
  for (const t of targets) {
    const target = hero(c, t),
      save = s.saveAbility,
      passed =
        !!save &&
        d(c.r, "d20") + mod((target ?? monster(c, t))!.abilities[save]) >=
          (h.spellcasting.spellSaveDc ?? 10);
    const value = spellRoll(c.r, s, a.slotLevel, h);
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
      if (
        s.attackType &&
        d(c.r, "d20") + (h.spellcasting.spellAttackBonus ?? 0) < t.ac
      )
        continue;
      hurt(
        c,
        t,
        passed ? (s.saveHalfOnSuccess ? Math.floor(value / 2) : 0) : value,
        s.damageType ?? "force",
        false,
        true,
      );
    } else if (s.nameRu === "Благословение") t.monsterCooldowns!.blessed = true;
    else if (s.nameRu === "Доспехи мага")
      t.ac = Math.max(t.ac, 13 + mod(t.initiativeTieBreakerDex));
    else if (s.nameRu === "Щит веры") t.ac += 2;
    else if (s.nameRu === "Свет") {
      t.lightRadiusBrightFt = 20;
      t.lightRadiusDimFt = 40;
    } else if (s.nameRu === "Невидимость") add(t, "invisible", 10);
    else if (
      s.nameRu === "Уход за умирающим" &&
      target &&
      target.currentHp === 0
    )
      target.deathSaves.stabilized = true;
    else if (!passed)
      for (const effect of s.appliesConditions ?? []) add(t, effect, 10, h.id);
  }
}

export function intent(c: Context, a: Intent) {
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
    const n = Math.floor(u.speedFt / 2);
    ensure(n && u.remainingMovementFt >= n && has(u, "prone"));
    remove(u, "prone");
    u.remainingMovementFt -= n;
    return;
  }
  if (a.type === "cast_spell") {
    spellAction(c, u, h, a);
    return;
  }
  if (a.type === "use_feature") {
    const res = h.resources.find((r) => r.id === a.featureId);
    ensure(res && res.current > 0);
    if (res.id === "surge") {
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
      } else if (res.id === "rage") u.monsterCooldowns!.rage = true;
      else if (res.id === "ki") u.isDodging = true;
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
  if (quick) u.hasUsedBonusAction = true;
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
      strike(c, u, t, a.nonLethal);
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
  if (!u.currentHp || u.isSurprised || status(u).disabled) {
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
          gap(u, v) <= 5,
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
      const steps = approach(u, t, all, g);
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
        const success =
          d(c.r, "d20") + mod((hero(c, v) ?? monster(c, v))!.abilities[stat]) >=
          dc;
        hurt(c, v, success ? Math.floor(amount / 2) : amount, type);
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
      const ray = d(c.r, "d4");
      if (check(c.r, hero(c, t)!, "WIS", 13, true).outcome === "failure") {
        if (ray === 4) hurt(c, t, d(c.r, "3d10"), "necrotic");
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
      if (check(c.r, hero(c, t)!, "CON", 12, true).outcome === "failure")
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
    for (const flag of e?.victoryFlagsToSet ?? []) c.s.flags[flag] = true;
    for (const h of c.s.party) {
      h.xp += Math.floor((e?.xpRewardTotal ?? 0) / c.s.party.length);
      const ammo = h.inventory.find(
        (i) =>
          c.l.equipment.find((t) => t.id === i.templateId)?.category ===
          "ammunition",
      );
      if (ammo) ammo.quantity += recoverArrows(b.shots[h.id] ?? 0);
    }
    log(
      c,
      "COMBAT_ENDED",
      "Победа! Получено опыта за бой — " + (e?.xpRewardTotal ?? 0) + ".",
    );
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
