import type {
  ActiveCondition,
  ConditionId,
  CharacterSheet as Hero,
} from "@chronicle/shared";
type Target = { conditions: ActiveCondition[] };
export const has = (h: Target, ...ids: ConditionId[]) =>
  h.conditions.some((c) => ids.includes(c.id));
export function add(
  h: Target,
  id: ConditionId,
  rounds?: number,
  sourceEntityId?: string,
) {
  if (!has(h, id))
    h.conditions.push({
      id,
      sourceEntityId,
      sourceEffectName: "Эффект",
      durationType: rounds ? "rounds" : "indefinite",
      remainingRounds: rounds,
    });
  if ("spellcasting" in h && status(h).disabled)
    delete (h as Hero).spellcasting.concentration;
}
export const remove = (h: Target, ...ids: ConditionId[]) => {
  h.conditions = h.conditions.filter((c) => !ids.includes(c.id));
};
export function status(h: Target, exhaustion = 0) {
  const frozen = has(h, "paralyzed", "petrified", "stunned", "unconscious");
  return {
    disabled: frozen || has(h, "incapacitated"),
    frozen,
    attackPenalty:
      exhaustion >= 3 ||
      has(h, "blinded", "poisoned", "frightened", "prone", "restrained"),
    checkPenalty: exhaustion >= 1 || has(h, "frightened", "poisoned"),
    savePenalty: exhaustion >= 3,
    speed:
      frozen || exhaustion >= 5 || has(h, "grappled", "restrained")
        ? 0
        : exhaustion >= 2
          ? 0.5
          : 1,
    health: exhaustion >= 4 ? 0.5 : 1,
    dead: exhaustion >= 6,
    blind: has(h, "blinded"),
    deaf: has(h, "deafened"),
    autoCrit: has(h, "paralyzed", "unconscious"),
    exposed: frozen || has(h, "blinded", "restrained"),
    invisible: has(h, "invisible"),
    charmedBy: h.conditions.find((c) => c.id === "charmed")?.sourceEntityId,
  };
}
