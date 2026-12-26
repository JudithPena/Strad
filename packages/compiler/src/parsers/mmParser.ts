import {
  types,
  scores,
  key,
  source,
  dice,
  damage,
  save,
  requireEntry,
  book,
} from "./common";
import { defragmentSmallCaps } from "./lmopNormalizer";
import {
  skills,
  type MonsterTemplate as Monster,
  type MonsterAction,
  type DamageDefense,
  type CreatureType,
  type Alignment,
} from "@chronicle/shared";
const creatures: Record<string, CreatureType> = {
  гуманоид: "humanoid",
  дракон: "dragon",
  монстр: "monstrosity",
  исчадие: "fiend",
  нежить: "undead",
  элементаль: "elemental",
  конструкт: "construct",
  аберрация: "aberration",
  великан: "giant",
  растение: "plant",
  зверь: "beast",
  небожитель: "celestial",
  фея: "fey",
  слизь: "ooze",
};
function action(
  nameRu: string,
  descriptionRu: string,
  category: MonsterAction["category"],
  index: number,
): MonsterAction {
  const a: MonsterAction = {
    nameRu,
    descriptionRu,
    category,
    id: category + "_" + index,
  };
  const m = dice(descriptionRu).match(/([+-]\d+)dпопаданию/),
    hit = descriptionRu.split(/Попадание[:.]/i)[1] ?? "",
    d = hit.match(/\((\d+к\d+(?:\s*[+−–-]\s*\d+)?)\)/),
    range = descriptionRu.match(/(\d+)\/(\d+)/),
    ability = save(descriptionRu),
    dc = Number(descriptionRu.match(/Сл (\d+)/)?.[1]);
  if (m && hit)
    a.attack = {
      kind: /или дальнобой/i.test(descriptionRu)
        ? "melee_or_ranged_weapon"
        : /альнобой/.test(descriptionRu)
          ? "ranged_weapon"
          : "melee_weapon",
      toHit: +m[1]!,
      reachFt: Number(descriptionRu.match(/досягаемость (\d+)/)?.[1] ?? 5),
      normalRangeFt: range ? +range[1]! : undefined,
      maxRangeFt: range ? +range[2]! : undefined,
      damageDice: d ? dice(d[1]!) : (hit.match(/\d+/)?.[0] ?? "1"),
      damageType: damage(hit.slice(0, 60)) ?? "bludgeoning",
      onHitSave: ability && dc ? { ability, dc } : undefined,
    };
  if (!m && ability && dc)
    a.saveAbilityAction = {
      ability,
      dc,
      damageDice: descriptionRu.match(/(\d+к\d+)/)?.[1]?.replace("к", "d"),
      damageType: damage(descriptionRu),
      halfOnSuccess: descriptionRu.includes("половин"),
    };
  if (/ерезарядка/.test(nameRu))
    a.recharge = {
      minRoll: Number(nameRu.match(/перезарядка (\d)/i)?.[1] ?? 6),
      maxRoll: 6,
    };
  return a;
}
function parse(
  id: string,
  nameRu: string,
  header: string,
  text: string,
  mod = false,
): Monster {
  const t = text.replaceAll("*", "").replaceAll("ё", "е").replace(/\s+/g, " ");
  const field = (k: string) =>
    text.replaceAll("*", "").match(new RegExp(k + "\\s+([^\\n]+)", "i"))?.[1] ??
    "";
  const ac = +requireEntry(
      t.match(/Класс Доспеха (\d+)/i)?.[1],
      nameRu + " КД",
    ),
    hp = t.match(/Хиты (\d+)(?: \(([^)]+)\))?/i)!,
    cr = requireEntry(
      t.match(/Опасность (\d+)(?:\/(\d+))? \(([\d ]+) опыта/i),
      nameRu + " опасность",
    );
  const stats = [...t.slice(t.indexOf("ХАР")).matchAll(/(\d+) \([+−–-]?\d+\)/g)]
    .slice(0, 6)
    .map((m) => +m[1]!);
  // Erratum: the printed +7 modifier and 16 hit dice with +112 confirm CON 24.
  if (nameRu === "Планетар" && stats[2] === 54) stats[2] = 24;
  if (stats.length !== 6)
    throw Error(nameRu + " " + stats + " " + t.slice(0, 200));
  const size = header.toLowerCase(),
    creatureType = requireEntry(
      Object.entries(creatures).find(([k]) => size.includes(" " + k))?.[1],
      header,
    );
  const alignment: Alignment = /без миров/.test(size)
    ? "unaligned"
    : /люб/.test(size)
      ? "any"
      : ((
          (/закон/.test(size) ? "L" : /хаот/.test(size) ? "C" : "N") +
          (/добр/.test(size) ? "G" : /зл/.test(size) ? "E" : "N")
        ).replace("NN", "N") as Alignment);
  const defenses = (name: string): DamageDefense[] => {
    const f = key(field(name)).replaceAll("огонь","огн");
    return Object.entries(types)
      .filter(([k]) => f.includes(k))
      .map(([, type]) => ({
        type,
        condition:
          f.includes("немагич") &&
          ["slashing", "piercing", "bludgeoning"].includes(type)
            ? f.includes("сереб")
              ? "nonmagical_nonsilvered"
              : f.includes("адамант")
                ? "nonmagical_nonadamantine"
                : "nonmagical"
            : undefined,
      }));
  };
  const section =
    text.split(/Опасность\**\s+[\d/ ]+\s*\([\d ]+ опыта\)/i)[1] ?? "";
  let category: MonsterAction["category"] = "trait";
  const all: MonsterAction[] = [];
  for (const line of section.split("\n")) {
    if (/^#{3,} (Действия|Реакции|Легендарные действия)/i.test(line)) {
      category = line.includes("Легендар")
        ? "legendary_action"
        : line.includes("Реак")
          ? "reaction"
          : "action";
      continue;
    }
    if (/^#{1,5} |^---/.test(line) && all.length) break;
    const match = line.match(/^\*\*(.+?)\.\*\*\s*(.*)/);
    if (match) all.push(action(match[1]!, match[2]!, category, all.length));
  }
  if (mod) {
    const body = defragmentSmallCaps(section).split(/Действия/i);
    if (body[0]?.trim())
      all.push(action("Особенности", body[0].trim(), "trait", 0));
    const entries = (body[1] ?? "")
      .replace(/\s*\n\./g, ".")
      .split(/\n(?=[А-ЯЁ][а-яё ]{1,32}\.\s*(?:Рукопаш|Дальнобой))/)
      .filter((s) => s.trim());
    for (const e of entries) {
      const flat = e.trim().replace(/\s+/g, " ");
      all.push(
        action(flat.split(".")[0]!.slice(0, 60), flat, "action", all.length),
      );
    }
  }
  const of = (c: MonsterAction["category"]) =>
    all.filter((a) => a.category === c);
  const actions = of("action"),
    reactions = of("reaction");
  const sense = (key: string) =>
    Number(t.match(new RegExp(key + " (\\d+)", "i"))?.[1]) || undefined;
  const skillMap = Object.fromEntries(
    Object.entries(skills).flatMap(([id, name]) => {
      const m = field("Навыки").match(new RegExp(name + " ([+−–-]?\\d+)"));
      return m ? [[id, +dice(m[1]!)]] : [];
    }),
  );
  return {
    id,
    nameRu,
    size: /больш/.test(size)
      ? "large"
      : /огром/.test(size)
        ? "huge"
        : /громад/.test(size)
          ? "gargantuan"
          : /маленьк/.test(size)
            ? "small"
            : /кро[шх]/.test(size)
              ? "tiny"
              : "medium",
    creatureType,
    tags: header.match(/\((.*?)\)/)?.[1]?.split(", ") ?? [],
    alignment,
    ac,
    maxHp: +hp[1]!,
    hpFormula: dice(hp[2] ?? hp[1]!),
    speed: {
      walk: sense("Скорость") ?? 0,
      fly: sense("летая"),
      swim: sense("плавая"),
      climb: sense("лазая"),
    },
    abilities: scores(stats),
    skills: skillMap,
    damageResistances: defenses("Сопротивлени[ея] (?:к )?урону"),
    damageImmunities: defenses("Иммунитеты? к урону"),
    damageVulnerabilities: defenses("Уязвимост[ьи] (?:к )?урону").map(
      (d) => d.type,
    ),
    conditionImmunities: [],
    senses: {
      passivePerception:
        sense("пассивная Внимательность") ??
        10 + Math.floor((stats[4]! - 10) / 2),
      darkvision: sense("т[е ]?мное зрение"),
      blindsight: sense("слепое зрение"),
    },
    languages: field("Языки").split(", "),
    challengeRating: +cr[1]! / Number(cr[2] ?? 1),
    xp: Number(cr[3]!.replaceAll(" ", "")),
    traits: of("trait"),
    actions: actions.length ? actions : reactions.slice(),
    reactions,
    legendaryActions: of("legendary_action"),
    tacticalArchetype:
      creatureType === "dragon"
        ? "boss_dragon"
        : /заклинател/.test(section.slice(0, 800))
          ? "caster"
          : creatureType === "undead"
            ? "undead_controller"
            : ac >= 16
              ? "soldier"
              : "brute",
    sourceBook: mod ? "MODULE" : "MM",
  };
}
const mm = source("Monster");
const anchors = mm.flatMap((t, i) =>
  t.startsWith("**Класс Доспеха**") ? [i] : [],
);
export const monsters = anchors.map((i, j) =>
  parse(
    "mm_" + (j + 1),
    (mm[i - 3] || mm[i - 4]!).replace(/[*#]/g, "").trim(),
    mm[i - 2]!,
    mm.slice(i, anchors[j + 1]).join("\n"),
  ),
);
export function appendix() {
  const lines = book("prilozhenie-b-chudovishcha").split("\n");
  const marks = lines.flatMap((s, i) =>
    s.trim() === "Класс Доспеха" ? [i] : [],
  );
  const ids =
    "twig_blight wolf giant_spider goblin grick doppelganger evil_mage ochre_jelly zombie redbrand stirge cultist bugbear green_dragon spectator spider_mage nothic commoner ogre orc wraith flameskull knight skeleton owlbear ghoul hobgoblin".split(
      " ",
    );
  const names =
    "Ветвистая зараза|Волк|Гигантский паук|Гоблин|Грик|Доппельгангер|Злой маг|Золотистый студень|Зомби|Красноклеймённый головорез|Кровопийца|Культист|Медвежатник|Молодой зелёный дракон|Наблюдатель|Неззнар Чёрный Паук|Нотик|Обыватель|Огр|Орк|Призрак Мормеска|Пылающий череп|Сильдар Холлвинтер|Скелет|Совомед|Упырь|Хобгоблин".split(
      "|",
    );
  return marks.map((i, j) => {
    const nameRu = names[j]!,
      id = ids[j]!,
      text = lines.slice(i, marks[j + 1]).join("\n");
    const base =
      monsters.find((m) => m.nameRu.split(" [")[0] === nameRu) ??
      parse(id, nameRu, lines[i - 1]!, text, true);
    const tacticalArchetype: Monster["tacticalArchetype"] = [1, 3, 10].includes(
      j,
    )
      ? "skirmisher"
      : [0, 2, 4, 5].includes(j)
        ? "ambusher"
        : [6, 14, 15, 16, 21].includes(j)
          ? "caster"
          : [9, 23, 26].includes(j)
            ? "soldier"
            : [12, 18, 19, 24].includes(j)
              ? "brute"
              : base.tacticalArchetype;
    return {
      ...base,
      id,
      nameRu,
      sourceBook: "MODULE" as const,
      tacticalArchetype,
      moraleThresholdHpRatio: j === 13 ? 0.5 : undefined,
      loreSummaryRu: defragmentSmallCaps(text),
    };
  });
}
