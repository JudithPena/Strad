import type {
  CharacterSheet as Hero,
  AbilityScores,
  AbilityKey,
  SkillKey,
  ItemTemplate,
  InventoryItemInstance,
  HitDicePool,
} from "./types";
import { skills } from "./i18n-ru";
export const mod = (s: number) => Math.floor((s - 10) / 2);
export const diceSize: Record<string, HitDicePool["dieSize"]> = {
  fighter: 10,
  barbarian: 12,
  cleric: 8,
  wizard: 6,
  warlock: 8,
  bard: 8,
  rogue: 8,
  sorcerer: 6,
  paladin: 10,
  ranger: 10,
  monk: 8,
  druid: 8,
};
export const casting: Record<string, AbilityKey> = {
  wizard: "INT",
  bard: "CHA",
  paladin: "CHA",
  sorcerer: "CHA",
  warlock: "CHA",
  cleric: "WIS",
  druid: "WIS",
  ranger: "WIS",
};
const saves: Record<string, string> = {
  fighter: "STR CON",
  barbarian: "STR CON",
  cleric: "WIS CHA",
  wizard: "INT WIS",
  warlock: "WIS CHA",
  bard: "DEX CHA",
  rogue: "DEX INT",
  sorcerer: "CON CHA",
  paladin: "WIS CHA",
  ranger: "STR DEX",
  monk: "STR DEX",
  druid: "INT WIS",
};
export function instance(
  template: ItemTemplate,
  instanceId: string,
  quantity = 1,
): InventoryItemInstance {
  return {
    instanceId,
    templateId: template.id,
    nameRu: template.nameRu,
    quantity,
    isIdentified: true,
    isAttuned: false,
    maxCharges: template.charges?.max,
    chargesRemaining: template.charges?.max,
  };
}
export function firstLevel(
  id: string,
  name: string,
  raceId: string,
  subraceId: string,
  classId: string,
  backgroundId: string,
  abilities: AbilityScores,
  training: SkillKey[],
  inventory: InventoryItemInstance[],
  items: ItemTemplate[],
  subclassId?: string,
): Hero {
  const dex = mod(abilities.DEX),
    dieSize = diceSize[classId]!,
    maxHp = dieSize + mod(abilities.CON) + Number(subraceId === "hill"),
    caster = casting[classId],
    bonus = caster ? 2 + mod(abilities[caster]) : 0;
  const levelOne = caster && !["paladin", "ranger"].includes(classId);
  const find = (category: string) =>
    inventory.find(
      (it) => items.find((t) => t.id === it.templateId)?.category === category,
    );
  const armor = find("armor"),
    shield = find("shield"),
    a = items.find((t) => t.id === armor?.templateId)?.armorData;
  const ac =
    (a
      ? a.baseAc + (a.dexCap === 0 ? 0 : Math.min(dex, a.dexCap ?? 10))
      : 10 +
        dex +
        (classId === "monk"
          ? mod(abilities.WIS)
          : classId === "barbarian"
            ? mod(abilities.CON)
            : 0)) + (shield ? 2 : 0);
  const martial = ["fighter", "barbarian", "paladin", "ranger"].includes(
    classId,
  );
  const medium = martial || ["druid", "cleric"].includes(classId);
  const trained = Object.fromEntries(
    Object.keys(skills).map((k) => [
      k,
      training.includes(k as SkillKey) ? 1 : 0,
    ]),
  ) as Hero["skillProficiencies"];
  return {
    id,
    name,
    isProtagonist: false,
    controlMode: "player_full",
    raceId,
    subraceId,
    classes: [{ classId, level: 1, subclassId }],
    backgroundId,
    abilities,
    alignment: "N",
    size: ["halfling", "gnome"].includes(raceId) ? "small" : "medium",
    totalLevel: 1,
    xp: 0,
    proficiencyBonus: 2,
    inspiration: false,
    savingThrowProficiencies: saves[classId]!.split(" ") as AbilityKey[],
    skillProficiencies: trained,
    armorProficiencies: medium
      ? [
          "light",
          "medium",
          "shield",
          ...(["fighter", "paladin"].includes(classId) ||
          subclassId === "life_domain"
            ? ["heavy"]
            : []),
        ]
      : ["rogue", "bard", "warlock"].includes(classId)
        ? ["light"]
        : [],
    weaponProficiencies: martial ? ["simple", "martial"] : ["simple"],
    toolProficiencies: classId === "rogue" ? ["Воровские инструменты"] : [],
    languages: [
      "Общий",
      ...(["elf", "half_elf"].includes(raceId)
        ? ["Эльфийский"]
        : raceId === "dwarf"
          ? ["Дварфский"]
          : raceId === "halfling"
            ? ["Полуросликов"]
            : []),
    ],
    maxHp,
    currentHp: maxHp,
    tempHp: 0,
    hitDice: [{ dieSize, total: 1, remaining: 1 }],
    deathSaves: { successes: 0, failures: 0, stabilized: false },
    acBaseFormula: a ? "armor" : "unarmored",
    calculatedAc: ac,
    initiativeBonus: dex,
    speed: {
      walk:
        subraceId === "wood"
          ? 35
          : ["dwarf", "gnome", "halfling"].includes(raceId)
            ? 25
            : 30,
    },
    senses: {
      passivePerception: 10 + mod(abilities.WIS) + 2 * trained.perception,
      darkvision:
        subraceId === "drow"
          ? 120
          : [
                "elf",
                "dwarf",
                "gnome",
                "tiefling",
                "half_elf",
                "half_orc",
              ].includes(raceId)
            ? 60
            : undefined,
    },
    damageResistances:
      raceId === "dwarf" || subraceId === "stout"
        ? [{ type: "poison" }]
        : raceId === "tiefling"
          ? [{ type: "fire" }]
          : [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],
    conditions: [],
    exhaustionLevel: 0,
    madness: [],
    featureIds: [classId + "_1", raceId, ...(subclassId ? [subclassId] : [])],
    featIds: [],
    resources:
      classId === "fighter"
        ? [
            {
              id: "second_wind",
              nameRu: "Второе дыхание",
              current: 1,
              max: 1,
              rechargeOn: "short_rest",
              sourceFeatureId: "fighter_1",
            },
          ]
        : [],
    spellcasting: {
      knownCantripIds: [],
      knownSpellIds: [],
      preparedSpellIds: [],
      alwaysPreparedSpellIds: [],
      spellcastingAbility: caster,
      spellAttackBonus: caster ? bonus : undefined,
      spellSaveDc: caster ? 8 + bonus : undefined,
      slots:
        levelOne && classId !== "warlock"
          ? [{ level: 1, current: 2, max: 2 }]
          : [],
      pactMagic:
        classId === "warlock"
          ? { slotLevel: 1, current: 1, max: 1 }
          : undefined,
    },
    inventory,
    equipped: {
      mainHand: find("weapon")?.instanceId,
      armor: armor?.instanceId,
      shield: shield?.instanceId,
    },
    attunedItemInstanceIds: [],
    currency: { gp: 10, sp: 0, cp: 0, pp: 0, ep: 0 },
    personality: {
      traits: [],
      ideals: [],
      bonds: [],
      flaws: [],
      backstorySummary: "",
    },
  };
}
