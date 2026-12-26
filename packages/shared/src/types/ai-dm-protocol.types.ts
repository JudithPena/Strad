/**
 * AI-DM Protocol, Multi-Provider LLM Adapter & Anti-Spoiler Context Contracts
 * Core Principle: "Engine is Law, LLM is Voice"
 */

import type {
  AbilityKey,
  DiceRollRecord,
  EntityId,
  RollMode,
  SkillKey,
} from './core-dnd5e.types';

// ============================================================================
// Multi-Provider LLM Adapter Configuration (BYOK)
// ============================================================================

export type LlmProviderType =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'ollama'
  | 'openai_compatible';

export interface LlmProviderConfig {
  provider: LlmProviderType;
  model: string;
  baseUrl?: string; // Required for ollama / openai_compatible / openrouter
  /** Stored only on local backend .env or encrypted local config; NEVER exposed in browser bundle */
  apiKeyRef?: string;
  temperature: number; // Default 0.7 for narration, 0.2 for structured adjudication
  maxOutputTokens: number;
  timeoutMs: number;
  enableCombatBossFlavor: boolean;
  enableCompanionBanter: boolean;
}

// ============================================================================
// Anti-Spoiler Context Assembler Input (What the LLM is ALLOWED to see)
// ============================================================================

export interface SafeNpcContext {
  npcId: EntityId;
  nameRu: string;
  roleRu: string;
  disposition: 'hostile' | 'unfriendly' | 'neutral' | 'friendly' | 'allied';
  personalitySummaryRu: string;
  speechStyleRu: string;
  /** Strictly filtered to facts this NPC knows AND is willing/eligible to share given current flags */
  knownSafeTopicsRu: string[];
  /** Secret goals the NPC acts on, tagged DO_NOT_STATE_DIRECTLY */
  hiddenMotivationRu?: string;
}

export interface SafeRoomContext {
  locationId: EntityId;
  locationNameRu: string;
  roomId: EntityId;
  roomNameRu: string;
  lighting: 'bright' | 'dim' | 'darkness';
  alreadyVisited: boolean;
  boxedTextRu?: string;
  /** Pre-filtered scene facts (secret doors/traps OMITTED unless detected or passive Perception meets DC) */
  visibleFeaturesRu: string[];
  visibleExits: Array<{ doorId: EntityId; labelRu: string; state: string }>;
  visiblePois: Array<{ poiId: EntityId; nameRu: string; kind: string }>;
  presentNpcs: SafeNpcContext[];
  /** Hidden DCs the AI-DM may call upon ONLY if player explicitly investigates/searches */
  latentCheckHints: Array<{
    hintId: string;
    triggerIntentRu: string; // e.g. "осмотр западной стены", "обыск стола"
    skill: SkillKey | AbilityKey;
    dc: number;
    onSuccessToolAction: string;
  }>;
}

export interface HierarchicalMemoryPacket {
  campaignSummaryRu: string;       // Rolling compressed summary of completed chapters/acts
  recentSessionSummaryRu: string;  // Summary of last 10-30 turns
  activeQuestSummaries: Array<{
    questId: EntityId;
    titleRu: string;
    currentStageRu: string;
  }>;
  recentTurns: Array<{
    turnNumber: number;
    speaker: 'player' | 'dm' | 'system_roll';
    textRu: string;
  }>;
  /** Retrieved RAG lore chunks strictly matching spoilerGate <= unlockedFlags */
  ragLoreChunksRu: string[];
}

export interface AiDmContextPacket {
  mode: 'exploration' | 'dialogue' | 'combat_flavor' | 'combat_stunt' | 'travel' | 'rest' | 'level_up';
  campaignId: string;
  toneGuidelinesRu: string;
  worldClockDisplayRu: string;
  weatherRu: string;
  partySummary: Array<{
    characterId: EntityId;
    name: string;
    raceAndClassRu: string;
    level: number;
    hpText: string;
    conditionsRu: string[];
    passivePerception: number;
    keyTraitsRu: string;
    isCompanionAiVoiced: boolean;
  }>;
  currentScene: SafeRoomContext;
  memory: HierarchicalMemoryPacket;
  /** If this turn follows a dice roll requested on the previous turn */
  resolvedDiceRolls?: DiceRollRecord[];
  /** Current player free-text or structured input */
  playerInput: {
    actorCharacterId: EntityId;
    textRu: string;
    targetNpcId?: EntityId;
    targetPoiId?: EntityId;
  };
}

// ============================================================================
// Structured AI-DM Output & Tool Proposals (Validated by Deterministic Engine)
// ============================================================================

export type ProposedEngineToolCall =
  | {
      tool: 'request_ability_check';
      characterId: EntityId;
      ability: AbilityKey;
      skill?: SkillKey;
      dc: number;
      mode?: RollMode;
      reasonRu: string;
      onSuccessHint?: string;
      onFailureHint?: string;
    }
  | {
      tool: 'request_group_check';
      ability: AbilityKey;
      skill?: SkillKey;
      dc: number;
      reasonRu: string;
    }
  | {
      tool: 'request_saving_throw';
      characterIds: EntityId[];
      ability: AbilityKey;
      dc: number;
      reasonRu: string;
      failureDamageDice?: string;
      failureDamageType?: string;
      halfOnSuccess?: boolean;
    }
  | {
      tool: 'trigger_encounter';
      encounterId: EntityId;
      surpriseSide?: 'none' | 'party' | 'enemies';
      reasonRu: string;
    }
  | {
      tool: 'move_party_to_room';
      targetRoomId: EntityId;
      viaDoorId?: EntityId;
    }
  | {
      tool: 'reveal_secret';
      targetType: 'door' | 'trap' | 'poi' | 'region_pin';
      targetId: EntityId;
    }
  | {
      tool: 'update_quest';
      questId: EntityId;
      action: 'unlock' | 'advance_stage' | 'complete' | 'fail';
      stageId?: string;
      journalNoteRu: string;
    }
  | {
      tool: 'set_world_flag';
      flagKey: string;
      value: boolean | number | string;
    }
  | {
      tool: 'update_npc_disposition';
      npcId: EntityId;
      delta: -2 | -1 | 1 | 2;
      reasonRu: string;
    }
  | {
      tool: 'grant_loot_or_item';
      recipientCharacterId: EntityId;
      itemTemplateId?: EntityId;
      quantity?: number;
      goldDelta?: number;
      sourcePoiId?: EntityId; // Validator checks sourcePoiId hasn't already been looted!
    }
  | {
      tool: 'grant_inspiration';
      characterId: EntityId;
      reasonRu: string;
    }
  | {
      tool: 'award_milestone_or_xp';
      xpAmount?: number;
      milestoneId?: string;
      reasonRu: string;
    }
  | {
      tool: 'advance_time';
      minutes: number;
      reasonRu: string;
    }
  | {
      tool: 'trigger_rest';
      restType: 'short' | 'long';
    }
  | {
      tool: 'resolve_combat_stunt';
      actorId: EntityId;
      requiredCheck?: { ability: AbilityKey; skill?: SkillKey; dc: number };
      effectSummaryRu: string;
      applyConditionTargetId?: EntityId;
      applyConditionId?: string;
      damageDice?: string;
      damageType?: string;
    };

export interface AiDmTurnResponse {
  /** Atmospheric DM narration in Russian (markdown allowed, concise 1-3 paragraphs) */
  narrationRu: string;
  /** Optional direct speech lines from NPCs or AI-voiced party companions */
  dialogueLines: Array<{
    speakerId: EntityId;
    speakerNameRu: string;
    speakerKind: 'npc' | 'companion';
    emotionTag?: 'neutral' | 'tense' | 'angry' | 'fearful' | 'amused' | 'whisper';
    textRu: string;
  }>;
  /** Deterministic mutations / roll requests; validated by Engine before execution */
  proposedToolCalls: ProposedEngineToolCall[];
  /** 2-4 contextual quick-action chips shown to player (player can STILL type anything freely!) */
  suggestedActions: Array<{
    labelRu: string;
    intentTextRu: string;
    iconHint?: 'talk' | 'search' | 'move' | 'stealth' | 'combat' | 'magic' | 'rest';
  }>;
  /** Optional mood cue for WebAudio ambient engine */
  audioMoodCue?: 'peaceful' | 'tavern' | 'road' | 'cave_tension' | 'dungeon_dread' | 'combat_skirmish' | 'combat_boss' | 'victory';
}

export interface MutationValidationResult {
  toolCall: ProposedEngineToolCall;
  accepted: boolean;
  rejectionReason?: string;
  resultingEvents?: Array<{ eventType: string; summaryRu: string }>;
  /** True if engine paused turn to show interactive Dice Tray to player */
  awaitsPlayerDiceRoll?: boolean;
}
