import React, { useState } from "react";
import { DamagePopover } from "./DamagePopover";
import type { useRedSuite } from "../hooks/useRedSuite";
import { independentNpc, tokenVitals } from "../utils/linkedVitals";
import type { RedCharacter } from "../types/red";

export type NpcContext = Pick<ReturnType<typeof useRedSuite>, "data" | "sceneTokens" | "adjustNpc">;

export function NpcControls({ suite, sheet, token, close }: {
  suite: NpcContext; sheet: RedCharacter; token: string; close?: () => void;
}) {
  const v = tokenVitals(suite.data, token, sheet);
  const [hp, setHp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: Parameters<NpcContext["adjustNpc"]>[2]) {
    setBusy(true);
    setError("");
    try { await suite.adjustNpc(token, sheet.id, action); if (action.kind === "hp") setHp(""); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy} style={{border:0,minWidth:0}}>
    <div className="row" style={{marginBottom:4}}>
      <label>HP <input type="number" aria-label="独立生命值" className="input input-num" style={{width:60}}
        min={0} max={v.maxHp} value={hp} placeholder={String(v.currentHp)} onChange={e=>setHp(e.target.value)} /></label>
      <button className="btn btn-sm" disabled={!hp || !Number.isInteger(+hp) || +hp < 0 || +hp > v.maxHp}
        onClick={() => void run({kind:"hp", value:+hp})}>仅修改此 Token</button>
    </div>
    {error && <div role="alert">{error}</div>}
    <DamagePopover currentHp={v.currentHp} maxHp={v.maxHp}
      headSp={v.headSp} headMaxSp={v.headMaxSp} bodySp={v.bodySp} bodyMaxSp={v.bodyMaxSp} onClose={close}
      onApplyDamage={(raw, location, ap) => run({ kind:"damage", raw, location, ap })}
      onHeal={amount => run({ kind:"heal", amount })}
      onRepairArmor={() => run({ kind:"repair" })} />
  </fieldset>;
}

export function NpcInstances({ suite, sheet }: { suite: NpcContext; sheet: RedCharacter }) {
  const [open, setOpen] = useState("");
  if (!sheet.isNpc || !independentNpc(suite.data, sheet.id)) return null;
  const { combat, tokenLinks } = suite.data;
  const tokens = new Set([...suite.sceneTokens.map(t => t.id),
    ...combat.combatants.flatMap(c => c.tokenId ? [c.tokenId] : [])]);
  return <div className="npc-instances">
    <strong>独立血量 · 上方为模板</strong>
    {[...tokens].map(token => {
      const c = combat.combatants.find(v => v.tokenId === token);
      if ((tokenLinks[token] || c?.characterId) !== sheet.id) return null;
      const v = tokenVitals(suite.data, token, sheet);
      const name = c?.name || suite.sceneTokens.find(t => t.id === token)?.name || token;
      return <div key={token}>
        <button className="btn btn-sm" aria-expanded={open === token}
          onClick={() => setOpen(open === token ? "" : token)}>
          <span>{name} · {token.slice(-4)}</span>
          <b>HP {v.currentHp}/{v.maxHp}</b> 头 {v.headSp} · 躯 {v.bodySp}
        </button>
        {open === token && <NpcControls suite={suite} sheet={sheet} token={token} close={() => setOpen("")} />}
      </div>;
    })}
  </div>;
}
