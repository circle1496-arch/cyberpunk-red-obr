import OBR, { buildShape, buildText, isImage, Item } from "@owlbear-rodeo/sdk";
import {
  Combatant,
  RedCharacter,
  RedSuiteRoomData,
  SceneTokenInfo,
} from "../types/red";
import { createStarterCharacters } from "../data/presets";
import { calcMaxHp, getWoundState } from "../utils/redRules";

export const PLUGIN_ID = "com.redsuite.obr";
export const ROOM_META_KEY = `${PLUGIN_ID}/room-data`;
export const OVERLAY_META_KEY = `${PLUGIN_ID}/token-overlay`;
export const OVERLAY_PART_KEY = `${PLUGIN_ID}/token-overlay-part`;
export const CONTEXT_MENU_ID = `${PLUGIN_ID}/toggle-combat`;
export const HUD_POPOVER_ID = `${PLUGIN_ID}/initiative-hud`;
export const DOCK_POPOVER_ID = `${PLUGIN_ID}/quick-dock`;
export const PANEL_POPOVER_ID = `${PLUGIN_ID}/workbench-panel`;
export const TRANSITION_POPOVER_ID = `${PLUGIN_ID}/transition-overlay`;
export const CHANNEL_VIEWPORT_SYNC = `${PLUGIN_ID}/viewport-sync`;
export const CHANNEL_TRANSITION = `${PLUGIN_ID}/transition`;
export const CHANNEL_LOCAL_AUDIO = `${PLUGIN_ID}/local-audio`;
const LOCAL_STORAGE_KEY = "obr_cyberpunk_red_suite_v1";
export const LOCAL_AUDIO_STORAGE_KEY = "obr_cyberpunk_red_local_audio_v1";

export type PanelTabId = "characters" | "bestiary" | "wiki" | "tokens" | "music";

export interface TransitionPayload {
  title: string;
  subtitle?: string;
  variant?: "combat" | "scene" | "alert";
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
    settings: {
      showTokenHealthBar: true,
      showTokenOverlay: true,
      hiddenBarTokenIds: [],
      autoCenterCamera: true,
      gmOnlyEdit: false,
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

/**
 * Open or close the top-center Floating Initiative HUD popover in Owlbear Rodeo
 */
export async function openInitiativeHud(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const vw = await OBR.viewport.getWidth();
    const width = Math.min(720, Math.max(420, Math.round(vw * 0.62)));
    await OBR.popover.open({
      id: HUD_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=hud`,
      width,
      height: 186,
      anchorReference: "POSITION",
      anchorPosition: { left: Math.round(vw / 2), top: 10 },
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
  if (!OBR.isAvailable) return;
  try {
    await OBR.popover.setHeight(HUD_POPOVER_ID, height);
  } catch {
    // ignore
  }
}

/**
 * Open or close the Bottom-Left Compact Quick Dock (Full Suite style)
 */
export async function openQuickDock(): Promise<void> {
  if (!OBR.isAvailable) return;
  try {
    const vh = await OBR.viewport.getHeight();
    await OBR.popover.open({
      id: DOCK_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=dock`,
      width: 560,
      height: 58,
      anchorReference: "POSITION",
      anchorPosition: { left: 16, top: Math.max(80, vh - 74) },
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
 * Open a specific module in the Workbench Popover from the Bottom Dock
 */
export async function openWorkbenchPanel(tab: PanelTabId): Promise<void> {
  if (!OBR.isAvailable) {
    window.open(
      `${import.meta.env.BASE_URL}?mode=panel&tab=${tab}`,
      "_blank",
      "width=480,height=660"
    );
    return;
  }
  try {
    const vh = await OBR.viewport.getHeight();
    await OBR.popover.open({
      id: PANEL_POPOVER_ID,
      url: `${import.meta.env.BASE_URL}?mode=panel&tab=${tab}`,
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
    const hiddenSet = new Set(data.settings.hiddenBarTokenIds || []);

    if (!showBar && !showText) {
      if (existingOverlays.length > 0) {
        await OBR.scene.items.deleteItems(existingOverlays.map((i) => i.id));
      }
      return;
    }

    const tokenMap = new Map<string, Item>();
    for (const item of allItems) {
      if (isImage(item)) {
        tokenMap.set(item.id, item);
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
      }
    >();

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
        });
      }
    }

    // 2. Combatants with tokenId
    for (const c of data.combat.combatants) {
      if (c.tokenId && !hiddenSet.has(c.tokenId) && tokenMap.has(c.tokenId) && !desired.has(c.tokenId)) {
        desired.set(c.tokenId, {
          hp: c.currentHp,
          maxHp: c.maxHp,
          headSp: c.headSp,
          bodySp: c.bodySp,
          visible: !c.hidden && (tokenMap.get(c.tokenId)?.visible ?? true),
        });
      }
    }

    // Map existing overlays by `${tokenId}:${part}`
    const existingByKey = new Map<string, Item>();
    const toDelete: string[] = [];

    for (const ov of existingOverlays) {
      const tid = String(ov.metadata[OVERLAY_META_KEY]);
      const part = String(ov.metadata[OVERLAY_PART_KEY] || "label");
      const needed =
        desired.has(tid) &&
        ((part === "label" && showText) ||
          ((part === "bar-bg" || part === "bar-fill") && showBar));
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
      { width?: number; fillColor?: string; strokeColor?: string; visible: boolean }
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
        const labelText = `HP ${status.hp}/${status.maxHp}${woundTag} · 头${status.headSp} 躯${status.bodySp}`;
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
