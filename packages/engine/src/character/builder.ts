import {
  SKILL_TO_ABILITY,
  abilities,
  firstLevel,
  diceSize,
  casting,
  instance,
  mod,
  type AbilityKey,
  type CharacterSheet as Hero,
  type Draft,
  type Library,
} from "@chronicle/shared";
import { ensure, SeededRng } from "../rng/seededRng";
import { d } from "../rng/diceParser";
import { acquire, type FeatOptions } from "./feats";
import { pb } from "../rules/rules";
import { recalculate } from "../inventory/inventoryManager";
export const xp = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000];
export const pointCost = (stats: number[]) =>
  stats.reduce((n, s) => n + ([0, 1, 2, 3, 4, 5, 7, 9][s - 8] ?? Infinity), 0);
export const rolled = (seed: number) => {
  const r = new SeededRng(seed);
  return Array.from({ length: 6 }, () => d(r, "4d6kh3"));
};
export const standard = [15, 14, 13, 12, 10, 8];
export const subclassAt = (id: string) =>
  ["sorcerer", "cleric", "warlock"].includes(id)
    ? 1
    : ["wizard", "druid"].includes(id)
      ? 2
      : 3;
export const asiAt = (c: string, n: number) =>
  n === 4 ||
  n === 8 ||
  (n === 6 && c === "fighter") ||
  (n === 10 && c === "rogue");
export const keys = Object.keys(abilities) as AbilityKey[];
export const ancestry: Record<string, Record<string, string>> = {
  dwarf: { hill: "Холмовой", mountain: "Горный" },
  elf: { high: "Высший", wood: "Лесной", drow: "Дроу" },
  halfling: { lightfoot: "Легконогий", stout: "Коренастый" },
  human: { standard: "Обычный", variant: "Альтернативный" },
  gnome: { forest: "Лесной", rock: "Скальный" },
  dragonborn: {
    black: "Чёрный",
    blue: "Синий",
    brass: "Латунный",
    bronze: "Бронзовый",
    copper: "Медный",
    gold: "Золотой",
    green: "Зелёный",
    red: "Красный",
    silver: "Серебряный",
    white: "Белый",
  },
};
const bonuses: Record<string, number[]> = {
  dwarf: [0, 0, 2],
  hill: [0, 0, 0, 0, 1],
  mountain: [2],
  elf: [0, 2],
  high: [0, 0, 0, 1],
  wood: [0, 0, 0, 0, 1],
  drow: [0, 0, 0, 0, 0, 1],
  halfling: [0, 2],
  lightfoot: [0, 0, 0, 0, 0, 1],
  stout: [0, 0, 1],
  standard: [1, 1, 1, 1, 1, 1],
  gnome: [0, 0, 0, 2],
  forest: [0, 1],
  rock: [0, 0, 1],
  dragonborn: [2, 0, 0, 0, 0, 1],
  half_elf: [0, 0, 0, 0, 0, 2],
  half_orc: [2, 0, 1],
  tiefling: [0, 0, 0, 1, 0, 2],
};
export const prerequisites: Record<string, string> = {
  barbarian: "STR",
  bard: "CHA",
  cleric: "WIS",
  druid: "WIS",
  fighter: "STR|DEX",
  monk: "DEX WIS",
  paladin: "STR CHA",
  ranger: "DEX WIS",
  rogue: "DEX",
  sorcerer: "CHA",
  warlock: "CHA",
  wizard: "INT",
};
export const eligible = (h: Hero, id: string) =>
  prerequisites[id]
    ?.split(" ")
    .every((k) => k.split("|").some((a) => h.abilities[a as AbilityKey] >= 13));
export function slots(h: Hero) {
  let full = 0,
    half = 0,
    third = 0;
  for (const c of h.classes) {
    if (c.classId === "warlock") {
      const max = c.level === 1 ? 1 : 2;
      h.spellcasting.pactMagic = {
        max,
        current: max,
        slotLevel: Math.ceil(c.level / 2) as 1 | 2 | 3 | 4 | 5,
      };
    } else if (["ranger", "paladin"].includes(c.classId) && c.level >= 2)
      half += c.level;
    else if (["fighter_path_2", "rogue_path_3"].includes(c.subclassId ?? ""))
      third += c.level;
    else if (casting[c.classId] && !["ranger", "paladin"].includes(c.classId))
      full += c.level;
  }
  const round = h.classes.length === 1 ? Math.ceil : Math.floor;
  const table = [
    "",
    "2",
    "3",
    "42",
    "43",
    "432",
    "433",
    "4331",
    "4332",
    "43331",
    "43332",
  ];
  h.spellcasting.slots = table[
    full + round(half / 2) + round(third / 3)
  ]!.split("").map((n, i) => ({
    level: (i + 1) as 1 | 2 | 3 | 4 | 5,
    max: +n,
    current: +n,
  }));
}
function features(h: Hero) {
  for (const c of h.classes) {
    const n = c.level,
      k = c.classId;
    const resource = (
      id: string,
      nameRu: string,
      max: number,
      short = false,
    ) => {
      const old = h.resources.find((r) => r.id === id);
      if (old) {
        old.current += max - old.max;
        old.max = max;
        return;
      }
      h.resources.push({
        id,
        nameRu,
        current: max,
        max,
        sourceFeatureId: k + "_" + n,
        rechargeOn: short ? "short_rest" : "long_rest",
      });
    };
    if (k === "fighter") {
      resource("second_wind", "Второе дыхание", 1, true);
      if (n >= 2) resource("surge", "Всплеск действий", 1, true);
    }
    if (k === "paladin") resource("hands", "Наложение рук", n * 5);
    if (k === "bard")
      resource(
        "inspire",
        "Вдохновение барда",
        Math.max(1, mod(h.abilities.CHA)),
        n >= 5,
      );
    if (k === "barbarian")
      resource("rage", "Ярость", n >= 6 ? 4 : n >= 3 ? 3 : 2);
    if (k === "druid" && n >= 2) resource("shape", "Дикий облик", 2, true);
    if (k === "monk" && n >= 2) resource("ki", "Ци", n, true);
    if (k === "cleric" && n >= 2)
      resource("channel", "Божественный канал", n >= 6 ? 2 : 1, true);
    if (k === "sorcerer" && n >= 2) resource("magic", "Единицы чародейства", n);
    if (k === "wizard") resource("arcane", "Магическое восстановление", 1);
    if (!h.spellcasting.spellcastingAbility)
      h.spellcasting.spellcastingAbility =
        casting[k] ??
        (c.subclassId === "rogue_path_3" || c.subclassId === "fighter_path_2"
          ? "INT"
          : undefined);
  }
  const b = h.spellcasting;
  if (b.spellcastingAbility) {
    b.spellAttackBonus =
      h.proficiencyBonus + mod(h.abilities[b.spellcastingAbility]);
    b.spellSaveDc = 8 + b.spellAttackBonus;
  }
  h.initiativeBonus =
    mod(h.abilities.DEX) + (h.featIds.includes("feat_3") ? 5 : 0);
  h.senses.passiveInvestigation =
    10 +
    mod(h.abilities.INT) +
    h.skillProficiencies.investigation * h.proficiencyBonus +
    (h.featIds.includes("feat_8") ? 5 : 0);
  h.senses.passiveInsight =
    10 +
    mod(h.abilities.WIS) +
    h.skillProficiencies.insight * h.proficiencyBonus;
  h.senses.passivePerception =
    10 +
    mod(h.abilities.WIS) +
    h.skillProficiencies.perception * h.proficiencyBonus +
    (h.featIds.includes("feat_8") ? 5 : 0);
}
export function startingSpells(id: string) {
  const limits: Record<string, [number, number]> = {
    bard: [2, 4],
    cleric: [3, 6],
    druid: [2, 6],
    wizard: [3, 6],
    sorcerer: [4, 2],
    warlock: [2, 2],
  };
  const [cantrips, spells] = limits[id] ?? [0, 0];
  return { cantrips, spells };
}
export function builder(l: Library, input: Draft, seed: number, id = "hero") {
  const {
    raceId: race,
    classId: c,
    subraceId: sub = "",
    stats,
    subclassId,
  } = input;
  ensure(
    l.races.some((r) => r.id === race) &&
      l.classes.some((v) => v.id === c) &&
      l.backgrounds.some((v) => v.id === input.backgroundId),
  );
  ensure(ancestry[race] ? Object.hasOwn(ancestry[race]!, sub) : !sub);
  ensure(
    subclassAt(c) === 1
      ? l.subclasses.some((t) => t.id === subclassId && t.classId === c)
      : !subclassId,
    "Выберите подкласс на нужном уровне",
  );
  const sorted = (s: number[]) => s.slice().sort().join();
  ensure(
    input.method === "point"
      ? pointCost(stats) <= 27
      : sorted(stats) ===
          sorted(input.method === "rolled" ? rolled(seed) : standard),
    "Недопустимые характеристики",
  );
  const flexible = race === "half_elf" || sub === "variant";
  const extra = input.bonus ?? ["STR", "DEX"];
  if (flexible)
    ensure(
      new Set(extra).size === 2 &&
        extra.length === 2 &&
        (race !== "half_elf" || !extra.includes("CHA")),
    );
  const a = Object.fromEntries(
    keys.map((k, i) => [
      k,
      stats[i]! +
        (bonuses[race]?.[i] ?? 0) +
        (bonuses[sub]?.[i] ?? 0) +
        Number(flexible && extra.includes(k)),
    ]),
  ) as Hero["abilities"];
  const bgSkills = [
    "insight religion",
    "deception sleight_of_hand",
    "deception stealth",
    "acrobatics performance",
    "animal_handling survival",
    "insight persuasion",
    "medicine religion",
    "history persuasion",
    "athletics survival",
    "arcana history",
    "athletics perception",
    "athletics intimidation",
    "sleight_of_hand stealth",
  ][l.backgrounds.findIndex((t) => t.id === input.backgroundId)]!;
  const trained = [
    ...bgSkills.split(" "),
    ...input.skills,
    ...(race === "elf"
      ? ["perception"]
      : race === "half_orc"
        ? ["intimidation"]
        : []),
  ];
  ensure(
    input.skills.length <=
      (c === "rogue" ? 4 : ["bard", "ranger"].includes(c) ? 3 : 2) +
        (race === "half_elf" ? 2 : sub === "variant" ? 1 : 0),
  );
  const kit: Record<string, string> = {
    fighter: "Длинный меч|Кольчуга|Щит",
    cleric: "Булава|Кольчужная рубаха|Щит|Амулет",
    wizard: "Боевой посох|Книга заклинаний|Кристалл",
    rogue: "Рапира|Кожаный|Воровские инструменты",
    barbarian: "Секира|Ручной топор",
    bard: "Рапира|Кожаный|Лютня",
    ranger: "Длинный лук|Стрелы (20)|Кожаный",
    monk: "Короткий меч|Дротик",
    sorcerer: "Кинжал|Кристалл",
    warlock: "Арбалет, лёгкий|Кожаный|Кристалл",
    paladin: "Длинный меч|Щит|Кольчуга|Амулет",
    druid: "Боевой посох|Кожаный|Щит",
  };
  let gold =
    (
      {
        monk: 12.5,
        barbarian: 50,
        druid: 50,
        wizard: 100,
        sorcerer: 75,
        rogue: 100,
        warlock: 100,
      } as Record<string, number>
    )[c] ?? 125;
  const set =
    input.kit === "gold"
      ? (input.gear ?? [])
      : kit[c]!.split("|")
          .map((s, i) =>
            i || input.kit === "a"
              ? s
              : ["fighter", "paladin", "ranger"].includes(c)
                ? "Двуручный меч"
                : "Кинжал",
          )
          .concat("Набор путешественника");
  const inventory = set.map((key, i) => {
    const t = l.equipment.find((v) =>
      input.kit === "gold" ? v.id === key : v.nameRu === key,
    );
    ensure(t);
    gold -= t.costGp;
    return instance(t, id + "_" + i, t.category === "ammunition" ? 20 : 1);
  });
  const h = firstLevel(
    id,
    input.name,
    race,
    sub,
    c,
    input.backgroundId,
    a,
    trained as (keyof typeof SKILL_TO_ABILITY)[],
    inventory,
    l.equipment,
    subclassId,
  );
  if (input.kit === "gold") {
    ensure(gold >= 0, "Недостаточно золота");
    h.currency.gp = Math.floor(gold);
    h.currency.cp = Math.round((gold % 1) * 100);
  }

  if (race === "dragonborn")
    h.damageResistances.push({
      type: ["black", "copper"].includes(sub)
        ? "acid"
        : ["silver", "white"].includes(sub)
          ? "cold"
          : sub === "green"
            ? "poison"
            : ["blue", "bronze"].includes(sub)
              ? "lightning"
              : "fire",
    });
  h.alignment = input.alignment;
  h.personality.campaignHook = input.hook;
  h.personality.traits = [input.traits ?? ""];
  h.moduleExtensions = { portrait: input.portrait ?? 0 };
  h.controlMode = input.ai ? "player_combat_ai_rp" : "player_full";
  for (const id of new Set(input.spells)) {
    const s = l.spells.find((x) => x.id === id);
    ensure(
      s &&
        s.level <= 1 &&
        s.classes.includes(c) &&
        casting[c] &&
        c !== "ranger" &&
        c !== "paladin",
    );
    if (!s.level) h.spellcasting.knownCantripIds.push(id);
    else {
      h.spellcasting.knownSpellIds.push(id);
      h.spellcasting.preparedSpellIds.push(id);
    }
  }
  const capacity = startingSpells(c),
    book = h.spellcasting;
  ensure(
    book.knownCantripIds.length <= capacity.cantrips &&
      book.knownSpellIds.length <= capacity.spells,
    "Проверьте количество заклинаний и заговоров",
  );
  if (["wizard", "cleric", "druid"].includes(c)) {
    const limit = Math.max(1, 1 + mod(h.abilities[casting[c]!]));
    if (c === "wizard")
      book.preparedSpellIds = book.preparedSpellIds.slice(0, limit);
    else
      ensure(
        book.preparedSpellIds.length <= limit,
        "Слишком много подготовленных заклинаний",
      );
  } else book.preparedSpellIds = [];
  if (subclassId === "life_domain")
    h.spellcasting.alwaysPreparedSpellIds = l.spells
      .filter((s) => ["Благословение", "Лечение ран"].includes(s.nameRu))
      .map((s) => s.id);
  if (sub === "variant") {
    ensure(input.featId, "Выберите черту");
    const old = mod(h.abilities.CON);
    acquire(h, l, input.featId, input);
    h.maxHp += mod(h.abilities.CON) - old;
    h.currentHp = h.maxHp;
    recalculate(h, l.equipment);
  }
  if (h.featIds.includes("feat_18")) h.currentHp = h.maxHp += 2;
  if (subclassId === "sorcerer_path_1") h.currentHp = h.maxHp += 1;
  features(h);
  return h;
}
export type LevelChoice = FeatOptions & {
  classId: string;
  subclassId?: string;
  asi?: AbilityKey[];
  featId?: string;
  rollHp?: boolean;
  spells?: string[];
};
export function levelUp(
  h: Hero,
  l: Library,
  r: SeededRng,
  choice: LevelChoice,
  allowed: number,
) {
  const { classId: id, asi, featId } = choice;
  ensure(
    h.totalLevel < Math.min(10, allowed) && l.classes.some((c) => c.id === id),
    "Недостаточно опыта",
  );
  let c = h.classes.find((c) => c.classId === id);
  if (!c) {
    ensure(
      [...h.classes.map((c) => c.classId), id].every((k) => eligible(h, k)),
      "Не выполнены требования мультиклассирования",
    );
    c = { classId: id, level: 0 };
    h.classes.push(c);
  }
  const die = diceSize[id]!,
    n = ++c.level;
  if (n === subclassAt(id)) {
    ensure(
      l.subclasses.some((s) => s.id === choice.subclassId && s.classId === id),
      "Выберите подкласс",
    );
    c.subclassId = choice.subclassId;
  }
  const con = mod(h.abilities.CON);
  if (asiAt(id, n)) {
    ensure(!!asi !== !!featId);
    if (asi) {
      ensure(asi.length === 2);
      for (const k of asi) ensure(++h.abilities[k] <= 20);
    }
    if (featId) {
      ensure(
        l.feats.some((t) => t.id === featId) && !h.featIds.includes(featId),
      );
      acquire(h, l, featId, choice);
    }
  } else ensure(!asi && !featId);
  const gain =
    Math.max(
      1,
      (choice.rollHp ? r.nextInt(1, die) : die / 2 + 1) + mod(h.abilities.CON),
    ) +
    Number(h.subraceId === "hill") +
    Number(c.subclassId === "sorcerer_path_1") +
    2 * Number(h.featIds.includes("feat_18")) +
    (mod(h.abilities.CON) - con + 2 * Number(featId === "feat_18")) *
      h.totalLevel;
  h.totalLevel++;
  h.proficiencyBonus = pb(h.totalLevel);
  h.maxHp += gain;
  if (h.currentHp > 0) h.currentHp += gain;
  let pool = h.hitDice.find((p) => p.dieSize === die);
  if (!pool) {
    pool = { dieSize: die, total: 0, remaining: 0 };
    h.hitDice.push(pool);
  }
  pool.total++;
  pool.remaining++;
  h.featureIds.push(id + "_" + n);
  features(h);
  slots(h);
  recalculate(h, l.equipment);
  for (const sid of choice.spells ?? []) {
    const s = l.spells.find((s) => s.id === sid);
    ensure(
      s &&
        s.classes.includes(id) &&
        s.level <=
          Math.max(
            h.spellcasting.pactMagic?.slotLevel ?? 0,
            h.spellcasting.slots.length,
          ),
    );
    const list = s.level
      ? h.spellcasting.knownSpellIds
      : h.spellcasting.knownCantripIds;
    if (!list.includes(sid)) list.push(sid);
    if (
      s.level &&
      ["cleric", "druid", "paladin", "wizard"].includes(id) &&
      !h.spellcasting.preparedSpellIds.includes(sid) &&
      h.spellcasting.preparedSpellIds.length <
        Math.max(
          1,
          mod(h.abilities[casting[id]!]) +
            Math.floor(n / (id === "paladin" ? 2 : 1)),
        )
    )
      h.spellcasting.preparedSpellIds.push(sid);
  }
}
