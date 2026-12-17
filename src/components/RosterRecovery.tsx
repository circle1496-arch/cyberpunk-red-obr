import { useState } from "react";
import { getStorageRoomId, restoreRoster } from "../services/obrBridge";
import { decodeRoster, rosterPrefix, snapshots } from "../services/rosterStorage";

function download(raw: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([raw], {type:"application/json"}));
  link.download = "RED-roster-" + Date.now() + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function RosterRecovery({ failed = false }) {
  const [error, setError] = useState("");
  const [open, setOpen] = useState(failed);
  const room = getStorageRoomId();
  let raw: string | null = null;
  let list: ReturnType<typeof snapshots> = [];
  let blocked = false;
  try {
    raw = localStorage.getItem(rosterPrefix + room);
    list = snapshots(room);
  } catch { blocked = true; }
  return <details className="roster-recovery" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>名册备份与恢复 · {list.length} / 5</summary>
    <p>本机房间 {room} · 仅保留最近五份。清理站点数据前请另存文件。</p>
    {raw !== null && <button className="btn btn-sm" onClick={() => download(raw!)}>下载原始记录</button>}
    <button className="btn btn-sm" onClick={() => location.reload()}>重新加载</button>
    {blocked && <p role="alert">无法读取本机存储或快照索引，请检查浏览器权限。请勿清除站点数据。</p>}
    {!blocked && raw !== null && list[0]?.raw !== raw && <p role="alert">当前记录与最新快照不同，请先下载原始记录并检查存储空间。</p>}
    {!blocked && !list.length && <p>当前房间暂无快照。</p>}
    {list.map((entry, index) => {
      let cards;
      try { cards = decodeRoster(entry.raw); } catch { /* raw download only */ }
      return <div key={index}>
        <span>{new Date(entry.time).toLocaleString()} · {cards ? cards.length + " 张" : "异常记录"}</span>
        <p>{cards?.map(c => c.handle).join("、")}</p>
        <button className="btn btn-sm" onClick={() => download(entry.raw)}>下载</button>
        {cards && <button className="btn btn-primary btn-sm" onClick={() => {
          if (!confirm("恢复这份快照？同 ID 卡将回退，其他有效卡保留。损坏的名册仅保留原文。不会修改 Token 绑定或战斗记录。请先关闭其他编辑窗口。")) return;
          try {
            restoreRoster(room, entry.raw, raw);
            location.reload();
          } catch (e) { setError("恢复未确认，请重新读取并检查存储空间。" + String(e)); }
        }}>恢复快照</button>}
      </div>;
    })}
    {error && <p role="alert">{error}</p>}
  </details>;
}
