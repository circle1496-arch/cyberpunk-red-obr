import { useState } from "react";
import { applyTokenOwnership, previewTokenOwnership, TokenOwnershipPlan } from "../services/tokenOwnership";

export function TokenOwnershipPanel() {
  const [plan, setPlan] = useState<TokenOwnershipPlan>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function inspect() {
    setBusy(true);
    setPlan(undefined);
    setStatus("");
    try {
      const result = await previewTokenOwnership();
      setPlan(result);
      if (result.sceneTokenIds.length === 0) setStatus("当前场景没有角色层 Token。");
      else if (result.changes.length === 0) setStatus("当前场景的 Token 所有权已匹配。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "无法检查 Token 所有权。");
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!plan) return;
    setBusy(true);
    setStatus("");
    try {
      const count = await applyTokenOwnership(plan);
      setStatus(`已确认 ${count} 个 Token 的所有权更新。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "同步 Token 所有权失败，请重新检查。");
    } finally {
      setPlan(undefined);
      setBusy(false);
    }
  }

  return (
    <section className="card reference-stack" aria-label="Token 所有权">
      <strong>Token 所有权</strong>
      <p className="reference-meta">在 OBR 房间的「玩家权限 → 角色」开启「更新」和「仅所有者」，并关闭玩家创建角色 Token。换图或修改绑定后，检查并同步当前场景。</p>
      <div className="row wrap">
        <button className="btn btn-sm" onClick={inspect} disabled={busy}>检查所有权</button>
        {Boolean(plan?.changes.length) && (
          <button className="btn btn-primary btn-sm" onClick={apply} disabled={busy}>
            应用 {plan?.changes.length} 项变更
          </button>
        )}
      </div>
      {plan?.changes.map((change) => (
        <div key={change.tokenId} className="reference-meta">
          <strong>{change.tokenName}</strong> · {change.currentOwnerName} → {change.targetOwnerName}
          <div>{change.reason}</div>
        </div>
      ))}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
