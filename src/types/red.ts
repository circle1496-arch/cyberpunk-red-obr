export type RedRoleId =
  | "Solo"
  | "Netrunner"
  | "Tech"
  | "Medtech"
  | "Media"
  | "Exec"
  | "Lawman"
  | "Fixer"
  | "Nomad"
  | "Rockerboy"
  | "Mook";

export interface RedStats {
  INT: number;
  REF: number;
  DEX: number;
  TECH: number;
  COOL: number;
  WILL: number;
  LUCK: number;
  MOVE: number;
  BODY: number;
  EMP: number;
}

export interface RedArmor {
  headName: string;
  headSp: number;
  headMaxSp: number;
  bodyName: string;
  bodySp: number;
  bodyMaxSp: number;
  shieldSp: number;
  shieldMaxSp: number;
}

export interface RedWeapon {
  id: string;
  name: string;
  skill: string;
  damage: string; // e.g., "3d6", "5d6"
  rof: number; // Rate of Fire (1 or 2)
  ammo: number;
  maxAmmo: number;
  notes?: string;
}

export interface RedSkill {
  id: string;
  name: string;
  stat: keyof RedStats;
  level: number;
}

export interface RedCharacter {
  id: string;
  schemaVersion: number;
  handle: string; // 绰号/角色名
  playerName?: string;
  role: RedRoleId;
  roleRank: number;
  avatarUrl?: string;
  isNpc?: boolean;
  stats: RedStats;
  currentLuck: number;
  currentHp: number;
  maxHpOverride?: number; // optional override for mooks/custom
  currentHumanity: number;
  deathSavePenalty: number; // +1 per turn while mortally wounded
  criticalInjuries: string[];
  armor: RedArmor;
  weapons: RedWeapon[];
  skills: RedSkill[];
  cyberware: string[];
  notes: string;
  updatedAt: number;
}

export interface Combatant {
  id: string; // unique combatant id (tokenId if linked to token, or custom id)
  tokenId?: string;
  characterId?: string;
  name: string;
  avatarUrl?: string;
  ref: number;
  roll?: number; // 1d10 result
  initiative: number; // roll + ref (or manually edited)
  currentHp: number;
  maxHp: number;
  headSp: number;
  headMaxSp: number;
  bodySp: number;
  bodyMaxSp: number;
  hidden: boolean;
  isNpc: boolean;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnIndex: number;
  combatants: Combatant[];
}

export interface MusicTrack {
  id: string;
  title: string;
  url: string;
  category?: string;
}

export interface MusicState {
  currentTrackId: string | null;
  isPlaying: boolean;
  loop: boolean;
  tracks: MusicTrack[];
  updatedAt: number;
}

export interface RedSuiteSettings {
  showTokenHealthBar: boolean;
  showTokenOverlay: boolean;
  hiddenBarTokenIds: string[];
  autoCenterCamera: boolean;
  gmOnlyEdit: boolean;
  timeStop: boolean;
  playersCanToggleDoors: boolean;
  hideNpcExactHp: boolean;
}

export type TokenStatusId =
  | "on_fire"
  | "prone"
  | "suppressed"
  | "stunned"
  | "blinded"
  | "stealth";

export type LightMode = "normal" | "soft";

export interface TokenLightConfig {
  enabled: boolean;
  mode: LightMode; // "normal" = 明亮正常光, "soft" = 柔和微光
  radiusMeters: number; // e.g., 12m (6 grid squares in CPR where 1 square = 2m)
  color: string;
  revealFog: boolean;
}

export interface TokenAuraConfig {
  enabled: boolean;
  radiusMeters: number;
  color: string;
  label?: string;
}

export interface DiceRollRecord {
  id: string;
  timestamp: number;
  rollerName: string;
  label: string;
  kind: "check" | "damage";
  formula: string;
  rolls: number[];
  critRoll?: number;
  critType?: "crit_success" | "crit_fail" | "crit_injury" | null;
  modifier: number;
  total: number;
  isSecret: boolean;
  detail: string;
}

export interface RedSuiteRoomData {
  characters: RedCharacter[];
  combat: CombatState;
  tokenLinks: Record<string, string>; // tokenId -> characterId
  tokenLights: Record<string, TokenLightConfig>; // tokenId -> light config
  tokenAuras: Record<string, TokenAuraConfig>; // tokenId -> tactical circle aura
  tokenStatuses: Record<string, TokenStatusId[]>; // tokenId -> active status markers
  diceLog: DiceRollRecord[];
  settings: RedSuiteSettings;
  music: MusicState;
}

export interface SceneTokenInfo {
  id: string;
  name: string;
  imageUrl?: string;
  visible: boolean;
  layer: string;
}

export type DamageLocation = "body" | "head" | "bypass";

export interface DamageResult {
  rawDamage: number;
  location: DamageLocation;
  armorPiercing: boolean;
  spBefore: number;
  spAfter: number;
  penetrated: number;
  hpLoss: number;
  newHp: number;
  ablated: boolean;
  summary: string;
}
