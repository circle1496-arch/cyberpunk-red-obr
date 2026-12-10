import OBR, { Image, isImage } from "@owlbear-rodeo/sdk";
import { RedSuiteRoomSyncData } from "../types/red";
import { loadCharactersLocal, mergeRoomSyncData, ROOM_META_KEY } from "./obrBridge";
import { isPublicCharacter } from "./sharedRoster";

export interface TokenOwnerChange {
  tokenId: string;
  tokenName: string;
  currentOwnerId: string;
  targetOwnerId: string;
  currentOwnerName: string;
  targetOwnerName: string;
  reason: string;
}

export interface TokenOwnershipPlan {
  sceneTokenIds: string[];
  changes: TokenOwnerChange[];
}

async function readOwnershipPlan() {
  if (!OBR.isAvailable || await OBR.player.getRole() !== "GM") {
    throw new Error("只有 OBR 房间里的 GM 可以同步 Token 所有权。");
  }
  if (!(await OBR.scene.isReady())) throw new Error("请先打开一个场景。");

  const [gmId, party, metadata, tokens] = await Promise.all([
    OBR.player.getId(),
    OBR.party.getPlayers(),
    OBR.room.getMetadata(),
    OBR.scene.items.getItems((item): item is Image => isImage(item) && item.layer === "CHARACTER"),
  ]);
  const { tokenLinks } = mergeRoomSyncData(metadata[ROOM_META_KEY] as Partial<RedSuiteRoomSyncData> | undefined);
  const roster = new Map(loadCharactersLocal().map((character) => [character.id, character]));
  const playerNames = new Map(party.map((player) => [player.id, player.name]));
  const ownerName = (id: string) => id === gmId ? "当前 GM" : playerNames.get(id) ?? "离线或未知成员";

  const changes: TokenOwnerChange[] = [];
  for (const token of tokens) {
    const character = roster.get(tokenLinks[token.id]);
    const editor = character && isPublicCharacter(character) ? character.editorPlayerId : undefined;
    const targetOwnerId = editor || gmId;
    if (token.createdUserId === targetOwnerId) continue;
    const reason = editor ? `角色卡「${character?.handle}」的编辑者`
      : character ? `角色卡「${character.handle}」未授予玩家控制` : "未绑定有效角色卡";
    changes.push({
      tokenId: token.id, tokenName: token.text?.plainText?.trim() || token.name || "未命名 Token",
      currentOwnerId: token.createdUserId, targetOwnerId,
      currentOwnerName: ownerName(token.createdUserId), targetOwnerName: ownerName(targetOwnerId),
      reason,
    });
  }
  const plan: TokenOwnershipPlan = {
    sceneTokenIds: tokens.map((token) => token.id).sort(),
    changes: changes.sort((a, b) => a.tokenId.localeCompare(b.tokenId)),
  };
  return { tokens, plan };
}

export async function previewTokenOwnership(): Promise<TokenOwnershipPlan> {
  return (await readOwnershipPlan()).plan;
}

export async function applyTokenOwnership(previous: TokenOwnershipPlan) {
  const { tokens, plan } = await readOwnershipPlan();
  const fingerprint = (value: TokenOwnershipPlan) => JSON.stringify([
    value.sceneTokenIds,
    value.changes.map((change) => [change.tokenId, change.currentOwnerId, change.targetOwnerId]),
  ]);
  if (fingerprint(plan) !== fingerprint(previous)) {
    throw new Error("场景、角色绑定或所有权已有变化，请重新检查后再应用。");
  }

  const targetOwners = new Map(plan.changes.map((change) => [change.tokenId, change.targetOwnerId]));
  if (!targetOwners.size) return 0;
  await OBR.scene.items.updateItems(tokens.filter((token) => targetOwners.has(token.id)), (items) => {
    for (const item of items) {
      const owner = targetOwners.get(item.id);
      if (owner) item.createdUserId = owner;
    }
  });

  const verified = await OBR.scene.items.getItems([...targetOwners.keys()]);
  const confirmed = verified.filter((item) => item.createdUserId === targetOwners.get(item.id)).length;
  if (confirmed !== targetOwners.size) {
    throw new Error(`OBR 只确认了 ${confirmed}/${targetOwners.size} 个所有权变更。请重新检查剩余 Token。`);
  }
  return confirmed;
}
