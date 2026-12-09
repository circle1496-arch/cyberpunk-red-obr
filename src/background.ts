import OBR, { ViewportTransform } from "@owlbear-rodeo/sdk";
import {
  buildCombatantFromCharacter,
  CHANNEL_DICE_ROLL,
  CHANNEL_LOCAL_AUDIO,
  CHANNEL_TRANSITION,
  CHANNEL_VIEWPORT_SYNC,
  clearFixedLightsOnMap,
  clearTacticalTemplatesOnMap,
  CONTEXT_MENU_DAMAGE_ID,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_LIGHT_ID,
  CONTEXT_MENU_SHEET_ID,
  CONTEXT_MENU_STATUS_ID,
  getLocalAudioPrefs,
  loadRoomData,
  notifyUser,
  openInitiativeHud,
  openQuickDock,
  openQuickTokenPopover,
  openWorkbenchPanel,
  placeFixedLightOnMap,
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
 * Persistent background worker for Cyberpunk RED Suite v3:
 * 1. Auto-opens Top Initiative HUD & Bottom-Left Quick Dock on room entry
 * 2. Registers Right-Side Toolbar Tools (Tactical AoE Templates + Fixed Map Lights)
 * 3. Registers Right-Click Token Context Menus (Combat, Quick Damage, Quick Status, Personal Light, Open Sheet)
 * 4. Listens for GM Viewport Sync, Cyberpunk Transitions, Dice Roll Broadcasts & Shared Music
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
    audioEl.play().catch(() => {
      // Browser may require one user interaction before audio starts
    });
  }
}

async function registerRightToolbarTools() {
  const base = import.meta.env.BASE_URL;
  const templateToolId = `${PLUGIN_ID}/tool-templates`;
  const lightToolId = `${PLUGIN_ID}/tool-lights`;

  try {
    // --- Tool 1: RED Tactical AoE Templates ---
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

    // --- Tool 2: RED Fixed Map Lights ---
    await OBR.tool.create({
      id: lightToolId,
      icons: [{ icon: `${base}icons/light.svg`, label: "RED 地图光源" }],
      defaultMode: `${lightToolId}/streetlamp`,
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/streetlamp`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置路灯 (14m · 照亮迷雾)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "streetlamp");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/neon`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置霓虹灯 (10m · 青光)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "neon");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/flare`,
      icons: [
        {
          icon: `${base}icons/damage.svg`,
          label: "投掷照明弹 (20m · 红光)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "flare");
      },
    });

    await OBR.tool.createAction({
      id: `${lightToolId}/clear`,
      icons: [
        {
          icon: `${base}icons/trash.svg`,
          label: "清除所有固定光源",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onClick: async () => {
        await clearFixedLightsOnMap();
      },
    });
  } catch (err) {
    console.warn("[RED Background] Tool registration error:", err);
  }
}

async function registerTokenContextMenus() {
  const base = import.meta.env.BASE_URL;
  const charTokenFilter = {
    every: [
      { key: "layer" as const, value: "CHARACTER" },
      { key: "type" as const, value: "IMAGE" },
    ],
  };

  try {
    // 1. Toggle Combat (1d10+REF)
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_ID,
      icons: [
        {
          icon: `${base}icon.svg`,
          label: "加入 / 移出 RED 战斗",
          filter: charTokenFilter,
        },
      ],
      onClick: async (context) => {
        const items = context.items;
        if (!items.length) return;
        const prev = await loadRoomData();
        const combatants = [...prev.combat.combatants];

        for (const item of items) {
          const existsIdx = combatants.findIndex((c) => c.tokenId === item.id);
          if (existsIdx >= 0) {
            combatants.splice(existsIdx, 1);
          } else {
            const linkedCharId = prev.tokenLinks[item.id];
            const char = prev.characters.find((c) => c.id === linkedCharId);
            const img = item as any;
            const tokenInfo: SceneTokenInfo = {
              id: item.id,
              name: img.text?.plainText?.trim() || item.name || "未命名 Token",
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
                name: tokenInfo.name,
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
        }

        const next: RedSuiteRoomData = {
          ...prev,
          combat: { ...prev.combat, combatants: sortCombatants(combatants) },
        };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
        await notifyUser("已更新 RED 顶部先攻列表", "SUCCESS");
      },
    });

    // 2. Quick Damage / Heal / Ablation Popover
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

    // 3. Quick Status Markers Popover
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

    // 4. One-Click Personal Light Toggle
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_LIGHT_ID,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "开关随身光源 (12m)",
          filter: charTokenFilter,
        },
      ],
      onClick: async (context) => {
        if (!context.items.length) return;
        const prev = await loadRoomData();
        const nextLights = { ...(prev.tokenLights || {}) };
        let enabledAny = false;

        for (const item of context.items) {
          if (nextLights[item.id]?.enabled) {
            delete nextLights[item.id];
          } else {
            nextLights[item.id] = {
              enabled: true,
              radiusMeters: 12,
              color: "#00E5FF",
              revealFog: true,
            };
            enabledAny = true;
          }
        }

        const next: RedSuiteRoomData = { ...prev, tokenLights: nextLights };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
        await notifyUser(enabledAny ? "已开启 Token 随身光源 (12m)" : "已关闭 Token 随身光源", "INFO");
      },
    });

    // 5. Open Bound RED Character Sheet
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_SHEET_ID,
      icons: [
        {
          icon: `${base}icons/sheet.svg`,
          label: "查看 RED 角色卡",
          filter: { ...charTokenFilter, max: 1 },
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
  await syncTokenOverlaysOnScene(initialData);
  syncAudioPlayback(initialData);

  await registerRightToolbarTools();
  await registerTokenContextMenus();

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
    await notifyUser(`🎲 ${rec.rollerName} · ${rec.label}: ${rec.detail}`, variant);
  });
});
