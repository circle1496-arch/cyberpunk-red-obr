import OBR from "@owlbear-rodeo/sdk";
import {useEffect,useState} from "react";
import {diagnostic,fogKey} from "../services/runtime";

type Status = Record<string,string>;
export function RuntimePanel({gm}:{gm:boolean}) {
  const [enabled,setEnabled] = useState<boolean>();
  const [message,setMessage] = useState("");
  const [local,setLocal] = useState<Status>({});
  const [party,setParty] = useState<Record<string,string>>({});
  const [reports,setReports] = useState<Record<string,Status>>({});
  const error = () => setMessage("请求失败，请检查场景和连接后重试。");
  const send = (kind:string) => OBR.broadcast.sendMessage(diagnostic,{kind},{destination:kind==="probe"?"REMOTE":"LOCAL"}).catch(error);
  useEffect(()=>{
    if (!OBR.isAvailable) return;
    let tick=0;
    const load = async () => {
      const n = ++tick;
      if (!await OBR.scene.isReady()) { if (n===tick) setEnabled(undefined); return; }
      const meta = await OBR.scene.getMetadata();
      if (n===tick) setEnabled(meta[fogKey] === true);
    };
    const reload = () => void load().catch(error);
    const off = [OBR.scene.onReadyChange(reload),OBR.scene.onMetadataChange(reload),
      OBR.broadcast.onMessage(diagnostic,async ({connectionId,data})=>{
        const d = data as {kind:string;report:Status};
        if (!d?.report || !["reply","local"].includes(d.kind)) return;
        const row:Status = {};
        for (const k of ["动态雾","先攻","快捷栏","搜索"]) if (typeof d.report[k]==="string") row[k]=d.report[k].slice(0,18);
        if (d.kind==="local" && connectionId===await OBR.player.getConnectionId()) setLocal(row);
        if (gm && d.kind==="reply") setReports(prev=>({...prev,[connectionId]:row}));
      })];
    reload();
    void send("inspect");
    return ()=>{++tick;off.forEach(f=>f());};
  },[gm]);
  if (!OBR.isAvailable) return <div className="card">动态雾与客户端诊断需在 OBR 房间中使用。</div>;
  const describe = (row?:Status) => row && Object.keys(row).length ? Object.entries(row).map(([k,v])=>k+" "+v).join(" · ") : "尚未收到报告";
  return <section className="card reference-stack">
    <div className="card-title">动态雾 · {enabled===undefined?"等待场景":enabled?"本场景已启用":"本场景已关闭"}</div>
    {gm && <>
      <div>先停用独立 Dynamic Fog，避免双重遮挡。启用后用原生迷雾工具填充迷雾、画墙和门，右键棋子添加光源。关闭保留场景配置。</div>
      <button className="btn btn-cyan btn-sm" disabled={enabled===undefined} onClick={async()=>{
        try {
          if (await OBR.player.getRole()!=="GM") return;
          await OBR.scene.setMetadata({[fogKey]:!enabled});
          setMessage("");
        } catch {error();}
      }}>{enabled?"关闭本场景动态雾":"启用本场景动态雾"}</button>
    </>}
    <div role="status">本机 · {describe(local)}</div>
    <div className="row wrap">
      <button className="btn btn-sm" onClick={()=>void send("repair")}>重启雾效并补开浮窗</button>
      <button className="btn btn-sm" onClick={()=>navigator.clipboard.writeText(describe(local)).then(()=>setMessage("已复制本机状态")).catch(error)}>复制状态</button>
      {gm && <button className="btn btn-sm" onClick={async()=>{
        try {
          const players=await OBR.party.getPlayers();
          setParty(Object.fromEntries(players.map(p=>[p.connectionId,p.name])));
          setReports({});
          await send("probe");
        } catch {error();}
      }}>检查全队</button>}
    </div>
    {gm && Object.entries(party).map(([id,name])=><div key={id}>{name} · {describe(reports[id])}</div>)}
    <a style={{color:"var(--cyan)"}} target="_blank" rel="noopener noreferrer" href={import.meta.env.BASE_URL+"RED-Third-Party.txt"}>RED Suite v4.2.0 · GPLv3 · 源码与许可</a>
    {message && <div>{message}</div>}
  </section>;
}
