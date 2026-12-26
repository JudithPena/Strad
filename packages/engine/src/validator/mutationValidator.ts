import {
  ProposedEngineToolCallSchema,
  type ProposedEngineToolCall as Tool,
  type MutationValidationResult,
} from "@chronicle/shared";
import { type Context, room } from "../campaign/state";
import { choices, encounter, exits, locked } from "../campaign/campaignEngine";
export function MutationValidator(
  c: Context,
  t: Tool,
): MutationValidationResult {
  const { s, m } = c;
  const member = (id: string) =>
    s.party.some((h) => h.id === id && h.currentHp > 0);
  const valid = () => {
    if (!ProposedEngineToolCallSchema.safeParse(t).success || s.pending)
      return false;
    if ("dc" in t && (!Number.isInteger(t.dc) || t.dc < 5 || t.dc > 30))
      return false;
    if (s.combat && t.tool !== "resolve_combat_stunt") return false;
    switch (t.tool) {
      case "request_ability_check":
        return member(t.characterId);
      case "request_group_check":
        return true;
      case "request_saving_throw":
        return (
          !t.failureDamageDice &&
          t.characterIds.length > 0 &&
          t.characterIds.every(member)
        );
      case "trigger_encounter":
        return encounter(c)?.id === t.encounterId;
      case "move_party_to_room":
        return (
          !encounter(c) &&
          exits(c).some(
            (d) =>
              !locked(s, d) &&
              d.toRoomId === t.targetRoomId &&
              (!t.viaDoorId || t.viaDoorId === d.id),
          )
        );
      case "grant_loot_or_item":
        return (
          member(t.recipientCharacterId) &&
          !!t.itemTemplateId &&
          !t.goldDelta &&
          (t.quantity ?? 1) === 1 &&
          choices(c).some(
            (a) =>
              !a.skill &&
              a.id === t.sourcePoiId &&
              a.items?.includes(t.itemTemplateId!) &&
              !s.flags[a.id],
          )
        );
      case "update_npc_disposition":
        return m.npcs.some((n) => n.id === t.npcId && n.homeRoomId === s.room);
      case "advance_time":
        return Number.isInteger(t.minutes) && t.minutes > 0 && t.minutes <= 720;
      case "trigger_rest":
        return !encounter(c);
      case "grant_inspiration":
        return (
          member(t.characterId) &&
          !s.party.find((h) => h.id === t.characterId)?.inspiration
        );
      case "resolve_combat_stunt":
        return (
          !!s.combat &&
          s.combat.turnOrder[s.combat.turnIndex] === t.actorId &&
          !s.combat.combatants[t.actorId]?.hasUsedAction &&
          member(t.actorId) &&
          !!t.requiredCheck &&
          Number.isInteger(t.requiredCheck.dc) &&
          t.requiredCheck.dc <= 20 &&
          t.requiredCheck.dc >= 5 &&
          !t.damageDice &&
          !t.applyConditionId
        );
      default:
        return false;
    }
  };
  const accepted = valid();
  return {
    toolCall: t,
    accepted,
    awaitsPlayerDiceRoll:
      accepted &&
      (t.tool.startsWith("request_") || t.tool === "resolve_combat_stunt"),
    rejectionReason: accepted
      ? undefined
      : "Предложение противоречит текущему состоянию.",
  };
}
