import { independentNpc } from "../utils/linkedVitals";
import type { RedSuiteRoomSyncData as State, RedCharacter } from "../types/red";
import OBR from "@owlbear-rodeo/sdk";
import {
  loadRoomSyncData,
  getStorageRoomId,
  updateRoomSyncData,
  loadCharactersLocal,
  saveCharactersLocal,
  syncTokenOverlaysOnScene,
} from "./obrBridge";
import { labels } from "../utils/conditions";
const snap = (d: State) => ({
  combat: d.combat,
  npcVitals: d.npcVitals,
  tokenStatuses: d.tokenStatuses,
  timers: d.timers || {},
});
type Snapshot = ReturnType<typeof snap>;
const vitals = (c: RedCharacter) => ({
  currentHp: c.currentHp,
  headSp: c.armor.headSp,
  bodySp: c.armor.bodySp,
});
type Vitals = ReturnType<typeof vitals>;
type Log = {
  card?: { id: string; before: Vitals; after: Vitals };
  time: number;
  title: string;
  before: Snapshot;
  after: Snapshot;
};
export async function historyKey() {
  let scene = "preview";
  if (OBR.isAvailable) {
    if (!(await OBR.scene.isReady())) scene = "lobby";
    else {
      const k = "com.redsuite.obr/history-id";
      const id = (await OBR.scene.getMetadata())[k];
      scene = typeof id === "string" ? id : crypto.randomUUID();
      if (!id) await OBR.scene.setMetadata({ [k]: scene });
    }
  }
  return "red.history." + getStorageRoomId() + "." + scene;
}
export function logs(key: string): Log[] {
  return JSON.parse(localStorage.getItem(key) || "[]");
}
const canonical = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
export async function recordCard(before: RedCharacter, after: RedCharacter, state: State) {
  const card = { id: before.id, before: vitals(before), after: vitals(after) };
  if (same(card.before, card.after)) return;
  const key = await historyKey();
  const title =
    before.handle +
    " · HP " +
    before.currentHp +
    " → " +
    after.currentHp +
    " / 头 SP " +
    card.before.headSp +
    " → " +
    card.after.headSp +
    " / 躯 SP " +
    card.before.bodySp +
    " → " +
    card.after.bodySp;
  localStorage.setItem(
    key,
    JSON.stringify(
      [{ card, before: snap(state), after: snap(state), title, time: Date.now() }, ...logs(key)].slice(
        0,
        30,
      ),
    ),
  );
  window.dispatchEvent(new Event("red-history"));
}
export async function recordChange(a: State, b: State) {
  const before = snap(a),
    after = snap(b);
  if (same(before, after)) return;
  const old = a.combat.combatants,
    next = b.combat.combatants;
  if (old.length !== next.length || old.some((c) => !next.some((x) => c.id === x.id))) return;
  const details: string[] = [];
  for (const c of old) {
    const t = next.find((x) => x.id === c.id)!;
    for (const [k, label] of [
      ["currentHp", "HP"],
      ["headSp", "头 SP"],
      ["bodySp", "躯 SP"],
      ["initiative", "先攻"],
    ] as const)
      if (c[k] !== t[k]) details.push(c.name + " " + label + " " + c[k] + " → " + t[k]);
  }
  if (a.combat.turnIndex !== b.combat.turnIndex || a.combat.round !== b.combat.round)
    details.push("第 " + b.combat.round + " 轮 · " + next[b.combat.turnIndex]?.name);
  for (const id of new Set([...Object.keys(a.tokenStatuses), ...Object.keys(b.tokenStatuses)])) {
    const str = (v: State) =>
      labels(v, id)
        .map((l) => l.text)
        .join(" ") || "无";
    if (str(a) !== str(b))
      details.push(
        (next.find((c) => c.tokenId === id)?.name || id.slice(0, 6)) + " " + str(a) + " → " + str(b),
      );
  }
  const key = await historyKey();
  localStorage.setItem(
    key,
    JSON.stringify(
      [
        { before, after, title: details.join(" / ") || "调整先攻顺序或战斗状态", time: Date.now() },
        ...logs(key),
      ].slice(0, 30),
    ),
  );
  window.dispatchEvent(new Event("red-history"));
}
export async function undo(key: string, time: number) {
  if ((OBR.isAvailable && (await OBR.player.getRole()) !== "GM") || key !== (await historyKey()))
    throw Error("场景或权限已变化");
  const [log, ...rest] = logs(key);
  if (!log || time !== log.time) throw Error("记录已变化");
  if (log.card) {
    const { id, before, after } = log.card;
    const chars = loadCharactersLocal(),
      card = chars.find((c) => c.id === id);
    if (!card || !same(vitals(card), after)) throw Error("角色卡已变化");
    const state = await loadRoomSyncData();
    if (state.combat.combatants.some((c) => c.characterId === id && !c.isNpc))
      throw Error("角色已参战，停止撤销");
    const latest = loadCharactersLocal(),
      target = latest.find((c) => c.id === id);
    if (!target || !same(vitals(target), after)) throw Error("角色卡已变化");
    target.currentHp = before.currentHp;
    target.armor = { ...target.armor, headSp: before.headSp, bodySp: before.bodySp };
    target.updatedAt = Date.now();
    if (!saveCharactersLocal(latest)) throw Error("角色卡写入失败");
    localStorage.setItem(key, JSON.stringify(rest));
    await syncTokenOverlaysOnScene({ ...state, characters: latest, diceLog: [] });
    return;
  }
  const changes = new Map<string, (c: RedCharacter) => RedCharacter>();
  const state = await updateRoomSyncData((d) => {
    if (!same(log.after, snap(d))) throw Error("战斗数据已变化，停止撤销");
    for (const c of log.before.combat.combatants) {
      const x = d.combat.combatants.find((t) => t.id === c.id)!;
      if (
        !c.characterId ||
        (c.isNpc && independentNpc(d, c.characterId)) ||
        (x.currentHp === c.currentHp && x.headSp === c.headSp && x.bodySp === c.bodySp)
      )
        continue;
      const card = loadCharactersLocal().find((v) => v.id === c.characterId);
      if (
        !card ||
        card.currentHp !== x.currentHp ||
        card.armor.headSp !== x.headSp ||
        card.armor.bodySp !== x.bodySp
      )
        throw Error("角色卡已变化");
      changes.set(c.characterId, (v) => ({
        ...v,
        currentHp: c.currentHp,
        armor: { ...v.armor, headSp: c.headSp, bodySp: c.bodySp },
        updatedAt: Date.now(),
      }));
    }
    return { ...d, ...log.before, npcVitals: log.before.npcVitals };
  });
  const characters = loadCharactersLocal().map((v) => changes.get(v.id)?.(v) || v);
  if (changes.size && !saveCharactersLocal(characters)) throw Error("战斗已恢复，角色卡写入失败");
  localStorage.setItem(key, JSON.stringify(rest));
  await syncTokenOverlaysOnScene({ ...state, characters, diceLog: [] });
}
