import {
  conditions,
  type SpellTemplate,
  type ItemTemplate,
  type WeaponProperty,
} from "@chronicle/shared";
import {
  source,
  parts,
  key,
  title,
  save,
  damage,
  dice,
  requireEntry,
} from "./common";
const phb = source("Player"),
  range = (a: number, b: number) => phb.slice(a - 1, b).join("\n");
const matches = (s: string, re: RegExp) => s.match(re)?.[1]?.trim() ?? "";
const raceNames =
  "ДВАРФ ЭЛЬФ ПОЛУРОСЛИК ЧЕЛОВЕК ДРАКОНОРОЖДЁННЫЙ ГНОМ ПОЛУЭЛЬФ ПОЛУОРК ТИФЛИНГ".split(
    " ",
  );
const classNames =
  "БАРД ВАРВАР ВОИН ВОЛШЕБНИК ДРУИД ЖРЕЦ КОЛДУН МОНАХ ПАЛАДИН ПЛУТ СЛЕДОПЫТ ЧАРОДЕЙ".split(
    " ",
  );
function entries(names: string[], ids: string) {
  const sections = parts(
    range(613, 5149),
    new RegExp(
      "^## (?=(?:" + [...raceNames, ...classNames].join("|") + ") *$)",
      "gm",
    ),
  );
  return names.map((n, i) => {
    const { descriptionRu } = requireEntry(
      sections.find((s) => s.nameRu === n),
      n,
    );
    const progression = descriptionRu
      .split("\n")
      .filter((t) => /^\|\s*\d+\s*\|\s*\+\d\s*\|/.test(t))
      .slice(0, 20)
      .map((t) =>
        t
          .split("|")
          .slice(1, -1)
          .map((s) => s.trim()),
      );
    return {
      id: ids.split(" ")[i]!,
      nameRu: title(n),
      descriptionRu,
      progression,
    };
  });
}
export const races = entries(
  raceNames,
  "dwarf elf halfling human dragonborn gnome half_elf half_orc tiefling",
);
export const classes = entries(
  classNames,
  "bard barbarian fighter wizard druid cleric warlock monk paladin rogue ranger sorcerer",
);
export const subclasses = classes.flatMap((c) =>
  parts(
    c.descriptionRu,
    /^#{3,4} (?=(?:Коллегия (?:доблести|знаний)|Наследие драконьей крови|Дикая магия|ДОМЕН [А-Я]+|КРУГ (?:ЗЕМЛИ|ЛУНЫ)|Чемпион|Мастер боевых искусств|Мистический рыцарь|Архифея|Исчадие|Великий Древний|Путь (?:открытой ладони|тени|четырёх стихий|берсерка|тотемного воина)|Клятва (?:Преданности|Древних|Мести)|ОХОТНИК|ПОВЕЛИТЕЛЬ ЗВЕРЕЙ|Вор|Убийца|Мистический ловкач|Школа .+) *$)/gm,
  ).map((s, i) => ({
    ...s,
    id: s.nameRu === "ДОМЕН ЖИЗНИ" ? "life_domain" : c.id + "_path_" + (i + 1),
    classId: c.id,
    nameRu: title(s.nameRu),
  })),
);
export const backgrounds = parts(range(5150, 6246), /^## /gm)
  .slice(5)
  .map((s, i) => ({
    ...s,
    id: "acolyte charlatan criminal entertainer folk_hero guild_artisan hermit noble outlander sage sailor soldier urchin".split(
      " ",
    )[i]!,
  }));
export const feats = parts(range(7133, 7633), /^### (?=[А-ЯЁ ]+\s*$)/gm).map(
  (s, i) => ({ ...s, id: "feat_" + (i + 1), nameRu: title(s.nameRu) }),
);
export const effects = parts(range(14872, 14982), /^## /gm).map((s) => ({
  ...s,
  nameRu: title(s.nameRu),
  id: requireEntry(
    Object.keys(conditions).find((k) =>
      key(s.nameRu).startsWith(key(conditions[k as keyof typeof conditions])),
    ),
    s.nameRu,
  ),
  stages: [...s.descriptionRu.matchAll(/^\| [1-6] \| (.*?) \|/gm)].map(
    (m) => m[1],
  ),
}));
const schools: Record<string, SpellTemplate["school"]> = {
  ограждение: "abjuration",
  вызов: "conjuration",
  прорицание: "divination",
  очарование: "enchantment",
  воплощение: "evocation",
  иллюзия: "illusion",
  некромантия: "necromancy",
  преобразование: "transmutation",
};
function spellData() {
  const lists = new Map<string, string[]>();
  let caster = "";
  for (const t of phb.slice(8923, 9998)) {
    if (t.startsWith("## Заклинания "))
      caster = requireEntry(
        classes.find((c) =>
          key(t).endsWith(
            key(c.nameRu).replace(/й$/, "") + (c.id === "sorcerer" ? "я" : "а"),
          ),
        ),
        t,
      ).id;
    if (t.startsWith("- ")) {
      const name = key(t.slice(2)).replace(
        "нистулова ложная аура",
        "нистулова ложная магия",
      );
      lists.set(name, [...new Set([...(lists.get(name) ?? []), caster])]);
    }
  }
  return parts(range(10000, 14871), /^### /gm).map(
    ({ nameRu, descriptionRu: s }, i): SpellTemplate & { active: boolean } => {
      const level = Number(
        s.match(/^\*(\d)/)?.[1] ?? 0,
      ) as SpellTemplate["level"];
      const school = matches(s, /^\*[^,]+, ([а-яё]+)/);
      const field = (n: string) => matches(s, new RegExp(n + ":\\*\\* *(.*)"));
      const castingTime = field("Время накладывания"),
        durationTextRu = field("Длительность"),
        range = field("Дистанция"),
        comp = field("Компоненты"),
        letters = comp.split("(")[0]!;
      const [descriptionRu = "", higherLevelsRu] = s
        .split("\n")
        .slice(5)
        .join(" ")
        .replace(/---\s*$/, "")
        .trim()
        .split(/На больших уровнях[.:]/);
      const roll = matches(descriptionRu, /(\d+к\d+(?:\s*[+−-]\s*\d+)?)/),
        heals = /восстан[а-яё]* [^.]{0,40}хит/iu.test(descriptionRu);
      const shape = (descriptionRu + " " + range).match(
        /(\d+)-футов[а-яё]* (конус|сфер|куб|лини|цилиндр)|(?:радиусом|длиной|с ребром) (\d+) фут/iu,
      );
      const damageFormula =
        roll && !heals && /урон/i.test(descriptionRu) ? dice(roll) : undefined;
      const extra = matches(higherLevelsRu ?? "", /(\d+к\d+)/);
      return {
        id: "spell_" + (i + 1),
        nameRu,
        level,
        school: requireEntry(schools[school], nameRu),
        classes: requireEntry(lists.get(key(nameRu)), nameRu),
        castingTime,
        actionCost: /бонус/.test(castingTime)
          ? "bonus_action"
          : /реакци/.test(castingTime)
            ? "reaction"
            : /10 минут/.test(castingTime)
              ? "ten_minutes"
              : /минут/.test(castingTime)
                ? "minute"
                : /час/.test(castingTime)
                  ? "hour"
                  : "action",
        rangeFeet: /На себя|Личная|Персональная|Само|на себя/.test(range)
          ? "self"
          : /Касание/i.test(range)
            ? "touch"
            : /зрения/.test(range)
              ? "sight"
              : /\d/.test(range)
                ? parseInt(range) * (/мил/.test(range) ? 5280 : 1)
                : "unlimited",
        components: {
          verbal: letters.includes("В"),
          somatic: letters.includes("С"),
          material: letters.includes("М"),
          materialDescriptionRu: matches(comp, /\((.*)\)/) || undefined,
          materialCostGp:
            Number(matches(comp, /([\d ]+) зм/).replaceAll(" ", "")) ||
            undefined,
          materialConsumed: /расходу/.test(comp),
        },
        ritual: s.split("\n")[0]!.includes("ритуал"),
        concentration: /концентрац/i.test(durationTextRu),
        durationTextRu,
        active: level <= 5,
        resolutionMode:
          damageFormula ||
          heals ||
          /^(Щит|Благословение|Усыпление|Доспехи мага|Свет|Паутина|Невидимость)$/.test(
            nameRu,
          )
            ? "deterministic_engine"
            : "hybrid_ai_adjudicated",
        aoe: shape
          ? {
              shape:
                shape[2] === "конус"
                  ? "cone"
                  : shape[2] === "куб" || /ребром/.test(shape[0])
                    ? "cube"
                    : shape[2] === "лини"
                      ? "line"
                      : shape[2] === "цилиндр"
                        ? "cylinder"
                        : "sphere",
              sizeFeet: Number(shape[1] ?? shape[3]),
            }
          : undefined,
        attackType: /дальнобойную атаку заклинанием/i.test(descriptionRu)
          ? "ranged_spell"
          : /рукопашную атаку заклинанием/i.test(descriptionRu)
            ? "melee_spell"
            : undefined,
        saveAbility: save(descriptionRu),
        saveHalfOnSuccess: /половин/.test(descriptionRu),
        damageFormula,
        damageType: damageFormula
          ? damage(descriptionRu.split(/урон[а-яё]*/iu)[1]?.slice(0, 40) ?? "")
          : undefined,
        healingFormula: heals && roll ? dice(roll) : undefined,
        upcastScaling: extra ? { extraDicePerSlot: dice(extra) } : undefined,
        descriptionRu,
        higherLevelsRu,
        sourceBook: "PHB",
      };
    },
  );
}
export const spells = spellData();
export function equipmentData() {
  let group = "",
    kind = "";
  const items: ItemTemplate[] = [];
  for (const row of phb.slice(6246, 7132)) {
    if (!row.startsWith("|")) continue;
    const [nameRu = "", cost = "", v = "", w = "", prop = "", weight = ""] = row
      .split("|")
      .slice(1, -1)
      .map((v) => v.trim());
    if (cost === "Стоимость") {
      kind = v.includes("Класс")
        ? "armor"
        : v === "Урон"
          ? "weapon"
          : v === "Вес"
            ? "gear"
            : "";
      group = "";
      continue;
    }
    if (nameRu.startsWith("**")) {
      group = nameRu;
      continue;
    }
    if (!kind || !/\d+ [мсзэ]м/.test(cost)) continue;
    const num = (s: string) =>
      parseFloat(s.replace(",", ".").replaceAll(" ", "")) || 0;
    const item: ItemTemplate = {
      id: "gear_" + (items.length + 1),
      nameRu,
      category:
        kind === "gear"
          ? /стрел|болты/i.test(nameRu)
            ? "ammunition"
            : "gear"
          : kind === "armor"
            ? nameRu === "Щит"
              ? "shield"
              : "armor"
            : "weapon",
      rarity: "common",
      costGp:
        num(cost) *
        (/мм/.test(cost)
          ? 0.01
          : /см/.test(cost)
            ? 0.1
            : /эм/.test(cost)
              ? 0.5
              : 1),
      weightLb: num(kind === "gear" ? v : kind === "weapon" ? w : weight),
      requiresAttunement: false,
      isMagical: false,
      descriptionRu: row
        .split("|")
        .filter(Boolean)
        .map((t) => t.trim())
        .join(" · "),
      sourceBook: "PHB",
    };
    if (kind === "weapon") {
      const tags: Record<string, WeaponProperty> = {
        боеприпас: "ammunition",
        фехтов: "finesse",
        тяжел: "heavy",
        легк: "light",
        перезар: "loading",
        досяга: "reach",
        особ: "special",
        метатель: "thrown",
        двуруч: "two_handed",
        универс: "versatile",
      };
      const r = prop.match(/(\d+)\/(\d+)/);
      item.weaponData = {
        proficiencyGroup: group.includes("Простое")
          ? group.includes("рукопаш")
            ? "simple_melee"
            : "simple_ranged"
          : group.includes("рукопаш")
            ? "martial_melee"
            : "martial_ranged",
        damageDice: dice(v.match(/\d+к\d+|\d+/)?.[0] ?? "0"),
        damageType: damage(v) ?? "bludgeoning",
        properties: Object.entries(tags)
          .filter(([k]) => key(prop).includes(k))
          .map(([, v]) => v),
        normalRangeFt: r ? +r[1]! : undefined,
        maxRangeFt: r ? +r[2]! : undefined,
        versatileDice: prop.match(/\d+к\d+/)?.[0]?.replace("к", "d"),
      };
    }
    if (kind === "armor")
      item.armorData = {
        armorClassCategory: group.includes("Лёгк")
          ? "light"
          : group.includes("Сред")
            ? "medium"
            : group.includes("Щит")
              ? "shield"
              : "heavy",
        baseAc: parseInt(v) || 2,
        dexCap: group.includes("Сред")
          ? 2
          : group.includes("Лёгк")
            ? undefined
            : 0,
        minStrength: Number(w.match(/\d+/)?.[0]) || undefined,
        stealthDisadvantage: prop.includes("Помеха"),
      };
    items.push(item);
  }
  return items;
}
export const equipment = equipmentData();
for (const m of range(6684, 6698).matchAll(
  /^\*\*(Набор [^(]+) \((\d+) зм\)\.\*\* (.+)$/gm,
))
  equipment.push({
    id: "pack_" + (equipment.length + 1),
    nameRu: m[1]!,
    descriptionRu: m[3]!,
    sourceBook: "PHB",
    category: "gear",
    costGp: +m[2]!,
    isMagical: false,
    requiresAttunement: false,
    weightLb: 0,
    rarity: "common",
  });
for (const s of spells) {
  if (s.nameRu === "Молния")
    s.aoe = { shape: "line", sizeFeet: 100, widthFeet: 5 };
  if (s.nameRu === "Паутина") {
    s.aoe = { shape: "cube", sizeFeet: 20 };
    delete s.damageFormula;
    s.appliesConditions = ["restrained"];
  }
  if (s.nameRu === "Усыпление") {
    delete s.damageFormula;
    s.aoe = { shape: "sphere", sizeFeet: 20 };
  }
}

const controls: Record<
  string,
  NonNullable<SpellTemplate["appliesConditions"]>
> = {
  "Удержание личности": ["paralyzed"],
  "Удержание чудовища": ["paralyzed"],
  Опутывание: ["restrained"],
  "Гипнотический узор": ["charmed", "incapacitated"],
  "Глухота/слепота": ["blinded"],
  "Жуткий смех Таши": ["prone", "incapacitated"],
  Страх: ["frightened"],
  "Ядовитый луч": ["poisoned"],
  "Слепящая кара": ["blinded"],
  Изгнание: ["incapacitated"],
};
for (const spell of spells) {
  const n = spell.nameRu;
  const effects = controls[n];
  if (effects?.length) {
    spell.appliesConditions = effects;
    spell.resolutionMode = "deterministic_engine";
  }
  if (["Огонь фей", "Опутывание", "Гипнотический узор"].includes(n))
    spell.aoe = {
      shape: "cube",
      sizeFeet: n === "Гипнотический узор" ? 30 : 20,
    };
  if (n === "Страх") spell.aoe = { shape: "cone", sizeFeet: 30 };
  if (n === "Духовные стражи") spell.aoe = { shape: "sphere", sizeFeet: 15 };
  if (n === "Туманное облако") spell.aoe = { shape: "sphere", sizeFeet: 20 };
  if (
    [
      "Благословение",
      "Порча",
      "Волшебная стрела",
      "Удержание личности",
      "Невидимость",
    ].includes(n)
  )
    spell.upcastScaling = { extraTargetsPerSlot: 1 };
  if (
    [
      "Щит веры",
      "Порча",
      "Огонь фей",
      "Туманный шаг",
      "Доспех Агатиса",
      "Дубовая кора",
      "Малое восстановление",
      "Поиск ловушек",
      "Опознание",
      "Обнаружение магии",
      "Обнаружение добра и зла",
      "Уход за умирающим",
      "Высшая невидимость",
      "Туманное облако",
      "Ускорение",
      "Защита от оружия",
    ].includes(n)
  )
    spell.resolutionMode = "deterministic_engine";
  if (n === "Туманный шаг") spell.rangeFeet = 30;
  if (n === "Поиск скакуна") spell.resolutionMode = "hybrid_ai_adjudicated";
  const dur = spell.durationTextRu.match(/(\d+) (раунд|минут|час)/);
  if (dur)
    spell.durationRounds =
      Number(dur[1]) * (dur[2] === "час" ? 600 : dur[2] === "минут" ? 10 : 1);
}
