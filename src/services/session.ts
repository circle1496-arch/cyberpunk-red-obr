import OBR from "@owlbear-rodeo/sdk";
import { useState, useEffect } from "react";
import {
  getStorageRoomId,
  loadCharactersLocal,
  saveCharactersLocal,
  appendDiceLogLocal,
  broadcastDiceRoll,
} from "./obrBridge";
import { catalog, entry, modifier } from "../data/skills";
import { rollRedCheck } from "../utils/redDice";
import { isPublicCharacter, publicRosterHost } from "./sharedRoster";
import { uid } from "../utils/redRules";
import type { RedCharacter } from "../types/red";
export type Floor = {
  id: string;
  parent: string;
  name: string;
  open: boolean;
  done: boolean;
  note: string;
};
export type Board = { title: string; floors: Floor[]; here: string };
export type Check = {
  id: string;
  skill: string;
  dv?: number;
  hidden: boolean;
  secret: boolean;
  luck: boolean;
  rows: { id: string; name: string; result?: string }[];
};
export type Session = { board?: Board; check?: Check };
const channel = "com.redsuite.obr/ops-v4";
export const prefix = () => channel + "/" + getStorageRoomId();
const key = (gm: boolean) => prefix() + (gm ? "/host" : "/view");
export function readSession(gm: boolean): Session {
  return JSON.parse(localStorage.getItem(key(gm)) || "{}");
}
function store(gm: boolean, state: Session) {
  localStorage.setItem(key(gm), JSON.stringify(state));
  window.dispatchEvent(new Event("red-session"));
}
export function useSession(gm: boolean) {
  const [state, set] = useState<Session>({});
  useEffect(() => {
    const refresh = (e?: Event) => {
      if (e instanceof StorageEvent && e.key !== key(gm)) return;
      set(readSession(gm));
    };
    refresh();
    window.addEventListener("red-session", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("red-session", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [gm]);
  return state;
}
function view({ board, check }: Session): Session {
  return {
    board: board && {
      ...board,
      here: board.floors.some((f) => f.open && f.id === board.here) ? board.here : "",
      floors: board.floors
        .filter((f) => f.open)
        .map((f) => ({
          ...f,
          parent: board.floors.some((p) => p.open && p.id === f.parent) ? f.parent : "",
        })),
    },
    check: check && {
      ...check,
      dv: check.hidden ? undefined : check.dv,
      rows: check.rows.map((r) => ({ ...r, result: r.result && check.secret ? "已处理" : r.result })),
    },
  };
}
async function send(data: object) {
  if (OBR.isAvailable) await OBR.broadcast.sendMessage(channel, data, { destination: "REMOTE" });
}
async function publish(s: Session) {
  const state = view(s);
  store(false, state);
  await send({ kind: "view", state });
}
async function locked(fn: () => Promise<void>) {
  if (navigator.locks) await navigator.locks.request(prefix(), fn);
  else await fn();
}
export async function change(patch: Partial<Session>) {
  await locked(async () => {
    if (OBR.isAvailable && (await OBR.player.getRole()) !== "GM") return;
    const s = { ...readSession(true), ...patch };
    store(true, s);
    await publish(s);
  });
}
export function skillFor(c: RedCharacter, name: string) {
  const k = catalog.find((v) => v.name === name);
  if (!k || (k.med && c.role !== "Medtech")) return;
  return c.skills.find((s) => entry(s) === k) || { id: "", name, stat: k.stat, level: 0 };
}
export async function respond(request: string, id: string, luck: number, skip = false, player?: string) {
  await locked(async () => {
    if (OBR.isAvailable && (await OBR.player.getRole()) !== "GM") return;
    const s = readSession(true),
      q = s.check,
      row = q?.rows.find((r) => r.id === id);
    if (!row || !q || q.id !== request || row.result) return;
    const cards = loadCharactersLocal(),
      c = cards.find((x) => x.id === id);
    if (skip && player === undefined) {
      row.result = "跳过";
      store(true, s);
      return publish(s);
    }
    if (
      !c ||
      !isPublicCharacter(c) ||
      (player !== undefined && (!player || c.editorPlayerId !== player))
    )
      return;
    const skill = skillFor(c, q.skill);
    if (!skill || !Number.isInteger(luck) || luck < 0 || luck > (q.luck ? c.currentLuck : 0)) return;
    const roll = rollRedCheck({
      label: q.skill + " · 幸运 " + luck,
      modifier: modifier(c, skill) + luck,
      rollerName: c.handle,
      isSecret: q.secret,
    });
    row.result = roll.total + " " + (roll.total > (q.dv ?? 0) ? "成功" : "失败");
    // Save completion first so retries never charge the same request twice.
    store(true, s);
    if (luck) {
      c.currentLuck -= luck;
      c.updatedAt = Math.max(Date.now(), c.updatedAt + 1);
      if (!saveCharactersLocal(cards)) {
        delete row.result;
        store(true, s);
        throw Error("幸运未保存");
      }
    }
    appendDiceLogLocal(roll, getStorageRoomId());
    await publish(s);
    if (!q.secret) await broadcastDiceRoll(roll);
  });
}
export function submit(request: string, id: string, luck: number) {
  return send({ kind: "roll", request, id, luck });
}
export function registerSession() {
  OBR.broadcast.onMessage(channel, async ({ data, connectionId }) => {
    const msg = data as { kind: string; state: Session; request: string; id: string; luck: number };
    if (!msg) return;
    const party = await OBR.party.getPlayers(),
      host = publicRosterHost(party);
    const role = await OBR.player.getRole();
    if (role === "PLAYER") {
      if (msg.kind === "view" && host?.connectionId === connectionId && msg.state)
        store(false, msg.state);
      return;
    }
    if (host && host.connectionId.localeCompare(await OBR.player.getConnectionId()) < 0) return;
    const player = party.find((p) => p.connectionId === connectionId && p.role === "PLAYER");
    if (!player) return;
    if (msg.kind === "sync") await publish(readSession(true));
    if (msg.kind === "roll") await respond(msg.request, msg.id, msg.luck, false, player.id);
  });
  const sync = async () => {
    const party = await OBR.party.getPlayers(),
      host = publicRosterHost(party);
    if ((await OBR.player.getRole()) === "PLAYER") {
      if (!host) store(false, {});
      else await send({ kind: "sync" });
    } else if (!host || host.connectionId.localeCompare(await OBR.player.getConnectionId()) >= 0)
      await publish(readSession(true));
  };
  OBR.party.onChange(() => void sync().catch(console.warn));
  void sync().catch(console.warn);
}
export function newBoard(): Board {
  return {
    title: "未命名网络",
    here: "",
    floors: [{ id: uid("floor"), parent: "", name: "接入点", open: false, done: false, note: "" }],
  };
}
