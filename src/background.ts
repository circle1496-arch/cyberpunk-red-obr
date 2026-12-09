import OBR, { isImage, ViewportTransform } from "@owlbear-rodeo/sdk";
import {
  buildCombatantFromCharacter,
  CHANNEL_DICE_ROLL,
  CHANNEL_LOCAL_AUDIO,
  CHANNEL_TRANSITION,
  CHANNEL_VIEWPORT_SYNC,
  clearTacticalTemplatesOnMap,
  CONTEXT_MENU_DAMAGE_ID,
  CONTEXT_MENU_HPBAR_ID,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_SHEET_ID,
  CONTEXT_MENU_STATUS_ID,
  getLocalAudioPrefs,
  getUniqueCombatantName,
  loadRoomData,
  notifyUser,
  openInitiativeHud,
  openQuickDock,
  openQuickSearch,
  openQuickTokenPopover,
  openWorkbenchPanel,
  placeTacticalTemplateOnMap,
  PLUGIN_ID,
  ROOM_META_KEY,
  saveRoomData,
  showLocalTransitionOverlay,
  syncTokenOverlaysOnScene,
  TransitionPayload,
} from "./services/obrBridge";
import { DiceRollRecord, RedSuiteRoomData, SceneTokenInfo } from "./types/red";
import { rollRedInitiative, sortCombatants } from "./utils/redRules";

/**
 * Persistent background worker for Cyberpunk RED Suite v3.4:
 * 1. Auto-opens Top Initiative HUD, Bottom-Left Quick Dock, and Top-Right Quick Search
 * 2. Registers Right-Side Toolbar Tool: Tactical AoE Templates (Grenade / Shotgun / Smoke)
 * 3. Registers Right-Click Menus for Tokens (Combat, Quick Damage, Quick Status, Open Sheet)
 * 4. Handles GM Viewport Sync, 6 RED Transitions, Dice Broadcasts & Shared Background Music
 */
const audioEl = new Audio();
audioEl.crossOrigin = "anonymous";
let currentLoadedUrl = "";

function syncAudioPlayback(data: RedSuiteRoomData) {
  const { music } = data;
  const prefs = getLocalAudioPrefs();
  audioEl.volume = prefs.muted ? 0 : prefs.volume;
  audioEl.loop = music.loop;

  const track = music.tracks.find((t) => t.id === music.currentTrackId);
  if (!track || !music.isPlaying) {
    if (!audioEl.paused) audioEl.pause();
    return;
  }

  if (currentLoadedUrl !== track.url) {
    currentLoadedUrl = track.url;
    audioEl.src = track.url;
  }

  if (audioEl.paused) {
    audioEl.play().catch(() => {});
  }
}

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
          filter: multiTokenFilter,
        },
      ],
      onClick: async (context) => {
        const items = context.items.filter(
          (item) =>
            isImage(item) &&
            item.layer !== "MAP" &&
            item.layer !== "FOG"
        );
        if (!items.length) return;

        const prev = await loadRoomData();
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
            const char = prev.characters.find((c) => c.id === linkedCharId);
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
                avatarUrl: tokenInfo.imageUrl,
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

        const next: RedSuiteRoomData = {
          ...prev,
          combat: { ...prev.combat, combatants: sortCombatants(combatants) },
        };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
      },
    });

    await OBR.contextMenu.create({
      id: CONTEXT_MENU_DAMAGE_ID,
      icons: [
        {
          icon: `${base}icons/damage.svg`,
          label: "快速受击 / 护甲结算",
          filter: { ...charTokenFilter, max: 1 },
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
          filter: { ...charTokenFilter, max: 1 },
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
        if (!context.items.length) return;
        const prev = await loadRoomData();
        const hiddenSet = new Set(prev.settings.hiddenBarTokenIds || []);
        let shownCount = 0;
        let hiddenCount = 0;

        for (const item of context.items) {
          if (hiddenSet.has(item.id)) {
            hiddenSet.delete(item.id);
            shownCount++;
          } else {
            hiddenSet.add(item.id);
            hiddenCount++;
          }
        }

        const next: RedSuiteRoomData = {
          ...prev,
          settings: {
            ...prev.settings,
            showTokenHealthBar: shownCount > 0 ? true : prev.settings.showTokenHealthBar,
            hiddenBarTokenIds: Array.from(hiddenSet),
          },
        };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
        await notifyUser(
          shownCount > 0 && hiddenCount === 0
            ? "已显示选中 Token 的血条"
            : hiddenCount > 0 && shownCount === 0
            ? "已隐藏选中 Token 的血条"
            : "已切换选中 Token 的血条显示状态",
          "INFO"
        );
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
  const initialData = await loadRoomData();

  await openInitiativeHud();
  await openQuickDock();
  await openQuickSearch();
  await syncTokenOverlaysOnScene(initialData);
  syncAudioPlayback(initialData);

  await registerRightToolbarTools();
  await registerContextMenus();

  OBR.room.onMetadataChange((meta) => {
    const incoming = meta[ROOM_META_KEY] as RedSuiteRoomData | undefined;
    if (incoming) {
      syncAudioPlayback(incoming);
    }
  });

  OBR.scene.onReadyChange(async (ready) => {
    if (ready) {
      const latest = await loadRoomData();
      await syncTokenOverlaysOnScene(latest);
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

  OBR.broadcast.onMessage(CHANNEL_LOCAL_AUDIO, async (event) => {
    const prefs = event.data as { volume: number; muted: boolean };
    if (prefs) {
      audioEl.volume = prefs.muted ? 0 : prefs.volume;
      const latest = await loadRoomData();
      syncAudioPlayback(latest);
    }
  });

  OBR.broadcast.onMessage(CHANNEL_DICE_ROLL, async (event) => {
    const rec = event.data as DiceRollRecord;
    if (!rec) return;
    const variant =
      rec.critType === "crit_success"
        ? "SUCCESS"
        : rec.critType === "crit_fail" || rec.critType === "crit_injury"
        ? "WARNING"
        : "INFO";
    await notifyUser(`🎲 ${rec.rollerName} · ${rec.label}: ${rec.detail}`, variant, true);
  });
});
