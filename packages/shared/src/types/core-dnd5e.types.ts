/**
 * Core D&D 5e (2014) Domain Contracts
 * Target: Browser Hybrid RPG Engine ("Engine is Law, LLM is Voice")
 * UI & Data Language: Russian (ru-RU), Code Identifiers: English
 */

export type EntityId = string;
export type IsoTimestamp = string;

export type AbilityKey = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export type SkillKey =
  | 'athletics'
  | 'acrobatics'
  | 'sleight_of_hand'
  | 'stealth'
  | 'arcana'
  | 'history'
  | 'investigation'
  | 'nature'
  | 'religion'
  | 'animal_handling'
  | 'insight'
  | 'medicine'
  | 'perception'
  | 'survival'
  | 'deception'
  | 'intimidation'
  | 'performance'
  | 'persuasion';

export const SKILL_TO_ABILITY: Record<SkillKey, AbilityKey> = {
  athletics: 'STR',
  acrobatics: 'DEX',
  sleight_of_hand: 'DEX',
  stealth: 'DEX',
  arcana: 'INT',
  history: 'INT',
  investigation: 'INT',
  nature: 'INT',
  religion: 'INT',
  animal_handling: 'WIS',
  insight: 'WIS',
  medicine: 'WIS',
  perception: 'WIS',
  survival: 'WIS',
  deception: 'CHA',
  intimidation: 'CHA',
  performance: 'CHA',
  persuasion: 'CHA',
};

export type SizeCategory = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan';

export type CreatureType =
  | 'aberration'
  | 'beast'
  | 'celestial'
  | 'construct'
  | 'dragon'
  | 'elemental'
  | 'fey'
  | 'fiend'
  | 'giant'
  | 'humanoid'
  | 'monstrosity'
  | 'ooze'
  | 'plant'
  | 'undead';

export type Alignment =
  | 'LG' | 'NG' | 'CG'
  | 'LN' | 'N'  | 'CN'
  | 'LE' | 'NE' | 'CE'
  | 'unaligned'
  | 'any';

export type DamageType =
  | 'acid'
  | 'bludgeoning'
  | 'cold'
  | 'fire'
  | 'force'
  | 'lightning'
  | 'necrotic'
  | 'piercing'
  | 'poison'
  | 'psychic'
  | 'radiant'
  | 'slashing'
  | 'thunder';

export type DamageModifierTag =
  | 'nonmagical'
  | 'nonmagical_nonsilvered'
  | 'nonmagical_nonadamantine';

export interface DamageDefense {
  type: DamageType;
  condition?: DamageModifierTag;
}

export type ConditionId =
  | 'blinded'
  | 'charmed'
  | 'deafened'
  | 'frightened'
  | 'grappled'
  | 'incapacitated'
  | 'invisible'
  | 'paralyzed'
  | 'petrified'
  | 'poisoned'
  | 'prone'
  | 'restrained'
  | 'stunned'
  | 'unconscious';

export interface ActiveCondition {
  id: ConditionId;
  sourceEntityId?: EntityId;
  sourceEffectName: string;
  durationType: 'rounds' | 'minutes' | 'hours' | 'until_save' | 'until_rest' | 'indefinite';
  remainingRounds?: number;
  endSave?: {
    ability: AbilityKey;
    dc: number;
    timing: 'start_of_turn' | 'end_of_turn' | 'on_damage';
  };
  concentrationOwnerId?: EntityId;
}

export type DiceFormula = string; // Normalized EN notation e.g. "2d6+3", parsed from RU "2к6 + 3"

export type RollMode = 'normal' | 'advantage' | 'disadvantage';

export interface DiceRollRecord {
  id: string;
  timestamp: IsoTimestamp;
  seed: number;
  rollIndex: number;
  actorId: EntityId;
  actorName: string;
  reason: string;
  formula: DiceFormula;
  mode: RollMode;
  rawRolls: number[];
  keptRolls: number[];
  modifiers: Array<{ label: string; value: number }>;
  total: number;
  targetDcOrAc?: number;
  outcome?: 'critical_success' | 'success' | 'failure' | 'critical_failure';
  isHiddenFromPlayer?: boolean;
}

export interface CurrencyPurse {
  cp: number; // мм
  sp: number; // см
  ep: number; // эм
  gp: number; // зм
  pp: number; // пм
}

export type AbilityScores = Record<AbilityKey, number>;

export type ProficiencyLevel = 0 | 0.5 | 1 | 2; // none, Jack of All Trades, proficient, expertise

export interface SpeedProfile {
  walk: number;
  fly?: number;
  hover?: boolean;
  swim?: number;
  climb?: number;
  burrow?: number;
}

export interface SenseProfile {
  darkvision?: number;
  blindsight?: number;
  tremorsense?: number;
  truesight?: number;
  passivePerception: number;
  passiveInvestigation?: number;
  passiveInsight?: number;
}

export interface HitDicePool {
  dieSize: 6 | 8 | 10 | 12;
  total: number;
  remaining: number;
}

export interface ClassLevelEntry {
  classId: string;       // e.g. "fighter", "wizard", "cleric"
  subclassId?: string;   // e.g. "champion", "life_domain", "evocation"
  level: number;         // 1..10 (extensible to 20)
}

export interface ResourceCounter {
  id: string;
  nameRu: string;
  current: number;
  max: number;
  rechargeOn: 'short_rest' | 'long_rest' | 'dawn' | 'dusk' | 'manual';
  sourceFeatureId: string;
}

export interface SpellSlotState {
  level: 1 | 2 | 3 | 4 | 5;
  max: number;
  current: number;
}

export interface PactMagicState {
  slotLevel: 1 | 2 | 3 | 4 | 5;
  max: number;
  current: number;
}

export interface ConcentrationState {
  spellId: EntityId;
  spellNameRu: string;
  startedRound?: number;
  remainingRounds?: number;
  affectedEntityIds: EntityId[];
  zoneId?: EntityId;
}

export interface CharacterSpellbookState {
  spellcastingAbility?: AbilityKey;
  spellSaveDc?: number;
  spellAttackBonus?: number;
  knownCantripIds: EntityId[];
  knownSpellIds: EntityId[];       // Bard, Sorcerer, Ranger, Warlock, Wizard book
  preparedSpellIds: EntityId[];    // Cleric, Druid, Paladin, Wizard prepared
  alwaysPreparedSpellIds: EntityId[]; // Domain / Oath / Race spells
  slots: SpellSlotState[];
  pactMagic?: PactMagicState;
  concentration?: ConcentrationState;
}

export interface PersonalityBlock {
  traits: string[];
  ideals: string[];
  bonds: string[];
  flaws: string[];
  backstorySummary: string;
  campaignHook?: string; // e.g. LMoP personal tie to Phandalin / Gundren / Thundertree
  voiceStyleHintForAi?: string; // Guidance for AI-DM when voicing this companion
}

export interface EquipmentSlotMap {
  mainHand?: EntityId;
  offHand?: EntityId;
  armor?: EntityId;
  shield?: EntityId;
  cloak?: EntityId;
  boots?: EntityId;
  gloves?: EntityId;
  ring1?: EntityId;
  ring2?: EntityId;
  amulet?: EntityId;
}

export interface InventoryItemInstance {
  instanceId: EntityId;
  templateId: EntityId;
  nameRu: string;
  quantity: number;
  isIdentified: boolean;
  isAttuned: boolean;
  chargesRemaining?: number;
  maxCharges?: number;
  customNotes?: string;
}

export interface DeathSaveState {
  successes: 0 | 1 | 2 | 3;
  failures: 0 | 1 | 2 | 3;
  stabilized: boolean;
}

export interface MadnessInstance {
  tier: 'short' | 'long' | 'indefinite';
  descriptionRu: string;
  mechanicalEffectId?: string;
  remainingMinutes?: number;
}

export interface CharacterSheet {
  id: EntityId;
  name: string;
  portraitAsset?: string;
  tokenAsset?: string;
  isProtagonist: boolean;
  controlMode: 'player_full' | 'player_combat_ai_rp';
  isPregen?: boolean;
  pregenId?: string;

  raceId: string;
  subraceId?: string;
  backgroundId: string;
  alignment: Alignment;
  size: SizeCategory;
  classes: ClassLevelEntry[];
  totalLevel: number;
  xp: number;
  proficiencyBonus: number;
  inspiration: boolean;

  abilities: AbilityScores;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: Record<SkillKey, ProficiencyLevel>;
  armorProficiencies: string[];
  weaponProficiencies: string[];
  toolProficiencies: string[];
  languages: string[];

  maxHp: number;
  currentHp: number;
  tempHp: number;
  hitDice: HitDicePool[];
  deathSaves: DeathSaveState;
  acBaseFormula: string;
  calculatedAc: number;
  initiativeBonus: number;
  speed: SpeedProfile;
  senses: SenseProfile;

  damageResistances: DamageDefense[];
  damageImmunities: DamageDefense[];
  damageVulnerabilities: DamageType[];
  conditionImmunities: ConditionId[];

  conditions: ActiveCondition[];
  exhaustionLevel: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  madness: MadnessInstance[];

  featureIds: string[];
  featIds: string[];
  resources: ResourceCounter[];
  spellcasting: CharacterSpellbookState;

  inventory: InventoryItemInstance[];
  equipped: EquipmentSlotMap;
  attunedItemInstanceIds: EntityId[]; // Max 3 by PHB/DMG rules
  currency: CurrencyPurse;

  personality: PersonalityBlock;
  /** Extension slot for Curse of Strahd (Dark Gifts, corruption, soulless flag, etc.) */
  moduleExtensions?: Record<string, unknown>;
}

// ============================================================================
// Core Compendium Templates (compiled from PHB, DMG, MM, and Module Sources)
// ============================================================================

export type SpellSchool =
  | 'abjuration'
  | 'conjuration'
  | 'divination'
  | 'enchantment'
  | 'evocation'
  | 'illusion'
  | 'necromancy'
  | 'transmutation';

export type SpellResolutionMode =
  | 'deterministic_engine' // Combat damage, healing, buffs, conditions, AoE
  | 'hybrid_ai_adjudicated'; // Minor Illusion, Augury, Speak with Dead, Suggestion

export type AoEShape = 'sphere' | 'cube' | 'cone' | 'line' | 'cylinder';

export interface SpellTemplate {
  id: EntityId;
  nameRu: string;
  nameEn?: string;
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  school: SpellSchool;
  classes: string[];
  castingTime: string;
  actionCost: 'action' | 'bonus_action' | 'reaction' | 'minute' | 'ten_minutes' | 'hour' | 'special';
  reactionTriggerRu?: string;
  rangeFeet: number | 'self' | 'touch' | 'sight' | 'unlimited';
  aoe?: {
    shape: AoEShape;
    sizeFeet: number;
    widthFeet?: number;
  };
  components: {
    verbal: boolean;
    somatic: boolean;
    material: boolean;
    materialDescriptionRu?: string;
    materialCostGp?: number;
    materialConsumed?: boolean;
  };
  ritual: boolean;
  concentration: boolean;
  durationTextRu: string;
  durationRounds?: number;
  resolutionMode: SpellResolutionMode;
  attackType?: 'melee_spell' | 'ranged_spell';
  saveAbility?: AbilityKey;
  saveHalfOnSuccess?: boolean;
  damageFormula?: DiceFormula;
  damageType?: DamageType;
  healingFormula?: DiceFormula;
  appliesConditions?: ConditionId[];
  upcastScaling?: {
    extraDicePerSlot?: DiceFormula;
    extraTargetsPerSlot?: number;
    notesRu?: string;
  };
  descriptionRu: string;
  higherLevelsRu?: string;
  sourceBook: 'PHB' | 'MODULE';
}

export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'shield'
  | 'potion'
  | 'scroll'
  | 'wand'
  | 'staff'
  | 'ring'
  | 'wondrous'
  | 'ammunition'
  | 'gear'
  | 'tool'
  | 'treasure'
  | 'quest_item';

export type WeaponProperty =
  | 'ammunition'
  | 'finesse'
  | 'heavy'
  | 'light'
  | 'loading'
  | 'range'
  | 'reach'
  | 'special'
  | 'thrown'
  | 'two_handed'
  | 'versatile'
  | 'silvered';

export interface ItemTemplate {
  id: EntityId;
  nameRu: string;
  nameEn?: string;
  category: ItemCategory;
  rarity: 'common' | 'uncommon' | 'rare' | 'very_rare' | 'legendary' | 'artifact';
  costGp: number;
  weightLb: number;
  requiresAttunement: boolean;
  attunementRestrictionRu?: string;
  isMagical: boolean;
  weaponData?: {
    proficiencyGroup: 'simple_melee' | 'simple_ranged' | 'martial_melee' | 'martial_ranged';
    damageDice: DiceFormula;
    versatileDice?: DiceFormula;
    damageType: DamageType;
    properties: WeaponProperty[];
    normalRangeFt?: number;
    maxRangeFt?: number;
    magicAttackBonus?: number;
    magicDamageBonus?: number;
    extraDamageDice?: DiceFormula;
    extraDamageType?: DamageType;
    extraDamageCondition?: string; // e.g. "against_plant_creatures" (Hew), "against_undead"
  };
  armorData?: {
    armorClassCategory: 'light' | 'medium' | 'heavy' | 'shield';
    baseAc: number;
    dexCap?: number;
    minStrength?: number;
    stealthDisadvantage: boolean;
    magicAcBonus?: number;
  };
  charges?: {
    max: number;
    rechargeDice: DiceFormula;
    rechargeTiming: 'dawn' | 'dusk';
    destroyOnLastChargeRoll1: boolean;
    spellsGranted: Array<{
      spellId: EntityId;
      chargeCost: number;
      castAtLevel?: number;
      fixedSaveDc?: number;
      requiresClassSpellList?: boolean;
    }>;
  };
  passiveBonuses?: {
    acBonus?: number;
    saveBonus?: number;
    setAbilityScore?: Partial<AbilityScores>; // e.g. Gauntlets of Ogre Power -> STR 19
    minWalkSpeed?: number; // Boots of Striding and Springing -> 30 ft
    jumpMultiplier?: number;
  };
  consumableEffect?: {
    healingDice?: DiceFormula;
    grantCondition?: ConditionId;
    durationMinutes?: number;
    grantFlySpeedEqualWalk?: boolean;
    removeExhaustionAndDiseases?: boolean;
    maximizeHitDiceHours?: number;
  };
  descriptionRu: string;
  imageAsset?: string;
  sourceBook: 'PHB' | 'DMG' | 'MODULE';
}

export interface MonsterAction {
  id: string;
  nameRu: string;
  category: 'action' | 'bonus_action' | 'reaction' | 'legendary_action' | 'trait';
  descriptionRu: string;
  recharge?: { minRoll: number; maxRoll: number }; // e.g. 5-6 on d6
  usesPerDay?: number;
  multiattackPlan?: Array<{ actionId: string; count: number; disadvantageOnSecond?: boolean }>;
  attack?: {
    kind: 'melee_weapon' | 'ranged_weapon' | 'melee_or_ranged_weapon' | 'melee_spell' | 'ranged_spell';
    toHit: number;
    reachFt?: number;
    normalRangeFt?: number;
    maxRangeFt?: number;
    damageDice: DiceFormula;
    damageType: DamageType;
    extraDamageDice?: DiceFormula;
    extraDamageType?: DamageType;
    onHitSave?: {
      ability: AbilityKey;
      dc: number;
      extraDamageDice?: DiceFormula;
      extraDamageType?: DamageType;
      halfOnSuccess?: boolean;
      applyCondition?: ConditionId;
      reduceMaxHp?: boolean;
      specialEffectId?: string;
    };
  };
  saveAbilityAction?: {
    ability: AbilityKey;
    dc: number;
    aoe?: { shape: AoEShape; sizeFeet: number };
    rangeFeet?: number;
    damageDice?: DiceFormula;
    damageType?: DamageType;
    halfOnSuccess?: boolean;
    applyCondition?: ConditionId;
  };
}

export interface MonsterTemplate {
  id: EntityId;
  nameRu: string;
  nameEn?: string;
  size: SizeCategory;
  creatureType: CreatureType;
  tags: string[]; // e.g. ["goblinoid"], ["shapechanger"], ["elf"]
  alignment: Alignment;
  ac: number;
  acSourceRu?: string;
  maxHp: number;
  hpFormula: DiceFormula;
  speed: SpeedProfile;
  abilities: AbilityScores;
  savingThrows?: Partial<Record<AbilityKey, number>>;
  skills?: Partial<Record<SkillKey, number>>;
  damageVulnerabilities: DamageType[];
  damageResistances: DamageDefense[];
  damageImmunities: DamageDefense[];
  conditionImmunities: ConditionId[];
  senses: SenseProfile;
  languages: string[];
  challengeRating: number; // 0, 0.125, 0.25, 0.5, 1..30
  xp: number;
  traits: MonsterAction[];
  actions: MonsterAction[];
  reactions: MonsterAction[];
  legendaryActions?: MonsterAction[];
  spellcasting?: {
    casterLevel: number;
    ability: AbilityKey;
    saveDc: number;
    attackBonus: number;
    slots: Record<number, number>;
    preparedSpellIds: EntityId[];
    innateSpells?: Array<{ spellId: EntityId; usesPerDay?: number; atWill?: boolean }>;
  };
  tacticalArchetype:
    | 'skirmisher'      // Goblin (Nimble Escape), Wolf (Pack Tactics)
    | 'brute'           // Bugbear, Ogre, Owlbear, Orc
    | 'soldier'         // Hobgoblin, Redbrand Ruffian, Skeleton
    | 'ambusher'        // Doppelganger, Grick, Giant Spider, Twig Blight
    | 'caster'          // Evil Mage, Iarno Glasstaff, Nezznar, Flameskull, Spectator
    | 'boss_dragon'     // Venomfang
    | 'undead_controller'; // Mormesk, Ghoul, Zombie
  moraleThresholdHpRatio?: number; // e.g. 0.5 for Venomfang fleeing!
  portraitAsset?: string;
  tokenAsset?: string;
  loreSummaryRu?: string;
  sourceBook: 'MM' | 'MODULE';
}

export interface RealismSettings {
  progressionMode: 'milestone' | 'xp';
  trackEncumbrance: boolean;
  trackAmmunition: boolean;
  trackRationsAndWater: boolean;
  trackLightSourcesAndTorches: boolean;
  requireCostlySpellComponents: boolean;
  enableDmgMadness: boolean;
  enableFlankingAdvantage: boolean;
  autoRollNpcDice: boolean;
  allowDeathSavesForAllies: boolean;
}
