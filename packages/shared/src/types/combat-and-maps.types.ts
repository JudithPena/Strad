/**
 * 3-Tier Spatial Model, Map Calibration, Fog of War & Tactical 5e Combat Contracts
 */

import type {
  ActiveCondition,
  AoEShape,
  ConditionId,
  DamageType,
  DiceFormula,
  EntityId,
  SizeCategory,
} from './core-dnd5e.types';

// ============================================================================
// Tier 1: Regional Overworld Map (e.g. Sword Coast / Barovia)
// ============================================================================

export interface RegionPin {
  locationId: EntityId;
  nameRu: string;
  /** Normalized 0..1 coordinates on the regional map image */
  xNorm: number;
  yNorm: number;
  iconType: 'city' | 'town' | 'ruins' | 'dungeon' | 'landmark' | 'camp';
  initiallyDiscovered: boolean;
  /** Fog/cloud patch hiding DM labels printed on the official map until discovered */
  spoilerCoverPatch?: {
    xNorm: number;
    yNorm: number;
    widthNorm: number;
    heightNorm: number;
  };
  travelRoutes: Array<{
    targetLocationId: EntityId;
    distanceMiles: number;
    terrain: 'road' | 'trail' | 'forest' | 'hills' | 'mountains' | 'swamp';
    baseTravelHours: number;
    encounterRisk: 'none' | 'low' | 'medium' | 'high';
  }>;
}

export interface RegionalMapConfig {
  id: EntityId;
  nameRu: string;
  imageAsset: string;
  widthPx: number;
  heightPx: number;
  scaleTextRu: string; // e.g. "1 гекс = 5 миль"
  milesPerHex: number;
  pins: RegionPin[];
}

// ============================================================================
// Tier 2: Location / Dungeon Exploration Graph (Rooms, POIs, Traps, Doors)
// ============================================================================

export type LightingLevel = 'bright' | 'dim' | 'darkness';

export interface DoorConnection {
  id: EntityId;
  fromRoomId: EntityId;
  toRoomId: EntityId;
  kind: 'open_passage' | 'door' | 'locked_door' | 'barred_door' | 'secret_door' | 'chimney_climb' | 'bridge';
  state: 'open' | 'closed' | 'locked' | 'stuck' | 'hidden' | 'discovered';
  detectDc?: number;       // Passive or active Perception/Investigation DC for secret door
  pickLockDc?: number;     // Thieves' tools DC
  forceOpenDc?: number;    // Athletics DC
  keyItemId?: EntityId;
  /** Optional cell coords on battlemap for rendering door icon & LoS blocker */
  gridEdge?: { x1: number; y1: number; x2: number; y2: number };
}

export interface TrapDefinition {
  id: EntityId;
  nameRu: string;
  roomId: EntityId;
  state: 'armed' | 'detected' | 'disarmed' | 'triggered';
  detectDc: number;
  disarmDc: number;
  triggerDescriptionRu: string;
  saveAbility: 'STR' | 'DEX' | 'CON' | 'WIS';
  saveDc: number;
  damageDice: DiceFormula;
  damageType: DamageType;
  effectCondition?: ConditionId;
  /** Cells on the tactical map covered by this trap */
  cells?: Array<{ x: number; y: number }>;
  /** Mask patch to hide printed DM trap symbol (e.g. red X on Redbrand map) */
  spoilerCoverRect?: { x: number; y: number; w: number; h: number };
}

export interface RoomPoi {
  id: EntityId;
  nameRu: string;
  kind: 'npc' | 'loot_container' | 'clue' | 'interactable' | 'shrine' | 'shop' | 'rest_spot';
  discovered: boolean;
  detectDc?: number;
  descriptionRu: string;
  gridPos?: { x: number; y: number };
  linkedNpcId?: EntityId;
  linkedLootTableId?: EntityId;
  linkedQuestFlag?: string;
}

export interface RoomNode {
  id: EntityId;
  mapCode: string; // e.g. "1", "2", "8" matching module area numbering
  nameRu: string;
  locationId: EntityId;
  lighting: LightingLevel;
  /** Read-aloud boxed text (safe for player) */
  boxedTextRu?: string;
  /** DM-only tactical notes, secrets, treasure, triggers (filtered by AI-DM Context Assembler!) */
  dmNotesRu: string;
  /** Normalized pin position on Tier 2 location map (0..1) */
  pinXNorm: number;
  pinYNorm: number;
  /** Polygon in battlemap grid coordinates revealed in Fog of War when room is entered */
  fogRevealPolygon: Array<{ x: number; y: number }>;
  pois: RoomPoi[];
  traps: TrapDefinition[];
  encounterIds: EntityId[];
  ambientAudioTrack?: string;
}

// ============================================================================
// Tier 3: 2D Tactical Grid Battlemap (5x5 ft cells)
// ============================================================================

export type TerrainFlag =
  | 'normal'
  | 'wall'
  | 'difficult'       // Rubble, bushes, stream, stairs
  | 'water_shallow'
  | 'water_deep'
  | 'pit'             // Crevasse in Redbrand Hideout room 8, pit trap in room 3
  | 'elevation_high'  // Bridge, cliff ledge in Cragmaw Hideout
  | 'hazard'          // Flood stream, acid, fire, poisonous fumes
  | 'half_cover'      // Low wall, table, barrel, stalagmite
  | 'three_quarters_cover'; // Arrow slit, pillar

export interface BattlemapCalibration {
  id: EntityId;
  locationId: EntityId;
  nameRu: string;
  imageAsset: string;
  imageWidthPx: number;
  imageHeightPx: number;
  /** Native scale printed on the official map (5 for most LMoP maps, 10 for Wave Echo Cave!) */
  printedFeetPerSquare: 5 | 10;
  /** Engine ALWAYS runs tactical combat on 5 ft cells! For 10ft maps, subGridMultiplier = 2 */
  tacticalFeetPerCell: 5;
  subGridMultiplier: 1 | 2;
  /** Pixel offset of cell (0,0) top-left corner and pixel size of ONE 5-ft tactical cell */
  originX: number;
  originY: number;
  cellSizePx: number;
  gridCols: number;
  gridRows: number;
  /** Sparse overrides; unspecified cells default to 'normal' */
  terrainCells: Record<string, TerrainFlag[]>; // key = `${x},${y}`
  /** Wall segments for exact raycast Line-of-Sight & Vision blocking */
  visionWalls: Array<{ x1: number; y1: number; x2: number; y2: number; blocksLight: boolean; blocksMovement: boolean; doorId?: EntityId }>;
  /** Patches hiding printed DM secrets ("S", "C", red X trap) until player discovers them */
  spoilerOverlays: Array<{
    id: string;
    revealConditionFlag: string;
    xPx: number;
    yPx: number;
    wPx: number;
    hPx: number;
    fillStyle: 'stone_blur' | 'parchment_patch' | 'fog_mask';
  }>;
}

// ============================================================================
// Tactical Combat State Machine
// ============================================================================

export type CombatFaction = 'party' | 'ally' | 'enemy' | 'neutral';

export interface CombatantState {
  combatantId: EntityId;
  sourceId: EntityId; // CharacterSheet.id or MonsterTemplate.id
  kind: 'pc' | 'companion' | 'monster';
  nameRu: string;
  faction: CombatFaction;
  size: SizeCategory;
  gridX: number;
  gridY: number;
  /** 1 for Tiny/Small/Medium, 2 for Large (2x2 cells), 3 for Huge */
  footprintCells: 1 | 2 | 3;
  elevationFt: number;
  facingDeg?: number;

  initiative: number;
  initiativeTieBreakerDex: number;
  isSurprised: boolean;

  maxHp: number;
  currentHp: number;
  tempHp: number;
  ac: number;
  speedFt: number;
  remainingMovementFt: number;
  hasUsedAction: boolean;
  hasUsedBonusAction: boolean;
  hasUsedReaction: boolean;
  hasUsedFreeObjectInteraction: boolean;
  isDodging: boolean;
  isDisengaging: boolean;
  isHidden: boolean;
  stealthRollTotal?: number;
  readyAction?: {
    triggerTextRu: string;
    actionType: string;
  };
  conditions: ActiveCondition[];
  tokenAsset?: string;
  lightRadiusBrightFt?: number;
  lightRadiusDimFt?: number;
  /** Per-instance monster recharge / spell slot trackers */
  monsterCooldowns?: Record<string, boolean>;
  monsterUsesLeft?: Record<string, number>;
}

export interface ActiveBattleZone {
  id: EntityId;
  nameRu: string;
  sourceCombatantId: EntityId;
  spellId?: EntityId;
  shape: AoEShape;
  originX: number;
  originY: number;
  radiusFt: number;
  directionDeg?: number;
  remainingRounds: number;
  isDifficultTerrain?: boolean;
  isHeavilyObscured?: boolean;
  damageOnEnterOrStart?: {
    dice: DiceFormula;
    type: DamageType;
    saveAbility?: 'STR' | 'DEX' | 'CON' | 'WIS';
    saveDc?: number;
  };
}

export type CombatActionIntent =
  | { type: 'move'; path: Array<{ x: number; y: number }> }
  | { type: 'attack'; weaponOrActionId: string; targetCombatantId: EntityId; nonLethal?: boolean; reckless?: boolean }
  | { type: 'cast_spell'; spellId: EntityId; slotLevel: number; targetIds?: EntityId[]; targetPoint?: { x: number; y: number }; directionDeg?: number }
  | { type: 'dash' }
  | { type: 'disengage' }
  | { type: 'dodge' }
  | { type: 'hide' }
  | { type: 'help'; targetCombatantId: EntityId; allyId?: EntityId }
  | { type: 'shove'; targetCombatantId: EntityId; mode: 'prone' | 'push' }
  | { type: 'grapple'; targetCombatantId: EntityId }
  | { type: 'stand_up' }
  | { type: 'use_item'; itemInstanceId: EntityId; targetCombatantId?: EntityId }
  | { type: 'use_feature'; featureId: string; targetIds?: EntityId[] }
  | { type: 'improvise_ai_stunt'; playerDescriptionRu: string }
  | { type: 'end_turn' };

export interface CombatState {
  combatId: EntityId;
  battlemapId: EntityId;
  encounterId?: EntityId;
  status: 'active' | 'victory' | 'defeat' | 'fled' | 'parley_resolved';
  round: number;
  turnIndex: number;
  turnOrder: EntityId[]; // sorted CombatantState.combatantId[]
  combatants: Record<EntityId, CombatantState>;
  activeZones: ActiveBattleZone[];
  /** Cells currently visible to party (recomputed via raycast + darkvision + light sources) */
  visibleCells: string[];
  exploredCells: string[];
  /** Pending player reaction prompt (Opportunity Attack, Shield, Hellish Rebuke) */
  pendingReaction?: {
    reactorId: EntityId;
    triggerType: 'opportunity_attack' | 'spell_shield' | 'hellish_rebuke' | 'uncanny_dodge' | 'protection_style';
    triggerCombatantId: EntityId;
    incomingAttackRoll?: number;
    incomingDamage?: number;
  };
}
