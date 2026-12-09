import OBR, { Player } from "@owlbear-rodeo/sdk";
import { RedCharacter } from "../types/red";
import { calcMaxHp, parseImportedCharactersJson } from "../utils/redRules";
import {
  getStorageRoomId, loadCharactersLocal, loadRoomData, PLUGIN_ID,
  saveCharactersLocal, subscribeLocalBus, syncTokenOverlaysOnScene, updateRoomSyncData,
} from "./obrBridge";

export const SHARED_ROSTER_CHANNEL = `${PLUGIN_ID}/public-roster-v1`;

export function isPublicCharacter(character: RedCharacter) {
  return !character.isNpc && !character.isEnemy && character.role !== "Mook";
}

export function publicRosterHost(players: Player[]) {
  return players.filter((player) => player.role === "GM")
    .sort((a, b) => a.connectionId.localeCompare(b.connectionId))[0];
}

function toPublicCharacter(character: RedCharacter, viewerId: string): RedCharacter {
  // Embedded portraits can be large. The GM retains the original in local storage.
  const avatar = character.avatarUrl;
  const avatarUrl = avatar && avatar.length <= 2048 && /^https?:\/\//i.test(avatar) ? avatar : undefined;
  const editorPlayerId = character.editorPlayerId === viewerId ? viewerId : undefined;
  return { ...character, avatarUrl, editorPlayerId };
}

export type PublicRosterMessage =
  | { kind: "request"; requestId: string }
  | { kind: "invalidate" }
  | { kind: "begin"; requestId: string; target: string; count: number }
  | { kind: "card"; requestId: string; target: string; index: number; character: RedCharacter }
  | { kind: "edit"; requestId: string; character: RedCharacter }
  | { kind: "result"; requestId: string; target: string; error?: string; warning?: string };

export function sendRosterMessage(message: PublicRosterMessage) {
  return OBR.broadcast.sendMessage(SHARED_ROSTER_CHANNEL, message, { destination: "REMOTE" });
}

function validatedEdit(proposed: RedCharacter, original: RedCharacter): RedCharacter {
  const json = JSON.stringify(proposed);
  if (new TextEncoder().encode(json).length > 128 * 1024) throw new Error("角色卡内容过大。");
  if (!proposed.handle?.trim() || !proposed.stats || !proposed.armor) throw new Error("角色卡资料不完整。");
  const { characters, error } = parseImportedCharactersJson(JSON.stringify({
    ...proposed,
    maxHpOverride: original.maxHpOverride,
  }));
  if (error || characters.length !== 1 || !isPublicCharacter(characters[0])) {
    throw new Error("角色卡资料无效。");
  }
  return {
    ...characters[0],
    id: original.id,
    isNpc: original.isNpc,
    isEnemy: original.isEnemy,
    editorPlayerId: original.editorPlayerId,
    avatarUrl: original.avatarUrl,
    updatedAt: Math.max(Date.now(), original.updatedAt + 1),
  };
}

export function registerPublicRosterHost() {
  const roomId = getStorageRoomId();
  let writes = Promise.resolve();
  let invalidation: number | undefined;
  async function getHostContext() {
    if (await OBR.player.getRole() !== "GM") return;
    const [party, self] = await Promise.all([OBR.party.getPlayers(), OBR.player.getConnectionId()]);
    const host = publicRosterHost(party);
    // Some party lists omit the local connection.
    if (host && host.connectionId.localeCompare(self) < 0) return;
    return { party };
  }

  subscribeLocalBus((message) => {
    if (message.type !== "characters" || message.roomId !== roomId) return;
    window.clearTimeout(invalidation);
    invalidation = window.setTimeout(() => {
      void getHostContext().then((context) => {
        if (context) return sendRosterMessage({ kind: "invalidate" });
      }).catch(console.warn);
    }, 100);
  });

  OBR.broadcast.onMessage(SHARED_ROSTER_CHANNEL, ({ data, connectionId }) => {
    if (!data || typeof data !== "object") return;
    const message = data as PublicRosterMessage;
    if (message.kind !== "edit" && message.kind !== "request") return;
    if (typeof message.requestId !== "string" || message.requestId.length > 100) return;

    if (message.kind === "request") {
      void (async () => {
        const context = await getHostContext();
        const viewer = context?.party.find((player) => player.connectionId === connectionId && player.role === "PLAYER");
        if (!viewer) return;
        const characters = loadCharactersLocal(roomId).filter(isPublicCharacter)
          .map((character) => toPublicCharacter(character, viewer.id));
        await sendRosterMessage({ kind: "begin", target: connectionId, requestId: message.requestId, count: characters.length });
        for (const [index, character] of characters.entries()) {
          await sendRosterMessage({ kind: "card", target: connectionId, requestId: message.requestId, index, character });
        }
      })().catch(console.warn);
      return;
    }

    writes = writes.then(async () => {
      let warning: string | undefined;
      let error: string | undefined;
      try {
        const context = await getHostContext();
        if (!context) return;
        const sender = context.party.find((player) => player.connectionId === connectionId && player.role === "PLAYER");
        if (!sender) return;
        const current = loadCharactersLocal(roomId);
        const draft = message.character;
        const original = current.find((character) => character.id === draft?.id);
        if (!original || !isPublicCharacter(original) || original.editorPlayerId !== sender.id) {
          throw new Error("你没有这张角色卡的编辑权限。");
        }
        if (draft.updatedAt !== original.updatedAt) throw new Error("角色卡已有更新，请重新打开后再编辑。");
        const updated = validatedEdit(draft, original);
        if (!saveCharactersLocal(current.map((character) => character.id === updated.id ? updated : character), roomId)) {
          throw new Error("GM 设备未能保存角色卡。");
        }
        try {
          const data = await loadRoomData();
          if (data.combat.combatants.some((c) => c.characterId === updated.id && !c.isNpc)) {
            const saved = await updateRoomSyncData((previous) => ({
              ...previous,
              combat: { ...previous.combat, combatants: previous.combat.combatants.map((c) =>
                c.characterId !== updated.id || c.isNpc ? c : {
                  ...c, ref: updated.stats.REF, currentHp: updated.currentHp,
                  maxHp: calcMaxHp(updated.stats.BODY, updated.stats.WILL, updated.maxHpOverride),
                  headSp: updated.armor.headSp, bodySp: updated.armor.bodySp,
                  headMaxSp: updated.armor.headMaxSp, bodyMaxSp: updated.armor.bodyMaxSp,
                }) },
            }));
            await syncTokenOverlaysOnScene({ ...data, ...saved });
          } else {
            await syncTokenOverlaysOnScene(data);
          }
        } catch {
          warning = "角色卡已保存，先攻栏数据未能同步。";
        }
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "角色卡保存失败。";
      }
      await sendRosterMessage({ kind: "result", requestId: message.requestId, target: connectionId, error, warning });
    }).catch(console.warn);
  });
}
