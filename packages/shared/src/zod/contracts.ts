import { z } from "zod";
export const LlmProviderTypeSchema = z.union([
  z.literal("openai"),
  z.literal("anthropic"),
  z.literal("gemini"),
  z.literal("openrouter"),
  z.literal("ollama"),
  z.literal("openai_compatible"),
]);
export const LlmProviderConfigSchema = z
  .object({
    provider: LlmProviderTypeSchema,
    model: z.string(),
    baseUrl: z.string().optional(),
    apiKeyRef: z.string().optional(),
    temperature: z.number().finite(),
    maxOutputTokens: z.number().finite(),
    timeoutMs: z.number().finite(),
    enableCombatBossFlavor: z.boolean(),
    enableCompanionBanter: z.boolean(),
  })
  .strict();
export const EntityIdSchema = z.string();
export const SafeNpcContextSchema = z
  .object({
    npcId: EntityIdSchema,
    nameRu: z.string(),
    roleRu: z.string(),
    disposition: z.union([
      z.literal("hostile"),
      z.literal("unfriendly"),
      z.literal("neutral"),
      z.literal("friendly"),
      z.literal("allied"),
    ]),
    personalitySummaryRu: z.string(),
    speechStyleRu: z.string(),
    knownSafeTopicsRu: z.array(z.string()),
    hiddenMotivationRu: z.string().optional(),
  })
  .strict();
export const SkillKeySchema = z.union([
  z.literal("athletics"),
  z.literal("acrobatics"),
  z.literal("sleight_of_hand"),
  z.literal("stealth"),
  z.literal("arcana"),
  z.literal("history"),
  z.literal("investigation"),
  z.literal("nature"),
  z.literal("religion"),
  z.literal("animal_handling"),
  z.literal("insight"),
  z.literal("medicine"),
  z.literal("perception"),
  z.literal("survival"),
  z.literal("deception"),
  z.literal("intimidation"),
  z.literal("performance"),
  z.literal("persuasion"),
]);
export const AbilityKeySchema = z.union([
  z.literal("STR"),
  z.literal("DEX"),
  z.literal("CON"),
  z.literal("INT"),
  z.literal("WIS"),
  z.literal("CHA"),
]);
export const SafeRoomContextSchema = z
  .object({
    locationId: EntityIdSchema,
    locationNameRu: z.string(),
    roomId: EntityIdSchema,
    roomNameRu: z.string(),
    lighting: z.union([
      z.literal("bright"),
      z.literal("dim"),
      z.literal("darkness"),
    ]),
    alreadyVisited: z.boolean(),
    boxedTextRu: z.string().optional(),
    visibleFeaturesRu: z.array(z.string()),
    visibleExits: z.array(
      z
        .object({
          doorId: EntityIdSchema,
          labelRu: z.string(),
          state: z.string(),
        })
        .strict(),
    ),
    visiblePois: z.array(
      z
        .object({ poiId: EntityIdSchema, nameRu: z.string(), kind: z.string() })
        .strict(),
    ),
    presentNpcs: z.array(SafeNpcContextSchema),
    latentCheckHints: z.array(
      z
        .object({
          hintId: z.string(),
          triggerIntentRu: z.string(),
          skill: z.union([SkillKeySchema, AbilityKeySchema]),
          dc: z.number().finite(),
          onSuccessToolAction: z.string(),
        })
        .strict(),
    ),
  })
  .strict();
export const HierarchicalMemoryPacketSchema = z
  .object({
    campaignSummaryRu: z.string(),
    recentSessionSummaryRu: z.string(),
    activeQuestSummaries: z.array(
      z
        .object({
          questId: EntityIdSchema,
          titleRu: z.string(),
          currentStageRu: z.string(),
        })
        .strict(),
    ),
    recentTurns: z.array(
      z
        .object({
          turnNumber: z.number().finite(),
          speaker: z.union([
            z.literal("player"),
            z.literal("dm"),
            z.literal("system_roll"),
          ]),
          textRu: z.string(),
        })
        .strict(),
    ),
    ragLoreChunksRu: z.array(z.string()),
  })
  .strict();
export const IsoTimestampSchema = z.string();
export const DiceFormulaSchema = z.string();
export const RollModeSchema = z.union([
  z.literal("normal"),
  z.literal("advantage"),
  z.literal("disadvantage"),
]);
export const DiceRollRecordSchema = z
  .object({
    id: z.string(),
    timestamp: IsoTimestampSchema,
    seed: z.number().finite(),
    rollIndex: z.number().finite(),
    actorId: EntityIdSchema,
    actorName: z.string(),
    reason: z.string(),
    formula: DiceFormulaSchema,
    mode: RollModeSchema,
    rawRolls: z.array(z.number().finite()),
    keptRolls: z.array(z.number().finite()),
    modifiers: z.array(
      z.object({ label: z.string(), value: z.number().finite() }).strict(),
    ),
    total: z.number().finite(),
    targetDcOrAc: z.number().finite().optional(),
    outcome: z
      .union([
        z.literal("critical_success"),
        z.literal("success"),
        z.literal("failure"),
        z.literal("critical_failure"),
      ])
      .optional(),
    isHiddenFromPlayer: z.boolean().optional(),
  })
  .strict();
export const AiDmContextPacketSchema = z
  .object({
    mode: z.union([
      z.literal("exploration"),
      z.literal("dialogue"),
      z.literal("combat_flavor"),
      z.literal("combat_stunt"),
      z.literal("travel"),
      z.literal("rest"),
      z.literal("level_up"),
    ]),
    campaignId: z.string(),
    toneGuidelinesRu: z.string(),
    worldClockDisplayRu: z.string(),
    weatherRu: z.string(),
    partySummary: z.array(
      z
        .object({
          characterId: EntityIdSchema,
          name: z.string(),
          raceAndClassRu: z.string(),
          level: z.number().finite(),
          hpText: z.string(),
          conditionsRu: z.array(z.string()),
          passivePerception: z.number().finite(),
          keyTraitsRu: z.string(),
          isCompanionAiVoiced: z.boolean(),
        })
        .strict(),
    ),
    currentScene: SafeRoomContextSchema,
    memory: HierarchicalMemoryPacketSchema,
    resolvedDiceRolls: z.array(DiceRollRecordSchema).optional(),
    playerInput: z
      .object({
        actorCharacterId: EntityIdSchema,
        textRu: z.string(),
        targetNpcId: EntityIdSchema.optional(),
        targetPoiId: EntityIdSchema.optional(),
      })
      .strict(),
  })
  .strict();
export const ProposedEngineToolCallSchema = z.union([
  z
    .object({
      tool: z.literal("request_ability_check"),
      characterId: EntityIdSchema,
      ability: AbilityKeySchema,
      skill: SkillKeySchema.optional(),
      dc: z.number().finite(),
      mode: RollModeSchema.optional(),
      reasonRu: z.string(),
      onSuccessHint: z.string().optional(),
      onFailureHint: z.string().optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("request_group_check"),
      ability: AbilityKeySchema,
      skill: SkillKeySchema.optional(),
      dc: z.number().finite(),
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("request_saving_throw"),
      characterIds: z.array(EntityIdSchema),
      ability: AbilityKeySchema,
      dc: z.number().finite(),
      reasonRu: z.string(),
      failureDamageDice: z.string().optional(),
      failureDamageType: z.string().optional(),
      halfOnSuccess: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("trigger_encounter"),
      encounterId: EntityIdSchema,
      surpriseSide: z
        .union([z.literal("none"), z.literal("party"), z.literal("enemies")])
        .optional(),
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("move_party_to_room"),
      targetRoomId: EntityIdSchema,
      viaDoorId: EntityIdSchema.optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("reveal_secret"),
      targetType: z.union([
        z.literal("door"),
        z.literal("trap"),
        z.literal("poi"),
        z.literal("region_pin"),
      ]),
      targetId: EntityIdSchema,
    })
    .strict(),
  z
    .object({
      tool: z.literal("update_quest"),
      questId: EntityIdSchema,
      action: z.union([
        z.literal("unlock"),
        z.literal("advance_stage"),
        z.literal("complete"),
        z.literal("fail"),
      ]),
      stageId: z.string().optional(),
      journalNoteRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("set_world_flag"),
      flagKey: z.string(),
      value: z.union([z.boolean(), z.number().finite(), z.string()]),
    })
    .strict(),
  z
    .object({
      tool: z.literal("update_npc_disposition"),
      npcId: EntityIdSchema,
      delta: z.union([
        z.literal(-2),
        z.literal(-1),
        z.literal(1),
        z.literal(2),
      ]),
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("grant_loot_or_item"),
      recipientCharacterId: EntityIdSchema,
      itemTemplateId: EntityIdSchema.optional(),
      quantity: z.number().finite().optional(),
      goldDelta: z.number().finite().optional(),
      sourcePoiId: EntityIdSchema.optional(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("grant_inspiration"),
      characterId: EntityIdSchema,
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("award_milestone_or_xp"),
      xpAmount: z.number().finite().optional(),
      milestoneId: z.string().optional(),
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("advance_time"),
      minutes: z.number().finite(),
      reasonRu: z.string(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("trigger_rest"),
      restType: z.union([z.literal("short"), z.literal("long")]),
    })
    .strict(),
  z
    .object({
      tool: z.literal("resolve_combat_stunt"),
      actorId: EntityIdSchema,
      requiredCheck: z
        .object({
          ability: AbilityKeySchema,
          skill: SkillKeySchema.optional(),
          dc: z.number().finite(),
        })
        .strict()
        .optional(),
      effectSummaryRu: z.string(),
      applyConditionTargetId: EntityIdSchema.optional(),
      applyConditionId: z.string().optional(),
      damageDice: z.string().optional(),
      damageType: z.string().optional(),
    })
    .strict(),
]);
export const AiDmTurnResponseSchema = z
  .object({
    narrationRu: z.string(),
    dialogueLines: z.array(
      z
        .object({
          speakerId: EntityIdSchema,
          speakerNameRu: z.string(),
          speakerKind: z.union([z.literal("npc"), z.literal("companion")]),
          emotionTag: z
            .union([
              z.literal("neutral"),
              z.literal("tense"),
              z.literal("angry"),
              z.literal("fearful"),
              z.literal("amused"),
              z.literal("whisper"),
            ])
            .optional(),
          textRu: z.string(),
        })
        .strict(),
    ),
    proposedToolCalls: z.array(ProposedEngineToolCallSchema),
    suggestedActions: z.array(
      z
        .object({
          labelRu: z.string(),
          intentTextRu: z.string(),
          iconHint: z
            .union([
              z.literal("talk"),
              z.literal("search"),
              z.literal("move"),
              z.literal("stealth"),
              z.literal("combat"),
              z.literal("magic"),
              z.literal("rest"),
            ])
            .optional(),
        })
        .strict(),
    ),
    audioMoodCue: z
      .union([
        z.literal("peaceful"),
        z.literal("tavern"),
        z.literal("road"),
        z.literal("cave_tension"),
        z.literal("dungeon_dread"),
        z.literal("combat_skirmish"),
        z.literal("combat_boss"),
        z.literal("victory"),
      ])
      .optional(),
  })
  .strict();
export const MutationValidationResultSchema = z
  .object({
    toolCall: ProposedEngineToolCallSchema,
    accepted: z.boolean(),
    rejectionReason: z.string().optional(),
    resultingEvents: z
      .array(
        z.object({ eventType: z.string(), summaryRu: z.string() }).strict(),
      )
      .optional(),
    awaitsPlayerDiceRoll: z.boolean().optional(),
  })
  .strict();
export const ThemePresetIdSchema = z.union([
  z.literal("sword_coast_classic"),
  z.literal("barovia_gothic"),
  z.literal("custom"),
]);
export const CampaignThemeTokensSchema = z
  .object({
    presetId: ThemePresetIdSchema,
    primaryAccentHex: z.string(),
    surfaceBgHex: z.string(),
    panelBgHex: z.string(),
    parchmentTintHex: z.string(),
    fogStyle: z.union([z.literal("parchment_ink"), z.literal("dark_mist")]),
    ambientPalette: z.array(z.string()),
  })
  .strict();
export const FactionDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    descriptionRu: z.string(),
    representativeNpcIds: z.array(EntityIdSchema),
    reputationMin: z.number().finite(),
    reputationMax: z.number().finite(),
    initialReputation: z.number().finite(),
    rankThresholds: z.array(
      z
        .object({
          rep: z.number().finite(),
          titleRu: z.string(),
          perkRu: z.string(),
        })
        .strict(),
    ),
  })
  .strict();
export const AlignmentSchema = z.union([
  z.literal("LG"),
  z.literal("NG"),
  z.literal("CG"),
  z.literal("LN"),
  z.literal("N"),
  z.literal("CN"),
  z.literal("LE"),
  z.literal("NE"),
  z.literal("CE"),
  z.literal("unaligned"),
  z.literal("any"),
]);
export const NpcDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    titleOrRoleRu: z.string(),
    raceRu: z.string(),
    alignment: AlignmentSchema,
    factionId: EntityIdSchema.optional(),
    homeLocationId: EntityIdSchema,
    homeRoomId: EntityIdSchema.optional(),
    portraitAsset: z.string().optional(),
    monsterTemplateId: EntityIdSchema.optional(),
    initialDisposition: z.union([
      z.literal("hostile"),
      z.literal("unfriendly"),
      z.literal("neutral"),
      z.literal("friendly"),
      z.literal("allied"),
    ]),
    personalitySummaryRu: z.string(),
    speechStyleRu: z.string(),
    hiddenMotivationRu: z.string().optional(),
    canJoinAsCompanion: z.boolean().optional(),
    dialogueTopics: z.array(
      z
        .object({
          topicId: z.string(),
          requiredFlags: z.array(z.string()).optional(),
          forbiddenFlags: z.array(z.string()).optional(),
          infoRu: z.string(),
          grantsFlag: z.string().optional(),
          unlocksQuestId: EntityIdSchema.optional(),
          revealsRegionPinId: EntityIdSchema.optional(),
        })
        .strict(),
    ),
    shopInventoryId: EntityIdSchema.optional(),
  })
  .strict();
export const QuestStageSchema = z
  .object({
    stageId: z.string(),
    summaryRu: z.string(),
    objectiveRu: z.string(),
    unlockConditionFlags: z.array(z.string()).optional(),
  })
  .strict();
export const QuestDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    chapterNumber: z.number().finite(),
    titleRu: z.string(),
    isMainQuest: z.boolean(),
    giverNpcId: EntityIdSchema.optional(),
    descriptionRu: z.string(),
    stages: z.array(QuestStageSchema),
    rewards: z
      .object({
        xp: z.number().finite().optional(),
        milestoneId: z.string().optional(),
        goldGp: z.number().finite().optional(),
        itemTemplateIds: z.array(EntityIdSchema).optional(),
        factionRepDelta: z
          .record(EntityIdSchema, z.number().finite())
          .optional(),
      })
      .strict(),
  })
  .strict();
export const EncounterDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    locationId: EntityIdSchema,
    roomId: EntityIdSchema.optional(),
    battlemapId: EntityIdSchema,
    triggerConditionRu: z.string(),
    isOptionalOrAvoidable: z.boolean(),
    parleyPossible: z.boolean(),
    enemySpawns: z.array(
      z
        .object({
          monsterTemplateId: EntityIdSchema,
          customNameRu: z.string().optional(),
          gridX: z.number().finite(),
          gridY: z.number().finite(),
          hpOverride: z.number().finite().optional(),
          specialLootItemIds: z.array(EntityIdSchema).optional(),
        })
        .strict(),
    ),
    partyEntryCells: z.array(
      z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
    ),
    environmentalRules: z
      .array(
        z
          .object({
            ruleId: z.string(),
            nameRu: z.string(),
            descriptionRu: z.string(),
            scriptedTriggerKey: z.string().optional(),
          })
          .strict(),
      )
      .optional(),
    xpRewardTotal: z.number().finite(),
    victoryFlagsToSet: z.array(z.string()).optional(),
    defeatFallbackHook: z.string().optional(),
  })
  .strict();
export const LoreRagChunkSchema = z
  .object({
    chunkId: z.string(),
    sourceFile: z.string(),
    pageNumber: z.number().finite().optional(),
    chapterNumber: z.number().finite(),
    locationId: EntityIdSchema.optional(),
    roomId: EntityIdSchema.optional(),
    tags: z.array(z.string()),
    spoilerGateFlags: z.array(z.string()),
    isDmSecret: z.boolean(),
    contentRu: z.string(),
  })
  .strict();
export const WorldClockEventSchema = z
  .object({
    id: z.string(),
    triggerDay: z.number().finite(),
    triggerHour: z.number().finite().optional(),
    requiredFlags: z.array(z.string()).optional(),
    cancelledByFlags: z.array(z.string()).optional(),
    titleRu: z.string(),
    effectDescriptionRu: z.string(),
    flagsToSet: z.record(
      z.string(),
      z.union([z.boolean(), z.number().finite(), z.string()]),
    ),
  })
  .strict();
export const DestinyDeckHookSchema = z
  .object({
    deckId: z.string(),
    nameRu: z.string(),
    seedable: z.boolean(),
    slots: z.array(
      z
        .object({
          slotId: z.string(),
          labelRu: z.string(),
          possibleCards: z.array(
            z
              .object({
                cardId: z.string(),
                nameRu: z.string(),
                prophecyTextRu: z.string(),
                worldMutationFlags: z.record(z.string(), z.string()),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
  })
  .strict();
export const AntagonistDirectorHookSchema = z
  .object({
    antagonistNpcId: EntityIdSchema,
    threatMeterFlag: z.string(),
    maxThreat: z.number().finite(),
    escalationThresholds: z.array(
      z
        .object({
          threshold: z.number().finite(),
          eventId: z.string(),
          descriptionRu: z.string(),
          dmDirectiveRu: z.string(),
        })
        .strict(),
    ),
  })
  .strict();
export const CampaignRuleModifiersSchema = z
  .object({
    cosmeticSpellOverrides: z.record(EntityIdSchema, z.string()).optional(),
    blockedPlaneTravel: z.boolean().optional(),
    enableDarkGiftsOnDeath: z.boolean().optional(),
    enableCorruptionTracker: z.boolean().optional(),
    customRestRulesRu: z.string().optional(),
  })
  .strict();
export const SizeCategorySchema = z.union([
  z.literal("tiny"),
  z.literal("small"),
  z.literal("medium"),
  z.literal("large"),
  z.literal("huge"),
  z.literal("gargantuan"),
]);
export const ClassLevelEntrySchema = z
  .object({
    classId: z.string(),
    subclassId: z.string().optional(),
    level: z.number().finite(),
  })
  .strict();
export const AbilityScoresSchema = z
  .object({
    STR: z.number().finite(),
    DEX: z.number().finite(),
    CON: z.number().finite(),
    INT: z.number().finite(),
    WIS: z.number().finite(),
    CHA: z.number().finite(),
  })
  .strict();
export const ProficiencyLevelSchema = z.union([
  z.literal(0),
  z.literal(0.5),
  z.literal(1),
  z.literal(2),
]);
export const HitDicePoolSchema = z
  .object({
    dieSize: z.union([
      z.literal(6),
      z.literal(8),
      z.literal(10),
      z.literal(12),
    ]),
    total: z.number().finite(),
    remaining: z.number().finite(),
  })
  .strict();
export const DeathSaveStateSchema = z
  .object({
    successes: z.union([
      z.literal(0),
      z.literal(1),
      z.literal(2),
      z.literal(3),
    ]),
    failures: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    stabilized: z.boolean(),
  })
  .strict();
export const SpeedProfileSchema = z
  .object({
    walk: z.number().finite(),
    fly: z.number().finite().optional(),
    hover: z.boolean().optional(),
    swim: z.number().finite().optional(),
    climb: z.number().finite().optional(),
    burrow: z.number().finite().optional(),
  })
  .strict();
export const SenseProfileSchema = z
  .object({
    darkvision: z.number().finite().optional(),
    blindsight: z.number().finite().optional(),
    tremorsense: z.number().finite().optional(),
    truesight: z.number().finite().optional(),
    passivePerception: z.number().finite(),
    passiveInvestigation: z.number().finite().optional(),
    passiveInsight: z.number().finite().optional(),
  })
  .strict();
export const DamageTypeSchema = z.union([
  z.literal("acid"),
  z.literal("bludgeoning"),
  z.literal("cold"),
  z.literal("fire"),
  z.literal("force"),
  z.literal("lightning"),
  z.literal("necrotic"),
  z.literal("piercing"),
  z.literal("poison"),
  z.literal("psychic"),
  z.literal("radiant"),
  z.literal("slashing"),
  z.literal("thunder"),
]);
export const DamageModifierTagSchema = z.union([
  z.literal("nonmagical"),
  z.literal("nonmagical_nonsilvered"),
  z.literal("nonmagical_nonadamantine"),
]);
export const DamageDefenseSchema = z
  .object({
    type: DamageTypeSchema,
    condition: DamageModifierTagSchema.optional(),
  })
  .strict();
export const ConditionIdSchema = z.union([
  z.literal("blinded"),
  z.literal("charmed"),
  z.literal("deafened"),
  z.literal("frightened"),
  z.literal("grappled"),
  z.literal("incapacitated"),
  z.literal("invisible"),
  z.literal("paralyzed"),
  z.literal("petrified"),
  z.literal("poisoned"),
  z.literal("prone"),
  z.literal("restrained"),
  z.literal("stunned"),
  z.literal("unconscious"),
]);
export const ActiveConditionSchema = z
  .object({
    id: ConditionIdSchema,
    sourceEntityId: EntityIdSchema.optional(),
    sourceEffectName: z.string(),
    durationType: z.union([
      z.literal("rounds"),
      z.literal("minutes"),
      z.literal("hours"),
      z.literal("until_save"),
      z.literal("until_rest"),
      z.literal("indefinite"),
    ]),
    remainingRounds: z.number().finite().optional(),
    endSave: z
      .object({
        ability: AbilityKeySchema,
        dc: z.number().finite(),
        timing: z.union([
          z.literal("start_of_turn"),
          z.literal("end_of_turn"),
          z.literal("on_damage"),
        ]),
      })
      .strict()
      .optional(),
    concentrationOwnerId: EntityIdSchema.optional(),
  })
  .strict();
export const MadnessInstanceSchema = z
  .object({
    tier: z.union([
      z.literal("short"),
      z.literal("long"),
      z.literal("indefinite"),
    ]),
    descriptionRu: z.string(),
    mechanicalEffectId: z.string().optional(),
    remainingMinutes: z.number().finite().optional(),
  })
  .strict();
export const ResourceCounterSchema = z
  .object({
    id: z.string(),
    nameRu: z.string(),
    current: z.number().finite(),
    max: z.number().finite(),
    rechargeOn: z.union([
      z.literal("short_rest"),
      z.literal("long_rest"),
      z.literal("dawn"),
      z.literal("dusk"),
      z.literal("manual"),
    ]),
    sourceFeatureId: z.string(),
  })
  .strict();
export const SpellSlotStateSchema = z
  .object({
    level: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
    ]),
    max: z.number().finite(),
    current: z.number().finite(),
  })
  .strict();
export const PactMagicStateSchema = z
  .object({
    slotLevel: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
    ]),
    max: z.number().finite(),
    current: z.number().finite(),
  })
  .strict();
export const ConcentrationStateSchema = z
  .object({
    spellId: EntityIdSchema,
    spellNameRu: z.string(),
    startedRound: z.number().finite().optional(),
    remainingRounds: z.number().finite().optional(),
    affectedEntityIds: z.array(EntityIdSchema),
    zoneId: EntityIdSchema.optional(),
  })
  .strict();
export const CharacterSpellbookStateSchema = z
  .object({
    spellcastingAbility: AbilityKeySchema.optional(),
    spellSaveDc: z.number().finite().optional(),
    spellAttackBonus: z.number().finite().optional(),
    knownCantripIds: z.array(EntityIdSchema),
    knownSpellIds: z.array(EntityIdSchema),
    preparedSpellIds: z.array(EntityIdSchema),
    alwaysPreparedSpellIds: z.array(EntityIdSchema),
    slots: z.array(SpellSlotStateSchema),
    pactMagic: PactMagicStateSchema.optional(),
    concentration: ConcentrationStateSchema.optional(),
  })
  .strict();
export const InventoryItemInstanceSchema = z
  .object({
    instanceId: EntityIdSchema,
    templateId: EntityIdSchema,
    nameRu: z.string(),
    quantity: z.number().finite(),
    isIdentified: z.boolean(),
    isAttuned: z.boolean(),
    chargesRemaining: z.number().finite().optional(),
    maxCharges: z.number().finite().optional(),
    customNotes: z.string().optional(),
  })
  .strict();
export const EquipmentSlotMapSchema = z
  .object({
    mainHand: EntityIdSchema.optional(),
    offHand: EntityIdSchema.optional(),
    armor: EntityIdSchema.optional(),
    shield: EntityIdSchema.optional(),
    cloak: EntityIdSchema.optional(),
    boots: EntityIdSchema.optional(),
    gloves: EntityIdSchema.optional(),
    ring1: EntityIdSchema.optional(),
    ring2: EntityIdSchema.optional(),
    amulet: EntityIdSchema.optional(),
  })
  .strict();
export const CurrencyPurseSchema = z
  .object({
    cp: z.number().finite(),
    sp: z.number().finite(),
    ep: z.number().finite(),
    gp: z.number().finite(),
    pp: z.number().finite(),
  })
  .strict();
export const PersonalityBlockSchema = z
  .object({
    traits: z.array(z.string()),
    ideals: z.array(z.string()),
    bonds: z.array(z.string()),
    flaws: z.array(z.string()),
    backstorySummary: z.string(),
    campaignHook: z.string().optional(),
    voiceStyleHintForAi: z.string().optional(),
  })
  .strict();
export const CharacterSheetSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string(),
    portraitAsset: z.string().optional(),
    tokenAsset: z.string().optional(),
    isProtagonist: z.boolean(),
    controlMode: z.union([
      z.literal("player_full"),
      z.literal("player_combat_ai_rp"),
    ]),
    isPregen: z.boolean().optional(),
    pregenId: z.string().optional(),
    raceId: z.string(),
    subraceId: z.string().optional(),
    backgroundId: z.string(),
    alignment: AlignmentSchema,
    size: SizeCategorySchema,
    classes: z.array(ClassLevelEntrySchema),
    totalLevel: z.number().finite(),
    xp: z.number().finite(),
    proficiencyBonus: z.number().finite(),
    inspiration: z.boolean(),
    abilities: AbilityScoresSchema,
    savingThrowProficiencies: z.array(AbilityKeySchema),
    skillProficiencies: z
      .object({
        athletics: ProficiencyLevelSchema,
        acrobatics: ProficiencyLevelSchema,
        sleight_of_hand: ProficiencyLevelSchema,
        stealth: ProficiencyLevelSchema,
        arcana: ProficiencyLevelSchema,
        history: ProficiencyLevelSchema,
        investigation: ProficiencyLevelSchema,
        nature: ProficiencyLevelSchema,
        religion: ProficiencyLevelSchema,
        animal_handling: ProficiencyLevelSchema,
        insight: ProficiencyLevelSchema,
        medicine: ProficiencyLevelSchema,
        perception: ProficiencyLevelSchema,
        survival: ProficiencyLevelSchema,
        deception: ProficiencyLevelSchema,
        intimidation: ProficiencyLevelSchema,
        performance: ProficiencyLevelSchema,
        persuasion: ProficiencyLevelSchema,
      })
      .strict(),
    armorProficiencies: z.array(z.string()),
    weaponProficiencies: z.array(z.string()),
    toolProficiencies: z.array(z.string()),
    languages: z.array(z.string()),
    maxHp: z.number().finite(),
    currentHp: z.number().finite(),
    tempHp: z.number().finite(),
    hitDice: z.array(HitDicePoolSchema),
    deathSaves: DeathSaveStateSchema,
    acBaseFormula: z.string(),
    calculatedAc: z.number().finite(),
    initiativeBonus: z.number().finite(),
    speed: SpeedProfileSchema,
    senses: SenseProfileSchema,
    damageResistances: z.array(DamageDefenseSchema),
    damageImmunities: z.array(DamageDefenseSchema),
    damageVulnerabilities: z.array(DamageTypeSchema),
    conditionImmunities: z.array(ConditionIdSchema),
    conditions: z.array(ActiveConditionSchema),
    exhaustionLevel: z.union([
      z.literal(0),
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
    ]),
    madness: z.array(MadnessInstanceSchema),
    featureIds: z.array(z.string()),
    featIds: z.array(z.string()),
    resources: z.array(ResourceCounterSchema),
    spellcasting: CharacterSpellbookStateSchema,
    inventory: z.array(InventoryItemInstanceSchema),
    equipped: EquipmentSlotMapSchema,
    attunedItemInstanceIds: z.array(EntityIdSchema),
    currency: CurrencyPurseSchema,
    personality: PersonalityBlockSchema,
    moduleExtensions: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export const RegionPinSchema = z
  .object({
    locationId: EntityIdSchema,
    nameRu: z.string(),
    xNorm: z.number().finite(),
    yNorm: z.number().finite(),
    iconType: z.union([
      z.literal("city"),
      z.literal("town"),
      z.literal("ruins"),
      z.literal("dungeon"),
      z.literal("landmark"),
      z.literal("camp"),
    ]),
    initiallyDiscovered: z.boolean(),
    spoilerCoverPatch: z
      .object({
        xNorm: z.number().finite(),
        yNorm: z.number().finite(),
        widthNorm: z.number().finite(),
        heightNorm: z.number().finite(),
      })
      .strict()
      .optional(),
    travelRoutes: z.array(
      z
        .object({
          targetLocationId: EntityIdSchema,
          distanceMiles: z.number().finite(),
          terrain: z.union([
            z.literal("road"),
            z.literal("trail"),
            z.literal("forest"),
            z.literal("hills"),
            z.literal("mountains"),
            z.literal("swamp"),
          ]),
          baseTravelHours: z.number().finite(),
          encounterRisk: z.union([
            z.literal("none"),
            z.literal("low"),
            z.literal("medium"),
            z.literal("high"),
          ]),
        })
        .strict(),
    ),
  })
  .strict();
export const RegionalMapConfigSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    imageAsset: z.string(),
    widthPx: z.number().finite(),
    heightPx: z.number().finite(),
    scaleTextRu: z.string(),
    milesPerHex: z.number().finite(),
    pins: z.array(RegionPinSchema),
  })
  .strict();
export const TerrainFlagSchema = z.union([
  z.literal("normal"),
  z.literal("wall"),
  z.literal("difficult"),
  z.literal("water_shallow"),
  z.literal("water_deep"),
  z.literal("pit"),
  z.literal("elevation_high"),
  z.literal("hazard"),
  z.literal("half_cover"),
  z.literal("three_quarters_cover"),
]);
export const BattlemapCalibrationSchema = z
  .object({
    id: EntityIdSchema,
    locationId: EntityIdSchema,
    nameRu: z.string(),
    imageAsset: z.string(),
    imageWidthPx: z.number().finite(),
    imageHeightPx: z.number().finite(),
    printedFeetPerSquare: z.union([z.literal(5), z.literal(10)]),
    tacticalFeetPerCell: z.literal(5),
    subGridMultiplier: z.union([z.literal(1), z.literal(2)]),
    originX: z.number().finite(),
    originY: z.number().finite(),
    cellSizePx: z.number().finite(),
    gridCols: z.number().finite(),
    gridRows: z.number().finite(),
    terrainCells: z.record(z.string(), z.array(TerrainFlagSchema)),
    visionWalls: z.array(
      z
        .object({
          x1: z.number().finite(),
          y1: z.number().finite(),
          x2: z.number().finite(),
          y2: z.number().finite(),
          blocksLight: z.boolean(),
          blocksMovement: z.boolean(),
          doorId: EntityIdSchema.optional(),
        })
        .strict(),
    ),
    spoilerOverlays: z.array(
      z
        .object({
          id: z.string(),
          revealConditionFlag: z.string(),
          xPx: z.number().finite(),
          yPx: z.number().finite(),
          wPx: z.number().finite(),
          hPx: z.number().finite(),
          fillStyle: z.union([
            z.literal("stone_blur"),
            z.literal("parchment_patch"),
            z.literal("fog_mask"),
          ]),
        })
        .strict(),
    ),
  })
  .strict();
export const LightingLevelSchema = z.union([
  z.literal("bright"),
  z.literal("dim"),
  z.literal("darkness"),
]);
export const RoomPoiSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    kind: z.union([
      z.literal("npc"),
      z.literal("loot_container"),
      z.literal("clue"),
      z.literal("interactable"),
      z.literal("shrine"),
      z.literal("shop"),
      z.literal("rest_spot"),
    ]),
    discovered: z.boolean(),
    detectDc: z.number().finite().optional(),
    descriptionRu: z.string(),
    gridPos: z
      .object({ x: z.number().finite(), y: z.number().finite() })
      .strict()
      .optional(),
    linkedNpcId: EntityIdSchema.optional(),
    linkedLootTableId: EntityIdSchema.optional(),
    linkedQuestFlag: z.string().optional(),
  })
  .strict();
export const TrapDefinitionSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    roomId: EntityIdSchema,
    state: z.union([
      z.literal("armed"),
      z.literal("detected"),
      z.literal("disarmed"),
      z.literal("triggered"),
    ]),
    detectDc: z.number().finite(),
    disarmDc: z.number().finite(),
    triggerDescriptionRu: z.string(),
    saveAbility: z.union([
      z.literal("STR"),
      z.literal("DEX"),
      z.literal("CON"),
      z.literal("WIS"),
    ]),
    saveDc: z.number().finite(),
    damageDice: DiceFormulaSchema,
    damageType: DamageTypeSchema,
    effectCondition: ConditionIdSchema.optional(),
    cells: z
      .array(
        z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
      )
      .optional(),
    spoilerCoverRect: z
      .object({
        x: z.number().finite(),
        y: z.number().finite(),
        w: z.number().finite(),
        h: z.number().finite(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const RoomNodeSchema = z
  .object({
    id: EntityIdSchema,
    mapCode: z.string(),
    nameRu: z.string(),
    locationId: EntityIdSchema,
    lighting: LightingLevelSchema,
    boxedTextRu: z.string().optional(),
    dmNotesRu: z.string(),
    pinXNorm: z.number().finite(),
    pinYNorm: z.number().finite(),
    fogRevealPolygon: z.array(
      z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
    ),
    pois: z.array(RoomPoiSchema),
    traps: z.array(TrapDefinitionSchema),
    encounterIds: z.array(EntityIdSchema),
    ambientAudioTrack: z.string().optional(),
  })
  .strict();
export const DoorConnectionSchema = z
  .object({
    id: EntityIdSchema,
    fromRoomId: EntityIdSchema,
    toRoomId: EntityIdSchema,
    kind: z.union([
      z.literal("open_passage"),
      z.literal("door"),
      z.literal("locked_door"),
      z.literal("barred_door"),
      z.literal("secret_door"),
      z.literal("chimney_climb"),
      z.literal("bridge"),
    ]),
    state: z.union([
      z.literal("open"),
      z.literal("closed"),
      z.literal("locked"),
      z.literal("stuck"),
      z.literal("hidden"),
      z.literal("discovered"),
    ]),
    detectDc: z.number().finite().optional(),
    pickLockDc: z.number().finite().optional(),
    forceOpenDc: z.number().finite().optional(),
    keyItemId: EntityIdSchema.optional(),
    gridEdge: z
      .object({
        x1: z.number().finite(),
        y1: z.number().finite(),
        x2: z.number().finite(),
        y2: z.number().finite(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const CreatureTypeSchema = z.union([
  z.literal("aberration"),
  z.literal("beast"),
  z.literal("celestial"),
  z.literal("construct"),
  z.literal("dragon"),
  z.literal("elemental"),
  z.literal("fey"),
  z.literal("fiend"),
  z.literal("giant"),
  z.literal("humanoid"),
  z.literal("monstrosity"),
  z.literal("ooze"),
  z.literal("plant"),
  z.literal("undead"),
]);
export const AoEShapeSchema = z.union([
  z.literal("sphere"),
  z.literal("cube"),
  z.literal("cone"),
  z.literal("line"),
  z.literal("cylinder"),
]);
export const MonsterActionSchema = z
  .object({
    id: z.string(),
    nameRu: z.string(),
    category: z.union([
      z.literal("action"),
      z.literal("bonus_action"),
      z.literal("reaction"),
      z.literal("legendary_action"),
      z.literal("trait"),
    ]),
    descriptionRu: z.string(),
    recharge: z
      .object({ minRoll: z.number().finite(), maxRoll: z.number().finite() })
      .strict()
      .optional(),
    usesPerDay: z.number().finite().optional(),
    multiattackPlan: z
      .array(
        z
          .object({
            actionId: z.string(),
            count: z.number().finite(),
            disadvantageOnSecond: z.boolean().optional(),
          })
          .strict(),
      )
      .optional(),
    attack: z
      .object({
        kind: z.union([
          z.literal("melee_weapon"),
          z.literal("ranged_weapon"),
          z.literal("melee_or_ranged_weapon"),
          z.literal("melee_spell"),
          z.literal("ranged_spell"),
        ]),
        toHit: z.number().finite(),
        reachFt: z.number().finite().optional(),
        normalRangeFt: z.number().finite().optional(),
        maxRangeFt: z.number().finite().optional(),
        damageDice: DiceFormulaSchema,
        damageType: DamageTypeSchema,
        extraDamageDice: DiceFormulaSchema.optional(),
        extraDamageType: DamageTypeSchema.optional(),
        onHitSave: z
          .object({
            ability: AbilityKeySchema,
            dc: z.number().finite(),
            extraDamageDice: DiceFormulaSchema.optional(),
            extraDamageType: DamageTypeSchema.optional(),
            halfOnSuccess: z.boolean().optional(),
            applyCondition: ConditionIdSchema.optional(),
            reduceMaxHp: z.boolean().optional(),
            specialEffectId: z.string().optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    saveAbilityAction: z
      .object({
        ability: AbilityKeySchema,
        dc: z.number().finite(),
        aoe: z
          .object({ shape: AoEShapeSchema, sizeFeet: z.number().finite() })
          .strict()
          .optional(),
        rangeFeet: z.number().finite().optional(),
        damageDice: DiceFormulaSchema.optional(),
        damageType: DamageTypeSchema.optional(),
        halfOnSuccess: z.boolean().optional(),
        applyCondition: ConditionIdSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const MonsterTemplateSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    nameEn: z.string().optional(),
    size: SizeCategorySchema,
    creatureType: CreatureTypeSchema,
    tags: z.array(z.string()),
    alignment: AlignmentSchema,
    ac: z.number().finite(),
    acSourceRu: z.string().optional(),
    maxHp: z.number().finite(),
    hpFormula: DiceFormulaSchema,
    speed: SpeedProfileSchema,
    abilities: AbilityScoresSchema,
    savingThrows: z
      .object({
        STR: z.number().finite(),
        DEX: z.number().finite(),
        CON: z.number().finite(),
        INT: z.number().finite(),
        WIS: z.number().finite(),
        CHA: z.number().finite(),
      })
      .strict()
      .partial()
      .optional(),
    skills: z
      .object({
        athletics: z.number().finite(),
        acrobatics: z.number().finite(),
        sleight_of_hand: z.number().finite(),
        stealth: z.number().finite(),
        arcana: z.number().finite(),
        history: z.number().finite(),
        investigation: z.number().finite(),
        nature: z.number().finite(),
        religion: z.number().finite(),
        animal_handling: z.number().finite(),
        insight: z.number().finite(),
        medicine: z.number().finite(),
        perception: z.number().finite(),
        survival: z.number().finite(),
        deception: z.number().finite(),
        intimidation: z.number().finite(),
        performance: z.number().finite(),
        persuasion: z.number().finite(),
      })
      .strict()
      .partial()
      .optional(),
    damageVulnerabilities: z.array(DamageTypeSchema),
    damageResistances: z.array(DamageDefenseSchema),
    damageImmunities: z.array(DamageDefenseSchema),
    conditionImmunities: z.array(ConditionIdSchema),
    senses: SenseProfileSchema,
    languages: z.array(z.string()),
    challengeRating: z.number().finite(),
    xp: z.number().finite(),
    traits: z.array(MonsterActionSchema),
    actions: z.array(MonsterActionSchema),
    reactions: z.array(MonsterActionSchema),
    legendaryActions: z.array(MonsterActionSchema).optional(),
    spellcasting: z
      .object({
        casterLevel: z.number().finite(),
        ability: AbilityKeySchema,
        saveDc: z.number().finite(),
        attackBonus: z.number().finite(),
        slots: z.record(z.coerce.number(), z.number().finite()),
        preparedSpellIds: z.array(EntityIdSchema),
        innateSpells: z
          .array(
            z
              .object({
                spellId: EntityIdSchema,
                usesPerDay: z.number().finite().optional(),
                atWill: z.boolean().optional(),
              })
              .strict(),
          )
          .optional(),
      })
      .strict()
      .optional(),
    tacticalArchetype: z.union([
      z.literal("skirmisher"),
      z.literal("brute"),
      z.literal("soldier"),
      z.literal("ambusher"),
      z.literal("caster"),
      z.literal("boss_dragon"),
      z.literal("undead_controller"),
    ]),
    moraleThresholdHpRatio: z.number().finite().optional(),
    portraitAsset: z.string().optional(),
    tokenAsset: z.string().optional(),
    loreSummaryRu: z.string().optional(),
    sourceBook: z.union([z.literal("MM"), z.literal("MODULE")]),
  })
  .strict();
export const ItemCategorySchema = z.union([
  z.literal("weapon"),
  z.literal("armor"),
  z.literal("shield"),
  z.literal("potion"),
  z.literal("scroll"),
  z.literal("wand"),
  z.literal("staff"),
  z.literal("ring"),
  z.literal("wondrous"),
  z.literal("ammunition"),
  z.literal("gear"),
  z.literal("tool"),
  z.literal("treasure"),
  z.literal("quest_item"),
]);
export const WeaponPropertySchema = z.union([
  z.literal("ammunition"),
  z.literal("finesse"),
  z.literal("heavy"),
  z.literal("light"),
  z.literal("loading"),
  z.literal("range"),
  z.literal("reach"),
  z.literal("special"),
  z.literal("thrown"),
  z.literal("two_handed"),
  z.literal("versatile"),
  z.literal("silvered"),
]);
export const ItemTemplateSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    nameEn: z.string().optional(),
    category: ItemCategorySchema,
    rarity: z.union([
      z.literal("common"),
      z.literal("uncommon"),
      z.literal("rare"),
      z.literal("very_rare"),
      z.literal("legendary"),
      z.literal("artifact"),
    ]),
    costGp: z.number().finite(),
    weightLb: z.number().finite(),
    requiresAttunement: z.boolean(),
    attunementRestrictionRu: z.string().optional(),
    isMagical: z.boolean(),
    weaponData: z
      .object({
        proficiencyGroup: z.union([
          z.literal("simple_melee"),
          z.literal("simple_ranged"),
          z.literal("martial_melee"),
          z.literal("martial_ranged"),
        ]),
        damageDice: DiceFormulaSchema,
        versatileDice: DiceFormulaSchema.optional(),
        damageType: DamageTypeSchema,
        properties: z.array(WeaponPropertySchema),
        normalRangeFt: z.number().finite().optional(),
        maxRangeFt: z.number().finite().optional(),
        magicAttackBonus: z.number().finite().optional(),
        magicDamageBonus: z.number().finite().optional(),
        extraDamageDice: DiceFormulaSchema.optional(),
        extraDamageType: DamageTypeSchema.optional(),
        extraDamageCondition: z.string().optional(),
      })
      .strict()
      .optional(),
    armorData: z
      .object({
        armorClassCategory: z.union([
          z.literal("light"),
          z.literal("medium"),
          z.literal("heavy"),
          z.literal("shield"),
        ]),
        baseAc: z.number().finite(),
        dexCap: z.number().finite().optional(),
        minStrength: z.number().finite().optional(),
        stealthDisadvantage: z.boolean(),
        magicAcBonus: z.number().finite().optional(),
      })
      .strict()
      .optional(),
    charges: z
      .object({
        max: z.number().finite(),
        rechargeDice: DiceFormulaSchema,
        rechargeTiming: z.union([z.literal("dawn"), z.literal("dusk")]),
        destroyOnLastChargeRoll1: z.boolean(),
        spellsGranted: z.array(
          z
            .object({
              spellId: EntityIdSchema,
              chargeCost: z.number().finite(),
              castAtLevel: z.number().finite().optional(),
              fixedSaveDc: z.number().finite().optional(),
              requiresClassSpellList: z.boolean().optional(),
            })
            .strict(),
        ),
      })
      .strict()
      .optional(),
    passiveBonuses: z
      .object({
        acBonus: z.number().finite().optional(),
        saveBonus: z.number().finite().optional(),
        setAbilityScore: AbilityScoresSchema.partial().optional(),
        minWalkSpeed: z.number().finite().optional(),
        jumpMultiplier: z.number().finite().optional(),
      })
      .strict()
      .optional(),
    consumableEffect: z
      .object({
        healingDice: DiceFormulaSchema.optional(),
        grantCondition: ConditionIdSchema.optional(),
        durationMinutes: z.number().finite().optional(),
        grantFlySpeedEqualWalk: z.boolean().optional(),
        removeExhaustionAndDiseases: z.boolean().optional(),
        maximizeHitDiceHours: z.number().finite().optional(),
      })
      .strict()
      .optional(),
    descriptionRu: z.string(),
    imageAsset: z.string().optional(),
    sourceBook: z.union([
      z.literal("PHB"),
      z.literal("DMG"),
      z.literal("MODULE"),
    ]),
  })
  .strict();
export const CampaignPackManifestSchema = z
  .object({
    id: z.string(),
    version: z.string(),
    titleRu: z.string(),
    subtitleRu: z.string(),
    recommendedLevels: z
      .object({ min: z.number().finite(), max: z.number().finite() })
      .strict(),
    recommendedPartySize: z
      .object({ min: z.number().finite(), max: z.number().finite() })
      .strict(),
    theme: CampaignThemeTokensSchema,
    aiDmSystemPersonaRu: z.string(),
    startingLocationId: EntityIdSchema,
    startingRoomId: EntityIdSchema,
    startingWorldDate: z
      .object({
        calendarNameRu: z.string(),
        day: z.number().finite(),
        hour: z.number().finite(),
        weatherRu: z.string(),
      })
      .strict(),
    pregeneratedCharacters: z.array(CharacterSheetSchema),
    regionalMap: RegionalMapConfigSchema,
    battlemaps: z.array(BattlemapCalibrationSchema),
    rooms: z.array(RoomNodeSchema),
    doors: z.array(DoorConnectionSchema),
    npcs: z.array(NpcDefinitionSchema),
    factions: z.array(FactionDefinitionSchema),
    quests: z.array(QuestDefinitionSchema),
    encounters: z.array(EncounterDefinitionSchema),
    moduleMonsters: z.array(MonsterTemplateSchema),
    moduleItems: z.array(ItemTemplateSchema),
    loreChunks: z.array(LoreRagChunkSchema),
    worldClockEvents: z.array(WorldClockEventSchema).optional(),
    destinyDeck: DestinyDeckHookSchema.optional(),
    antagonistDirector: AntagonistDirectorHookSchema.optional(),
    ruleModifiers: CampaignRuleModifiersSchema.optional(),
  })
  .strict();
export const CombatFactionSchema = z.union([
  z.literal("party"),
  z.literal("ally"),
  z.literal("enemy"),
  z.literal("neutral"),
]);
export const CombatantStateSchema = z
  .object({
    combatantId: EntityIdSchema,
    sourceId: EntityIdSchema,
    kind: z.union([
      z.literal("pc"),
      z.literal("companion"),
      z.literal("monster"),
    ]),
    nameRu: z.string(),
    faction: CombatFactionSchema,
    size: SizeCategorySchema,
    gridX: z.number().finite(),
    gridY: z.number().finite(),
    footprintCells: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    elevationFt: z.number().finite(),
    facingDeg: z.number().finite().optional(),
    initiative: z.number().finite(),
    initiativeTieBreakerDex: z.number().finite(),
    isSurprised: z.boolean(),
    maxHp: z.number().finite(),
    currentHp: z.number().finite(),
    tempHp: z.number().finite(),
    ac: z.number().finite(),
    speedFt: z.number().finite(),
    remainingMovementFt: z.number().finite(),
    hasUsedAction: z.boolean(),
    hasUsedBonusAction: z.boolean(),
    hasUsedReaction: z.boolean(),
    hasUsedFreeObjectInteraction: z.boolean(),
    isDodging: z.boolean(),
    isDisengaging: z.boolean(),
    isHidden: z.boolean(),
    stealthRollTotal: z.number().finite().optional(),
    readyAction: z
      .object({ triggerTextRu: z.string(), actionType: z.string() })
      .strict()
      .optional(),
    conditions: z.array(ActiveConditionSchema),
    tokenAsset: z.string().optional(),
    lightRadiusBrightFt: z.number().finite().optional(),
    lightRadiusDimFt: z.number().finite().optional(),
    monsterCooldowns: z.record(z.string(), z.boolean()).optional(),
    monsterUsesLeft: z.record(z.string(), z.number().finite()).optional(),
  })
  .strict();
export const ActiveBattleZoneSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    sourceCombatantId: EntityIdSchema,
    spellId: EntityIdSchema.optional(),
    shape: AoEShapeSchema,
    originX: z.number().finite(),
    originY: z.number().finite(),
    radiusFt: z.number().finite(),
    directionDeg: z.number().finite().optional(),
    remainingRounds: z.number().finite(),
    isDifficultTerrain: z.boolean().optional(),
    isHeavilyObscured: z.boolean().optional(),
    damageOnEnterOrStart: z
      .object({
        dice: DiceFormulaSchema,
        type: DamageTypeSchema,
        saveAbility: z
          .union([
            z.literal("STR"),
            z.literal("DEX"),
            z.literal("CON"),
            z.literal("WIS"),
          ])
          .optional(),
        saveDc: z.number().finite().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const CombatActionIntentSchema = z.union([
  z
    .object({
      type: z.literal("move"),
      path: z.array(
        z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
      ),
    })
    .strict(),
  z
    .object({
      type: z.literal("attack"),
      weaponOrActionId: z.string(),
      targetCombatantId: EntityIdSchema,
      nonLethal: z.boolean().optional(),
      reckless: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("cast_spell"),
      spellId: EntityIdSchema,
      slotLevel: z.number().finite(),
      targetIds: z.array(EntityIdSchema).optional(),
      targetPoint: z
        .object({ x: z.number().finite(), y: z.number().finite() })
        .strict()
        .optional(),
      directionDeg: z.number().finite().optional(),
    })
    .strict(),
  z.object({ type: z.literal("dash") }).strict(),
  z.object({ type: z.literal("disengage") }).strict(),
  z.object({ type: z.literal("dodge") }).strict(),
  z.object({ type: z.literal("hide") }).strict(),
  z
    .object({
      type: z.literal("help"),
      targetCombatantId: EntityIdSchema,
      allyId: EntityIdSchema.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("shove"),
      targetCombatantId: EntityIdSchema,
      mode: z.union([z.literal("prone"), z.literal("push")]),
    })
    .strict(),
  z
    .object({ type: z.literal("grapple"), targetCombatantId: EntityIdSchema })
    .strict(),
  z.object({ type: z.literal("stand_up") }).strict(),
  z
    .object({
      type: z.literal("use_item"),
      itemInstanceId: EntityIdSchema,
      targetCombatantId: EntityIdSchema.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("use_feature"),
      featureId: z.string(),
      targetIds: z.array(EntityIdSchema).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("improvise_ai_stunt"),
      playerDescriptionRu: z.string(),
    })
    .strict(),
  z.object({ type: z.literal("end_turn") }).strict(),
]);
export const CombatStateSchema = z
  .object({
    combatId: EntityIdSchema,
    battlemapId: EntityIdSchema,
    encounterId: EntityIdSchema.optional(),
    status: z.union([
      z.literal("active"),
      z.literal("victory"),
      z.literal("defeat"),
      z.literal("fled"),
      z.literal("parley_resolved"),
    ]),
    round: z.number().finite(),
    turnIndex: z.number().finite(),
    turnOrder: z.array(EntityIdSchema),
    combatants: z.record(EntityIdSchema, CombatantStateSchema),
    activeZones: z.array(ActiveBattleZoneSchema),
    visibleCells: z.array(z.string()),
    exploredCells: z.array(z.string()),
    pendingReaction: z
      .object({
        reactorId: EntityIdSchema,
        triggerType: z.union([
          z.literal("opportunity_attack"),
          z.literal("spell_shield"),
          z.literal("hellish_rebuke"),
          z.literal("uncanny_dodge"),
          z.literal("protection_style"),
        ]),
        triggerCombatantId: EntityIdSchema,
        incomingAttackRoll: z.number().finite().optional(),
        incomingDamage: z.number().finite().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const SpellSchoolSchema = z.union([
  z.literal("abjuration"),
  z.literal("conjuration"),
  z.literal("divination"),
  z.literal("enchantment"),
  z.literal("evocation"),
  z.literal("illusion"),
  z.literal("necromancy"),
  z.literal("transmutation"),
]);
export const SpellResolutionModeSchema = z.union([
  z.literal("deterministic_engine"),
  z.literal("hybrid_ai_adjudicated"),
]);
export const SpellTemplateSchema = z
  .object({
    id: EntityIdSchema,
    nameRu: z.string(),
    nameEn: z.string().optional(),
    level: z.union([
      z.literal(0),
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
    ]),
    school: SpellSchoolSchema,
    classes: z.array(z.string()),
    castingTime: z.string(),
    actionCost: z.union([
      z.literal("action"),
      z.literal("bonus_action"),
      z.literal("reaction"),
      z.literal("minute"),
      z.literal("ten_minutes"),
      z.literal("hour"),
      z.literal("special"),
    ]),
    reactionTriggerRu: z.string().optional(),
    rangeFeet: z.union([
      z.number().finite(),
      z.literal("self"),
      z.literal("touch"),
      z.literal("sight"),
      z.literal("unlimited"),
    ]),
    aoe: z
      .object({
        shape: AoEShapeSchema,
        sizeFeet: z.number().finite(),
        widthFeet: z.number().finite().optional(),
      })
      .strict()
      .optional(),
    components: z
      .object({
        verbal: z.boolean(),
        somatic: z.boolean(),
        material: z.boolean(),
        materialDescriptionRu: z.string().optional(),
        materialCostGp: z.number().finite().optional(),
        materialConsumed: z.boolean().optional(),
      })
      .strict(),
    ritual: z.boolean(),
    concentration: z.boolean(),
    durationTextRu: z.string(),
    durationRounds: z.number().finite().optional(),
    resolutionMode: SpellResolutionModeSchema,
    attackType: z
      .union([z.literal("melee_spell"), z.literal("ranged_spell")])
      .optional(),
    saveAbility: AbilityKeySchema.optional(),
    saveHalfOnSuccess: z.boolean().optional(),
    damageFormula: DiceFormulaSchema.optional(),
    damageType: DamageTypeSchema.optional(),
    healingFormula: DiceFormulaSchema.optional(),
    appliesConditions: z.array(ConditionIdSchema).optional(),
    upcastScaling: z
      .object({
        extraDicePerSlot: DiceFormulaSchema.optional(),
        extraTargetsPerSlot: z.number().finite().optional(),
        notesRu: z.string().optional(),
      })
      .strict()
      .optional(),
    descriptionRu: z.string(),
    higherLevelsRu: z.string().optional(),
    sourceBook: z.union([z.literal("PHB"), z.literal("MODULE")]),
  })
  .strict();
export const RealismSettingsSchema = z
  .object({
    progressionMode: z.union([z.literal("milestone"), z.literal("xp")]),
    trackEncumbrance: z.boolean(),
    trackAmmunition: z.boolean(),
    trackRationsAndWater: z.boolean(),
    trackLightSourcesAndTorches: z.boolean(),
    requireCostlySpellComponents: z.boolean(),
    enableDmgMadness: z.boolean(),
    enableFlankingAdvantage: z.boolean(),
    autoRollNpcDice: z.boolean(),
    allowDeathSavesForAllies: z.boolean(),
  })
  .strict();
