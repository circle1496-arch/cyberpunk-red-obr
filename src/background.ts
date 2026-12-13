import OBR, { isImage, ViewportTransform } from "@owlbear-rodeo/sdk";
import {
  appendDiceLogLocal,
  buildCombatantFromCharacter,
  CHANNEL_DICE_ROLL,
  CHANNEL_TRANSITION,
  CHANNEL_VIEWPORT_SYNC,
  clearTacticalTemplatesOnMap,
  CONTEXT_MENU_DAMAGE_ID,
  CONTEXT_MENU_HPBAR_ID,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_SHEET_ID,
  CONTEXT_MENU_STATUS_ID,
  getStorageRoomId,
  getUniqueCombatantName,
  loadCharactersLocal,
  loadDiceLogLocal,
  loadRoomData,
  notifyUser,
  openInitiativeHud,
  openQuickDock,
  openQuickTokenPopover,
  openWorkbenchPanel,
  OVERLAY_META_KEY,
  OVERLAY_PART_KEY,
  placeTacticalTemplateOnMap,
  PLUGIN_ID,
  showLocalTransitionOverlay,
  syncTokenOverlaysOnScene,
  TransitionPayload,
  updateRoomSyncData,
} from "./services/obrBridge";
import { DiceRollRecord, RedSuiteRoomData, SceneTokenInfo } from "./types/red";
import { rollRedInitiative, sortCombatants } from "./utils/redRules";
import { registerSession } from "./services/session"
import {openQuickSearch} from "./services/obrBridge"
import { registerPublicRosterHost } from "./services/sharedRoster";

/**
 * Persistent background worker for Cyberpunk RED Suite v3.6:
 * 1. Auto-opens Top Initiative HUD, Bottom-Left Quick Dock, and Top-Right Quick Search
 * 2. Registers Right-Side Toolbar Tool: Tactical AoE Templates (Grenade / Shotgun / Smoke)
 * 3. Registers Right-Click Menus for Tokens (Combat, Quick Damage, Quick Status, HP Bar, Open Sheet)
 * 4. Handles GM Viewport Sync, 6 RED Transitions & Dice Broadcasts
 */

async function registerRightToolbarTools() {
  const base = import.meta.env.BASE_URL;
  const templateToolId = `${PLUGIN_ID}/tool-templates`;

  try {
    await OBR.tool.create({
      id: templateToolId,
      icons: [{ icon: `${base}icons/template.svg`, label: "RED 战术范围模板" }],
      defaultMode: `${templateToolId}/grenade`,
    });

    await OBR.tool.createMode({
      id: `${templateToolId}/grenade`,
      icons: [
        {
          icon: `${base}icons/damage.svg`,
          label: "手雷爆炸区 (10×10m)",
          filter: { activeTools: [templateToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeTacticalTemplateOnMap(event.pointerPosition, "grenade");
      },
    });

    await OBR.tool.createMode({
      id: `${templateToolId}/shotgun`,
      icons: [
        {
          icon: `${base}icons/template.svg`,
          label: "霰弹枪散射 (6×6m)",
          filter: { activeTools: [templateToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeTacticalTemplateOnMap(event.pointerPosition, "shotgun");
      },
    });

    await OBR.tool.createMode({
      id: `${templateToolId}/smoke`,
      icons: [
        {
          icon: `${base}icons/status.svg`,
          label: "烟雾 / 闪光区 (10×10m)",
          filter: { activeTools: [templateToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeTacticalTemplateOnMap(event.pointerPosition, "smoke");
      },
    });

    await OBR.tool.createAction({
      id: `${templateToolId}/clear`,
      icons: [
        {
          icon: `${base}icons/trash.svg`,
          label: "清除所有 RED 战术模板",
          filter: { activeTools: [templateToolId] },
        },
      ],
      onClick: async () => {
        await clearTacticalTemplatesOnMap();
      },
    });
  } catch (err) {
    console.warn("[RED Background] Tool registration error:", err);
  }
}

async function registerContextMenus() {
  const base = import.meta.env.BASE_URL;
  const charTokenFilter = {
    every: [
      { key: "layer" as const, value: "CHARACTER" },
      { key: "type" as const, value: "IMAGE" },
    ],
  };

  const multiTokenFilter = {
    some: [{ key: "type" as const, value: "IMAGE" }],
  };

  try {
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_ID,
      icons: [
        {
          icon: `${base}icon.svg`,
          label: "加入 / 移出 RED 战斗",
          filter: { ...multiTokenFilter, roles: ["GM"] },
        },
      ],
      onClick: async (context) => {
        if (await OBR.player.getRole() !== "GM") return;
        const items = context.items.filter(
          (item) =>
            isImage(item) &&
            item.layer !== "MAP" &&
            item.layer !== "FOG"
        );
        if (!items.length) return;

        try {
          const roomId = getStorageRoomId();
          const characters = loadCharactersLocal(roomId);

          const savedSync = await updateRoomSyncData((prev) => {
            let combatants = [...prev.combat.combatants];
            const existingTokenIds = new Set(
              combatants.map((c) => c.tokenId).filter(Boolean)
            );

            // Smart batch behavior:
            // If ANY selected token is not yet in combat -> add all missing selected tokens
            // (treating every distinct token.id as a separate combatant even if names are identical).
            const missing = items.filter((item) => !existingTokenIds.has(item.id));

            if (missing.length > 0) {
              for (const item of missing) {
                const linkedCharId = prev.tokenLinks[item.id];
                const char = characters.find((c) => c.id === linkedCharId);
                const img = item as any;
                const rawName = img.text?.plainText?.trim() || item.name || "未命名 Token";
                const uniqueName = getUniqueCombatantName(
                  rawName,
                  combatants.map((c) => c.name)
                );
                const tokenInfo: SceneTokenInfo = {
                  id: item.id,
                  name: uniqueName,
                  imageUrl: img.image?.url,
                  visible: item.visible,
                  layer: item.layer,
                };
                if (char) {
                  const rolled = rollRedInitiative(char.stats.REF);
                  combatants.push(buildCombatantFromCharacter(char, tokenInfo, rolled));
                } else {
                  const rolled = rollRedInitiative(6);
                  combatants.push({
                    id: item.id,
                    tokenId: item.id,
                    name: uniqueName,
                    ref: 6,
                    roll: rolled.roll,
                    initiative: rolled.total,
                    currentHp: 35,
                    maxHp: 35,
                    headSp: 11,
                    headMaxSp: 11,
                    bodySp: 11,
                    bodyMaxSp: 11,
                    hidden: !item.visible,
                    isNpc: false,
                  });
                }
              }
            } else {
              const selectedIds = new Set(items.map((i) => i.id));
              combatants = combatants.filter((c) => !c.tokenId || !selectedIds.has(c.tokenId));
            }

            const sorted = sortCombatants(combatants);
            const nextTurnIndex =
              sorted.length === 0 ? 0 : Math.min(prev.combat.turnIndex, sorted.length - 1);

            return {
              ...prev,
              combat: {
                ...prev.combat,
                turnIndex: nextTurnIndex,
                combatants: sorted,
              },
            };
          });

          const fullData: RedSuiteRoomData = {
            ...savedSync,
            characters,
            diceLog: loadDiceLogLocal(roomId),
          };
          await syncTokenOverlaysOnScene(fullData);
        } catch (err) {
          console.error("[RED Background] Toggle combat failed:", err);
        }
      },
    });

    await OBR.contextMenu.create({
      id: CONTEXT_MENU_DAMAGE_ID,
      icons: [
        {
          icon: `${base}icons/damage.svg`,
          label: "快速受击 / 护甲结算",
          filter: { ...charTokenFilter, max: 1, roles: ["GM"] },
        },
      ],
      onClick: async (context, elementId) => {
        const token = context.items[0];
        if (!token) return;
        await openQuickTokenPopover("quick-damage", token.id, elementId);
      },
    });

    await OBR.contextMenu.create({
      id: CONTEXT_MENU_STATUS_ID,
      icons: [
        {
          icon: `${base}icons/status.svg`,
          label: "快捷状态标记",
          filter: { ...charTokenFilter, max: 1, roles: ["GM"] },
        },
      ],
      onClick: async (context, elementId) => {
        const token = context.items[0];
        if (!token) return;
        await openQuickTokenPopover("quick-status", token.id, elementId);
      },
    });

    await OBR.contextMenu.create({
      id: CONTEXT_MENU_HPBAR_ID,
      icons: [
        {
          icon: `${base}icons/hpbar.svg`,
          label: "显示 / 隐藏血条",
          filter: { ...charTokenFilter, roles: ["GM"] },
        },
      ],
      onClick: async (context) => {
        if (await OBR.player.getRole() !== "GM") return;
        if (!context.items.length) return;
        try {
          const roomId = getStorageRoomId();
          const characters = loadCharactersLocal(roomId);
          const savedSync = await updateRoomSyncData((prev) => {
            const hiddenSet = new Set(prev.settings.hiddenBarTokenIds || []);
            let shownCount = 0;

            for (const item of context.items) {
              if (hiddenSet.has(item.id)) {
                hiddenSet.delete(item.id);
                shownCount++;
              } else {
                hiddenSet.add(item.id);
              }
            }

            return {
              ...prev,
              settings: {
                ...prev.settings,
                showTokenHealthBar: shownCount > 0 ? true : prev.settings.showTokenHealthBar,
                hiddenBarTokenIds: Array.from(hiddenSet),
              },
            };
          });

          const fullData: RedSuiteRoomData = {
            ...savedSync,
            characters,
            diceLog: loadDiceLogLocal(roomId),
          };
          await syncTokenOverlaysOnScene(fullData);
        } catch (err) {
          console.error("[RED Background] Toggle HP bar failed:", err);
        }
      },
    });

    await OBR.contextMenu.create({
      id: CONTEXT_MENU_SHEET_ID,
      icons: [
        {
          icon: `${base}icons/sheet.svg`,
          label: "查看 RED 角色卡",
          filter: { ...charTokenFilter, max: 1, roles: ["GM"] },
        },
      ],
      onClick: async (context) => {
        const token = context.items[0];
        if (!token) return;
        const data = await loadRoomData();
        const charId = data.tokenLinks[token.id];
        await openWorkbenchPanel("characters", charId ? { charId } : undefined);
      },
    });
  } catch (err) {
    console.warn("[RED Background] Context menu error:", err);
  }
}

OBR.onReady(async () => {
  for (const open of [openInitiativeHud, openQuickDock]) {
    void open().then((opened) => {
      if (!opened) window.setTimeout(() => { void open(); }, 600);
    });
  }
  registerPublicRosterHost();
  registerSession();
  void openQuickSearch();

  await registerRightToolbarTools();
  await registerContextMenus();

  // OBR follows drags automatically. Recompute the compact layout only after
  // resizing a token that already has a HUD, not when a path itself changes.
  const sizes = new Map<string, string>();
  let resizeTimer: number | undefined;
  OBR.scene.items.onChange((items) => {
    const tracked = new Set(items
      .filter(item => item.metadata[OVERLAY_PART_KEY] === "vital-frame")
      .map(item => item.metadata[OVERLAY_META_KEY]));
    let changed = false;
    for (const item of items) {
      if (!tracked.has(item.id) || !isImage(item)) continue;
      const size = [item.scale.x, item.scale.y, item.image.width, item.image.height, item.grid.dpi].join("/");
      if (sizes.has(item.id) && sizes.get(item.id) !== size) changed = true;
      sizes.set(item.id, size);
    }
    for (const id of sizes.keys()) if (!tracked.has(id)) sizes.delete(id);
    if (!changed) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(async () => {
      try {
        if (await OBR.player.getRole() === "GM" && await OBR.scene.isReady()) {
          await syncTokenOverlaysOnScene(await loadRoomData());
        }
      } catch (err) {
        console.warn("[RED Background] Token resize sync warning:", err);
      }
    }, 180);
  });

  try {
    const initialData = await loadRoomData();
    await syncTokenOverlaysOnScene(initialData);
  } catch (err) {
    console.warn("[RED Background] Initial room load warning:", err);
  }

  OBR.scene.onReadyChange(async (ready) => {
    window.clearTimeout(resizeTimer);
    sizes.clear();
    if (ready) {
      try {
        const latest = await loadRoomData();
        await syncTokenOverlaysOnScene(latest);
      } catch (err) {
        console.warn("[RED Background] Scene ready sync warning:", err);
      }
    }
  });

  OBR.broadcast.onMessage(CHANNEL_VIEWPORT_SYNC, async (event) => {
    const transform = event.data as ViewportTransform;
    if (transform && transform.position && typeof transform.scale === "number") {
      try {
        await OBR.viewport.animateTo(transform);
      } catch {
        // ignore
      }
    }
  });

  OBR.broadcast.onMessage(CHANNEL_TRANSITION, async (event) => {
    const payload = event.data as TransitionPayload;
    if (payload && payload.title) {
      await showLocalTransitionOverlay(payload);
    }
  });

  OBR.broadcast.onMessage(CHANNEL_DICE_ROLL, async (event) => {
    const rec = event.data as DiceRollRecord;
    if (!rec) return;
    appendDiceLogLocal(rec, getStorageRoomId());
    const variant =
      rec.critType === "crit_success"
        ? "SUCCESS"
        : rec.critType === "crit_fail" || rec.critType === "crit_injury"
        ? "WARNING"
        : "INFO";
    await notifyUser(`🎲 ${rec.rollerName} · ${rec.label}: ${rec.detail}`, variant, true);
  });
});
