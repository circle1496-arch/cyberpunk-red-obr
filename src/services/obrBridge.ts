import OBR, { buildText, isImage, Item } from "@owlbear-rodeo/sdk";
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
export const CONTEXT_MENU_ID = `${PLUGIN_ID}/toggle-combat`;
const LOCAL_STORAGE_KEY = "obr_cyberpunk_red_suite_v1";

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
      showTokenOverlay: true,
      autoCenterCamera: true,
      gmOnlyEdit: false,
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
 * Sync HP / Seriously Wounded / Head & Body SP overlays onto OBR scene tokens.
 */
export async function syncTokenOverlaysOnScene(data: RedSuiteRoomData): Promise<void> {
  if (!OBR.isAvailable) return;
  const ready = await OBR.scene.isReady();
  if (!ready) return;

  try {
    const allItems = await OBR.scene.items.getItems();
    const existingOverlays = allItems.filter(
      (item) => Boolean(item.metadata?.[OVERLAY_META_KEY])
    );

    if (!data.settings.showTokenOverlay) {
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

    // Build desired overlay status per tokenId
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

    // 1. From linked character sheets
    for (const [tokenId, charId] of Object.entries(data.tokenLinks)) {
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

    // 2. From combatants with tokenId (takes precedence if unlinked)
    for (const c of data.combat.combatants) {
      if (c.tokenId && tokenMap.has(c.tokenId) && !desired.has(c.tokenId)) {
        desired.set(c.tokenId, {
          hp: c.currentHp,
          maxHp: c.maxHp,
          headSp: c.headSp,
          bodySp: c.bodySp,
          visible: !c.hidden && (tokenMap.get(c.tokenId)?.visible ?? true),
        });
      }
    }

    const existingByToken = new Map<string, Item>();
    const toDelete: string[] = [];

    for (const ov of existingOverlays) {
      const tid = String(ov.metadata[OVERLAY_META_KEY]);
      if (desired.has(tid) && !existingByToken.has(tid)) {
        existingByToken.set(tid, ov);
      } else {
        toDelete.push(ov.id);
      }
    }

    if (toDelete.length > 0) {
      await OBR.scene.items.deleteItems(toDelete);
    }

    const toAdd: Item[] = [];
    const toUpdateIds: string[] = [];
    const updatePayload = new Map<
      string,
      { text: string; color: string; visible: boolean }
    >();

    for (const [tokenId, status] of desired.entries()) {
      const token = tokenMap.get(tokenId);
      if (!token) continue;

      const wound = getWoundState(status.hp, status.maxHp);
      const woundTag =
        wound === "mortally_wounded"
          ? " [濒死]"
          : wound === "seriously_wounded"
          ? " [重伤-2]"
          : "";
      const labelText = `HP ${status.hp}/${status.maxHp}${woundTag} · 头${status.headSp} 躯${status.bodySp}`;
      const fillColor =
        wound === "mortally_wounded"
          ? "#FF2A3C"
          : wound === "seriously_wounded"
          ? "#FFB020"
          : "#00E5FF";

      const existing = existingByToken.get(tokenId);
      if (existing) {
        toUpdateIds.push(existing.id);
        updatePayload.set(existing.id, {
          text: labelText,
          color: fillColor,
          visible: status.visible,
        });
      } else {
        const dpi = await OBR.scene.grid.getDpi();
        const offsetY = Math.round(dpi * 0.62);
        const textItem = buildText()
          .plainText(labelText)
          .fontSize(18)
          .fontWeight(700)
          .textAlign("CENTER")
          .textAlignVertical("MIDDLE")
          .fillColor(fillColor)
          .strokeColor("#0C0D11")
          .strokeWidth(4)
          .position({ x: token.position.x, y: token.position.y + offsetY })
          .attachedTo(tokenId)
          .layer("ATTACHMENT")
          .locked(true)
          .disableHit(true)
          .visible(status.visible)
          .metadata({ [OVERLAY_META_KEY]: tokenId })
          .build();
        toAdd.push(textItem);
      }
    }

    if (toAdd.length > 0) {
      await OBR.scene.items.addItems(toAdd);
    }
    if (toUpdateIds.length > 0) {
      await OBR.scene.items.updateItems(toUpdateIds, (items) => {
        for (const item of items) {
          const payload = updatePayload.get(item.id);
          if (!payload) continue;
          const tItem = item as any;
          if (tItem.text) {
            tItem.text.plainText = payload.text;
            if (tItem.text.style) {
              tItem.text.style.fillColor = payload.color;
            }
          }
          item.visible = payload.visible;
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
