import type {
  CharacterSheet as Hero,
  SpellTemplate,
  ItemTemplate,
  InventoryItemInstance,
} from "@chronicle/shared";
import { charge } from "../inventory/inventoryManager";
import { type Context, log, items } from "../campaign/state";
import { ensure } from "../rng/seededRng";
import { scroll } from "./spellExecutor";

export function itemSpells(
  h: Hero,
  templates: ItemTemplate[],
  spells: SpellTemplate[],
) {
  const options: {
    it: InventoryItemInstance;
    template: ItemTemplate;
    spell: SpellTemplate;
    levels: number[];
    cost: number;
    dc?: number;
  }[] = [];
  for (const it of h.inventory) {
    const template = templates.find((t) => t.id === it.templateId);
    if (
      !it.isIdentified ||
      !it.quantity ||
      !template ||
      (template.requiresAttunement && !it.isAttuned)
    )
      continue;
    const listed = (s: SpellTemplate) =>
      h.classes.some((k) => s.classes.includes(k.classId));
    if (template.category === "scroll") {
      const spell = spells.find((s) => s.id === it.customNotes);
      if (spell && listed(spell))
        options.push({ it, template, spell, levels: [spell.level], cost: 0 });
    } else if (
      template.charges &&
      Object.values(h.equipped).includes(it.instanceId)
    ) {
      for (const grant of template.charges.spellsGranted) {
        const spell = spells.find((t) => t.id === grant.spellId);
        if (
          !spell ||
          (grant.requiresClassSpellList && !listed(spell)) ||
          (it.chargesRemaining ?? 0) < grant.chargeCost
        )
          continue;
        const levels =
          template.category === "wand" && spell.nameRu === "Волшебная стрела"
            ? [1, 2, 3].filter((n) => n <= it.chargesRemaining!)
            : [grant.castAtLevel ?? spell.level];
        options.push({
          spell,
          it,
          template,
          levels,
          cost: grant.chargeCost,
          dc: grant.fixedSaveDc,
        });
      }
    }
  }
  return options;
}
export function useSource(
  c: Context,
  h: Hero,
  id: string,
  spell: SpellTemplate,
  level: number,
) {
  const option = itemSpells(h, items(c), c.l.spells).find(
    (t) =>
      t.it.instanceId === id &&
      t.spell.id === spell.id &&
      t.levels.includes(level),
  );
  ensure(option, "Заклинание недоступно для этого предмета");
  const { it, template, cost, dc } = option;
  let success = true;
  if (template.category === "scroll") {
    const b = h.spellcasting;
    success = scroll(
      c.r,
      it,
      level,
      Math.max(b.slots.length, b.pactMagic?.slotLevel ?? 0),
      (b.spellAttackBonus ?? h.proficiencyBonus) - h.proficiencyBonus,
      true,
    );
    log(
      c,
      "SCROLL",
      success ? "Свиток прочитан." : "Заклинание не удалось. Свиток сгорает.",
    );
  } else {
    const amount = option.levels.length > 1 ? level : cost;
    charge(c.r, it, template, amount);
    log(c, "ITEM_USED", it.nameRu + " · использовано зарядов " + amount);
  }
  if (!it.quantity) {
    h.inventory = h.inventory.filter((t) => t !== it);
    h.attunedItemInstanceIds = h.attunedItemInstanceIds.filter((v) => v !== id);
    for (const k of Object.keys(h.equipped) as (keyof Hero["equipped"])[])
      if (h.equipped[k] === id) delete h.equipped[k];
  }
  const previous = spell.concentration
    ? h.spellcasting.concentration
    : undefined;
  if (success && spell.concentration)
    h.spellcasting.concentration = {
      spellId: spell.id,
      spellNameRu: spell.nameRu,
      affectedEntityIds: [],
    };
  return {
    success,
    previous,
    dc,
    minutes: 0,
    hybrid: spell.resolutionMode === "hybrid_ai_adjudicated",
  };
}
