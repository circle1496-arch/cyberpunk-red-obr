import type { RedCharacter } from "../types/red";

export const rosterPrefix = "obr_red_characters_v2_";
const historyKey = (room: string) => "obr_red_snapshots_v1_" + room;
type Snapshot = { time: number; raw: string };
export const rosterError = "名册读取异常，已停止自动写入。请先下载原始记录，再检查快照。";

export function decodeRoster(raw: string): RedCharacter[] {
  const data = JSON.parse(raw);
  const ids = new Set<string>();
  if (data?.initialized !== true || !Array.isArray(data.characters)) throw Error(rosterError);
  for (const c of data.characters) {
    if (!c || typeof c.id !== "string" || !c.id.trim() || ids.has(c.id) ||
        typeof c.handle !== "string" || !c.stats || !c.armor ||
        !Number.isFinite(c.stats.BODY) || !Number.isFinite(c.stats.WILL) ||
        !Number.isFinite(c.currentHp) || !Number.isFinite(c.armor.bodySp) ||
        !Number.isFinite(c.armor.headSp) || !Array.isArray(c.skills) ||
        !Array.isArray(c.weapons) || !Array.isArray(c.cyberware) ||
        !Array.isArray(c.criticalInjuries)) throw Error(rosterError);
    ids.add(c.id);
  }
  return data.characters;
}

export function snapshots(room: string): Snapshot[] {
  const entries = JSON.parse(localStorage.getItem(historyKey(room)) ?? "[]");
  if (!Array.isArray(entries) || entries.some(s => typeof s?.raw !== "string" || !Number.isFinite(s.time)))
    throw Error("快照索引异常，已停止写入。");
  return entries;
}

function verified(key: string, raw: string) {
  localStorage.setItem(key, raw);
  if (localStorage.getItem(key) !== raw) throw Error("写入校验失败，请重新读取名册。");
}

export function backup(room: string, raw: string) {
  const list = snapshots(room);
  if (list[0]?.raw === raw) return;
  verified(historyKey(room), JSON.stringify([{ time: Date.now(), raw }, ...list.slice(0, 4)]));
}

export function persist(room: string, cards: RedCharacter[], expected: string | null) {
  const key = rosterPrefix + room;
  const raw = JSON.stringify({ initialized: true, characters: cards, updatedAt: Date.now() });
  decodeRoster(raw);
  const check = () => {
    if (localStorage.getItem(key) !== expected) throw Error("名册已变动，请重新打开。");
  };
  check();
  if (expected !== null) backup(room, expected);
  check();
  verified(key, raw);
  // A failed post-save copy must not turn a successful primary write into a failed edit.
  try { backup(room, raw); } catch (error) { console.warn("最新快照未写入", error); }
}
