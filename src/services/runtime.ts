import OBR from "@owlbear-rodeo/sdk";
import { HUD_POPOVER_ID, DOCK_POPOVER_ID, SEARCH_POPOVER_ID, openInitiativeHud, openQuickDock, openQuickSearch } from "./obrBridge";

export const fogKey = "com.redsuite.obr/fog-enabled";
export const diagnostic = "com.redsuite.obr/diagnostics";
const windows = [
  ["先攻", HUD_POPOVER_ID, openInitiativeHud],
  ["快捷栏", DOCK_POPOVER_ID, openQuickDock],
  ["搜索", SEARCH_POPOVER_ID, openQuickSearch]
] as const;
const delay = (ms:number) => new Promise(resolve => setTimeout(resolve, ms));
const report: Record<string,string> = { 动态雾: "等待场景" };
function publish() {
  void OBR.broadcast.sendMessage(diagnostic,{kind:"local",report:{...report}},{destination:"LOCAL"}).catch(console.warn);
}
function fogStatus(value:string) {
  report.动态雾 = value;
  publish();
}

export async function ensureWindow(id:string, open:(compact?:boolean)=>Promise<boolean>, inspect = false) {
  for (const ms of [0, 500, 1600, 3500]) {
    if (ms) await delay(ms);
    if (inspect || ms) {
      const width = await OBR.popover.getWidth(id).catch(() => undefined);
      if (width) return true;
    }
    try {
      if (await open(ms >= 1600)) return true;
    } catch (error) { console.warn("[RED] 浮窗启动异常", id, error); }
  }
  return false;
}

let opening = false;
async function launch(inspect = false) {
  if (opening) return;
  opening = true;
  try {
    await Promise.all(windows.map(async ([name,id,open],i) => {
      await delay(i*160);
      report[name] = "启动中";
      try { report[name] = await ensureWindow(id,open,inspect) ? "已打开" : "失败"; }
      catch { report[name] = "失败"; }
      publish();
    }));
  } finally { opening = false; }
}

export function installRuntime() {
  let stop: undefined | (() => Promise<void>);
  let generation = 0, last = "", scene = 0;
  let queue = Promise.resolve();
  const fail = (e:unknown) => { console.warn("[RED] 动态雾", e); fogStatus("异常，请重试"); };
  function request(enabled:boolean, gm:boolean, force=false) {
    const state = [scene,enabled,gm].join("/");
    if (last === state && !force) return;
    last = state;
    const version = ++generation;
    const current = () => version === generation;
    queue = queue.then(async () => {
      if (!current()) return;
      await stop?.();
      stop = undefined;
      if (!current()) return;
      if (!enabled) return fogStatus("关闭");
      fogStatus("加载中");
      let failed = false;
      const module = await import("../fog/background/main");
      if (!current()) return;
      stop = await module.startFog(gm,e => {
        failed = true;
        if (current()) fail(e);
      }, current);
      if (current() && !failed) fogStatus("已启动");
    }).catch(e => { if (current()) fail(e); });
  }
  let read = 0;
  let role: string | undefined;
  async function refresh(force=false) {
    const ticket = ++read;
    try {
      if (!await OBR.scene.isReady()) {
        if (ticket === read) request(false,false);
        return;
      }
      const [meta,actualRole] = await Promise.all([OBR.scene.getMetadata(),OBR.player.getRole()]);
      if (ticket === read) {
        role = actualRole;
        request(meta[fogKey] === true, role==="GM", force);
      }
    } catch (e) { if (ticket === read) fail(e); }
  }
  OBR.scene.onReadyChange(ready => {
    ++scene; ++read;
    if (!ready) request(false,false);
    else void refresh();
  });
  OBR.scene.onMetadataChange(() => void refresh());
  OBR.player.onChange(p => { if (role !== p.role) { role = p.role; void refresh(); } });
  window.addEventListener("online", () => {
    void refresh(report.动态雾.includes("异常"));
    if (windows.some(([name]) => report[name] === "失败")) void launch(true);
  });
  async function inspectWindows() {
    await Promise.all(windows.map(async ([name,id]) => {
      try { report[name] = await OBR.popover.getWidth(id) ? "已打开" : "未打开"; }
      catch { if (report[name] !== "失败") report[name] = "未确认"; }
    }));
  }
  let lastProbe = 0;
  OBR.broadcast.onMessage(diagnostic, async ({data,connectionId}) => {
    const kind = (data as {kind?:string})?.kind;
    if (kind === "probe") {
      const party = await OBR.party.getPlayers();
      if (!party.some(p=>p.connectionId===connectionId && p.role==="GM")) return;
      if (Date.now()-lastProbe < 1000) return;
      lastProbe = Date.now();
      await inspectWindows();
      return OBR.broadcast.sendMessage(diagnostic,{kind:"reply",report:{...report}},{destination:"REMOTE"});
    }
    if (kind !== "inspect" && kind !== "repair") return;
    if (connectionId !== await OBR.player.getConnectionId()) return;
    if (kind === "repair") {
      void refresh(true);
      void launch(true);
    } else {
      await inspectWindows();
      publish();
    }
  });
  void launch();
  void refresh();
}
