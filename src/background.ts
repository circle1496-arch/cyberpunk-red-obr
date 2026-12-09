import OBR, { ViewportTransform } from "@owlbear-rodeo/sdk";
import {
  buildCombatantFromCharacter,
  CHANNEL_LOCAL_AUDIO,
  CHANNEL_TRANSITION,
  CHANNEL_VIEWPORT_SYNC,
  CONTEXT_MENU_ID,
  getLocalAudioPrefs,
  loadRoomData,
  notifyUser,
  openInitiativeHud,
  openQuickDock,
  ROOM_META_KEY,
  saveRoomData,
  showLocalTransitionOverlay,
  syncTokenOverlaysOnScene,
  TransitionPayload,
} from "./services/obrBridge";
import { RedSuiteRoomData, SceneTokenInfo } from "./types/red";
import { rollRedInitiative, sortCombatants } from "./utils/redRules";

/**
 * Persistent background worker for Cyberpunk RED Suite:
 * 1. Auto-opens Top Initiative HUD & Bottom-Left Quick Dock on room entry
 * 2. Registers map token right-click menu ("加入 / 移出 RED 战斗")
 * 3. Listens for GM Viewport Sync & Cyberpunk Transition broadcasts
 * 4. Runs persistent shared background music <audio> playback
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
      // Browser may block autoplay until user interacts once
    });
  }
}

OBR.onReady(async () => {
  const initialData = await loadRoomData();

  // 1. Auto-open Top Floating Initiative HUD + Bottom Quick Dock
  await openInitiativeHud();
  await openQuickDock();
  await syncTokenOverlaysOnScene(initialData);
  syncAudioPlayback(initialData);

  // 2. Register right-click token context menu
  try {
    await OBR.contextMenu.create({
      id: CONTEXT_MENU_ID,
      icons: [
        {
          icon: `${import.meta.env.BASE_URL}icon.svg`,
          label: "加入 / 移出 RED 战斗",
          filter: {
            every: [
              { key: "layer", value: "CHARACTER" },
              { key: "type", value: "IMAGE" },
            ],
          },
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
          combat: {
            ...prev.combat,
            combatants: sortCombatants(combatants),
          },
        };
        await saveRoomData(next);
        await syncTokenOverlaysOnScene(next);
        await notifyUser("已更新 RED 顶部先攻列表", "SUCCESS");
      },
    });
  } catch (err) {
    console.warn("[RED Background] Context menu error:", err);
  }

  // 3. Listen to room metadata changes (for audio + token overlays)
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

  // 4. Listen for GM Viewport Sync broadcasts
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

  // 5. Listen for Cyberpunk Transition Banner broadcasts
  OBR.broadcast.onMessage(CHANNEL_TRANSITION, async (event) => {
    const payload = event.data as TransitionPayload;
    if (payload && payload.title) {
      await showLocalTransitionOverlay(payload);
    }
  });

  // 6. Listen for local volume/mute updates from Music Panel / Quick Dock
  OBR.broadcast.onMessage(CHANNEL_LOCAL_AUDIO, async (event) => {
    const prefs = event.data as { volume: number; muted: boolean };
    if (prefs) {
      audioEl.volume = prefs.muted ? 0 : prefs.volume;
      const latest = await loadRoomData();
      syncAudioPlayback(latest);
    }
  });
});
