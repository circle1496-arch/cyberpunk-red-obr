import OBR, { buildShape, buildText, isImage, Item } from "@owlbear-rodeo/sdk";
import {
  Combatant,
  DiceRollRecord,
  RedCharacter,
  RedSuiteRoomData,
  SceneTokenInfo,
} from "../types/red";
import { createStarterCharacters } from "../data/presets";
import { calcMaxHp, getWoundState, uid } from "../utils/redRules";
import { TOKEN_STATUS_META } from "../utils/redDice";

export const PLUGIN_ID = "com.redsuite.obr";
export const ROOM_META_KEY = `${PLUGIN_ID}/room-data`;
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
export const CHANNEL_LOCAL_AUDIO = `${PLUGIN_ID}/local-audio`;
export const CHANNEL_DICE_ROLL = `${PLUGIN_ID}/dice-roll`;
const LOCAL_STORAGE_KEY = "obr_cyberpunk_red_suite_v1";
export const LOCAL_AUDIO_STORAGE_KEY = "obr_cyberpunk_red_local_audio_v1";

export type PanelTabId = "characters" | "bestiary" | "wiki" | "dice" | "tokens" | "music";
export type FloatingHudKey = "hud" | "dock" | "search";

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
      // ignore
    }
    return createDefaultRoomData();
  }

  try {
    const meta = await OBR.room.getMetadata();
    const saved = meta[ROOM_META_KEY] as Partial<RedSuiteRoomData> | undefined;
    if (!saved) {
      const initial = createDefaultRoomData();
      try {
        await OBR.room.setMetadata({ [ROOM_META_KEY]: initial });
      } catch {
        // non-GM players may not be allowed to initialize room metadata
      }
      return initial;
    }
    return mergeRoomData(saved);
  } catch {
    return createDefaultRoomData();
  }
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

export function mergeRoomData(saved: Partial<RedSuiteRoomData>): RedSuiteRoomData {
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
      tracks: Array.isArray(saved.music?.tracks) ? saved.music!.tracks : def.music.tracks,
    },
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
      height: 200,
      anchorReference: "POSITION",
      anchorPosition: pos,
      anchorOrigin: { horizontal: "CENTER", vertical: "TOP" },
      transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
      hidePaper: true,
      disableClickAway: true,
      marginThreshold: 0,
    });
  } catch {
    // ignore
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
  } catch {
    // ignore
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
      height: mode === "quick-damage" ? 215 : 180,
      anchorElementId,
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
      await OBR.broadcast.sendMessage(CHANNEL_LOCAL_AUDIO, prefs, { destination: "LOCAL" });
    } catch {
      // ignore
    }
  }
}

// =========================================================
// Token Overlays: Cyberpunk HP Bar, SP/Wound Label, Status Badges & Tactical Auras
// =========================================================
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

    const tokenMap = new Map<string, Item>();
    for (const item of allItems) {
      if (isImage(item)) {
        tokenMap.set(item.id, item);
      }
    }

    const desired = new Map<
      string,
      { hp: number; maxHp: number; headSp: number; bodySp: number; visible: boolean; isNpc: boolean }
    >();

    if (showBar || showText) {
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

    const activeStatuses = new Map<string, { text: string; visible: boolean }>();
    for (const [tid, list] of Object.entries(data.tokenStatuses || {})) {
      const tok = tokenMap.get(tid);
      if (tok && Array.isArray(list) && list.length > 0) {
        const text = list.map((s) => TOKEN_STATUS_META[s]?.short || s).join(" ");
        activeStatuses.set(tid, { text, visible: tok.visible });
      }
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
    const textUpdates = new Map<string, { text: string; color: string; visible: boolean }>();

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
      const fillWidth = Math.max(0, Math.round(innerMaxWidth * ratio));

      if (showBar) {
        const existingBg = existingByKey.get(`${tokenId}:bar-bg`);
        if (existingBg) {
          toUpdateIds.push(existingBg.id);
          shapeUpdates.set(existingBg.id, { strokeColor: frameStroke, visible: status.visible });
        } else {
          toAdd.push(
            buildShape()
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
              .build()
          );
        }

        const existingFill = existingByKey.get(`${tokenId}:bar-fill`);
        const fillVisible = status.visible && fillWidth > 0;
        if (existingFill) {
          toUpdateIds.push(existingFill.id);
          shapeUpdates.set(existingFill.id, {
            width: Math.max(1, fillWidth),
            fillColor: fillBarColor,
            visible: fillVisible,
          });
        } else {
          toAdd.push(
            buildShape()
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

        const existingLabel = existingByKey.get(`${tokenId}:label`);
        if (existingLabel) {
          toUpdateIds.push(existingLabel.id);
          textUpdates.set(existingLabel.id, {
            text: labelText,
            color: textColor,
            visible: status.visible,
          });
        } else {
          toAdd.push(
            buildText()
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

    for (const [tokenId, st] of activeStatuses.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;
      const existingSt = existingByKey.get(`${tokenId}:status-label`);
      if (existingSt) {
        toUpdateIds.push(existingSt.id);
        textUpdates.set(existingSt.id, {
          text: st.text,
          color: "#FFB020",
          visible: st.visible,
        });
      } else {
        toAdd.push(
          buildText()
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
            .build()
        );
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
