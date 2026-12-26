import {
  type CharacterSheet as Hero,
  type SpellTemplate as Spell,
  mod,
} from "@chronicle/shared";
import { type Context, items, room, log } from "../campaign/state";
import { useSource } from "./itemCasting";
import { clock } from "../campaign/campaignEngine";
import { ensure } from "../rng/seededRng";
import { heal } from "../rules/rules";
import { remove } from "../conditions/conditionEngine";
import { cast, spellRoll } from "./spellExecutor";
export const preparedClasses = ["wizard", "druid", "cleric", "paladin"];
export function preparationLimit(h: Hero) {
  return h.classes.reduce((n, k) => {
    if (
      !preparedClasses.includes(k.classId) ||
      (k.classId === "paladin" && k.level < 2)
    )
      return n;
    const key =
      k.classId === "wizard" ? "INT" : k.classId === "paladin" ? "CHA" : "WIS";
    return (
      n +
      Math.max(
        1,
        mod(h.abilities[key]) +
          Math.floor(k.level / (k.classId === "paladin" ? 2 : 1)),
      )
    );
  }, 0);
}
export function canPrepare(h: Hero, s: Spell) {
  return (
    s.level > 0 &&
    !h.spellcasting.alwaysPreparedSpellIds.includes(s.id) &&
    h.classes.some(
      (k) =>
        preparedClasses.includes(k.classId) &&
        s.classes.includes(k.classId) &&
        (k.classId === "wizard"
          ? h.spellcasting.knownSpellIds.includes(s.id)
          : s.level <= Math.ceil(k.level / (k.classId === "paladin" ? 4 : 2)) &&
            (k.classId !== "paladin" || k.level >= 2)),
    )
  );
}
export function prepare(c: Context, h: Hero, ids: string[]) {
  ensure(
    !c.s.combat &&
      h.currentHp > 0 &&
      new Set(ids).size === ids.length &&
      ids.length <= preparationLimit(h),
    "Превышен лимит подготовки",
  );
  let minutes = 0;
  for (const id of ids) {
    const s = c.l.spells.find((t) => t.id === id);
    ensure(s && canPrepare(h, s), "Это заклинание нельзя подготовить");
    minutes += s.level;
  }
  const day = c.s.lastRest ?? -1;
  ensure(
    h.moduleExtensions?.lastPrepared !== day,
    "Изменить набор можно после долгого отдыха",
  );
  h.moduleExtensions = { ...h.moduleExtensions, lastPrepared: day };
  h.spellcasting.preparedSpellIds = ids;
  clock(c, minutes);
  log(c, "PREPARED", h.name + " меняет подготовленные заклинания.");
}
export const fieldSpell = (s: FieldSpell) =>
  s.active &&
  (!!s.healingFormula ||
    [
      "Паук",
      "Чудо-ягоды",
      "Опознание",
      "Обнаружение магии",
      "Поиск ловушек",
      "Малое восстановление",
      "Свет",
      "Доспехи мага",
      "Обнаружение добра и зла",
      "Невидимость",
      "Уход за умирающим",
    ].includes(s.nameRu) ||
    (s.resolutionMode === "hybrid_ai_adjudicated" &&
      s.actionCost !== "reaction"));
type FieldSpell = Spell & { active: boolean };
export function exploreSpell(
  c: Context,
  h: Hero,
  s: FieldSpell,
  a: {
    level: number;
    ritual?: boolean;
    targetId?: string;
    itemId?: string;
    sourceId?: string;
  },
) {
  const target = a.targetId ? c.s.party.find((t) => t.id === a.targetId) : h;
  ensure(target && !c.s.combat && h.currentHp > 0 && fieldSpell(s));
  ensure(
    !c.m.ruleModifiers?.blockedPlaneTravel ||
      !["Изгнание", "Переход", "Врата", "Астральная проекция"].includes(
        s.nameRu,
      ),
    "Переход на другой план здесь невозможен",
  );
  const book = h.spellcasting;
  const result = a.sourceId
    ? useSource(c, h, a.sourceId, s, a.level)
    : cast(
        h,
        s,
        a.level,
        {},
        a.ritual,
        !book.slots.some((t) => t.level === a.level && t.current > 0) &&
          !!book.pactMagic,
        c.s.settings.requireCostlySpellComponents,
      );
  if ("success" in result && !result.success) return false;
  let detail = "";
  const fromInventory = items(c);
  const minutes =
    result.minutes +
    (/минут/.test(s.castingTime)
      ? parseInt(s.castingTime) || 1
      : /час/.test(s.castingTime)
        ? 60
        : 0);
  if (minutes) clock(c, minutes);
  if (s.healingFormula) {
    const list =
      s.nameRu.startsWith("Множественное") || s.nameRu === "Молебен лечения"
        ? c.s.party
        : [target];
    for (const t of list) {
      const old = t.currentHp;
      heal(t, spellRoll(c.r, s, a.level, h));
      detail += t.name + " восстанавливает " + (t.currentHp - old) + " хитов. ";
    }
  } else
    switch (s.nameRu) {
      case "Паук":
        target.speed.climb = target.speed.walk;
        target.moduleExtensions = {
          ...target.moduleExtensions,
          climbUntil: c.s.time + 60,
        };
        detail = "Можно передвигаться по стенам.";
        break;
      case "Чудо-ягоды":
        h.moduleExtensions = {
          ...h.moduleExtensions,
          berries: 10,
          berriesExpire: c.s.time + 1440,
        };
        detail = "Вы создаёте десять ягод, пригодных в течение суток.";
        break;
      case "Свет":
        target.moduleExtensions = {
          ...target.moduleExtensions,
          lightUntil: c.s.time + 60,
        };
        detail = "Источник света на час.";
        break;
      case "Невидимость":
        target.moduleExtensions = {
          ...target.moduleExtensions,
          invisibleUntil: c.s.time + 60,
          invisibleBy: h.id,
        };
        detail = target.name + " исчезает из виду.";
        break;
      case "Доспехи мага":
        ensure(!target.equipped.armor, "Нужно снять доспехи");
        target.moduleExtensions = {
          ...target.moduleExtensions,
          mageArmorUntil: c.s.time + 480,
        };
        detail = "Магическая защита на восемь часов.";
        break;
      case "Уход за умирающим":
        ensure(!target.currentHp && target.deathSaves.failures < 3);
        target.deathSaves.stabilized = true;
        detail = "Состояние стабилизировано.";
        break;
      case "Малое восстановление": {
        const cond = target.conditions.find((t) =>
          ["blinded", "deafened", "poisoned", "paralyzed"].includes(t.id),
        );
        ensure(cond, "Нет подходящего состояния");
        remove(target, cond.id);
        detail = "Действие состояния прекращено.";
        break;
      }
      case "Опознание": {
        const item = target.inventory.find((i) => i.instanceId === a.itemId);
        ensure(item, "Выберите предмет");
        item.isIdentified = true;
        detail = item.nameRu;
        break;
      }
      case "Обнаружение магии": {
        const artifacts = c.s.party
          .flatMap((t) => t.inventory)
          .filter((i) =>
            fromInventory.some((d) => d.id === i.templateId && d.isMagical),
          );
        detail = artifacts.length
          ? "В отряде светятся магические ауры · " +
            artifacts.map((i) => i.nameRu).join(", ")
          : "В вещах отряда нет магических аур.";
        break;
      }
      case "Поиск ловушек":
        detail = room(c).traps.some((t) => !c.s.flags[t.id + "_safe"])
          ? "Вы чувствуете присутствие ловушки."
          : "Ловушек не обнаружено.";
        break;
      case "Обнаружение добра и зла": {
        const present = c.m.encounters.some(
          (e) =>
            e.roomId === c.s.room &&
            !c.s.flags["clear_" + c.s.room] &&
            e.enemySpawns.some((t) =>
              c.m.moduleMonsters.some(
                (m) =>
                  m.id === t.monsterTemplateId &&
                  [
                    "aberration",
                    "celestial",
                    "elemental",
                    "fey",
                    "fiend",
                    "undead",
                  ].includes(m.creatureType),
              ),
            ),
        );
        detail = present
          ? "Вы ощущаете чужеродное присутствие."
          : "Здесь тихо.";
        break;
      }
    }
  if (book.concentration && s.concentration)
    book.concentration.affectedEntityIds = [target.id];
  const hybrid = result.hybrid && !detail;
  detail += c.m.ruleModifiers?.cosmeticSpellOverrides?.[s.id] ?? "";
  log(
    c,
    hybrid ? "SPELL_CAST_HYBRID" : "SPELL_CAST",
    h.name +
      " · " +
      s.nameRu +
      ". " +
      detail +
      (minutes ? " Прошло минут — " + minutes + "." : ""),
  );
  return hybrid;
}
