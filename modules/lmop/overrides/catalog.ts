import {
  firstLevel,
  instance,
  type CharacterSheet,
  type ItemTemplate,
  type SkillKey,
} from "@chronicle/shared";
import {
  book,
  requireEntry,
  scores,
  key,
} from "../../../packages/compiler/src/parsers/common";
import {
  equipment,
  spells,
} from "../../../packages/compiler/src/parsers/phbParser";
import { defragmentSmallCaps } from "../../../packages/compiler/src/parsers/lmopNormalizer";
import fs from "node:fs";
const find = (name: string) =>
  requireEntry(
    equipment.find((t) => key(t.nameRu) === key(name)),
    name,
  );
export const spell = (name: string) =>
  requireEntry(
    spells.find((t) => key(t.nameRu) === key(name)),
    name,
  ).id;
const data = book("prilozhenie-a-magicheskie-predmety").split("\n");
const spec = fs
  .readFileSync("spec/04_CHARACTER_CREATION_AND_PROGRESSION.md", "utf8")
  .split("## 4.4.")[1]!
  .split(/^### \d+\. /gm)
  .slice(1);
export const heroes = spec.map((block, i) => {
  const [id, race, sub, cls, bg, alignment] = [
    "thorgrim dwarf hill cleric soldier NG",
    "roland human standard fighter folk_hero LG",
    "gareth human standard fighter noble LN",
    "milo halfling lightfoot rogue criminal CN",
    "aelarion elf high wizard acolyte CG",
  ][i]!.split(" ");
  const gear = [
    "Боевой молот|Ручной топор|Кольчуга|Щит|Амулет|Набор священника",
    "Длинный лук|Двуручный меч|Кожаный|Стрелы (20)|Набор путешественника",
    "Секира|Метательное копьё|Кольчуга|Кольцо-печатка|Одежда, отличная",
    "Короткий меч|Короткий лук|Кинжал|Кожаный|Воровские инструменты|Набор взломщика|Стрелы (20)",
    "Короткий меч|Боевой посох|Кристалл|Книга заклинаний|Набор учёного",
  ][i]!;
  const stats = [
    ...block
      .split("Характеристики:**")[1]!
      .split("\n")[0]!
      .matchAll(/([А-Я]{3}) (\d+)/g),
  ].map((m) => +m[2]!);
  const prof = [
    "athletics intimidation medicine religion",
    "animal_handling survival perception athletics",
    "history persuasion athletics intimidation",
    "deception stealth acrobatics investigation perception sleight_of_hand",
    "insight religion arcana history perception",
  ][i]!.split(" ") as SkillKey[];
  const h = firstLevel(
    id!,
    block.split(" — ")[0]!,
    race!,
    sub!,
    cls!,
    bg!,
    scores(stats),
    prof,
    gear
      .split("|")
      .map((n, j) =>
        instance(
          find(n),
          id + "_" + j,
          n === "Кинжал"
            ? 2
            : n === "Метательное копьё"
              ? 3
              : n === "Стрелы (20)"
                ? 20
                : 1,
        ),
      ),
    equipment,
    i === 0 ? "life_domain" : undefined,
  );
  h.isPregen = true;
  h.pregenId = h.id;
  h.alignment = alignment as CharacterSheet["alignment"];
  h.personality.campaignHook = block.match(/«(.+)»/)![1]!;
  h.personality.voiceStyleHintForAi = block
    .split("Голос для ИИ:** ")[1]!
    .split("\n")[0]!;
  h.moduleExtensions = { campaignHook: h.personality.campaignHook };
  if (i === 1) h.featureIds.push("archery");
  if (i === 2) {
    h.calculatedAc++;
    h.featureIds.push("defense");
  }
  if (i === 3) {
    h.skillProficiencies.stealth = 2;
    h.featureIds.push("sneak_attack", "lucky", "tools_expertise");
  }
  const b = h.spellcasting;
  if (i === 0) {
    b.knownCantripIds = [
      "Священное пламя",
      "Уход за умирающим",
      "Чудотворство",
    ].map(spell);
    b.alwaysPreparedSpellIds = ["Благословение", "Лечение ран"].map(spell);
    b.preparedSpellIds = [
      "Направленный снаряд",
      "Щит веры",
      "Убежище",
      "Обнаружение магии",
    ].map(spell);
  }
  if (i === 4) {
    b.knownCantripIds = [
      "Луч холода",
      "Огненный снаряд",
      "Свет",
      "Волшебная рука",
    ].map(spell);
    b.knownSpellIds = [
      "Волшебная стрела",
      "Доспехи мага",
      "Огненные ладони",
      "Усыпление",
      "Обнаружение магии",
      "Щит",
    ].map(spell);
    b.preparedSpellIds = b.knownSpellIds.filter((_, i) => ![1, 4].includes(i));
  }
  return h;
});
const starts = [65, 80, 88, 97, 102, 109, 116, 133, 148, 166, 188, 197, 207],
  ends = [72, 82, 88, 98, 103, 110, 118, 142, 162, 179, 189, 198, 215];
export const items = starts.map((start, i): ItemTemplate => {
  const nameRu =
    "Доспехи +1|Зелье жизненной энергии|Зелье лечения|Зелье невидимости|Зелье полёта|Кольцо защиты|Оружие +1|Палочка волшебных стрел|Посох защиты|Посох паука|Рукавицы силы огра|Сапоги ходьбы и прыжков|Свиток заклинания".split(
      "|",
    )[i]!;
  const t: ItemTemplate = {
    id: "armor_plus vitality healing invisibility flight protection weapon_plus missile_wand defense_staff spider_staff power_gloves striding_boots scroll".split(
      " ",
    )[i]!,
    nameRu,
    sourceBook: "MODULE",
    descriptionRu: defragmentSmallCaps(
      data.slice(start - 1, ends[i]).join("\n"),
    ).replaceAll("\n", " "),
    isMagical: true,
    costGp: i === 2 ? 50 : 0,
    weightLb: i === 8 ? 3 : i === 9 ? 6 : 0,
    category:
      i === 0
        ? "armor"
        : i < 5
          ? "potion"
          : i === 5
            ? "ring"
            : i === 6
              ? "weapon"
              : i === 7
                ? "wand"
                : i < 10
                  ? "staff"
                  : i === 12
                    ? "scroll"
                    : "wondrous",
    rarity:
      i === 2
        ? "common"
        : [0, 5, 8, 9].includes(i)
          ? "rare"
          : [1, 3, 4].includes(i)
            ? "very_rare"
            : "uncommon",
    requiresAttunement: [5, 8, 9, 10, 11].includes(i),
  };
  if (i === 0) t.armorData = { ...find("Кираса").armorData!, magicAcBonus: 1 };
  if (i === 1)
    t.consumableEffect = {
      removeExhaustionAndDiseases: true,
      maximizeHitDiceHours: 24,
    };
  if (i === 2) t.consumableEffect = { healingDice: "2d4+2" };
  if (i === 3)
    t.consumableEffect = { grantCondition: "invisible", durationMinutes: 60 };
  if (i === 4)
    t.consumableEffect = { grantFlySpeedEqualWalk: true, durationMinutes: 60 };
  if (i === 5) t.passiveBonuses = { acBonus: 1, saveBonus: 1 };
  if (i === 6)
    t.weaponData = {
      ...find("Длинный меч").weaponData!,
      magicAttackBonus: 1,
      magicDamageBonus: 1,
    };
  if (i >= 7 && i <= 9)
    t.charges = {
      max: i === 7 ? 7 : 10,
      rechargeDice: i === 7 ? "1d6+1" : "1d6+4",
      rechargeTiming: i === 9 ? "dusk" : "dawn",
      destroyOnLastChargeRoll1: i !== 7,
      spellsGranted: [
        ["Волшебная стрела"],
        ["Доспехи мага", "Щит"],
        ["Паук", "Паутина"],
      ][i - 7]!.map((n, j) => ({
        spellId: spell(n),
        chargeCost: j + 1,
        fixedSaveDc: n === "Паутина" ? 15 : undefined,
        requiresClassSpellList: i !== 7,
      })),
    };
  if (i === 8) t.passiveBonuses = { acBonus: 1 };
  if (i === 9)
    t.weaponData = {
      ...find("Боевой посох").weaponData!,
      extraDamageDice: "1d6",
      extraDamageType: "poison",
    };
  if (i === 10) t.passiveBonuses = { setAbilityScore: { STR: 19 } };
  if (i === 11) t.passiveBonuses = { minWalkSpeed: 30, jumpMultiplier: 3 };
  return t;
});
export const variants: ItemTemplate[] = [
  ...["Длинный меч", "Боевой топор", "Булава"].map((n, i): ItemTemplate => ({
    ...items[6]!,
    id: ["talon", "hew", "lightbringer"][i]!,
    nameRu: ["Коготь", "Хеве", "Светоносный"][i]!,
    weaponData: {
      ...find(n).weaponData!,
      magicAttackBonus: 1,
      magicDamageBonus: 1,
      extraDamageCondition: i === 1 ? "plant" : i === 2 ? "undead" : undefined,
      extraDamageDice: i === 2 ? "1d6" : undefined,
      extraDamageType: i === 2 ? "radiant" : undefined,
    },
  })),
  { ...items[0]!, nameRu: "Драконий страж", id: "dragonguard" },
];

export const portraits: Record<string, string> = {
  twig_blight: "art_prilozhenie_b_kustik.jpg",
  giant_spider: "art_glava_2_pauki.jpg",
  grick: "art_glava_3_grik.jpg",
  doppelganger: "art_prilozhenie_b_doppelganger.jpg",
  bugbear: "art_prilozhenie_b_medvezhatnik.jpg",
  green_dragon: "art_glava_3_venomfang.jpg",
  spider_mage: "art_glava_4_nezznar_chyornyy_pauk.jpg",
  nothic: "art_prilozhenie_b_notik.jpg",
  ogre: "art_prilozhenie_b_ogr.jpg",
  flameskull: "art_glava_4_pylayushchiy_cherep.jpg",
  owlbear: "art_glava_3_sovomed.jpg",
  ghoul: "art_glava_4_upyr.jpg",
  hobgoblin: "art_glava_3_hobgoblin.jpg",
};
