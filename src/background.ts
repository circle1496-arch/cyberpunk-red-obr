import OBR, { buildCurve, buildText, isImage, Item, Vector2, ViewportTransform } from "@owlbear-rodeo/sdk";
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
  updateDynamicLightsFast,
  WALL_META_KEY,
} from "./services/obrBridge";
import { DiceRollRecord, RedSuiteRoomData, SceneTokenInfo } from "./types/red";
import { rollRedInitiative, sortCombatants } from "./utils/redRules";
import {
  clampMovementAgainstWalls,
  extractBlockingSegments,
  WallMetadata,
} from "./utils/visibility2d";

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
  let dragDpi = 150;
  let previewLineId: string | null = null;
  let previewLabelId: string | null = null;
  let previewUpdating = false;

  const snapPoint = (pos: Vector2, altKey: boolean): Vector2 => {
    if (altKey) return pos;
    const step = Math.max(10, dragDpi / 2);
    return {
      x: Math.round(pos.x / step) * step,
      y: Math.round(pos.y / step) * step,
    };
  };

  const clearDragPreview = async () => {
    const ids = [previewLineId, previewLabelId].filter(Boolean) as string[];
    previewLineId = null;
    previewLabelId = null;
    if (ids.length > 0) {
      try {
        await OBR.scene.local.deleteItems(ids);
      } catch {
        // ignore
      }
    }
  };

  const startDragPreview = async (
    pos: Vector2,
    altKey: boolean,
    kind: "wall" | "door"
  ) => {
    await clearDragPreview();
    try {
      dragDpi = await OBR.scene.grid.getDpi();
    } catch {
      dragDpi = 150;
    }
    const start = snapPoint(pos, altKey);
    dragStartPoint = start;

    const color = kind === "wall" ? "#FF2A3C" : "#FFB020";
    const line = buildCurve()
      .points([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ])
      .position(start)
      .fillOpacity(0)
      .strokeColor(color)
      .strokeOpacity(0.95)
      .strokeWidth(kind === "wall" ? 6 : 8)
      .strokeDash([10, 6])
      .tension(0)
      .closed(false)
      .layer("CONTROL")
      .disableHit(true)
      .build();

    const label = buildText()
      .plainText(kind === "wall" ? "墙 0.0m" : "门 0.0m")
      .fontSize(15)
      .fontWeight(800)
      .textAlign("CENTER")
      .textAlignVertical("MIDDLE")
      .fillColor(color)
      .strokeColor("#0A0C12")
      .strokeWidth(4)
      .position({ x: start.x, y: start.y - 20 })
      .layer("CONTROL")
      .disableHit(true)
      .build();

    previewLineId = line.id;
    previewLabelId = label.id;
    await OBR.scene.local.addItems([line, label]);
  };

  const moveDragPreview = async (
    pos: Vector2,
    altKey: boolean,
    kind: "wall" | "door"
  ) => {
    if (!dragStartPoint || !previewLineId || !previewLabelId || previewUpdating) return;
    previewUpdating = true;
    try {
      const end = snapPoint(pos, altKey);
      const dx = end.x - dragStartPoint.x;
      const dy = end.y - dragStartPoint.y;
      const meters = ((Math.hypot(dx, dy) / Math.max(1, dragDpi)) * 2).toFixed(1);
      const midX = dragStartPoint.x + dx / 2;
      const midY = dragStartPoint.y + dy / 2 - 20;
      const text = `${kind === "wall" ? "墙" : "门"} ${meters}m${altKey ? " (自由)" : ""}`;

      await OBR.scene.local.updateItems([previewLineId, previewLabelId], (items) => {
        for (const item of items) {
          if (item.id === previewLineId) {
            (item as any).points = [
              { x: 0, y: 0 },
              { x: dx, y: dy },
            ];
          } else if (item.id === previewLabelId) {
            item.position = { x: midX, y: midY };
            if ((item as any).text) {
              (item as any).text.plainText = text;
            }
          }
        }
      });
    } catch {
      // ignore
    } finally {
      previewUpdating = false;
    }
  };

  const finishDragPreview = async (
    pos: Vector2,
    altKey: boolean,
    kind: "wall" | "door"
  ) => {
    const start = dragStartPoint;
    dragStartPoint = null;
    await clearDragPreview();
    if (!start) return;
    const end = snapPoint(pos, altKey);
    await addWallOrDoorSegment(start, end, kind);
  };

  try {
    // --- Tool 1: RED Walls & Doors (with real-time drag preview & grid snapping) ---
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
          label: "拖拽绘制阻光墙体（按住Alt自由绘制）",
          filter: { activeTools: [wallToolId], roles: ["GM"] },
        },
      ],
      cursors: [{ cursor: "crosshair" }],
      onToolDragStart: async (_ctx, event) => {
        await startDragPreview(event.pointerPosition, event.altKey, "wall");
      },
      onToolDragMove: async (_ctx, event) => {
        await moveDragPreview(event.pointerPosition, event.altKey, "wall");
      },
      onToolDragEnd: async (_ctx, event) => {
        await finishDragPreview(event.pointerPosition, event.altKey, "wall");
      },
      onToolDragCancel: async () => {
        dragStartPoint = null;
        await clearDragPreview();
      },
    });

    await OBR.tool.createMode({
      id: `${wallToolId}/door`,
      icons: [
        {
          icon: `${base}icons/door.svg`,
          label: "拖拽绘制可开关门（按住Alt自由绘制）",
          filter: { activeTools: [wallToolId], roles: ["GM"] },
        },
      ],
      cursors: [{ cursor: "crosshair" }],
      onToolDragStart: async (_ctx, event) => {
        await startDragPreview(event.pointerPosition, event.altKey, "door");
      },
      onToolDragMove: async (_ctx, event) => {
        await moveDragPreview(event.pointerPosition, event.altKey, "door");
      },
      onToolDragEnd: async (_ctx, event) => {
        await finishDragPreview(event.pointerPosition, event.altKey, "door");
      },
      onToolDragCancel: async () => {
        dragStartPoint = null;
        await clearDragPreview();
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

    // --- Tool 2: RED Fixed Map Lights (Colorless Normal / Soft, wall-blocked) ---
    await OBR.tool.create({
      id: lightToolId,
      icons: [{ icon: `${base}icons/light.svg`, label: "RED 地图光源 (无色正常/柔光)" }],
      defaultMode: `${lightToolId}/normal`,
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/normal`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置正常光 (14m · 无色明光)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "normal");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/soft`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置柔光 (12m · 中性微光)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "soft");
      },
    });

    await OBR.tool.createMode({
      id: `${lightToolId}/wide`,
      icons: [
        {
          icon: `${base}icons/light.svg`,
          label: "放置大范围正常光 (24m · 无色)",
          filter: { activeTools: [lightToolId] },
        },
      ],
      onToolClick: async (_ctx, event) => {
        await placeFixedLightOnMap(event.pointerPosition, "wide");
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
  let cachedRoomData = await loadRoomData();
  let cachedDpi = 150;
  const myPlayerId = OBR.player.id;

  try {
    if (await OBR.scene.isReady()) {
      cachedDpi = await OBR.scene.grid.getDpi();
    }
  } catch {
    cachedDpi = 150;
  }

  // Auto-open Top Initiative HUD, Bottom-Left Quick Dock, and Top-Right Quick Search
  await openInitiativeHud();
  await openQuickDock();
  await openQuickSearch();
  await syncTokenOverlaysOnScene(cachedRoomData);
  syncAudioPlayback(cachedRoomData);

  await registerRightToolbarTools();
  await registerContextMenus();

  OBR.room.onMetadataChange((meta) => {
    const incoming = meta[ROOM_META_KEY] as RedSuiteRoomData | undefined;
    if (incoming) {
      cachedRoomData = incoming;
      syncAudioPlayback(incoming);
    }
  });

  OBR.scene.onReadyChange(async (ready) => {
    if (ready) {
      try {
        cachedDpi = await OBR.scene.grid.getDpi();
      } catch {
        cachedDpi = 150;
      }
      cachedRoomData = await loadRoomData();
      await syncTokenOverlaysOnScene(cachedRoomData);
    }
  });

  // --- Real-time Lit-Token Wall Collision + Zero-Delay 2D Raycasted Light Sync ---
  const lastValidPosMap = new Map<string, Vector2>();
  let lightInFlight = false;
  let pendingLightItems: Item[] | null = null;
  let lastGeometrySig = "";

  const flushFastLightUpdate = async () => {
    if (lightInFlight || !pendingLightItems) return;
    lightInFlight = true;
    const snapshot = pendingLightItems;
    pendingLightItems = null;
    try {
      await updateDynamicLightsFast(snapshot, cachedRoomData, cachedDpi);
    } finally {
      lightInFlight = false;
      if (pendingLightItems) {
        flushFastLightUpdate();
      }
    }
  };

  OBR.scene.items.onChange((items) => {
    const blockingSegments = extractBlockingSegments(items, WALL_META_KEY);
    const tokenLights = cachedRoomData.tokenLights || {};

    // 1. Enforce Wall & Closed-Door Collision ONLY for tokens with Personal Light enabled
    const blockedUpdates = new Map<string, Vector2>();
    const parts: string[] = [];

    for (const item of items) {
      if (item.metadata?.[OVERLAY_META_KEY]) continue;

      if (isImage(item) && item.layer === "CHARACTER" && tokenLights[item.id]?.enabled) {
        const prev = lastValidPosMap.get(item.id);
        if (prev) {
          const moved = Math.hypot(item.position.x - prev.x, item.position.y - prev.y);
          if (moved > 0.5) {
            if (item.lastModifiedUserId === myPlayerId && blockingSegments.length > 0) {
              const res = clampMovementAgainstWalls(prev, item.position, blockingSegments, 8);
              if (res.blocked) {
                lastValidPosMap.set(item.id, res.position);
                blockedUpdates.set(item.id, res.position);
              } else {
                lastValidPosMap.set(item.id, item.position);
              }
            } else {
              lastValidPosMap.set(item.id, item.position);
            }
          }
        } else {
          lastValidPosMap.set(item.id, item.position);
        }
      }

      if (
        (item.layer === "CHARACTER" && tokenLights[item.id]?.enabled) ||
        item.metadata?.[WALL_META_KEY] ||
        item.metadata?.[FIXED_LIGHT_META_KEY]
      ) {
        const wMeta = item.metadata?.[WALL_META_KEY] as WallMetadata | undefined;
        const pos = blockedUpdates.get(item.id) || item.position;
        parts.push(
          `${item.id}:${Math.round(pos.x)},${Math.round(pos.y)},${
            wMeta?.open ? 1 : 0
          },${item.visible ? 1 : 0}`
        );
      }
    }

    if (blockedUpdates.size > 0) {
      OBR.scene.items
        .updateItems(Array.from(blockedUpdates.keys()), (toClamp) => {
          for (const tok of toClamp) {
            const safePos = blockedUpdates.get(tok.id);
            if (safePos) tok.position = safePos;
          }
        })
        .catch(() => {});
    }

    // 2. Zero-delay leading-edge real-time light & fog recalculation
    const sig = parts.join("|");
    if (sig === lastGeometrySig) return;
    lastGeometrySig = sig;

    const hasAnyLight =
      Object.values(tokenLights).some((l) => l?.enabled) ||
      items.some((i) => Boolean(i.metadata?.[FIXED_LIGHT_META_KEY]));
    if (!hasAnyLight) return;

    // Pass clamped positions into the light calculation snapshot so light stops at wall too
    const effectiveItems =
      blockedUpdates.size > 0
        ? items.map((it) => {
            const safePos = blockedUpdates.get(it.id);
            return safePos ? { ...it, position: safePos } : it;
          })
        : items;

    pendingLightItems = effectiveItems;
    flushFastLightUpdate();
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
