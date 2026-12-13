import {labels} from "../utils/conditions"
import OBR, { buildShape, buildText, isImage, Item } from "@owlbear-rodeo/sdk";
import {
  Combatant,
  DiceRollRecord,
  RedCharacter,
  RedSuiteRoomData,
  RedSuiteRoomSyncData,
  SceneTokenInfo,
} from "../types/red";
import { createStarterCharacters } from "../data/presets";
import { calcMaxHp, getWoundState, uid } from "../utils/redRules";


export const PLUGIN_ID = "com.redsuite.obr";
export const ROOM_META_KEY = `${PLUGIN_ID}/room-data`;
const LEGACY_ROOM_CHARS_KEY = `${PLUGIN_ID}/characters`;
const LEGACY_ROOM_COMBAT_KEY = `${PLUGIN_ID}/combat`;
const LEGACY_ROOM_DICE_KEY = `${PLUGIN_ID}/dice`;
export const OBR_ROOM_META_LIMIT_BYTES = 16384;
export const OVERLAY_META_KEY = `${PLUGIN_ID}/token-overlay`;
export const OVERLAY_PART_KEY = `${PLUGIN_ID}/token-overlay-part`;
export const TEMPLATE_META_KEY = `${PLUGIN_ID}/tactical-template`;
export const CONTEXT_MENU_ID = `${PLUGIN_ID}/toggle-combat`;
export const CONTEXT_MENU_DAMAGE_ID = `${PLUGIN_ID}/quick-damage-menu`;
export const CONTEXT_MENU_STATUS_ID = `${PLUGIN_ID}/quick-status-menu`;
export const CONTEXT_MENU_HPBAR_ID = `${PLUGIN_ID}/toggle-hpbar-menu`;
export const CONTEXT_MENU_SHEET_ID = `${PLUGIN_ID}/open-sheet-menu`;
export const HUD_POPOVER_ID = `${PLUGIN_ID}/initiative-hud`;
export const DOCK_POPOVER_ID = `${PLUGIN_ID}/quick-dock`;
export const SEARCH_POPOVER_ID = `${PLUGIN_ID}/quick-search`;
export const PANEL_POPOVER_ID = `${PLUGIN_ID}/workbench-panel`;
export const QUICK_POPOVER_ID = `${PLUGIN_ID}/quick-token-popover`;
export const TRANSITION_POPOVER_ID = `${PLUGIN_ID}/transition-overlay`;
export const CHANNEL_VIEWPORT_SYNC = `${PLUGIN_ID}/viewport-sync`;
export const CHANNEL_TRANSITION = `${PLUGIN_ID}/transition`;
export const CHANNEL_DICE_ROLL = `${PLUGIN_ID}/dice-roll`;

const LOCAL_SYNC_STORAGE_PREFIX = "obr_red_sync_v2_";
const LOCAL_CHARS_STORAGE_PREFIX = "obr_red_characters_v2_";
const LOCAL_DICE_STORAGE_PREFIX = "obr_red_dicelog_v2_";
const LEGACY_STANDALONE_KEY = "obr_cyberpunk_red_suite_v1";
const LOCAL_BUS_NAME = "red-suite-local-bus-v2";
const LOCAL_BUS_EVENT = "red-suite-local-bus-event";

export type PanelTabId = "characters" | "bestiary" | "wiki" | "netrunner" | "dice" | "tokens" | "gm";
export type FloatingHudKey = "hud" | "dock" | "search";

export type LocalBusMessage =
  | { type: "characters"; roomId: string; characters: RedCharacter[] }
  | { type: "diceLog"; roomId: string; diceLog: DiceRollRecord[] }
  | { type: "room-sync"; roomId: string; syncData: RedSuiteRoomSyncData };

let localBusChannel: BroadcastChannel | null = null;
function getLocalBus(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!localBusChannel) {
    try {
      localBusChannel = new BroadcastChannel(LOCAL_BUS_NAME);
    } catch {
      return null;
    }
  }
  return localBusChannel;
}

export function emitLocalBus(msg: LocalBusMessage): void {
  try {
    getLocalBus()?.postMessage(msg);
  } catch {
    // ignore
  }
  try {
    window.dispatchEvent(new CustomEvent<LocalBusMessage>(LOCAL_BUS_EVENT, { detail: msg }));
  } catch {
    // ignore
  }
}

export function subscribeLocalBus(handler: (msg: LocalBusMessage) => void): () => void {
  const bus = getLocalBus();
  const onChannelMsg = (e: MessageEvent) => {
    if (e.data && typeof e.data === "object") {
      handler(e.data as LocalBusMessage);
    }
  };
  const onWindowMsg = (e: Event) => {
    const detail = (e as CustomEvent<LocalBusMessage>).detail;
    if (detail) handler(detail);
  };
  const onStorage = (e: StorageEvent) => {
    if (!e.key || !e.newValue) return;
    try {
      if (e.key.startsWith(LOCAL_CHARS_STORAGE_PREFIX)) {
        const roomId = e.key.slice(LOCAL_CHARS_STORAGE_PREFIX.length);
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed?.characters)) {
          handler({ type: "characters", roomId, characters: parsed.characters });
        }
      } else if (e.key.startsWith(LOCAL_DICE_STORAGE_PREFIX)) {
        const roomId = e.key.slice(LOCAL_DICE_STORAGE_PREFIX.length);
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          handler({ type: "diceLog", roomId, diceLog: parsed });
        }
      } else if (e.key.startsWith(LOCAL_SYNC_STORAGE_PREFIX)) {
        const roomId = e.key.slice(LOCAL_SYNC_STORAGE_PREFIX.length);
        const parsed = JSON.parse(e.newValue);
        if (parsed && typeof parsed === "object") {
          handler({ type: "room-sync", roomId, syncData: mergeRoomSyncData(parsed) });
        }
      }
    } catch {
      // ignore malformed storage event
    }
  };

  bus?.addEventListener("message", onChannelMsg);
  window.addEventListener(LOCAL_BUS_EVENT, onWindowMsg);
  window.addEventListener("storage", onStorage);
  return () => {
    bus?.removeEventListener("message", onChannelMsg);
    window.removeEventListener(LOCAL_BUS_EVENT, onWindowMsg);
    window.removeEventListener("storage", onStorage);
  };
}

export function getStorageRoomId(): string {
  if (OBR.isAvailable) {
    try {
      if (OBR.room.id) return OBR.room.id;
    } catch {
      // ignore
    }
  }
  return "standalone";
}

export interface TransitionPayload {
  title: string;
  subtitle?: string;
  kicker?: string;
  durationMs?: number;
  variant?:
    | "combat"
    | "netrun"
    | "downtime"
    | "nightcity"
    | "critical"
    | "maxtac"
    | "scene"
    | "alert";
}

export function createDefaultRoomSyncData(): RedSuiteRoomSyncData {
  return {
    combat: {
      active: false,
      round: 1,
      turnIndex: 0,
      combatants: [],
    },
    tokenLinks: {},
    tokenAuras: {},
    tokenStatuses: {},
    settings: {
      showTokenHealthBar: true,
      showTokenOverlay: true,
      hiddenBarTokenIds: [],
      autoCenterCamera: true,
      gmOnlyEdit: false,
      timeStop: false,
      hideNpcExactHp: false,
    },
  };
}

export function createDefaultRoomData(): RedSuiteRoomData {
  return {
    ...createDefaultRoomSyncData(),
    characters: createStarterCharacters(),
    diceLog: [],
  };
}

export function isObrAvailable(): boolean {
  return OBR.isAvailable;
}

/**
 * Strip heavy/redundant fields before persisting to OBR.room.metadata (16 kB hard room cap).
 * Token-linked combatants resolve their portrait live from sceneTokens, so avatarUrl is omitted.
 */
export function sanitizeRoomSyncData(data: Partial<RedSuiteRoomSyncData>): RedSuiteRoomSyncData {
  const merged = mergeRoomSyncData(data);
  return {
    combat: {
      active: Boolean(merged.combat.active),
      round: Math.max(1, Math.round(merged.combat.round || 1)),
      turnIndex: Math.max(0, Math.round(merged.combat.turnIndex || 0)),
      combatants: merged.combat.combatants.map((c) => {
        const slim: Combatant = {
          id: c.id,
          name: c.name,
          ref: c.ref,
          initiative: c.initiative,
          currentHp: c.currentHp,
          maxHp: c.maxHp,
          headSp: c.headSp,
          headMaxSp: c.headMaxSp,
          bodySp: c.bodySp,
          bodyMaxSp: c.bodyMaxSp,
          hidden: Boolean(c.hidden),
          isNpc: Boolean(c.isNpc),
        };
        if (c.tokenId) slim.tokenId = c.tokenId;
        if (c.characterId) slim.characterId = c.characterId;
        if (typeof c.roll === "number") slim.roll = c.roll;
        // Never put base64 or redundant token image URLs into OBR room metadata
        if (!c.tokenId && c.avatarUrl && !c.avatarUrl.startsWith("data:") && c.avatarUrl.length <= 256) {
          slim.avatarUrl = c.avatarUrl;
        }
        return slim;
      }),
    },
    tokenLinks: merged.tokenLinks,
    tokenAuras: merged.tokenAuras,
    timers: merged.timers,
    tokenStatuses: merged.tokenStatuses,
    settings: merged.settings,
  };
}

export function mergeRoomSyncData(saved?: Partial<RedSuiteRoomSyncData>): RedSuiteRoomSyncData {
  const def = createDefaultRoomSyncData();
  if (!saved || typeof saved !== "object") return def;
  return {
    combat: {
      active: Boolean(saved.combat?.active),
      round: typeof saved.combat?.round === "number" ? saved.combat.round : 1,
      turnIndex: typeof saved.combat?.turnIndex === "number" ? saved.combat.turnIndex : 0,
      combatants: Array.isArray(saved.combat?.combatants) ? saved.combat.combatants : [],
    },
    tokenLinks:
      saved.tokenLinks && typeof saved.tokenLinks === "object" ? saved.tokenLinks : {},
    tokenAuras:
      saved.tokenAuras && typeof saved.tokenAuras === "object" ? saved.tokenAuras : {},
    timers: saved.timers || {},
    tokenStatuses:
      saved.tokenStatuses && typeof saved.tokenStatuses === "object"
        ? saved.tokenStatuses
        : {},
    settings: {
      ...def.settings,
      ...(saved.settings || {}),
      hiddenBarTokenIds: Array.isArray(saved.settings?.hiddenBarTokenIds)
        ? saved.settings!.hiddenBarTokenIds
        : [],
    },
  };
}

// =========================================================
// Local Per-Room Storage for GM Character Roster & Dice Log
// (Zero impact on OBR's 16 kB room metadata cap!)
// =========================================================
export function loadCharactersLocal(
  roomId = getStorageRoomId(),
  legacySeed?: RedCharacter[]
): RedCharacter[] {
  const key = `${LOCAL_CHARS_STORAGE_PREFIX}${roomId}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.initialized && Array.isArray(parsed.characters)) {
        return parsed.characters;
      }
    }
  } catch {
    // ignore parse error
  }

  // One-time migration from legacy standalone preview key
  if (roomId === "standalone") {
    try {
      const legacyRaw = localStorage.getItem(LEGACY_STANDALONE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed?.characters)) {
          saveCharactersLocal(legacyParsed.characters, roomId, false);
          return legacyParsed.characters;
        }
      }
    } catch {
      // ignore
    }
  }

  // One-time migration from legacy v3.5.5 OBR room metadata if present
  if (Array.isArray(legacySeed) && legacySeed.length > 0) {
    saveCharactersLocal(legacySeed, roomId, false);
    return legacySeed;
  }

  // Brand new room: seed starter characters once and persist initialized flag
  const starters = createStarterCharacters();
  saveCharactersLocal(starters, roomId, false);
  return starters;
}

export function saveCharactersLocal(
  characters: RedCharacter[],
  roomId = getStorageRoomId(),
  broadcast = true
): boolean {
  const key = `${LOCAL_CHARS_STORAGE_PREFIX}${roomId}`;
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        initialized: true,
        characters,
        updatedAt: Date.now(),
      })
    );
  } catch (err) {
    console.warn("[RED Suite] Failed to save characters locally:", err);
    return false;
  }
  if (broadcast) {
    emitLocalBus({ type: "characters", roomId, characters });
  }
  return true;
}

export function loadDiceLogLocal(
  roomId = getStorageRoomId(),
  legacySeed?: DiceRollRecord[]
): DiceRollRecord[] {
  const key = `${LOCAL_DICE_STORAGE_PREFIX}${roomId}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  if (Array.isArray(legacySeed) && legacySeed.length > 0) {
    const trimmed = legacySeed.slice(0, 50);
    saveDiceLogLocal(trimmed, roomId, false);
    return trimmed;
  }
  return [];
}

export function saveDiceLogLocal(
  diceLog: DiceRollRecord[],
  roomId = getStorageRoomId(),
  broadcast = true
): void {
  const trimmed = diceLog.slice(0, 50);
  const key = `${LOCAL_DICE_STORAGE_PREFIX}${roomId}`;
  try {
    localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
  if (broadcast) {
    emitLocalBus({ type: "diceLog", roomId, diceLog: trimmed });
  }
}

export function appendDiceLogLocal(
  record: DiceRollRecord,
  roomId = getStorageRoomId()
): DiceRollRecord[] {
  const existing = loadDiceLogLocal(roomId);
  if (existing.some((r) => r.id === record.id)) return existing;
  const next = [record, ...existing].slice(0, 50);
  saveDiceLogLocal(next, roomId, true);
  return next;
}

export async function loadRoomSyncData(options?: {
  migrateLegacy?: boolean;
}): Promise<RedSuiteRoomSyncData> {
  const roomId = getStorageRoomId();

  if (!OBR.isAvailable) {
    const key = `${LOCAL_SYNC_STORAGE_PREFIX}${roomId}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) return mergeRoomSyncData(JSON.parse(raw));
      const legacyRaw = localStorage.getItem(LEGACY_STANDALONE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        const slim = sanitizeRoomSyncData(legacy);
        localStorage.setItem(key, JSON.stringify(slim));
        return slim;
      }
    } catch {
      // ignore
    }
    return createDefaultRoomSyncData();
  }

  const meta = await OBR.room.getMetadata();
  const saved = meta[ROOM_META_KEY] as Record<string, any> | undefined;
  const orphanedKeys = Object.keys(meta).filter(
    (k) => k.startsWith(`${PLUGIN_ID}/`) && k !== ROOM_META_KEY
  );

  // Also check legacy 4-key split (v3.5.6) data if present
  const legacyCharsFromKey = Array.isArray(meta[LEGACY_ROOM_CHARS_KEY])
    ? (meta[LEGACY_ROOM_CHARS_KEY] as RedCharacter[])
    : undefined;
  const legacyDiceFromKey = Array.isArray(meta[LEGACY_ROOM_DICE_KEY])
    ? (meta[LEGACY_ROOM_DICE_KEY] as DiceRollRecord[])
    : undefined;
  const legacyCombatFromKey =
    meta[LEGACY_ROOM_COMBAT_KEY] && typeof meta[LEGACY_ROOM_COMBAT_KEY] === "object"
      ? (meta[LEGACY_ROOM_COMBAT_KEY] as RedSuiteRoomSyncData["combat"])
      : undefined;

  if (!saved && orphanedKeys.length === 0) {
    return createDefaultRoomSyncData();
  }

  const baseSync = sanitizeRoomSyncData((saved || {}) as Partial<RedSuiteRoomSyncData>);
  const slim: RedSuiteRoomSyncData =
    baseSync.combat.combatants.length === 0 &&
    legacyCombatFromKey &&
    Array.isArray(legacyCombatFromKey.combatants) &&
    legacyCombatFromKey.combatants.length > 0
      ? sanitizeRoomSyncData({ ...baseSync, combat: legacyCombatFromKey })
      : baseSync;

  // Detect legacy v3.5.5 bloated metadata OR v3.5.6 orphaned 4-key split keys
  const hasLegacyBloat =
    orphanedKeys.length > 0 ||
    Boolean(
      saved &&
        ("characters" in saved ||
          "music" in saved ||
          "diceLog" in saved ||
          (Array.isArray(saved.combat?.combatants) &&
            saved.combat.combatants.some((c: any) => Boolean(c?.tokenId && c?.avatarUrl))))
    );

  if (options?.migrateLegacy !== false && hasLegacyBloat) {
    // Rescue characters & diceLog into local per-room storage BEFORE atomically deleting legacy keys
    const legacyChars =
      (Array.isArray(saved?.characters) && saved!.characters.length > 0
        ? (saved!.characters as RedCharacter[])
        : undefined) || legacyCharsFromKey;
    if (legacyChars && legacyChars.length > 0) {
      loadCharactersLocal(roomId, legacyChars);
    }

    const legacyDice =
      (Array.isArray(saved?.diceLog) && saved!.diceLog.length > 0
        ? (saved!.diceLog as DiceRollRecord[])
        : undefined) || legacyDiceFromKey;
    if (legacyDice && legacyDice.length > 0) {
      loadDiceLogLocal(roomId, legacyDice);
    }

    // Atomically delete ALL orphaned RED keys (set to undefined) + write slimmed room-data in ONE transaction
    try {
      const role = await OBR.player.getRole();
      if (role === "GM") {
        const atomicPatch: Record<string, unknown> = { [ROOM_META_KEY]: slim };
        for (const oldKey of orphanedKeys) {
          atomicPatch[oldKey] = undefined;
        }
        await OBR.room.setMetadata(atomicPatch);
        emitLocalBus({ type: "room-sync", roomId, syncData: slim });
      }
    } catch (err) {
      console.warn("[RED Suite] Legacy metadata cleanup skipped:", err);
    }
  }

  return slim;
}

export interface RoomMetadataUsageReport {
  totalBytes: number;
  limitBytes: number;
  redSuiteBytes: number;
  legacyRedKeys: string[];
  entries: Array<{
    key: string;
    bytes: number;
    isRedSuite: boolean;
    isLegacyRed: boolean;
  }>;
}

function byteSizeOfJson(value: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

export async function inspectRoomMetadataUsage(): Promise<RoomMetadataUsageReport> {
  if (!OBR.isAvailable) {
    const sync = await loadRoomSyncData({ migrateLegacy: false });
    const bytes = byteSizeOfJson(sync);
    return {
      totalBytes: bytes,
      limitBytes: OBR_ROOM_META_LIMIT_BYTES,
      redSuiteBytes: bytes,
      legacyRedKeys: [],
      entries: [{ key: ROOM_META_KEY, bytes, isRedSuite: true, isLegacyRed: false }],
    };
  }

  const meta = await OBR.room.getMetadata();
  const totalBytes = byteSizeOfJson(meta);
  let redSuiteBytes = 0;
  const legacyRedKeys: string[] = [];

  const entries = Object.entries(meta)
    .map(([key, val]) => {
      const bytes = byteSizeOfJson({ [key]: val });
      const isRedSuite = key.startsWith(`${PLUGIN_ID}/`);
      const isLegacyRed = isRedSuite && key !== ROOM_META_KEY;
      if (isRedSuite) redSuiteBytes += bytes;
      if (isLegacyRed) legacyRedKeys.push(key);
      return { key, bytes, isRedSuite, isLegacyRed };
    })
    .sort((a, b) => b.bytes - a.bytes);

  return {
    totalBytes,
    limitBytes: OBR_ROOM_META_LIMIT_BYTES,
    redSuiteBytes,
    legacyRedKeys,
    entries,
  };
}

export async function cleanupLegacyRoomMetadata(): Promise<{
  removedKeys: string[];
  afterBytes: number;
}> {
  if (!OBR.isAvailable) {
    const report = await inspectRoomMetadataUsage();
    return { removedKeys: [], afterBytes: report.totalBytes };
  }

  const roomId = getStorageRoomId();
  const meta = await OBR.room.getMetadata();
  const saved = meta[ROOM_META_KEY] as Record<string, any> | undefined;
  const orphanedKeys = Object.keys(meta).filter(
    (k) => k.startsWith(`${PLUGIN_ID}/`) && k !== ROOM_META_KEY
  );

  // Rescue any legacy characters before wiping
  const legacyChars =
    (Array.isArray(saved?.characters) && saved!.characters.length > 0
      ? (saved!.characters as RedCharacter[])
      : undefined) ||
    (Array.isArray(meta[LEGACY_ROOM_CHARS_KEY])
      ? (meta[LEGACY_ROOM_CHARS_KEY] as RedCharacter[])
      : undefined);
  if (legacyChars && legacyChars.length > 0) {
    loadCharactersLocal(roomId, legacyChars);
  }

  const slim = sanitizeRoomSyncData((saved || {}) as Partial<RedSuiteRoomSyncData>);
  const atomicPatch: Record<string, unknown> = { [ROOM_META_KEY]: slim };
  for (const oldKey of orphanedKeys) {
    atomicPatch[oldKey] = undefined;
  }
  await OBR.room.setMetadata(atomicPatch);
  emitLocalBus({ type: "room-sync", roomId, syncData: slim });

  const after = await inspectRoomMetadataUsage();
  return { removedKeys: orphanedKeys, afterBytes: after.totalBytes };
}

export async function saveRoomSyncData(data: RedSuiteRoomSyncData): Promise<RedSuiteRoomSyncData> {
  const roomId = getStorageRoomId();
  const slim = sanitizeRoomSyncData(data);

  if (!OBR.isAvailable) {
    try {
      localStorage.setItem(`${LOCAL_SYNC_STORAGE_PREFIX}${roomId}`, JSON.stringify(slim));
    } catch {
      // ignore
    }
    emitLocalBus({ type: "room-sync", roomId, syncData: slim });
    return slim;
  }

  const metadata = await OBR.room.getMetadata();
  const bytes = byteSizeOfJson({ ...metadata, [ROOM_META_KEY]: slim });
  if (bytes > OBR_ROOM_META_LIMIT_BYTES) {
    throw new Error(`房间元数据将达到 ${bytes} 字节，超过共享上限 ${OBR_ROOM_META_LIMIT_BYTES} 字节`);
  }
  await OBR.room.setMetadata({ [ROOM_META_KEY]: slim });
  emitLocalBus({ type: "room-sync", roomId, syncData: slim });
  return slim;
}

// The room lock also serializes writes from other iframes on this device.
// Other devices are outside the browser's lock scope.
let syncWriteQueue: Promise<unknown> = Promise.resolve();

export function updateRoomSyncData(
  updater: (prev: RedSuiteRoomSyncData) => RedSuiteRoomSyncData
): Promise<RedSuiteRoomSyncData> {
  const run = async (): Promise<RedSuiteRoomSyncData> => {
    const latest = await loadRoomSyncData({ migrateLegacy: false });
    const next = sanitizeRoomSyncData(updater(latest));
    return await saveRoomSyncData(next);
  };
  const withRoomLock = () => navigator.locks
    ? navigator.locks.request(`${PLUGIN_ID}/room-write/${getStorageRoomId()}`, run)
    : run();
  const task = syncWriteQueue.then(withRoomLock, withRoomLock);
  syncWriteQueue = task.catch(() => {});
  return task;
}

export async function loadRoomData(): Promise<RedSuiteRoomData> {
  const roomId = getStorageRoomId();
  const syncData = await loadRoomSyncData({ migrateLegacy: true });
  const characters = loadCharactersLocal(roomId);
  const diceLog = loadDiceLogLocal(roomId);
  return {
    ...syncData,
    characters,
    diceLog,
  };
}

export function mergeRoomData(saved: Partial<RedSuiteRoomData>): RedSuiteRoomData {
  const roomId = getStorageRoomId();
  const syncData = mergeRoomSyncData(saved);
  return {
    ...syncData,
    characters: Array.isArray(saved.characters) ? saved.characters : loadCharactersLocal(roomId),
    diceLog: Array.isArray(saved.diceLog) ? saved.diceLog : loadDiceLogLocal(roomId),
  };
}

export async function getSceneTokens(): Promise<SceneTokenInfo[]> {
  if (!OBR.isAvailable) {
    return [
      { id: "demo_token_1", name: "V · 银手佣兵 (示例Token)", visible: true, layer: "CHARACTER" },
      { id: "demo_token_2", name: "露西 · 暗网潜行者 (示例Token)", visible: true, layer: "CHARACTER" },
      { id: "demo_token_3", name: "漩涡帮暴徒 #1 (示例Token)", visible: true, layer: "CHARACTER" },
    ];
  }

  const ready = await OBR.scene.isReady();
  if (!ready) return [];

  const items = await OBR.scene.items.getItems(
    (item) =>
      isImage(item) &&
      (item.layer === "CHARACTER" || item.layer === "MOUNT" || item.layer === "PROP")
  );

  return items.map((item) => {
    const img = item as Item & { image?: { url?: string }; text?: { plainText?: string } };
    return {
      id: item.id,
      name: img.text?.plainText?.trim() || item.name || "未命名 Token",
      imageUrl: img.image?.url,
      visible: item.visible,
      layer: item.layer,
    };
  });
}

export async function getSelectedSceneTokens(): Promise<SceneTokenInfo[]> {
  if (!OBR.isAvailable) return getSceneTokens();
  const ready = await OBR.scene.isReady();
  if (!ready) return [];

  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) return [];

  const items = await OBR.scene.items.getItems(
    (item) =>
      selection.includes(item.id) &&
      isImage(item) &&
      item.layer !== "MAP" &&
      item.layer !== "FOG"
  );
  return items.map((item) => {
    const img = item as Item & { image?: { url?: string }; text?: { plainText?: string } };
    return {
      id: item.id,
      name: img.text?.plainText?.trim() || item.name || "未命名 Token",
      imageUrl: img.image?.url,
      visible: item.visible,
      layer: item.layer,
    };
  });
}

export async function focusTokenOnMap(tokenId?: string): Promise<void> {
  if (!OBR.isAvailable || !tokenId) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  try {
    const bounds = await OBR.scene.items.getItemBounds([tokenId]);
    const pad = Math.max(bounds.width, bounds.height, 150) * 1.6;
    await OBR.viewport.animateToBounds({
      min: { x: bounds.min.x - pad, y: bounds.min.y - pad },
      max: { x: bounds.max.x + pad, y: bounds.max.y + pad },
      center: bounds.center,
      width: bounds.width + pad * 2,
      height: bounds.height + pad * 2,
    });
  } catch {
    // ignore
  }
}

export async function notifyUser(
  message: string,
  variant: "DEFAULT" | "INFO" | "SUCCESS" | "WARNING" | "ERROR" = "INFO",
  isDiceRoll = false
): Promise<void> {
  // Only show top notification bar for dice roll broadcasts
  if (!isDiceRoll) return;
  if (OBR.isAvailable) {
    try {
      await OBR.notification.show(message, variant);
    } catch {
      // ignore
    }
  }
}

// =========================================================
// Floating Popover Position Management & Dragging
// =========================================================
const POPOVER_POS_PREFIX = "obr_red_popover_pos_v1_";

export function getSavedPopoverPos(key: FloatingHudKey): { left: number; top: number } | null {
  try {
    const raw = localStorage.getItem(`${POPOVER_POS_PREFIX}${key}`);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.left === "number" && typeof p?.top === "number") {
      return { left: Math.round(p.left), top: Math.round(p.top) };
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePopoverPos(key: FloatingHudKey, pos: { left: number; top: number }): void {
  try {
    localStorage.setItem(
      `${POPOVER_POS_PREFIX}${key}`,
      JSON.stringify({ left: Math.round(pos.left), top: Math.round(pos.top) })
    );
  } catch {
    // ignore
  }
}

async function getSafeViewportSize(): Promise<{ vw: number; vh: number }> {
  const rawW = OBR.isAvailable ? await OBR.viewport.getWidth() : window.innerWidth;
  const rawH = OBR.isAvailable ? await OBR.viewport.getHeight() : window.innerHeight;
  const vw = rawW && rawW > 120 ? rawW : window.screen?.availWidth || 1280;
  const vh = rawH && rawH > 120 ? rawH : window.screen?.availHeight || 800;
  return { vw, vh };
}

export async function getDefaultPopoverPos(
  key: FloatingHudKey
): Promise<{ left: number; top: number }> {
  const { vw, vh } = await getSafeViewportSize();
  if (key === "hud") return { left: Math.round(vw / 2), top: 10 };
  if (key === "dock") return { left: 16, top: Math.max(80, vh - 16) };
  return { left: Math.max(320, vw - 66), top: 10 };
}

export async function getPopoverOriginPos(
  key: FloatingHudKey
): Promise<{ left: number; top: number }> {
  const saved = getSavedPopoverPos(key);
  if (!saved) return getDefaultPopoverPos(key);
  const { vw, vh } = await getSafeViewportSize();
  // Clamp saved positions inside current viewport so HUDs never open off-screen
  return {
    left: Math.max(20, Math.min(vw - 20, saved.left)),
    top: Math.max(6, Math.min(vh - 10, saved.top)),
  };
}

function getFloatingPopoverSpec(key: FloatingHudKey) {
  const base = import.meta.env.BASE_URL;
  if (key === "hud") {
    return {
      id: HUD_POPOVER_ID,
      url: `${base}?mode=hud`,
      anchorOrigin: { horizontal: "CENTER" as const, vertical: "TOP" as const },
      transformOrigin: { horizontal: "CENTER" as const, vertical: "TOP" as const },
    };
  }
  if (key === "dock") {
    return {
      id: DOCK_POPOVER_ID,
      url: `${base}?mode=dock`,
      anchorOrigin: { horizontal: "LEFT" as const, vertical: "BOTTOM" as const },
      transformOrigin: { horizontal: "LEFT" as const, vertical: "BOTTOM" as const },
    };
  }
  return {
    id: SEARCH_POPOVER_ID,
    url: `${base}?mode=search`,
    anchorOrigin: { horizontal: "RIGHT" as const, vertical: "TOP" as const },
    transformOrigin: { horizontal: "RIGHT" as const, vertical: "TOP" as const },
  };
}

export async function moveFloatingPopover(
  key: FloatingHudKey,
  left: number,
  top: number,
  width: number,
  height: number
): Promise<{ left: number; top: number }> {
  if (!OBR.isAvailable) return { left, top };
  const vw = await OBR.viewport.getWidth();
  const vh = await OBR.viewport.getHeight();
  const clampedLeft = Math.max(20, Math.min(vw - 20, Math.round(left)));
  const clampedTop = Math.max(6, Math.min(vh - 10, Math.round(top)));
  const spec = getFloatingPopoverSpec(key);

  await OBR.popover.open({
    id: spec.id,
    url: spec.url,
    width,
    height,
    anchorReference: "POSITION",
    anchorPosition: { left: clampedLeft, top: clampedTop },
    anchorOrigin: spec.anchorOrigin,
    transformOrigin: spec.transformOrigin,
    hidePaper: true,
    disableClickAway: true,
    marginThreshold: 0,
  });

  savePopoverPos(key, { left: clampedLeft, top: clampedTop });
  return { left: clampedLeft, top: clampedTop };
}

export async function resizeFloatingPopover(
  key: FloatingHudKey,
  width?: number,
  height?: number
): Promise<void> {
  if (!OBR.isAvailable) return;
  const spec = getFloatingPopoverSpec(key);
  try {
    if (typeof width === "number") await OBR.popover.setWidth(spec.id, width);
    if (typeof height === "number") await OBR.popover.setHeight(spec.id, height);
  } catch {
    // ignore
  }
}

export async function resetAllPopoverPositions(): Promise<void> {
  for (const k of ["hud", "dock", "search"] as FloatingHudKey[]) {
    try {
      localStorage.removeItem(`${POPOVER_POS_PREFIX}${k}`);
    } catch {
      // ignore
    }
  }
  await openInitiativeHud();
  await openQuickDock();
  await openQuickSearch();
  await notifyUser("已重置所有浮窗到默认位置", "INFO");
}

export async function openInitiativeHud(): Promise<boolean> {
  if (!OBR.isAvailable) return false;
  try {
    const { vw } = await getSafeViewportSize();
    const width = Math.min(740, Math.max(440, Math.round(vw * 0.62)));
    const pos = await getPopoverOriginPos("hud");
    await OBR.popover.open({
      id: HUD_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=hud`,
      width,
      height: 200,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
    return true;
  } catch (err) {
    console.warn("[RED Suite] openInitiativeHud failed:", err);
    return false;
  }
}

export async function closeInitiativeHud(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.close(HUD_POPOVER_ID);
  } catch {
    // ignore
  }
}

export async function openQuickDock(): Promise<boolean> {
  if (!OBR.isAvailable) return false;
  try {
    const pos = await getPopoverOriginPos("dock");
    await OBR.popover.open({
      id: DOCK_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=dock`,
      width: 472,
      height: 50,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      transformOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
    return true;
  } catch {
    return false;
  }
}

export async function closeQuickDock(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.close(DOCK_POPOVER_ID);
  } catch {
    // ignore
  }
}

export async function openQuickSearch(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const pos = await getPopoverOriginPos("search");
    await OBR.popover.open({
      id: SEARCH_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=search`,
      width: 316,
      height: 46,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "RIGHT", vertical: "TOP" },
      transformOrigin: { horizontal: "RIGHT", vertical: "TOP" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
  } catch {
    // ignore
  }
}

export async function closeQuickSearch(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.close(SEARCH_POPOVER_ID);
  } catch {
    // ignore
  }
}

export async function openWorkbenchPanel(
  tab: PanelTabId,
  extraQuery?: Record<string, string>
): Promise<void> {
  const qs = new URLSearchParams({ mode: "panel", tab, ...(extraQuery || {}) });
  if (!OBR.isAvailable) {
    window.open(
      `${import.meta.env.BASE_URL}?${qs.toString()}`,
      "_blank",
      "width=480,height=660"
    );
    return;
  }
  try {
    const vh = await OBR.viewport.getHeight();
    await OBR.popover.open({
      id: PANEL_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?${qs.toString()}`,
      width: 470,
      height: Math.min(640, Math.max(460, vh - 160)),
      anchorReference: "POSITION",
      anchorPosition: { left: 16, top: Math.max(70, vh - 86) },
      anchorOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      transformOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      hidePaper: false,
      disableClickAway: false,
      marginThreshold: 12,
    });
  } catch {
    // ignore
  }
}

export async function openQuickTokenPopover(
  mode: "quick-damage" | "quick-status",
  tokenId: string,
  anchorElementId?: string
): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const qs = new URLSearchParams({ mode, tokenId });
    await OBR.popover.open({
      id: QUICK_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?${qs.toString()}`,
      width: mode === "quick-damage" ? 320 : 280,
      height: mode === "quick-damage" ? 215 : 400,
      ...(anchorElementId?{anchorElementId}:{anchorReference:"POSITION" as const,anchorPosition:{left:Math.round((await getSafeViewportSize()).vw/2),top:180}}),
      anchorOrigin: { horizontal: "CENTER", vertical: "BOTTOM" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      hidePaper: false,
      disableClickAway: false,
      marginThreshold: 12,
    });
  } catch {
    // ignore
  }
}

export async function closeQuickTokenPopover(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.close(QUICK_POPOVER_ID);
  } catch {
    // ignore
  }
}

// =========================================================
// Time Stop, Viewport Sync, Transitions, Dice & Templates
// =========================================================
export async function applyTimeStopOnScene(active: boolean): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  const tokens = await OBR.scene.items.getItems(
    (i) => isImage(i) && i.layer === "CHARACTER"
  );
  if (tokens.length > 0) {
    await OBR.scene.items.updateItems(
      tokens.map((t) => t.id),
      (items) => {
        for (const item of items) {
          item.locked = active;
        }
      }
    );
  }
  await notifyUser(
    active ? "⏸ GM 已开启时停：已锁定所有角色 Token" : "▶ 时停已解除：角色 Token 恢复移动",
    active ? "WARNING" : "SUCCESS"
  );
}

export async function broadcastSyncViewport(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const [position, scale] = await Promise.all([
      OBR.viewport.getPosition(),
      OBR.viewport.getScale(),
    ]);
    await OBR.broadcast.sendMessage(
      CHANNEL_VIEWPORT_SYNC,
      { position, scale },
      { destination: "REMOTE" }
    );
    await notifyUser("已同步视口给房间内所有玩家", "SUCCESS");
  } catch {
    // ignore
  }
}

export async function broadcastTransition(payload: TransitionPayload): Promise<void> {
  if (!OBR.isAvailable) {
    window.dispatchEvent(new CustomEvent("red-suite-local-transition", { detail: payload }));
    return;
  }
  // Always display immediately on sender's screen AND broadcast to all remote players
  await showLocalTransitionOverlay(payload);
  try {
    await OBR.broadcast.sendMessage(CHANNEL_TRANSITION, payload, { destination: "REMOTE" });
  } catch {
    // ignore
  }
}

export async function showLocalTransitionOverlay(payload: TransitionPayload): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const vw = await OBR.viewport.getWidth();
    const vh = await OBR.viewport.getHeight();
    const durationMs = Math.max(1500, Math.min(8000, payload.durationMs || 2800));
    const qs = new URLSearchParams({
      mode: "transition",
      title: payload.title,
      subtitle: payload.subtitle || "",
      kicker: payload.kicker || "",
      duration: String(durationMs),
      variant: payload.variant || "combat",
    });
    await OBR.popover.open({
      id: TRANSITION_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?${qs.toString()}`,
      width: Math.min(760, Math.max(360, Math.round(vw * 0.72))),
      height: 175,
      anchorReference: "POSITION",
      anchorPosition: { left: Math.round(vw / 2), top: Math.round(vh * 0.38) },
      anchorOrigin: { horizontal: "CENTER", vertical: "CENTER" },
      transformOrigin: { horizontal: "CENTER", vertical: "CENTER" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
    window.setTimeout(() => {
      OBR.popover.close(TRANSITION_POPOVER_ID).catch(() => {});
    }, durationMs + 100);
  } catch {
    // ignore
  }
}

export async function broadcastDiceRoll(record: DiceRollRecord): Promise<void> {
  const msg = `🎲 ${record.isSecret ? "[暗骰] " : ""}${record.rollerName} · ${record.label}: ${record.detail}`;
  if (!OBR.isAvailable) return;
  const variant =
    record.critType === "crit_success"
      ? "SUCCESS"
      : record.critType === "crit_fail" || record.critType === "crit_injury"
      ? "WARNING"
      : "INFO";
  await notifyUser(msg, variant, true);
  if (record.isSecret) return;
  try {
    await OBR.broadcast.sendMessage(CHANNEL_DICE_ROLL, record, { destination: "REMOTE" });
  } catch {
    // ignore
  }
}

export async function placeTacticalTemplateOnMap(
  position: { x: number; y: number },
  kind: "grenade" | "shotgun" | "smoke"
): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  const dpi = await OBR.scene.grid.getDpi();
  const cfg =
    kind === "grenade"
      ? { squares: 5, color: "#FF2A3C", text: "手雷 10×10m (6d6)" }
      : kind === "shotgun"
      ? { squares: 3, color: "#FFB020", text: "霰弹 6×6m (3d6)" }
      : { squares: 5, color: "#00E5FF", text: "烟雾/闪光 10×10m" };

  const size = Math.round(cfg.squares * dpi);
  const topLeft = { x: position.x - size / 2, y: position.y - size / 2 };
  const tplId = `tpl_${Date.now().toString(36)}`;

  const box = buildShape()
    .shapeType("RECTANGLE")
    .width(size)
    .height(size)
    .fillColor(cfg.color)
    .fillOpacity(0.22)
    .strokeColor(cfg.color)
    .strokeOpacity(0.9)
    .strokeWidth(3)
    .strokeDash([10, 6])
    .position(topLeft)
    .layer("DRAWING")
    .metadata({ [TEMPLATE_META_KEY]: tplId })
    .build();

  const label = buildText().textType("PLAIN")
    .plainText(cfg.text)
    .fontSize(16)
    .fontWeight(800)
    .textAlign("CENTER")
    .textAlignVertical("MIDDLE")
    .fillColor(cfg.color)
    .strokeColor("#090B10")
    .strokeWidth(4)
    .position({ x: position.x, y: topLeft.y - 16 })
    .attachedTo(box.id)
    .layer("ATTACHMENT")
    .locked(true)
    .disableHit(true)
    .metadata({ [TEMPLATE_META_KEY]: tplId })
    .build();

  await OBR.scene.items.addItems([box, label]);
  await notifyUser(`已放置战术模板：${cfg.text}`, "INFO");
}

export async function clearTacticalTemplatesOnMap(): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;
  const items = await OBR.scene.items.getItems((i) => Boolean(i.metadata?.[TEMPLATE_META_KEY]));
  if (items.length > 0) {
    await OBR.scene.items.deleteItems(items.map((i) => i.id));
    await notifyUser("已清除所有 RED 战术模板", "INFO");
  }
}

// =========================================================
// Token Overlays: Cyberpunk HP Bar, SP/Wound Label, Status Badges & Tactical Auras
// =========================================================
export async function syncTokenOverlaysOnScene(data: RedSuiteRoomData): Promise<void> {
  if (!OBR.isAvailable) return;

  try {
    if (await OBR.player.getRole() !== "GM" || !(await OBR.scene.isReady())) return;
    const allItems = await OBR.scene.items.getItems();
    const existingOverlays = allItems.filter((item) =>
      item.layer === "ATTACHMENT" && Boolean(item.metadata?.[OVERLAY_META_KEY])
    );

    const showBar = data.settings.showTokenHealthBar;
    const showText = data.settings.showTokenOverlay;
    const hiddenSet = new Set(data.settings.hiddenBarTokenIds || []);

    const tokenMap = new Map<string, Item>();
    for (const item of allItems) {
      if (isImage(item) && item.layer !== "FOG") {
        tokenMap.set(item.id, item);
      }
    }

    const desired = new Map<
      string,
      { hp: number; maxHp: number; headSp: number; bodySp: number; visible: boolean; isNpc: boolean }
    >();

    if (showBar || showText) {
      // Prefer active combatant HP/SP first so duplicate NPC tokens keep independent map HP bars
      for (const c of data.combat.combatants) {
        if (c.tokenId && !hiddenSet.has(c.tokenId) && tokenMap.has(c.tokenId)) {
          desired.set(c.tokenId, {
            hp: c.currentHp,
            maxHp: c.maxHp,
            headSp: c.headSp,
            bodySp: c.bodySp,
            visible: !c.hidden && (tokenMap.get(c.tokenId)?.visible ?? true),
            isNpc: Boolean(c.isNpc),
          });
        }
      }

      for (const [tokenId, charId] of Object.entries(data.tokenLinks)) {
        if (hiddenSet.has(tokenId) || desired.has(tokenId)) continue;
        const token = tokenMap.get(tokenId);
        const char = data.characters.find((c) => c.id === charId);
        if (token && char) {
          const maxHp = calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride);
          desired.set(tokenId, {
            hp: char.currentHp,
            maxHp,
            headSp: char.armor.headSp,
            bodySp: char.armor.bodySp,
            visible: token.visible,
            isNpc: Boolean(char.isNpc),
          });
        }
      }
    }

    const activeAuras = new Map<
      string,
      { radiusMeters: number; color: string; visible: boolean }
    >();
    for (const [tid, cfg] of Object.entries(data.tokenAuras || {})) {
      const tok = tokenMap.get(tid);
      if (tok && cfg?.enabled) {
        activeAuras.set(tid, {
          radiusMeters: cfg.radiusMeters || 6,
          color: cfg.color || "#2EE59D",
          visible: tok.visible,
        });
      }
    }

    const activeStatuses=new Map<string,{id:string,text:string,color:string,visible:boolean,position:{x:number,y:number}}>()
    const dpi = await OBR.scene.grid.getDpi();
    for(const id of new Set([...Object.keys(data.tokenStatuses||{}),...data.combat.combatants.map(c=>c.tokenId),...Object.keys(data.tokenLinks)])){
      if(!id)continue
      const tok=tokenMap.get(id)
      if(!tok)continue
      const c=data.combat.combatants.find(c=>c.tokenId===id)
      const ch=data.characters.find(ch=>ch.id===data.tokenLinks[id])
      const list=labels(data,id,c?.currentHp??ch?.currentHp,c?.maxHp??(ch&&calcMaxHp(ch.stats.BODY,ch.stats.WILL,ch.maxHpOverride)))
      list.forEach((l,i)=>{
        const row=Math.floor(i/3),cols=Math.min(3,list.length-row*3)
        activeStatuses.set(id+':status-'+i,{...l,id,visible:tok.visible&&!c?.hidden,position:{x:tok.position.x+(i%3-(cols-1)/2)*56,y:tok.position.y-dpi*.56-row*23}})
      })
    }

    const existingByKey = new Map<string, Item>();
    const toDelete: string[] = [];

    for (const ov of existingOverlays) {
      const tid = String(ov.metadata[OVERLAY_META_KEY]);
      const part = String(ov.metadata[OVERLAY_PART_KEY] || "label");
      const needed =
        (desired.has(tid) &&
          ((part === "label" && showText) ||
            ((part === "bar-bg" || part === "bar-fill") && showBar))) ||
        (activeAuras.has(tid) && part === "tactical-aura") ||
        activeStatuses.has(tid+":"+part);
      const key = `${tid}:${part}`;

      if (needed && !existingByKey.has(key)) {
        existingByKey.set(key, ov);
      } else {
        toDelete.push(ov.id);
      }
    }

    if (toDelete.length > 0) {
      await OBR.scene.items.deleteItems(toDelete);
    }

    const barWidth = Math.round(dpi * 0.92);
    const barHeight = Math.max(12, Math.round(dpi * 0.12));
    const barPadding = 2;

    const toAdd: Item[] = [];
    const toUpdateIds: string[] = [];
    const shapeUpdates = new Map<
      string,
      { width?: number; height?: number; zIndex?: number; fillColor?: string; strokeColor?: string; visible: boolean }
    >();
    const textUpdates = new Map<string, {position?:{x:number,y:number}; text: string; color: string; visible: boolean }>();

    for (const [tokenId, status] of desired.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;

      const ratio = Math.max(0, Math.min(1, status.hp / Math.max(1, status.maxHp)));
      const wound = getWoundState(status.hp, status.maxHp);

      const frameStroke =
        wound === "mortally_wounded"
          ? "#FF2A3C"
          : wound === "seriously_wounded"
          ? "#FFB020"
          : "#00E5FF";
      const fillBarColor = wound === "seriously_wounded" ? "#FFB020" : "#FF2A3C";
      const textColor =
        wound === "mortally_wounded"
          ? "#FF2A3C"
          : wound === "seriously_wounded"
          ? "#FFB020"
          : "#00E5FF";

      const barX = token.position.x - barWidth / 2;
      const barY = token.position.y + Math.round(dpi * 0.42);
      const innerMaxWidth = Math.max(4, barWidth - barPadding * 2);
      const fillWidth = ratio > 0 ? Math.max(1, Math.round(innerMaxWidth * ratio)) : 0;

      if (showBar) {
        const existingBg = existingByKey.get(`${tokenId}:bar-bg`);
        // SDK defaults to Date.now(). Shapes built in one tick can tie and paint in reverse.
        // Keep the background's order stable, including when repairing legacy bars.
        const bgZ = existingBg?.zIndex ?? Date.now();
        const fillZ = bgZ + 1;
        if (existingBg) {
          toUpdateIds.push(existingBg.id);
          shapeUpdates.set(existingBg.id, { strokeColor: frameStroke, visible: status.visible });
        } else {
          toAdd.push(
            buildShape()
              .shapeType("RECTANGLE")
              .zIndex(bgZ)
              .width(barWidth)
              .height(barHeight)
              .fillColor("#090C14")
              .fillOpacity(0.92)
              .strokeColor(frameStroke)
              .strokeOpacity(0.95)
              .strokeWidth(2.5)
              .position({ x: barX, y: barY })
              .attachedTo(tokenId)
              .layer("ATTACHMENT")
              .locked(true)
              .disableHit(true)
              .visible(status.visible)
              .metadata({ [OVERLAY_META_KEY]: tokenId, [OVERLAY_PART_KEY]: "bar-bg" })
              .build()
          );
        }

        const existingFill = existingByKey.get(`${tokenId}:bar-fill`);
        const fillVisible = status.visible && fillWidth > 0;
        if (existingFill) {
          toUpdateIds.push(existingFill.id);
          shapeUpdates.set(existingFill.id, {
            zIndex: fillZ,
            width: Math.max(1, fillWidth),
            fillColor: fillBarColor,
            visible: fillVisible,
          });
        } else {
          toAdd.push(
            buildShape()
              .shapeType("RECTANGLE")
              .zIndex(fillZ)
              .width(Math.max(1, fillWidth))
              .height(Math.max(4, barHeight - barPadding * 2))
              .fillColor(fillBarColor)
              .fillOpacity(0.95)
              .strokeColor(fillBarColor)
              .strokeOpacity(0)
              .strokeWidth(0)
              .position({ x: barX + barPadding, y: barY + barPadding })
              .attachedTo(tokenId)
              .layer("ATTACHMENT")
              .locked(true)
              .disableHit(true)
              .visible(fillVisible)
              .metadata({ [OVERLAY_META_KEY]: tokenId, [OVERLAY_PART_KEY]: "bar-fill" })
              .build()
          );
        }
      }

      if (showText) {
        const woundTag =
          wound === "mortally_wounded"
            ? " [濒死]"
            : wound === "seriously_wounded"
            ? " [重伤-2]"
            : "";
        const labelText =
          status.isNpc
            ? `${
                wound === "mortally_wounded"
                  ? "濒死"
                  : wound === "seriously_wounded"
                  ? "重伤-2"
                  : "健康"
              } · 头${status.headSp} 躯${status.bodySp}`
            : `HP ${status.hp}/${status.maxHp}${woundTag} · 头${status.headSp} 躯${status.bodySp}`;
        const labelY = showBar
          ? barY + barHeight + Math.round(dpi * 0.11)
          : token.position.y + Math.round(dpi * 0.56);

        const existingLabel = existingByKey.get(`${tokenId}:label`);
        if (existingLabel) {
          toUpdateIds.push(existingLabel.id);
          textUpdates.set(existingLabel.id, {
            position:{x:token.position.x,y:labelY},
            text: labelText,
            color: textColor,
            visible: status.visible,
          });
        } else {
          toAdd.push(
            buildText().textType("PLAIN")
              .plainText(labelText)
              .fontSize(15)
              .fontWeight(700)
              .textAlign("CENTER")
              .textAlignVertical("MIDDLE")
              .fillColor(textColor)
              .strokeColor("#0A0C12")
              .strokeWidth(4)
              .position({ x: token.position.x, y: labelY })
              .attachedTo(tokenId)
              .layer("ATTACHMENT")
              .locked(true)
              .disableHit(true)
              .visible(status.visible)
              .metadata({ [OVERLAY_META_KEY]: tokenId, [OVERLAY_PART_KEY]: "label" })
              .build()
          );
        }
      }
    }

    for (const [tokenId, aura] of activeAuras.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const diam = Math.max(dpi, Math.round((aura.radiusMeters / 2) * dpi) * 2);
      const existing = existingByKey.get(`${tokenId}:tactical-aura`);
      if (existing) {
        toUpdateIds.push(existing.id);
        shapeUpdates.set(existing.id, {
          width: diam,
          height: diam,
          fillColor: aura.color,
          strokeColor: aura.color,
          visible: aura.visible,
        });
      } else {
        toAdd.push(
          buildShape()
            .shapeType("CIRCLE")
            .width(diam)
            .height(diam)
            .fillColor(aura.color)
            .fillOpacity(0.06)
            .strokeColor(aura.color)
            .strokeOpacity(0.8)
            .strokeWidth(2.5)
            .strokeDash([12, 6])
            .position(token.position)
            .attachedTo(tokenId)
            .layer("DRAWING")
            .locked(true)
            .disableHit(true)
            .visible(aura.visible)
            .metadata({ [OVERLAY_META_KEY]: tokenId, [OVERLAY_PART_KEY]: "tactical-aura" })
            .build()
        );
      }
    }

    for(const [key,st] of activeStatuses){
      const existing=existingByKey.get(key)
      if(existing){
        toUpdateIds.push(existing.id)
        textUpdates.set(existing.id,st)
      } else toAdd.push(buildText().textType("PLAIN").plainText(st.text).fontSize(15).fontWeight(800)
        .textAlign("CENTER").textAlignVertical("MIDDLE").fillColor(st.color).strokeColor("#090911").strokeWidth(4)
        .position(st.position).attachedTo(st.id).layer("ATTACHMENT").locked(true).disableHit(true).visible(st.visible)
        .metadata({[OVERLAY_META_KEY]:st.id,[OVERLAY_PART_KEY]:key.slice(st.id.length+1)}).build())
    }

    if (toAdd.length > 0) {
      await OBR.scene.items.addItems(toAdd);
    }

    if (toUpdateIds.length > 0) {
      await OBR.scene.items.updateItems(toUpdateIds, (items) => {
        for (const item of items) {
          const sUp = shapeUpdates.get(item.id);
          if (sUp) {
            if (sUp.zIndex !== undefined) item.zIndex = sUp.zIndex;
            const shapeItem = item as any;
            if (typeof sUp.width === "number") shapeItem.width = sUp.width;
            if (typeof sUp.height === "number") shapeItem.height = sUp.height;
            if (shapeItem.style) {
              if (sUp.fillColor) shapeItem.style.fillColor = sUp.fillColor;
              if (sUp.strokeColor) shapeItem.style.strokeColor = sUp.strokeColor;
            }
            item.visible = sUp.visible;
          }

          const tUp = textUpdates.get(item.id);
          if (tUp) {
            if(tUp.position)item.position=tUp.position;
            const textItem = item as any;
            if (textItem.text) {
              textItem.text.type = "PLAIN";
              textItem.text.plainText = tUp.text;
              if (textItem.text.style) {
                textItem.text.style.fillColor = tUp.color;
              }
            }
            item.visible = tUp.visible;
          }
        }
      });
    }
  } catch (err) {
    console.warn("[RED Suite] Failed to sync token overlays:", err);
  }
}

export function getUniqueCombatantName(
  baseName: string,
  existingNames: string[]
): string {
  const clean = baseName.trim() || "未命名 Token";
  const used = new Set(existingNames);
  if (!used.has(clean)) return clean;
  let n = 2;
  while (used.has(`${clean} #${n}`)) {
    n++;
  }
  return `${clean} #${n}`;
}

export function buildCombatantFromCharacter(
  char: RedCharacter,
  token?: SceneTokenInfo,
  rollResult?: { roll: number; total: number }
): Combatant {
  const maxHp = calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride);
  return {
    id: token ? token.id : uid(`comb_${char.id}`),
    tokenId: token?.id,
    characterId: char.id,
    name: token ? token.name : char.handle,
    // Omit token imageUrl here to keep OBR room metadata tiny; HUD resolves token portrait live
    avatarUrl: token ? undefined : char.avatarUrl,
    ref: char.stats.REF,
    roll: rollResult?.roll,
    initiative: rollResult ? rollResult.total : char.stats.REF,
    currentHp: char.currentHp,
    maxHp,
    headSp: char.armor.headSp,
    headMaxSp: char.armor.headMaxSp,
    bodySp: char.armor.bodySp,
    bodyMaxSp: char.armor.bodyMaxSp,
    hidden: token ? !token.visible : false,
    isNpc: Boolean(char.isNpc),
  };
}
