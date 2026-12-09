import OBR, {
  buildCurve,
  buildPath,
  buildShape,
  buildText,
  isImage,
  Item,
  PathCommand,
  Vector2,
} from "@owlbear-rodeo/sdk";
import {
  Combatant,
  DiceRollRecord,
  LightMode,
  RedCharacter,
  RedSuiteRoomData,
  SceneTokenInfo,
} from "../types/red";
import { createStarterCharacters } from "../data/presets";
import { calcMaxHp, getWoundState } from "../utils/redRules";
import { TOKEN_STATUS_META } from "../utils/redDice";
import {
  computeVisibilityPathCommands,
  extractBlockingSegments,
  getCurveWorldSegments,
  pointToSegmentDistance,
  WallMetadata,
} from "../utils/visibility2d";

export const PLUGIN_ID = "com.redsuite.obr";
export const ROOM_META_KEY = `${PLUGIN_ID}/room-data`;
export const OVERLAY_META_KEY = `${PLUGIN_ID}/token-overlay`;
export const OVERLAY_PART_KEY = `${PLUGIN_ID}/token-overlay-part`;
export const FIXED_LIGHT_META_KEY = `${PLUGIN_ID}/fixed-light`;
export const FIXED_LIGHT_PART_KEY = `${PLUGIN_ID}/fixed-light-part`;
export const WALL_META_KEY = `${PLUGIN_ID}/wall`;
export const TEMPLATE_META_KEY = `${PLUGIN_ID}/tactical-template`;
export const CONTEXT_MENU_ID = `${PLUGIN_ID}/toggle-combat`;
export const CONTEXT_MENU_DAMAGE_ID = `${PLUGIN_ID}/quick-damage-menu`;
export const CONTEXT_MENU_STATUS_ID = `${PLUGIN_ID}/quick-status-menu`;
export const CONTEXT_MENU_LIGHT_ID = `${PLUGIN_ID}/toggle-light-menu`;
export const CONTEXT_MENU_SHEET_ID = `${PLUGIN_ID}/open-sheet-menu`;
export const CONTEXT_MENU_DOOR_ID = `${PLUGIN_ID}/toggle-door-menu`;
export const HUD_POPOVER_ID = `${PLUGIN_ID}/initiative-hud`;
export const DOCK_POPOVER_ID = `${PLUGIN_ID}/quick-dock`;
export const SEARCH_POPOVER_ID = `${PLUGIN_ID}/quick-search`;
export const PANEL_POPOVER_ID = `${PLUGIN_ID}/workbench-panel`;
export const QUICK_POPOVER_ID = `${PLUGIN_ID}/quick-token-popover`;
export const TRANSITION_POPOVER_ID = `${PLUGIN_ID}/transition-overlay`;
export const CHANNEL_VIEWPORT_SYNC = `${PLUGIN_ID}/viewport-sync`;
export const CHANNEL_TRANSITION = `${PLUGIN_ID}/transition`;
export const CHANNEL_LOCAL_AUDIO = `${PLUGIN_ID}/local-audio`;
export const CHANNEL_DICE_ROLL = `${PLUGIN_ID}/dice-roll`;
const LOCAL_STORAGE_KEY = "obr_cyberpunk_red_suite_v1";
export const LOCAL_AUDIO_STORAGE_KEY = "obr_cyberpunk_red_local_audio_v1";

export type PanelTabId = "characters" | "bestiary" | "wiki" | "dice" | "tokens" | "music";

export interface TransitionPayload {
  title: string;
  subtitle?: string;
  variant?: "combat" | "netrun" | "downtime" | "nightcity" | "critical" | "maxtac" | "scene" | "alert";
}

export function createDefaultRoomData(): RedSuiteRoomData {
  return {
    characters: createStarterCharacters(),
    combat: {
      active: false,
      round: 1,
      turnIndex: 0,
      combatants: [],
    },
    tokenLinks: {},
    tokenLights: {},
    tokenAuras: {},
    tokenStatuses: {},
    diceLog: [],
    settings: {
      showTokenHealthBar: true,
      showTokenOverlay: true,
      hiddenBarTokenIds: [],
      autoCenterCamera: true,
      gmOnlyEdit: false,
      timeStop: false,
      playersCanToggleDoors: true,
      hideNpcExactHp: false,
    },
    music: {
      currentTrackId: null,
      isPlaying: false,
      loop: true,
      tracks: [
        {
          id: "preset_bgm_1",
          title: "夜之城暗巷 · Synthwave (示例)",
          url: "https://cdn.pixabay.com/audio/2022/03/15/audio_8cb749d484.mp3",
          category: "探索",
        },
        {
          id: "preset_bgm_2",
          title: "高危交火 · Cyberpunk Action (示例)",
          url: "https://cdn.pixabay.com/audio/2022/10/25/audio_946bc6eb4c.mp3",
          category: "战斗",
        },
      ],
      updatedAt: Date.now(),
    },
  };
}

export function isObrAvailable(): boolean {
  return OBR.isAvailable;
}

export async function loadRoomData(): Promise<RedSuiteRoomData> {
  if (!OBR.isAvailable) {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RedSuiteRoomData>;
        return mergeRoomData(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return createDefaultRoomData();
  }

  const meta = await OBR.room.getMetadata();
  const saved = meta[ROOM_META_KEY] as Partial<RedSuiteRoomData> | undefined;
  if (!saved) {
    const initial = createDefaultRoomData();
    await OBR.room.setMetadata({ [ROOM_META_KEY]: initial });
    return initial;
  }
  return mergeRoomData(saved);
}

export async function saveRoomData(data: RedSuiteRoomData): Promise<void> {
  if (!OBR.isAvailable) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent("red-suite-local-sync", { detail: data }));
    } catch {
      // ignore
    }
    return;
  }
  await OBR.room.setMetadata({ [ROOM_META_KEY]: data });
}

function mergeRoomData(saved: Partial<RedSuiteRoomData>): RedSuiteRoomData {
  const def = createDefaultRoomData();
  return {
    characters: Array.isArray(saved.characters) ? saved.characters : def.characters,
    combat: {
      active: Boolean(saved.combat?.active),
      round: typeof saved.combat?.round === "number" ? saved.combat.round : 1,
      turnIndex: typeof saved.combat?.turnIndex === "number" ? saved.combat.turnIndex : 0,
      combatants: Array.isArray(saved.combat?.combatants) ? saved.combat.combatants : [],
    },
    tokenLinks:
      saved.tokenLinks && typeof saved.tokenLinks === "object" ? saved.tokenLinks : {},
    tokenLights:
      saved.tokenLights && typeof saved.tokenLights === "object" ? saved.tokenLights : {},
    tokenAuras:
      saved.tokenAuras && typeof saved.tokenAuras === "object" ? saved.tokenAuras : {},
    tokenStatuses:
      saved.tokenStatuses && typeof saved.tokenStatuses === "object"
        ? saved.tokenStatuses
        : {},
    diceLog: Array.isArray(saved.diceLog) ? saved.diceLog : [],
    settings: {
      ...def.settings,
      ...(saved.settings || {}),
      hiddenBarTokenIds: Array.isArray(saved.settings?.hiddenBarTokenIds)
        ? saved.settings!.hiddenBarTokenIds
        : [],
    },
    music: {
      ...def.music,
      ...(saved.music || {}),
      tracks: Array.isArray(saved.music?.tracks)
        ? saved.music!.tracks
        : def.music.tracks,
    },
  };
}

export async function getSceneTokens(): Promise<SceneTokenInfo[]> {
  if (!OBR.isAvailable) {
    return [
      {
        id: "demo_token_1",
        name: "V · 银手佣兵 (示例Token)",
        visible: true,
        layer: "CHARACTER",
      },
      {
        id: "demo_token_2",
        name: "露西 · 暗网潜行者 (示例Token)",
        visible: true,
        layer: "CHARACTER",
      },
      {
        id: "demo_token_3",
        name: "漩涡帮暴徒 #1 (示例Token)",
        visible: true,
        layer: "CHARACTER",
      },
    ];
  }

  const ready = await OBR.scene.isReady();
  if (!ready) return [];

  const items = await OBR.scene.items.getItems(
    (item) => isImage(item) && (item.layer === "CHARACTER" || item.layer === "MOUNT")
  );

  return items.map((item) => {
    const img = item as Item & {
      image?: { url?: string };
      text?: { plainText?: string };
    };
    const displayName = img.text?.plainText?.trim() || item.name || "未命名 Token";
    return {
      id: item.id,
      name: displayName,
      imageUrl: img.image?.url,
      visible: item.visible,
      layer: item.layer,
    };
  });
}

export async function getSelectedSceneTokens(): Promise<SceneTokenInfo[]> {
  if (!OBR.isAvailable) {
    return getSceneTokens();
  }
  const ready = await OBR.scene.isReady();
  if (!ready) return [];

  const selection = await OBR.player.getSelection();
  if (!selection || selection.length === 0) return [];

  const items = await OBR.scene.items.getItems(
    (item) => selection.includes(item.id) && isImage(item)
  );
  return items.map((item) => {
    const img = item as Item & {
      image?: { url?: string };
      text?: { plainText?: string };
    };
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
    // token may not exist in current scene
  }
}

export async function notifyUser(
  message: string,
  variant: "DEFAULT" | "INFO" | "SUCCESS" | "WARNING" | "ERROR" = "INFO"
): Promise<void> {
  if (OBR.isAvailable) {
    try {
      await OBR.notification.show(message, variant);
    } catch {
      // ignore
    }
  }
}

export type FloatingHudKey = "hud" | "dock" | "search";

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

export async function getDefaultPopoverPos(
  key: FloatingHudKey
): Promise<{ left: number; top: number }> {
  const vw = OBR.isAvailable ? await OBR.viewport.getWidth() : window.innerWidth;
  const vh = OBR.isAvailable ? await OBR.viewport.getHeight() : window.innerHeight;
  if (key === "hud") return { left: Math.round(vw / 2), top: 10 };
  if (key === "dock") return { left: 16, top: Math.max(80, vh - 16) };
  return { left: Math.max(320, vw - 66), top: 10 };
}

export async function getPopoverOriginPos(
  key: FloatingHudKey
): Promise<{ left: number; top: number }> {
  return getSavedPopoverPos(key) || (await getDefaultPopoverPos(key));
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

/**
 * Move an existing floating HUD popover smoothly without reloading its iframe
 */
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

/**
 * Open or close the top-center Floating Initiative HUD popover in Owlbear Rodeo
 */
export async function openInitiativeHud(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const vw = await OBR.viewport.getWidth();
    const width = Math.min(740, Math.max(440, Math.round(vw * 0.62)));
    const pos = await getPopoverOriginPos("hud");
    await OBR.popover.open({
      id: HUD_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=hud`,
      width,
      height: 186,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
  } catch (err) {
    console.warn("[RED Suite] Failed to open Initiative HUD:", err);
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

export async function resizeInitiativeHud(height: number): Promise<void> {
  await resizeFloatingPopover("hud", undefined, height);
}

/**
 * Open or close the Bottom-Left Compact Quick Dock (Full Suite style)
 */
export async function openQuickDock(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const pos = await getPopoverOriginPos("dock");
    await OBR.popover.open({
      id: DOCK_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=dock`,
      width: 528,
      height: 50,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      transformOrigin: { horizontal: "LEFT", vertical: "BOTTOM" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
  } catch (err) {
    console.warn("[RED Suite] Failed to open Quick Dock:", err);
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

/**
 * Open or close Top-Right Quick Search Floating Bar (Full Suite style)
 */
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
  } catch (err) {
    console.warn("[RED Suite] Failed to open Quick Search:", err);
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

export async function resizeQuickSearch(height: number): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.setHeight(SEARCH_POPOVER_ID, height);
  } catch {
    // ignore
  }
}

/**
 * Wall & Door Creation / Toggle / Clear
 */
export async function addWallOrDoorSegment(
  start: Vector2,
  end: Vector2,
  type: "wall" | "door"
): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;
  if (Math.hypot(end.x - start.x, end.y - start.y) < 8) return;

  const isWall = type === "wall";
  const curve = buildCurve()
    .points([
      { x: 0, y: 0 },
      { x: end.x - start.x, y: end.y - start.y },
    ])
    .position(start)
    .fillOpacity(0)
    .strokeColor(isWall ? "#FF2A3C" : "#FFB020")
    .strokeOpacity(0.95)
    .strokeWidth(isWall ? 6 : 8)
    .strokeDash(isWall ? [] : [12, 4])
    .tension(0)
    .closed(false)
    .layer("DRAWING")
    .locked(isWall)
    .metadata({
      [WALL_META_KEY]: { type, open: false } as WallMetadata,
    })
    .build();

  await OBR.scene.items.addItems([curve]);
  const latest = await loadRoomData();
  await syncTokenOverlaysOnScene(latest);
  await notifyUser(isWall ? "已绘制阻光墙体" : "已放置可交互门（默认关闭）", "SUCCESS");
}

export async function toggleDoorItem(doorId: string): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  let nextOpenState = false;
  await OBR.scene.items.updateItems([doorId], (items) => {
    for (const item of items) {
      const meta = item.metadata?.[WALL_META_KEY] as WallMetadata | undefined;
      if (!meta || meta.type !== "door") continue;
      nextOpenState = !meta.open;
      item.metadata[WALL_META_KEY] = { type: "door", open: nextOpenState };
      const cItem = item as any;
      if (cItem.style) {
        cItem.style.strokeColor = nextOpenState ? "#2EE59D" : "#FFB020";
        cItem.style.strokeDash = nextOpenState ? [6, 10] : [12, 4];
        cItem.style.strokeOpacity = nextOpenState ? 0.55 : 0.95;
      }
    }
  });

  const latest = await loadRoomData();
  await syncTokenOverlaysOnScene(latest);
  await notifyUser(nextOpenState ? "🚪 门已打开（光线透入）" : "🚪 门已关闭（阻挡光线）", "INFO");
}

export async function toggleNearestDoorAt(point: Vector2): Promise<boolean> {
  if (!OBR.isAvailable) return false;
  const ready = await OBR.scene.isReady();
  if (!ready) return false;

  const items = await OBR.scene.items.getItems(
    (i) => (i.metadata?.[WALL_META_KEY] as WallMetadata | undefined)?.type === "door"
  );
  let bestId: string | null = null;
  let bestDist = 36;

  for (const door of items) {
    const segs = getCurveWorldSegments(door);
    for (const seg of segs) {
      const d = pointToSegmentDistance(point, seg.a, seg.b);
      if (d < bestDist) {
        bestDist = d;
        bestId = door.id;
      }
    }
  }

  if (bestId) {
    await toggleDoorItem(bestId);
    return true;
  }
  return false;
}

export async function clearAllWallsAndDoors(): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  const items = await OBR.scene.items.getItems((i) => Boolean(i.metadata?.[WALL_META_KEY]));
  if (items.length > 0) {
    await OBR.scene.items.deleteItems(items.map((i) => i.id));
    const latest = await loadRoomData();
    await syncTokenOverlaysOnScene(latest);
    await notifyUser("已清除所有墙体与门", "INFO");
  }
}

/**
 * Time Stop: lock/unlock all CHARACTER image tokens on the scene
 */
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

/**
 * Open a specific module in the Workbench Popover from the Bottom Dock
 */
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
  } catch (err) {
    console.warn("[RED Suite] Failed to open Workbench Panel:", err);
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
      height: mode === "quick-damage" ? 215 : 220,
      anchorElementId,
      anchorOrigin: { horizontal: "CENTER", vertical: "BOTTOM" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      hidePaper: false,
      disableClickAway: false,
      marginThreshold: 12,
    });
  } catch (err) {
    console.warn("[RED Suite] Failed to open quick popover:", err);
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

export async function broadcastDiceRoll(record: DiceRollRecord): Promise<void> {
  const msg = `${record.isSecret ? "[暗骰] " : ""}${record.rollerName} · ${record.label}: ${record.detail}`;
  if (!OBR.isAvailable) return;
  try {
    if (record.isSecret) {
      await notifyUser(msg, "INFO");
      return;
    }
    await OBR.broadcast.sendMessage(CHANNEL_DICE_ROLL, record, { destination: "ALL" });
  } catch (err) {
    console.warn("[RED Suite] Dice broadcast failed:", err);
  }
}

/**
 * Place a colorless fixed light on the map (Normal Bright / Soft Dim / Wide Normal),
 * automatically raycasted against all walls & closed doors.
 */
export async function placeFixedLightOnMap(
  position: { x: number; y: number },
  preset: "normal" | "soft" | "wide"
): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  const cfg: { radiusMeters: number; label: string; mode: LightMode } =
    preset === "normal"
      ? { radiusMeters: 14, label: "正常光 (14m)", mode: "normal" }
      : preset === "soft"
      ? { radiusMeters: 12, label: "柔光 (12m)", mode: "soft" }
      : { radiusMeters: 24, label: "强光/大范围正常光 (24m)", mode: "normal" };

  const groupId = `fl_${Date.now().toString(36)}`;

  const core = buildShape()
    .shapeType("CIRCLE")
    .width(16)
    .height(16)
    .fillColor(cfg.mode === "soft" ? "#CBD5E1" : "#FFFFFF")
    .fillOpacity(0.9)
    .strokeColor("#0A0C12")
    .strokeWidth(2)
    .position(position)
    .layer("DRAWING")
    .metadata({
      [FIXED_LIGHT_META_KEY]: {
        groupId,
        radiusMeters: cfg.radiusMeters,
        color: "#FFFFFF",
        mode: cfg.mode,
      },
      [FIXED_LIGHT_PART_KEY]: "core",
    })
    .build();

  await OBR.scene.items.addItems([core]);
  const latest = await loadRoomData();
  await syncTokenOverlaysOnScene(latest);
  await notifyUser(`已放置无色固定光源：${cfg.label}`, "SUCCESS");
}

export async function clearFixedLightsOnMap(): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;
  const items = await OBR.scene.items.getItems((i) => Boolean(i.metadata?.[FIXED_LIGHT_META_KEY]));
  if (items.length > 0) {
    await OBR.scene.items.deleteItems(items.map((i) => i.id));
    await notifyUser("已清除所有固定光源", "INFO");
  }
}

/**
 * Place a Cyberpunk RED Tactical AoE Template on the map:
 * - grenade: 10m x 10m (5x5 squares) explosive square
 * - shotgun: 6m x 6m (3x3 squares) shell blast
 * - smoke: 10m x 10m (5x5 squares) smoke/flashbang zone
 */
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

  const label = buildText()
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

/**
 * GM Viewport Sync: broadcast current viewport transform to all players in the room
 */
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
  } catch (err) {
    console.warn("[RED Suite] Viewport sync failed:", err);
  }
}

/**
 * Broadcast Cyberpunk Transition Banner to all clients (including self)
 */
export async function broadcastTransition(payload: TransitionPayload): Promise<void> {
  if (!OBR.isAvailable) {
    window.dispatchEvent(new CustomEvent("red-suite-local-transition", { detail: payload }));
    return;
  }
  try {
    await OBR.broadcast.sendMessage(CHANNEL_TRANSITION, payload, {
      destination: "ALL",
    });
  } catch (err) {
    console.warn("[RED Suite] Transition broadcast failed:", err);
  }
}

export async function showLocalTransitionOverlay(payload: TransitionPayload): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const vw = await OBR.viewport.getWidth();
    const vh = await OBR.viewport.getHeight();
    const qs = new URLSearchParams({
      mode: "transition",
      title: payload.title,
      subtitle: payload.subtitle || "",
      variant: payload.variant || "combat",
    });
    await OBR.popover.open({
      id: TRANSITION_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?${qs.toString()}`,
      width: Math.min(760, Math.max(360, Math.round(vw * 0.72))),
      height: 170,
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
    }, 2800);
  } catch (err) {
    console.warn("[RED Suite] Failed to open transition overlay:", err);
  }
}

export function getLocalAudioPrefs(): { volume: number; muted: boolean } {
  try {
    const raw = localStorage.getItem(LOCAL_AUDIO_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        volume: typeof p.volume === "number" ? Math.max(0, Math.min(1, p.volume)) : 0.45,
        muted: Boolean(p.muted),
      };
    }
  } catch {
    // ignore
  }
  return { volume: 0.45, muted: false };
}

export async function setLocalAudioPrefs(prefs: { volume: number; muted: boolean }): Promise<void> {
  try {
    localStorage.setItem(LOCAL_AUDIO_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  if (OBR.isAvailable) {
    try {
      await OBR.broadcast.sendMessage(CHANNEL_LOCAL_AUDIO, prefs, {
        destination: "LOCAL",
      });
    } catch {
      // ignore
    }
  }
}

/**
 * Sync Cyberpunk-styled HP bars + SP/Wound text overlays onto OBR scene tokens.
 * Respects settings.showTokenHealthBar, settings.showTokenOverlay, and per-token hiddenBarTokenIds.
 */
export async function syncTokenOverlaysOnScene(data: RedSuiteRoomData): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  try {
    const allItems = await OBR.scene.items.getItems();
    const existingOverlays = allItems.filter((item) =>
      Boolean(item.metadata?.[OVERLAY_META_KEY])
    );

    const showBar = data.settings.showTokenHealthBar;
    const showText = data.settings.showTokenOverlay;
    const hideNpcExactHp = Boolean(data.settings.hideNpcExactHp);
    const hiddenSet = new Set(data.settings.hiddenBarTokenIds || []);

    // Extract all active blocking wall/closed-door segments once
    const blockingSegments = extractBlockingSegments(allItems, WALL_META_KEY);

    const tokenMap = new Map<string, Item>();
    const fixedLightCores: Array<{
      item: Item;
      groupId: string;
      radiusMeters: number;
      color: string;
      mode: LightMode;
    }> = [];

    for (const item of allItems) {
      if (isImage(item)) {
        tokenMap.set(item.id, item);
      }
      if (item.metadata?.[FIXED_LIGHT_PART_KEY] === "core") {
        const meta = item.metadata?.[FIXED_LIGHT_META_KEY] as
          | { groupId: string; radiusMeters: number; color: string; mode?: LightMode }
          | undefined;
        if (meta && meta.groupId) {
          fixedLightCores.push({
            item,
            groupId: meta.groupId,
            radiusMeters: meta.radiusMeters || 12,
            color: meta.color || "#FFE8A3",
            mode: meta.mode || "normal",
          });
        }
      }
    }

    const desired = new Map<
      string,
      {
        hp: number;
        maxHp: number;
        headSp: number;
        bodySp: number;
        visible: boolean;
        isNpc: boolean;
      }
    >();

    if (showBar || showText) {
      // 1. Linked character sheets
      for (const [tokenId, charId] of Object.entries(data.tokenLinks)) {
        if (hiddenSet.has(tokenId)) continue;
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

      // 2. Combatants with tokenId
      for (const c of data.combat.combatants) {
        if (
          c.tokenId &&
          !hiddenSet.has(c.tokenId) &&
          tokenMap.has(c.tokenId) &&
          !desired.has(c.tokenId)
        ) {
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
    }

    const activeLights = new Map<
      string,
      {
        radiusMeters: number;
        color: string;
        mode: LightMode;
        revealFog: boolean;
        visible: boolean;
      }
    >();
    for (const [tid, cfg] of Object.entries(data.tokenLights || {})) {
      const tok = tokenMap.get(tid);
      if (tok && cfg?.enabled) {
        activeLights.set(tid, {
          radiusMeters: cfg.radiusMeters || 12,
          color: cfg.color || "#00E5FF",
          mode: cfg.mode || "normal",
          revealFog: Boolean(cfg.revealFog),
          visible: tok.visible,
        });
      }
    }

    const activeAuras = new Map<
      string,
      { radiusMeters: number; color: string; label?: string; visible: boolean }
    >();
    for (const [tid, cfg] of Object.entries(data.tokenAuras || {})) {
      const tok = tokenMap.get(tid);
      if (tok && cfg?.enabled) {
        activeAuras.set(tid, {
          radiusMeters: cfg.radiusMeters || 6,
          color: cfg.color || "#2EE59D",
          label: cfg.label,
          visible: tok.visible,
        });
      }
    }

    const activeStatuses = new Map<string, { text: string; visible: boolean }>();
    for (const [tid, list] of Object.entries(data.tokenStatuses || {})) {
      const tok = tokenMap.get(tid);
      if (tok && Array.isArray(list) && list.length > 0) {
        const text = list
          .map((s) => TOKEN_STATUS_META[s]?.short || s)
          .join(" ");
        activeStatuses.set(tid, { text, visible: tok.visible });
      }
    }

    const fixedCoreIds = new Set(fixedLightCores.map((f) => f.item.id));

    // Map existing overlays by `${ownerId}:${part}`
    const existingByKey = new Map<string, Item>();
    const toDelete: string[] = [];

    for (const ov of existingOverlays) {
      const tid = String(ov.metadata[OVERLAY_META_KEY]);
      const part = String(ov.metadata[OVERLAY_PART_KEY] || "label");
      const tokenLight = activeLights.get(tid);
      const fixedCore = fixedLightCores.find((f) => f.item.id === tid);

      const needed =
        (desired.has(tid) &&
          ((part === "label" && showText) ||
            ((part === "bar-bg" || part === "bar-fill") && showBar))) ||
        (Boolean(tokenLight) &&
          ((part === "light-aura-path" && tokenLight!.mode === "soft") ||
            (part === "light-fog-path" && tokenLight!.revealFog))) ||
        (Boolean(fixedCore) &&
          ((part === "fixed-light-aura" && fixedCore!.mode === "soft") ||
            part === "fixed-light-fog")) ||
        (activeAuras.has(tid) && part === "tactical-aura") ||
        (activeStatuses.has(tid) && part === "status-label");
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

    const dpi = await OBR.scene.grid.getDpi();
    const barWidth = Math.round(dpi * 0.92);
    const barHeight = Math.max(12, Math.round(dpi * 0.12));
    const barPadding = 2;

    const toAdd: Item[] = [];
    const toUpdateIds: string[] = [];
    const shapeUpdates = new Map<
      string,
      { width?: number; height?: number; fillColor?: string; strokeColor?: string; visible: boolean }
    >();
    const pathUpdates = new Map<
      string,
      {
        commands: PathCommand[];
        position: Vector2;
        fillColor?: string;
        fillOpacity?: number;
        strokeColor?: string;
        strokeOpacity?: number;
        strokeDash?: number[];
        visible: boolean;
      }
    >();
    const textUpdates = new Map<
      string,
      { text: string; color: string; visible: boolean }
    >();

    for (const [tokenId, status] of desired.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;

      const ratio = Math.max(0, Math.min(1, status.hp / Math.max(1, status.maxHp)));
      const wound = getWoundState(status.hp, status.maxHp);

      // Cyberpunk RED HUD color palette:
      // Healthy: Neon Crimson fill (#FF2A3C) + Cyan tech border (#00E5FF)
      // Seriously Wounded: Amber fill (#FFB020) + Amber border (#FFB020)
      // Mortally Wounded: Empty fill + Flashing Red border (#FF2A3C)
      const frameStroke =
        wound === "mortally_wounded"
          ? "#FF2A3C"
          : wound === "seriously_wounded"
          ? "#FFB020"
          : "#00E5FF";
      const fillBarColor =
        wound === "seriously_wounded" ? "#FFB020" : "#FF2A3C";
      const textColor =
        wound === "mortally_wounded"
          ? "#FF2A3C"
          : wound === "seriously_wounded"
          ? "#FFB020"
          : "#00E5FF";

      const barX = token.position.x - barWidth / 2;
      const barY = token.position.y + Math.round(dpi * 0.42);
      const innerMaxWidth = Math.max(4, barWidth - barPadding * 2);
      const fillWidth = Math.max(0, Math.round(innerMaxWidth * ratio));

      // --- Part 1: Cyberpunk Health Bar Track (bar-bg) ---
      if (showBar) {
        const bgKey = `${tokenId}:bar-bg`;
        const existingBg = existingByKey.get(bgKey);
        if (existingBg) {
          toUpdateIds.push(existingBg.id);
          shapeUpdates.set(existingBg.id, {
            strokeColor: frameStroke,
            visible: status.visible,
          });
        } else {
          const bgShape = buildShape()
            .shapeType("RECTANGLE")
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
            .build();
          toAdd.push(bgShape);
        }

        // --- Part 2: Cyberpunk Health Bar Fill (bar-fill) ---
        const fillKey = `${tokenId}:bar-fill`;
        const existingFill = existingByKey.get(fillKey);
        const fillVisible = status.visible && fillWidth > 0;
        if (existingFill) {
          toUpdateIds.push(existingFill.id);
          shapeUpdates.set(existingFill.id, {
            width: Math.max(1, fillWidth),
            fillColor: fillBarColor,
            visible: fillVisible,
          });
        } else {
          const fillShape = buildShape()
            .shapeType("RECTANGLE")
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
            .build();
          toAdd.push(fillShape);
        }
      }

      // --- Part 3: Compact Text Label (HP / Wound / Head & Body SP) ---
      if (showText) {
        const woundTag =
          wound === "mortally_wounded"
            ? " [濒死]"
            : wound === "seriously_wounded"
            ? " [重伤-2]"
            : "";
        const labelText =
          hideNpcExactHp && status.isNpc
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

        const labelKey = `${tokenId}:label`;
        const existingLabel = existingByKey.get(labelKey);
        if (existingLabel) {
          toUpdateIds.push(existingLabel.id);
          textUpdates.set(existingLabel.id, {
            text: labelText,
            color: textColor,
            visible: status.visible,
          });
        } else {
          const textItem = buildText()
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
            .build();
          toAdd.push(textItem);
        }
      }
    }

    // --- Part 4: Token Personal Lights (Colorless Normal / Neutral Dim Soft + Fog Cutout) ---
    for (const [tokenId, light] of activeLights.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const radiusPx = Math.round((light.radiusMeters / 2) * dpi);
      const commands = computeVisibilityPathCommands(
        token.position,
        radiusPx,
        blockingSegments
      );
      if (commands.length < 3) continue;

      // Normal light: completely colorless (no tint overlay, pure map colors through fog cutout)
      // Soft light: fog cutout + subtle neutral dark-gray dim overlay (zero color tint)
      if (light.mode === "soft") {
        const auraKey = `${tokenId}:light-aura-path`;
        const existingAura = existingByKey.get(auraKey);
        if (existingAura) {
          toUpdateIds.push(existingAura.id);
          pathUpdates.set(existingAura.id, {
            commands,
            position: token.position,
            fillColor: "#000000",
            fillOpacity: 0.28,
            strokeColor: "#FFFFFF",
            strokeOpacity: 0.22,
            strokeDash: [6, 6],
            visible: light.visible,
          });
        } else {
          const auraPath = buildPath()
            .commands(commands)
            .fillColor("#000000")
            .fillOpacity(0.28)
            .strokeColor("#FFFFFF")
            .strokeOpacity(0.22)
            .strokeWidth(1.5)
            .strokeDash([6, 6])
            .position(token.position)
            .attachedTo(tokenId)
            .layer("DRAWING")
            .locked(true)
            .disableHit(true)
            .visible(light.visible)
            .metadata({
              [OVERLAY_META_KEY]: tokenId,
              [OVERLAY_PART_KEY]: "light-aura-path",
            })
            .build();
          toAdd.push(auraPath);
        }
      }

      if (light.revealFog) {
        const fogKey = `${tokenId}:light-fog-path`;
        const existingFog = existingByKey.get(fogKey);
        if (existingFog) {
          toUpdateIds.push(existingFog.id);
          pathUpdates.set(existingFog.id, {
            commands,
            position: token.position,
            visible: false,
          });
        } else {
          const fogPath = buildPath()
            .commands(commands)
            .fillColor("#000000")
            .fillOpacity(1)
            .strokeOpacity(0)
            .position(token.position)
            .attachedTo(tokenId)
            .layer("FOG")
            .visible(false)
            .locked(true)
            .disableHit(true)
            .metadata({
              [OVERLAY_META_KEY]: tokenId,
              [OVERLAY_PART_KEY]: "light-fog-path",
            })
            .build();
          toAdd.push(fogPath);
        }
      }
    }

    // --- Part 4B: Fixed Map Lights (Colorless Normal / Neutral Dim Soft, wall-blocked) ---
    for (const fl of fixedLightCores) {
      const radiusPx = Math.round((fl.radiusMeters / 2) * dpi);
      const commands = computeVisibilityPathCommands(
        fl.item.position,
        radiusPx,
        blockingSegments
      );
      if (commands.length < 3) continue;

      if (fl.mode === "soft") {
        const auraKey = `${fl.item.id}:fixed-light-aura`;
        const existingAura = existingByKey.get(auraKey);
        if (existingAura) {
          toUpdateIds.push(existingAura.id);
          pathUpdates.set(existingAura.id, {
            commands,
            position: fl.item.position,
            fillColor: "#000000",
            fillOpacity: 0.28,
            strokeColor: "#FFFFFF",
            strokeOpacity: 0.22,
            strokeDash: [6, 6],
            visible: fl.item.visible,
          });
        } else {
          const auraPath = buildPath()
            .commands(commands)
            .fillColor("#000000")
            .fillOpacity(0.28)
            .strokeColor("#FFFFFF")
            .strokeOpacity(0.22)
            .strokeWidth(1.5)
            .strokeDash([6, 6])
            .position(fl.item.position)
            .attachedTo(fl.item.id)
            .layer("DRAWING")
            .locked(true)
            .disableHit(true)
            .visible(fl.item.visible)
            .metadata({
              [OVERLAY_META_KEY]: fl.item.id,
              [OVERLAY_PART_KEY]: "fixed-light-aura",
              [FIXED_LIGHT_META_KEY]: fl.groupId,
            })
            .build();
          toAdd.push(auraPath);
        }
      }

      const fogKey = `${fl.item.id}:fixed-light-fog`;
      const existingFog = existingByKey.get(fogKey);
      if (existingFog) {
        toUpdateIds.push(existingFog.id);
        pathUpdates.set(existingFog.id, {
          commands,
          position: fl.item.position,
          visible: false,
        });
      } else {
        const fogPath = buildPath()
          .commands(commands)
          .fillColor("#000000")
          .fillOpacity(1)
          .strokeOpacity(0)
          .position(fl.item.position)
          .attachedTo(fl.item.id)
          .layer("FOG")
          .visible(false)
          .locked(true)
          .disableHit(true)
          .metadata({
            [OVERLAY_META_KEY]: fl.item.id,
            [OVERLAY_PART_KEY]: "fixed-light-fog",
            [FIXED_LIGHT_META_KEY]: fl.groupId,
          })
          .build();
        toAdd.push(fogPath);
      }
    }

    // --- Part 4C: Token Tactical Auras (NET 6m/20m range rings etc.) ---
    for (const [tokenId, aura] of activeAuras.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const radiusPx = Math.round((aura.radiusMeters / 2) * dpi);
      const diam = Math.max(dpi, radiusPx * 2);
      const key = `${tokenId}:tactical-aura`;
      const existing = existingByKey.get(key);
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
        const ring = buildShape()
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
          .metadata({
            [OVERLAY_META_KEY]: tokenId,
            [OVERLAY_PART_KEY]: "tactical-aura",
          })
          .build();
        toAdd.push(ring);
      }
    }

    // --- Part 5: Token Status Badges (above token) ---
    for (const [tokenId, st] of activeStatuses.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const stKey = `${tokenId}:status-label`;
      const existingSt = existingByKey.get(stKey);
      if (existingSt) {
        toUpdateIds.push(existingSt.id);
        textUpdates.set(existingSt.id, {
          text: st.text,
          color: "#FFB020",
          visible: st.visible,
        });
      } else {
        const stLabel = buildText()
          .plainText(st.text)
          .fontSize(15)
          .fontWeight(800)
          .textAlign("CENTER")
          .textAlignVertical("MIDDLE")
          .fillColor("#FFB020")
          .strokeColor("#0A0C12")
          .strokeWidth(4)
          .position({ x: token.position.x, y: token.position.y - Math.round(dpi * 0.56) })
          .attachedTo(tokenId)
          .layer("ATTACHMENT")
          .locked(true)
          .disableHit(true)
          .visible(st.visible)
          .metadata({ [OVERLAY_META_KEY]: tokenId, [OVERLAY_PART_KEY]: "status-label" })
          .build();
        toAdd.push(stLabel);
      }
    }

    if (toAdd.length > 0) {
      await OBR.scene.items.addItems(toAdd);
    }

    if (toUpdateIds.length > 0) {
      await OBR.scene.items.updateItems(toUpdateIds, (items) => {
        for (const item of items) {
          const sUp = shapeUpdates.get(item.id);
          if (sUp) {
            const shapeItem = item as any;
            if (typeof sUp.width === "number") shapeItem.width = sUp.width;
            if (typeof sUp.height === "number") shapeItem.height = sUp.height;
            if (shapeItem.style) {
              if (sUp.fillColor) shapeItem.style.fillColor = sUp.fillColor;
              if (sUp.strokeColor) shapeItem.style.strokeColor = sUp.strokeColor;
            }
            item.visible = sUp.visible;
          }

          const pUp = pathUpdates.get(item.id);
          if (pUp) {
            const pItem = item as any;
            pItem.commands = pUp.commands;
            pItem.position = pUp.position;
            if (pItem.style) {
              if (pUp.fillColor) pItem.style.fillColor = pUp.fillColor;
              if (typeof pUp.fillOpacity === "number") pItem.style.fillOpacity = pUp.fillOpacity;
              if (pUp.strokeColor) pItem.style.strokeColor = pUp.strokeColor;
              if (typeof pUp.strokeOpacity === "number")
                pItem.style.strokeOpacity = pUp.strokeOpacity;
              if (pUp.strokeDash) pItem.style.strokeDash = pUp.strokeDash;
            }
            item.visible = pUp.visible;
          }

          const tUp = textUpdates.get(item.id);
          if (tUp) {
            const textItem = item as any;
            if (textItem.text) {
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

/**
 * Ultra-fast real-time light & fog updater for dragging tokens / toggling doors.
 * Uses already-in-memory `allItems`, `data`, and `dpi` with zero extra IPC reads.
 */
export async function updateDynamicLightsFast(
  allItems: Item[],
  data: RedSuiteRoomData,
  dpi: number
): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const blockingSegments = extractBlockingSegments(allItems, WALL_META_KEY);
    const tokenMap = new Map<string, Item>();
    const fixedCores = new Map<
      string,
      { item: Item; radiusMeters: number; mode: LightMode }
    >();
    const lightPathItems: Item[] = [];

    for (const item of allItems) {
      if (isImage(item)) {
        tokenMap.set(item.id, item);
      }
      if (item.metadata?.[FIXED_LIGHT_PART_KEY] === "core") {
        const meta = item.metadata?.[FIXED_LIGHT_META_KEY] as
          | { radiusMeters?: number; mode?: LightMode }
          | undefined;
        fixedCores.set(item.id, {
          item,
          radiusMeters: meta?.radiusMeters || 12,
          mode: meta?.mode || "normal",
        });
      }
      const part = item.metadata?.[OVERLAY_PART_KEY];
      if (
        part === "light-aura-path" ||
        part === "light-fog-path" ||
        part === "fixed-light-aura" ||
        part === "fixed-light-fog"
      ) {
        lightPathItems.push(item);
      }
    }

    if (lightPathItems.length === 0) return;

    const updates = new Map<string, { commands: PathCommand[]; position: Vector2 }>();

    for (const ov of lightPathItems) {
      const ownerId = String(ov.metadata?.[OVERLAY_META_KEY] || "");
      const part = String(ov.metadata?.[OVERLAY_PART_KEY] || "");

      if (part === "light-aura-path" || part === "light-fog-path") {
        const token = tokenMap.get(ownerId);
        const cfg = data.tokenLights?.[ownerId];
        if (!token || !cfg?.enabled) continue;
        const radiusPx = Math.round(((cfg.radiusMeters || 12) / 2) * dpi);
        const commands = computeVisibilityPathCommands(
          token.position,
          radiusPx,
          blockingSegments
        );
        if (commands.length >= 3) {
          updates.set(ov.id, { commands, position: token.position });
        }
      } else if (part === "fixed-light-aura" || part === "fixed-light-fog") {
        const core = fixedCores.get(ownerId);
        if (!core) continue;
        const radiusPx = Math.round((core.radiusMeters / 2) * dpi);
        const commands = computeVisibilityPathCommands(
          core.item.position,
          radiusPx,
          blockingSegments
        );
        if (commands.length >= 3) {
          updates.set(ov.id, { commands, position: core.item.position });
        }
      }
    }

    if (updates.size === 0) return;

    await OBR.scene.items.updateItems(Array.from(updates.keys()), (items) => {
      for (const item of items) {
        const up = updates.get(item.id);
        if (!up) continue;
        (item as any).commands = up.commands;
        item.position = up.position;
      }
    });
  } catch {
    // ignore transient drag frame errors
  }
}

export function buildCombatantFromCharacter(
  char: RedCharacter,
  token?: SceneTokenInfo,
  rollResult?: { roll: number; total: number }
): Combatant {
  const maxHp = calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride);
  return {
    id: token ? token.id : `comb_${char.id}_${Date.now().toString(36)}`,
    tokenId: token?.id,
    characterId: char.id,
    name: token ? token.name : char.handle,
    avatarUrl: token?.imageUrl || char.avatarUrl,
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
