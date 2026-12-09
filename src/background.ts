import OBR, { Vector2, ViewportTransform } from "@owlbear-rodeo/sdk";
import {
  addWallOrDoorSegment,
  buildCombatantFromCharacter,
  CHANNEL_DICE_ROLL,
  CHANNEL_LOCAL_AUDIO,
  CHANNEL_TRANSITION,
  CHANNEL_VIEWPORT_SYNC,
  clearAllWallsAndDoors,
  clearFixedLightsOnMap,
  clearTacticalTemplatesOnMap,
  CONTEXT_MENU_DAMAGE_ID,
  CONTEXT_MENU_DOOR_ID,
  CONTEXT_MENU_ID,
  CONTEXT_MENU_LIGHT_ID,
  CONTEXT_MENU_SHEET_ID,
  CONTEXT_MENU_STATUS_ID,
  FIXED_LIGHT_META_KEY,
  getLocalAudioPrefs,
  loadRoomData,
  notifyUser,
  openInitiativeHud,
  openQuickDock,
  openQuickSearch,
  openQuickTokenPopover,
  openWorkbenchPanel,
  OVERLAY_META_KEY,
  placeFixedLightOnMap,
  placeTacticalTemplateOnMap,
  PLUGIN_ID,
  ROOM_META_KEY,
  saveRoomData,
  showLocalTransitionOverlay,
  syncTokenOverlaysOnScene,
  toggleDoorItem,
  toggleNearestDoorAt,
  TransitionPayload,
  WALL_META_KEY,
} from "./services/obrBridge";
import { DiceRollRecord, RedSuiteRoomData, SceneTokenInfo } from "./types/red";
import { rollRedInitiative, sortCombatants } from "./utils/redRules";
import { WallMetadata } from "./utils/visibility2d";

/**
 * Persistent background worker for Cyberpunk RED Suite v3.0:
 * 1. Auto-opens Top Initiative HUD, Bottom-Left Quick Dock, and Top-Right Quick Search
 * 2. Registers Right-Side Toolbar Tools: Walls & Doors, Fixed Map Lights (Normal/Soft), Tactical AoE Templates
 * 3. Registers Right-Click Menus for Tokens (Combat, Damage, Status, Light, Sheet) AND Doors (Open/Close)
 * 4. Dynamically recomputes 2D Raycasted Visibility Polygons when tokens/lights/walls/doors change
 * 5. Handles GM Viewport Sync, Transitions, Dice Broadcasts & Shared Background Music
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
  const wallToolId = `${PLUGIN_ID}/tool-walls`;
  const lightToolId = `${PLUGIN_ID}/tool-lights`;
  const templateToolId = `${PLUGIN_ID}/tool-templates`;

  let dragStartPoint: Vector2 | null = null;

  try {
    // --- Tool 1: RED Walls & Doors (with dynamic light/fog blocking) ---
    await OBR.tool.create({
      id: wallToolId,
      icons: [{ icon: `${base}icons/wall.svg`, label: "RED 墙与门 (阻挡光线)" }],
      defaultMode: `${wallToolId}/wall`,
    });

    await OBR.tool.createMode({
      id: `${wallToolId}/wall`,
      icons: [
        {
          icon: `${base}icons/wall.svg`,
          label: "拖拽绘制阻光墙体",
          filter: { activeTools: [wallToolId], roles: ["GM"] },
        },
      ],
      cursors: [{ cursor: "crosshair" }],
      onToolDragStart: (_ctx, event) => {
        dragStartPoint = event.pointerPosition;
      },
      onToolDragEnd: async (_ctx, event) => {
        if (!dragStartPoint) return;
        const start = dragStartPoint;
        dragStartPoint = null;
        await addWallOrDoorSegment(start, event.pointerPosition, "wall");
      },
    });

    await OBR.tool.createMode({
      id: `${wallToolId}/door`,
      icons: [
        {
          icon: `${base}icons/door.svg`,
          label: "拖拽绘制可开关门",
          filter: { activeTools: [wallToolId], roles: ["GM"] },
        },
      ],
      cursors: [{ cursor: "crosshair" }],
      onToolDragStart: (_ctx, event) => {
        dragStartPoint = event.pointerPosition;
      },
      onToolDragEnd: async (_ctx, event) => {
        if (!dragStartPoint) return;
        const start = dragStartPoint;
        dragStartPoint = null;
        await addWallOrDoorSegment(start, event.pointerPosition, "door");
      },
    });

    await OBR.tool.createMode({
      id: `${wallToolId}/toggle-door`,
      icons: [
        {
          icon: `${base}icons/door.svg`,
          label: "点击一键开关门",
          filter: { activeTools: [wallToolId] },
        },
      ],
      cursors: [{ cursor: "pointer" }],
      onToolClick: async (_ctx, event) => {
        const role = await OBR.player.getRole();
        const data = await loadRoomData();
        if (role !== "GM" && !data.settings.playersCanToggleDoors) {
          await notifyUser("GM 已禁止玩家自行开关门", "WARNING");
          return;
        }
        const toggled = await toggleNearestDoorAt(event.pointerPosition);
        if (!toggled) {
          await notifyUser("请点击门线段附近以开关门", "INFO");
        }
      },
    });

    await OBR.tool.createAction({
      id: `${wallToolId}/clear`,
      icons: [
        {
          icon: `${base}icons/trash.svg`,
          label: "清除所有墙与门",
          filter: { activeTools: [wallToolId], roles: ["GM"] },
        },
      ],
      onClick: async () => {
        await clearAllWallsAndDoors();
      },
    });

    // --- Tool 2: RED Fixed Map Lights (Normal Bright vs Soft Dim, wall-blocked) ---
    await OBR.tool.create({
      id: lightToolId,
      icons: [{ icon: `${base}icons/light.svg`, label: "RED 地图光源 (正常/柔光)" }],
      defaultMode: `${lightToolId}/streetlamp`,
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/streetlamp`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置路灯 · 正常光 (14m)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "streetlamp");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/soft`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置环境柔光 · 柔光 (12m)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "soft");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/neon`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置霓虹灯 · 柔光 (10m)",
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
          label: "投掷照明弹 · 正常光 (20m)",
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

    // --- Tool 3: RED Tactical AoE Templates ---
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

    // 4. Cycle Personal Light: Off -> Normal -> Soft -> Off
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_LIGHT_ID,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "切换随身光源 (正常/柔光/关)",
          filter: charTokenFilter,
        },
      ],
      onClick: async (context) => {
        if (!context.items.length) return;
        const prev = await loadRoomData();
        const nextLights = { ...(prev.tokenLights || {}) };
        let statusMsg = "已关闭随身光源";

        for (const item of context.items) {
          const cur = nextLights[item.id];
          if (!cur || !cur.enabled) {
            nextLights[item.id] = {
              enabled: true,
              mode: "normal",
              radiusMeters: 12,
              color: "#00E5FF",
              revealFog: true,
            };
            statusMsg = "随身光源：正常光 (12m)";
          } else if (cur.mode === "normal") {
            nextLights[item.id] = { ...cur, mode: "soft" };
            statusMsg = "随身光源：柔光 (12m)";
          } else {
            delete nextLights[item.id];
            statusMsg = "已关闭随身光源";
          }
        }

        const next: RedSuiteRoomData = { ...prev, tokenLights: nextLights };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
        await notifyUser(statusMsg, "INFO");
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

    // 6. Right-Click Door -> Open / Close Door
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_DOOR_ID,
      icons: [
        {
          icon: `${base}icons/door.svg`,
          label: "开门 / 关门",
          filter: {
            every: [
              { key: ["metadata", WALL_META_KEY, "type"], value: "door" },
            ],
            max: 1,
          },
        },
      ],
      onClick: async (context) => {
        const door = context.items[0];
        if (!door) return;
        const role = await OBR.player.getRole();
        const data = await loadRoomData();
        if (role !== "GM" && !data.settings.playersCanToggleDoors) {
          await notifyUser("GM 已禁止玩家自行开关门", "WARNING");
          return;
        }
        await toggleDoorItem(door.id);
      },
    });
  } catch (err) {
    console.warn("[RED Background] Context menu error:", err);
  }
}

OBR.onReady(async () => {
  const initialData = await loadRoomData();

  // Auto-open Top Initiative HUD, Bottom-Left Quick Dock, and Top-Right Quick Search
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

  // Real-time 2D raycast recalculation when tokens with lights, fixed lights, or walls/doors move
  let lightSyncTimer: number | null = null;
  let lastGeometrySig = "";

  OBR.scene.items.onChange((items) => {
    // Build lightweight signature of only walls/doors/fixed-lights/character tokens (ignore our own overlays)
    const parts: string[] = [];
    for (const item of items) {
      if (item.metadata?.[OVERLAY_META_KEY]) continue;
      if (
        item.layer === "CHARACTER" ||
        item.metadata?.[WALL_META_KEY] ||
        item.metadata?.[FIXED_LIGHT_META_KEY]
      ) {
        const wMeta = item.metadata?.[WALL_META_KEY] as WallMetadata | undefined;
        parts.push(
          `${item.id}:${Math.round(item.position.x)},${Math.round(item.position.y)},${
            wMeta?.open ? 1 : 0
          },${item.visible ? 1 : 0}`
        );
      }
    }
    const sig = parts.join("|");
    if (sig === lastGeometrySig) return;
    lastGeometrySig = sig;

    if (lightSyncTimer) window.clearTimeout(lightSyncTimer);
    lightSyncTimer = window.setTimeout(async () => {
      const latest = await loadRoomData();
      const hasAnyLight =
        Object.values(latest.tokenLights || {}).some((l) => l?.enabled) ||
        items.some((i) => Boolean(i.metadata?.[FIXED_LIGHT_META_KEY]));
      if (hasAnyLight) {
        await syncTokenOverlaysOnScene(latest);
      }
    }, 95);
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
