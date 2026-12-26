/**
 * Modular CampaignPack Framework Contracts
 * First Module: "Lost Mine of Phandelver" (lmop, Lv 1-5)
 * Designed with First-Class Extension Hooks for Future "Curse of Strahd" (cos, Lv 1-10)
 */

import type {
  Alignment,
  CharacterSheet,
  EntityId,
  ItemTemplate,
  MonsterTemplate,
} from './core-dnd5e.types';
import type {
  BattlemapCalibration,
  DoorConnection,
  RegionalMapConfig,
  RoomNode,
} from './combat-and-maps.types';

export type ThemePresetId = 'sword_coast_classic' | 'barovia_gothic' | 'custom';

export interface CampaignThemeTokens {
  presetId: ThemePresetId;
  primaryAccentHex: string;   // e.g. #C89B3C (Sword Coast amber-gold) vs #8B1E24 (Barovia crimson)
  surfaceBgHex: string;
  panelBgHex: string;
  parchmentTintHex: string;
  fogStyle: 'parchment_ink' | 'dark_mist';
  ambientPalette: string[];
}

export interface FactionDefinition {
  id: EntityId;
  nameRu: string;
  descriptionRu: string;
  representativeNpcIds: EntityId[];
  reputationMin: number;
  reputationMax: number;
  initialReputation: number;
  rankThresholds: Array<{ rep: number; titleRu: string; perkRu: string }>;
}

export interface NpcDefinition {
  id: EntityId;
  nameRu: string;
  titleOrRoleRu: string;
  raceRu: string;
  alignment: Alignment;
  factionId?: EntityId;
  homeLocationId: EntityId;
  homeRoomId?: EntityId;
  portraitAsset?: string;
  monsterTemplateId?: EntityId; // Used if combat breaks out or NPC joins party (e.g. Sildar, Ireena)
  initialDisposition: 'hostile' | 'unfriendly' | 'neutral' | 'friendly' | 'allied';
  personalitySummaryRu: string;
  speechStyleRu: string;
  hiddenMotivationRu?: string;
  canJoinAsCompanion?: boolean;
  /** Knowledge gated by campaign flags (anti-spoiler) */
  dialogueTopics: Array<{
    topicId: string;
    requiredFlags?: string[];
    forbiddenFlags?: string[];
    infoRu: string;
    grantsFlag?: string;
    unlocksQuestId?: EntityId;
    revealsRegionPinId?: EntityId;
  }>;
  shopInventoryId?: EntityId;
}

export interface QuestStage {
  stageId: string;
  summaryRu: string;
  objectiveRu: string;
  unlockConditionFlags?: string[];
}

export interface QuestDefinition {
  id: EntityId;
  chapterNumber: number;
  titleRu: string;
  isMainQuest: boolean;
  giverNpcId?: EntityId;
  descriptionRu: string;
  stages: QuestStage[];
  rewards: {
    xp?: number;
    milestoneId?: string;
    goldGp?: number;
    itemTemplateIds?: EntityId[];
    factionRepDelta?: Record<EntityId, number>;
  };
}

export interface EncounterDefinition {
  id: EntityId;
  nameRu: string;
  locationId: EntityId;
  roomId?: EntityId;
  battlemapId: EntityId;
  triggerConditionRu: string;
  isOptionalOrAvoidable: boolean;
  parleyPossible: boolean;
  /** Spawn positions on the 5x5ft tactical battlemap */
  enemySpawns: Array<{
    monsterTemplateId: EntityId;
    customNameRu?: string; // e.g. "Кларг", "Йемик", "Ярно Альбрек", "Король Грол"
    gridX: number;
    gridY: number;
    hpOverride?: number;
    specialLootItemIds?: EntityId[];
  }>;
  partyEntryCells: Array<{ x: number; y: number }>;
  environmentalRules?: Array<{
    ruleId: string;
    nameRu: string;
    descriptionRu: string;
    /** e.g. Cragmaw Hideout dam flood wave mechanic */
    scriptedTriggerKey?: string;
  }>;
  xpRewardTotal: number;
  victoryFlagsToSet?: string[];
  defeatFallbackHook?: string; // e.g. Goblin Ambush leaves party knocked out & looted instead of TPK!
}

export interface LoreRagChunk {
  chunkId: string;
  sourceFile: string;
  pageNumber?: number;
  chapterNumber: number;
  locationId?: EntityId;
  roomId?: EntityId;
  tags: string[];
  /** Chunk is ONLY injected into LLM prompt if ALL requiredFlags are true */
  spoilerGateFlags: string[];
  /** Chunk is NEVER injected directly as player-visible text if true (DM-only instruction) */
  isDmSecret: boolean;
  contentRu: string;
}

// ============================================================================
// Extension Hooks (Minimal in LMoP, Full-Powered in Future Curse of Strahd!)
// ============================================================================

export interface WorldClockEvent {
  id: string;
  triggerDay: number;
  triggerHour?: number;
  requiredFlags?: string[];
  cancelledByFlags?: string[];
  titleRu: string;
  effectDescriptionRu: string;
  flagsToSet: Record<string, boolean | number | string>;
}

/** Reserved for Curse of Strahd Tarokka Deck (or any campaign randomizer deck) */
export interface DestinyDeckHook {
  deckId: string;
  nameRu: string;
  seedable: boolean;
  slots: Array<{
    slotId: string; // e.g. "tome_of_strahd", "holy_symbol", "sunsword", "fated_ally", "final_location"
    labelRu: string;
    possibleCards: Array<{
      cardId: string;
      nameRu: string;
      prophecyTextRu: string;
      worldMutationFlags: Record<string, string>;
    }>;
  }>;
}

/** Reserved for Curse of Strahd Antagonist Director AI (Strahd stalking, dinner invite, espionage) */
export interface AntagonistDirectorHook {
  antagonistNpcId: EntityId;
  threatMeterFlag: string;
  maxThreat: number;
  escalationThresholds: Array<{
    threshold: number;
    eventId: string;
    descriptionRu: string;
    dmDirectiveRu: string;
  }>;
}

/** Reserved for Barovian Spell Cosmetics, Mist Border, Dark Gifts, Corruption */
export interface CampaignRuleModifiers {
  cosmeticSpellOverrides?: Record<EntityId, string>;
  blockedPlaneTravel?: boolean;
  enableDarkGiftsOnDeath?: boolean;
  enableCorruptionTracker?: boolean;
  customRestRulesRu?: string;
}

export interface CampaignPackManifest {
  id: string; // "lmop" | "curse_of_strahd"
  version: string;
  titleRu: string;
  subtitleRu: string;
  recommendedLevels: { min: number; max: number };
  recommendedPartySize: { min: number; max: number };
  theme: CampaignThemeTokens;
  aiDmSystemPersonaRu: string;
  startingLocationId: EntityId;
  startingRoomId: EntityId;
  startingWorldDate: {
    calendarNameRu: string; // "Календарь Харптоса (Забытые Королевства)" | "Летоисчисление Баровии"
    day: number;
    hour: number;
    weatherRu: string;
  };
  /** Pregenerated characters shipped with this module (5 classic heroes for LMoP) */
  pregeneratedCharacters: CharacterSheet[];
  regionalMap: RegionalMapConfig;
  battlemaps: BattlemapCalibration[];
  rooms: RoomNode[];
  doors: DoorConnection[];
  npcs: NpcDefinition[];
  factions: FactionDefinition[];
  quests: QuestDefinition[];
  encounters: EncounterDefinition[];
  moduleMonsters: MonsterTemplate[];
  moduleItems: ItemTemplate[];
  loreChunks: LoreRagChunk[];

  // Extension hooks (optional for LMoP, active in Curse of Strahd)
  worldClockEvents?: WorldClockEvent[];
  destinyDeck?: DestinyDeckHook;
  antagonistDirector?: AntagonistDirectorHook;
  ruleModifiers?: CampaignRuleModifiers;
}
