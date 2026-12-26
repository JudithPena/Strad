import {
  SKILL_TO_ABILITY,
  type SkillKey,
  type AbilityKey,
  type ConditionId,
} from "./types";
export const abilities: Record<AbilityKey, string> = {
  STR: "Сила",
  DEX: "Ловкость",
  CON: "Телосложение",
  INT: "Интеллект",
  WIS: "Мудрость",
  CHA: "Харизма",
};
export const skills = Object.fromEntries(
  Object.keys(SKILL_TO_ABILITY).map((k, i) => [
    k,
    "Атлетика|Акробатика|Ловкость рук|Скрытность|Магия|История|Анализ|Природа|Религия|Уход за животными|Проницательность|Медицина|Внимательность|Выживание|Обман|Запугивание|Выступление|Убеждение".split(
      "|",
    )[i],
  ]),
) as Record<SkillKey, string>;
export const conditions: Record<ConditionId | "exhaustion", string> = {
  blinded: "Ослеплённый",
  charmed: "Очарованный",
  deafened: "Оглохший",
  frightened: "Испуганный",
  grappled: "Схваченный",
  incapacitated: "Недееспособный",
  invisible: "Невидимый",
  paralyzed: "Парализованный",
  petrified: "Окаменевший",
  poisoned: "Отравленный",
  prone: "Сбитый с ног",
  restrained: "Опутанный",
  stunned: "Ошеломлённый",
  unconscious: "Бессознательный",
  exhaustion: "Истощение",
};
