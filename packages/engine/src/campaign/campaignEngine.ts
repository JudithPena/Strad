import {
  SKILL_TO_ABILITY,
  type CharacterSheet as Hero,
  type Pack,
  type Library,
  type Choice,
  type RealismSettings,
  type DoorConnection,
  type SkillKey,
} from "@chronicle/shared";
import {
  Game,
  context,
  defaults,
  items,
  allowed,
  log,
  room,
  invoke,
  type Context,
} from "./state";
import { ensure } from "../rng/seededRng";
import { d } from "../rng/diceParser";
import { check, damageHero, heal } from "../rules/rules";
import { add } from "../conditions/conditionEngine";
import {
  pay,
  grant,
  rest,
  consume,
  recalculate,
} from "../inventory/inventoryManager";
import { start, runEnemies } from "../combat/combat";
import { unpack, load, light, lightRadius } from "./supplies";
import { cast } from "../spells/spellExecutor";
import { xp } from "../character/builder";
export const theme = (m: Pack) => m.theme;
export function init(
  id: string,
  name: string,
  m: Pack,
  l: Library,
  party: Hero[],
  seed: number,
  settings: Partial<RealismSettings> = {},
) {
  ensure(new Set(party.map((h) => h.id)).size === party.length);
  const s = Game.parse({
    id,
    name,
    moduleId: m.id,
    party,
    seed,
    settings: { ...defaults, ...settings },
    flags: {},
    counter: 0,
    turn: 0,
    time: (m.startingWorldDate.day - 1) * 1440 + 60 * m.startingWorldDate.hour,
    room: m.startingRoomId,
    level: m.recommendedLevels.min,
    quests: {},
    reputation: Object.fromEntries(
      m.factions.map((f) => [f.id, f.initialReputation]),
    ),
    log: [],
    memory: "",
    summary: "",
  });
  s.party.forEach((h, i) => {
    h.isProtagonist = i === 0;
    h.moduleExtensions ??= {};
  });
  const c = context(s, m, l);
  for (const h of s.party) {
    unpack(c, h);
    load(c, h);
  }
  if (m.quests[0]) s.quests[m.quests[0].id] = "active";
  for (const p of m.regionalMap.pins)
    if (p.initiallyDiscovered) s.flags["known_" + p.locationId] = true;
  const chosen = new Set<string>();
  for (const slot of m.destinyDeck?.slots ?? []) {
    const cards = slot.possibleCards.filter((card) => !chosen.has(card.cardId));
    ensure(cards.length);
    const card = cards[c.r.nextInt(0, cards.length - 1)]!;
    chosen.add(card.cardId);
    Object.assign(s.flags, card.worldMutationFlags);
    s.flags[slot.slotId] = card.cardId;
    log(c, "DESTINY", card.prophecyTextRu);
  }
  visit(c, m.startingRoomId);
  s.counter = c.r.counter;
  return s;
}
export function clock(c: Context, minutes: number) {
  const { s, m } = c,
    old = s.time;
  ensure(Number.isInteger(minutes) && minutes >= 0 && minutes <= 10080);
  s.time += minutes;
  for (const e of m.encounters) {
    const key = "revive_" + e.id;
    if (e.roomId && Number(s.flags[key]) <= s.time) {
      delete s.flags[key];
      s.flags["revived_" + e.id] = true;
      delete s.flags["clear_" + e.roomId];
      if (e.roomId === s.room)
        log(c, "REFORM", "Из останков снова поднимается нежить!");
    }
  }
  for (const event of m.worldClockEvents ?? []) {
    if (
      s.time >= (event.triggerDay - 1) * 1440 + (event.triggerHour ?? 0) * 60 &&
      !s.flags[event.id] &&
      allowed(s, event.requiredFlags, event.cancelledByFlags)
    ) {
      s.flags[event.id] = true;
      Object.assign(s.flags, event.flagsToSet);
      log(c, "WORLD_EVENT", event.effectDescriptionRu);
    }
  }
  const director = m.antagonistDirector;
  if (director) {
    s.flags[director.threatMeterFlag] = Math.min(
      director.maxThreat,
      Number(s.flags[director.threatMeterFlag]) || 0,
    );
    for (const event of director.escalationThresholds)
      if (
        Number(s.flags[director.threatMeterFlag]) >= event.threshold &&
        !s.flags[event.eventId]
      ) {
        s.flags[event.eventId] = true;
        log(c, "DIRECTOR", event.descriptionRu);
      }
  }
  const ambient = room(c).ambientAudioTrack;
  if (ambient && Math.floor(old / 2) < Math.floor(s.time / 2))
    invoke(c, ambient);
  for (const h of s.party) {
    for (const i of h.inventory) {
      const t = items(c).find((t) => t.id === i.templateId);
      if (t?.charges && i.chargesRemaining !== undefined) {
        const offset = t.charges.rechargeTiming === "dawn" ? 360 : 1080;
        if (
          Math.floor((old - offset) / 1440) !==
          Math.floor((s.time - offset) / 1440)
        )
          i.chargesRemaining = Math.min(
            t.charges.max,
            i.chargesRemaining + d(c.r, t.charges.rechargeDice),
          );
      }
    }
    for (const key of ["vitality", "flight"])
      if (h.moduleExtensions?.[key]) {
        h.moduleExtensions[key] = Math.max(
          0,
          Number(h.moduleExtensions[key]) - minutes,
        );
        if (key === "flight" && !h.moduleExtensions[key]) delete h.speed.fly;
      }
    if (Number(h.moduleExtensions?.climbUntil) <= s.time) delete h.speed.climb;
    for (const illness of h.madness)
      if (illness.remainingMinutes) illness.remainingMinutes -= minutes;
    h.madness = h.madness.filter(
      (a) => a.remainingMinutes === undefined || a.remainingMinutes > 0,
    );
    if (
      m.ruleModifiers?.enableDarkGiftsOnDeath &&
      h.deathSaves.failures === 3
    ) {
      h.moduleExtensions = { ...h.moduleExtensions, darkGift: true };
      h.deathSaves.failures = 0;
      heal(h, 1);
    }
    if (m.ruleModifiers?.enableCorruptionTracker)
      h.moduleExtensions = { corruption: 0, ...h.moduleExtensions };
  }
}
export function exits({ m, s }: Context) {
  return m.doors
    .flatMap((d) =>
      d.fromRoomId === s.room
        ? [d]
        : d.toRoomId === s.room
          ? [{ ...d, toRoomId: d.fromRoomId, fromRoomId: d.toRoomId }]
          : [],
    )
    .filter((d) => d.state !== "hidden" || s.flags[d.id + "_found"]);
}
export const locked = (s: Game, d: DoorConnection) =>
  d.state === "locked" &&
  !s.flags[d.id + "_open"] &&
  !s.flags["key_" + d.toRoomId];
export function encounter(c: Context) {
  const e = c.m.encounters.find(
    (e) => e.roomId === c.s.room && !c.s.flags["clear_" + c.s.room],
  );
  if (!e || !c.s.flags["revived_" + e.id]) return e;
  return {
    ...e,
    xpRewardTotal: 0,
    enemySpawns: e.enemySpawns.filter((t) =>
      c.m.enemyFeatures[t.monsterTemplateId]?.includes("reform"),
    ),
  };
}
export function battle(c: Context) {
  const e = encounter(c);
  ensure(e);
  start(c, e);
  runEnemies(c);
}
export function choices(c: Context) {
  const e = encounter(c);
  return c.m.choices.filter(
    (t) =>
      t.room === c.s.room &&
      (!c.s.flags[t.id] || t.script) &&
      allowed(c.s, t.requires, t.exclude) &&
      (!e || t.parley) &&
      (!t.parley || !!e),
  );
}
export function uncover(c: Context, total: number) {
  const { m, s } = c;
  const targets = [
    ...room(c).traps,
    ...m.doors.filter((d) => d.fromRoomId === s.room || d.toRoomId === s.room),
  ];
  let found = 0;
  for (const t of targets)
    if (t.detectDc && total >= t.detectDc && !s.flags[t.id + "_found"]) {
      s.flags[t.id + "_found"] = true;
      found++;
      log(
        c,
        "SECRET_REVEALED",
        "nameRu" in t
          ? "Обнаружена ловушка — " + t.nameRu
          : "Обнаружен тайный проход.",
      );
    }
  return found;
}
export function search(c: Context, h: Hero) {
  const dark = room(c).lighting === "darkness" && !lightRadius(c);
  const a = check(
    c.r,
    h,
    "perception",
    15,
    false,
    h.featIds.includes("feat_17")
      ? dark
        ? "normal"
        : "advantage"
      : dark
        ? "disadvantage"
        : "normal",
    "Осмотреться",
  );
  log(c, "ABILITY_CHECK_RESOLVED", h.name + " осматривает окрестности.", a);
  if (!uncover(c, a.total)) log(c, "SEARCH", "Ничего нового.");
  clock(c, 1);
}
function visit(c: Context, id: string) {
  const { s, m } = c;
  s.room = id;
  delete s.speech;
  const r = room(c);
  ensure(r);
  s.flags["visited_" + id] = true;
  s.flags["known_" + r.locationId] = true;
  log(c, "ROOM_ENTERED", r.boxedTextRu ?? r.nameRu);
  light(c);
  if (!s.flags["started_" + id]) {
    s.flags["started_" + id] = true;
    uncover(
      c,
      s.party[0]!.senses.passivePerception -
        (r.lighting === "darkness" && !lightRadius(c) ? 5 : 0),
    );
  }
}
export function enter(c: Context, id: string) {
  const { s, m } = c,
    target = m.rooms.find((r) => r.id === id);
  ensure(!s.combat && !encounter(c) && target);
  const d = exits(c).find((d) => d.toRoomId === id),
    town =
      m.regionalMap.pins.find((p) => p.locationId === room(c).locationId)
        ?.iconType === "town";
  ensure(
    d || (town && target.locationId === room(c).locationId),
    "Путь закрыт",
  );
  if (d && (locked(s, d) || d.kind === "chimney_climb")) {
    const actor =
      s.party.find((h) => h.classes.some((k) => k.classId === "rogue")) ??
      s.party[0]!;
    const v = check(
      c.r,
      actor,
      d.pickLockDc ? "sleight_of_hand" : "athletics",
      d.pickLockDc ?? d.forceOpenDc ?? 15,
    );
    log(c, "ABILITY_CHECK_RESOLVED", "Преодоление преграды", v);
    if (v.outcome !== "success") return;
    s.flags[d.id + "_open"] = true;
  }
  for (const trap of room(c).traps)
    if (!s.flags[trap.id + "_safe"]) {
      const v = check(
        c.r,
        s.party[0]!,
        trap.saveAbility,
        trap.saveDc,
        true,
        s.party[0]!.featIds.includes("feat_17") ? "advantage" : "normal",
      );
      if (v.outcome === "failure") {
        damageHero(
          c.r,
          s.party[0]!,
          Math.floor(
            dRoll(c, trap.damageDice) /
              (s.party[0]!.featIds.includes("feat_17") ? 2 : 1),
          ),
          trap.damageType,
        );
        if (trap.effectCondition) add(s.party[0]!, trap.effectCondition, 1);
      }
      log(c, "TRAP", trap.nameRu, v);
      s.flags[trap.id + "_safe"] = true;
    }
  clock(c, 2);
  visit(c, id);
}
const dRoll = (c: Context, formula: string) => d(c.r, formula);
export function travel(c: Context, id: string, pace = 3) {
  const { m, s } = c;
  ensure(
    !s.combat &&
      !encounter(c) &&
      s.flags["known_" + id] &&
      [2, 3, 4].includes(pace),
  );
  const route = m.regionalMap.pins
    .find((t) => t.locationId === room(c).locationId)
    ?.travelRoutes.find((r) => r.targetLocationId === id);
  ensure(route && m.entry[id]);
  const minutes = Math.round((60 * route.distanceMiles) / pace);
  clock(c, minutes);
  visit(c, m.entry[id]!);
  if (
    route.encounterRisk !== "none" &&
    m.roaming.length &&
    d(c.r, "d20") >= 17 &&
    !encounter(c)
  ) {
    const mob = m.roaming[(d(c.r, "d12") - 1) % m.roaming.length]!;
    start(c, {
      id: "road_event",
      nameRu: "Встреча в пути",
      locationId: id,
      battlemapId: "road_event",
      partyEntryCells: [
        { x: 6, y: 6 },
        { x: 6, y: 7 },
        { x: 7, y: 7 },
        { x: 7, y: 6 },
      ],
      enemySpawns: [{ monsterTemplateId: mob, gridX: 12, gridY: 7 }],
      triggerConditionRu: "Путешествие",
      parleyPossible: false,
      isOptionalOrAvoidable: false,
      xpRewardTotal: m.moduleMonsters.find((t) => t.id === mob)!.xp,
    });
    runEnemies(c);
  }
}
export function rank(c: Context, id: string) {
  const f = c.m.factions.find((f) => f.id === id);
  ensure(f);
  const rep = c.s.reputation[id] ?? f.initialReputation;
  return f.rankThresholds
    .filter((r) => rep >= r.rep)
    .sort((a, b) => b.rep - a.rep)[0];
}
function reputation(c: Context, deltas?: Record<string, number>) {
  for (const [id, n] of Object.entries(deltas ?? {})) {
    const f = c.m.factions.find((f) => f.id === id);
    ensure(f);
    const old = rank(c, id);
    const rep = Math.min(
      f.reputationMax,
      Math.max(
        f.reputationMin,
        (c.s.reputation[id] ?? f.initialReputation) + n,
      ),
    );
    c.s.reputation[id] = rep;
    const current = rank(c, id);
    log(
      c,
      "FACTION",
      f.nameRu +
        " · Репутация " +
        rep +
        (current && current !== old
          ? " · " + current.titleRu + ". " + current.perkRu
          : ""),
    );
  }
}
export function price(c: Context, base: number) {
  return (
    Math.round(base * (c.m.factions.some((f) => rank(c, f.id)) ? 90 : 100)) /
    100
  );
}
export function complete(c: Context, id: string) {
  const { m, s } = c,
    q = m.quests.find((q) => q.id === id);
  ensure(q && s.quests[id] !== "complete");
  s.quests[id] = "complete";
  const reward = q.rewards;
  log(c, "QUEST_UPDATED", "Выполнено — " + q.titleRu);
  if (reward.goldGp) pay(s.party[0]!, -reward.goldGp);
  for (const h of s.party) h.xp += reward.xp ?? 0;
  if (reward.milestoneId)
    s.level = Math.max(s.level, Number(reward.milestoneId.split("_").at(-1)));
  reputation(c, reward.factionRepDelta);
}
export const allowedLevel = (s: Game, h: Hero) =>
  s.settings.progressionMode === "milestone"
    ? s.level
    : xp.filter((n) => n <= h.xp).length;
export function applyChoice(c: Context, t: Choice, h: Hero) {
  const { s } = c;
  ensure(choices(c).includes(t));
  if (t.preventReform) {
    const e = c.m.encounters.find(
      (e) => e.roomId === s.room && s.flags["revive_" + e.id],
    );
    ensure(e);
    const bearer = s.party.find((member) =>
      member.inventory.some(
        (i) => i.nameRu.startsWith("Святая вода") && i.quantity,
      ),
    );
    if (bearer)
      consume(
        bearer,
        bearer.inventory.find(
          (i) => i.nameRu.startsWith("Святая вода") && i.quantity,
        )!,
      );
    else {
      const book = h.spellcasting;
      const spell = c.l.spells.find(
        (t) =>
          ["Рассеивание магии", "Снятие проклятия"].includes(t.nameRu) &&
          [
            ...book.preparedSpellIds,
            ...book.knownSpellIds,
            ...book.alwaysPreparedSpellIds,
          ].includes(t.id),
      );
      const slot = book.slots.find((t) => t.level >= 3 && t.current);
      const pact = book.pactMagic;
      ensure(
        spell && (slot || (pact?.current && pact.slotLevel >= 3)),
        "Нужна святая вода, Рассеивание магии или Снятие проклятия",
      );
      cast(h, spell, slot?.level ?? pact!.slotLevel, {}, false, !slot);
    }
    delete s.flags["revive_" + e.id];
  }
  if (t.script) invoke(c, t.script, h.id);
  if (t.parley) s.flags["clear_" + s.room] = true;
  s.flags[t.id] = true;
  reputation(c, t.reputation);
  for (const k of t.flags ?? []) s.flags[k] = true;
  for (const k of t.unlock ?? []) s.flags["known_" + k] = true;
  const scrolls = [...(t.scrolls ?? [])];
  for (const id of t.items ?? []) {
    const template = items(c).find((t) => t.id === id)!;
    const it = grant(h, template);
    if (template.category === "scroll") {
      const spellId = scrolls.shift(),
        spell = c.l.spells.find((s) => s.id === spellId);
      if (spell) {
        it.customNotes = spell.id;
        it.nameRu += " · " + spell.nameRu;
      }
    }
  }
  if (t.gold) pay(h, -t.gold);
  if (t.goldPerHero) for (const member of s.party) pay(member, -t.goldPerHero);
  if (t.quest && !s.quests[t.quest]) s.quests[t.quest] = "active";
  if (t.complete) complete(c, t.complete);
  log(c, "INTERACTION", t.textRu);
  clock(c, 1);
}
export function interact(c: Context, id: string, h: Hero) {
  const t = choices(c).find((t) => t.id === id);
  if (!t) {
    const trap = room(c).traps.find(
      (t) =>
        t.id === id && c.s.flags[id + "_found"] && !c.s.flags[id + "_safe"],
    );
    ensure(trap);
    const v = check(c.r, h, "sleight_of_hand", trap.disarmDc);
    log(c, "ABILITY_CHECK_RESOLVED", "Обезвреживание", v);
    if (v.outcome === "success") c.s.flags[id + "_safe"] = true;
    return;
  }
  if (t.skill && t.dc) {
    c.s.pendingChoice = t.id;
    c.s.pending = {
      tool: "request_ability_check",
      characterId: h.id,
      ability: SKILL_TO_ABILITY[t.skill],
      skill: t.skill,
      dc: t.dc,
      reasonRu: t.nameRu,
    };
    return;
  }
  applyChoice(c, t, h);
}
export function camp(
  c: Context,
  long: boolean,
  count: number,
  actor: string,
  identify?: string,
  attune?: string,
) {
  const { s } = c;
  ensure(!s.combat && !encounter(c));
  if (long) {
    ensure(
      !attune && !identify,
      "Для настройки или опознания нужен отдельный короткий отдых",
    );
    ensure(
      s.lastRest === undefined || s.time - s.lastRest >= 1440,
      "Между долгими отдыхами должны пройти сутки",
    );
    s.lastRest = s.time;
  }
  for (const h of s.party) {
    const own = h.id === actor;
    let fed = true;
    if (long && s.settings.trackRationsAndWater) {
      const berries = s.party.find(
        (t) =>
          Number(t.moduleExtensions?.berries) > 0 &&
          Number(t.moduleExtensions?.berriesExpire) > s.time,
      );
      if (berries) {
        berries.moduleExtensions!.berries =
          Number(berries.moduleExtensions!.berries) - 1;
        heal(h, 1);
      }
      for (const n of berries ? ["Бурдюк"] : ["Рационы (1 день)", "Бурдюк"]) {
        const it = h.inventory.find((i) => i.nameRu === n);
        if (it) consume(h, it);
        else fed = false;
      }
      const hunger = fed ? 0 : Number(h.moduleExtensions?.hunger ?? 0) + 1;
      h.moduleExtensions = { ...h.moduleExtensions, hunger };
      if (
        hunger > 3 + Math.floor((h.abilities.CON - 10) / 2) &&
        h.exhaustionLevel < 6
      )
        h.exhaustionLevel++;
    }
    if (own && attune)
      ensure(
        items(c).find(
          (t) =>
            t.id ===
            h.inventory.find((i) => i.instanceId === attune)?.templateId,
        )?.requiresAttunement,
      );
    rest(
      c.r,
      h,
      long,
      own ? count : 0,
      own ? identify : undefined,
      own ? attune : undefined,
      fed,
    );
    recalculate(h, items(c));
  }
  if (c.m.ruleModifiers?.customRestRulesRu)
    log(c, "REST_RULE", c.m.ruleModifiers.customRestRulesRu);
  clock(c, long ? 480 : 60);
  log(
    c,
    "REST_COMPLETED",
    long ? "Завершён продолжительный отдых." : "Завершён короткий отдых.",
  );
}
