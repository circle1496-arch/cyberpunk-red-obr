import React, { useState } from "react";
import { Dices, Flame, EyeOff, Trash2 } from "lucide-react";
import { modifier as skillModifier } from "../data/skills";
import { DiceRollRecord, RedCharacter } from "../types/red";
import { rollRedCheck, rollRedDamage } from "../utils/redDice";

interface DicePanelProps {
  cards: RedCharacter[];
  diceLog: DiceRollRecord[];
  playerRole: "GM" | "PLAYER";
  rollerName: string;
  onRecordRoll: (record: DiceRollRecord) => Promise<void>;
  onClearLog: () => Promise<void>;
}

export const DicePanel: React.FC<DicePanelProps> = ({
  cards,
  diceLog,
  playerRole,
  rollerName,
  onRecordRoll,
  onClearLog,
}) => {
  const [cardId, pickCard] = useState("");
  const [skillId, pickSkill] = useState("");
  const card = cards.find((c) => c.id === cardId);
  const skill = card?.skills.find((s) => s.id === skillId);
  const [checkLabel, setCheckLabel] = useState("技能检定");
  const [modifier, setModifier] = useState("10");
  const [woundPenalty, setWoundPenalty] = useState<0 | -2 | -4>(0);
  const [isSecret, setIsSecret] = useState(false);

  const isGm = playerRole === "GM";
  const visibleLog = diceLog.filter((r) => !r.isSecret || isGm);

  const handleCheckRoll = async () => {
    if (card && skill) {
      await onRecordRoll(
        rollRedCheck({
          label: skill.name,
          modifier: skillModifier(card, skill),
          rollerName: card.handle,
          isSecret: isGm && isSecret,
        }),
      );
      return;
    }
    const baseMod = parseInt(modifier || "0", 10) || 0;
    const finalMod = baseMod + woundPenalty;
    const rec = rollRedCheck({
      label:
        woundPenalty === 0
          ? checkLabel || "技能检定"
          : `${checkLabel || "技能检定"} (${woundPenalty === -2 ? "重伤-2" : "濒死-4"})`,
      modifier: finalMod,
      rollerName,
      isSecret: isGm && isSecret,
    });
    await onRecordRoll(rec);
  };

  const handleDamageRoll = async (diceExpr: string) => {
    const rec = rollRedDamage({
      label: `伤害投掷 (${diceExpr})`,
      diceExpr,
      rollerName,
      isSecret: isGm && isSecret,
    });
    await onRecordRoll(rec);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* 1d10 RED Skill Check */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">
          <span>
            <Dices size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            赛博朋克红 1d10 检定（自动 10 爆骰 / 1 倒扣）
          </span>
          {isGm && (
            <label className="row" style={{ fontSize: 11, cursor: "pointer", color: "var(--amber)" }}>
              <input
                type="checkbox"
                checked={isSecret}
                onChange={(e) => setIsSecret(e.target.checked)}
              />
              <EyeOff size={11} /> 暗骰
            </label>
          )}
        </div>

        {!!cards.length && (
          <div className="row">
            <select
              className="select"
              aria-label="检定角色"
              value={card?.id || ""}
              onChange={(e) => {
                pickCard(e.target.value);
                pickSkill("");
              }}
            >
              <option value="">手动检定</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.handle}
                </option>
              ))}
            </select>
            {card && (
              <select
                className="select"
                aria-label="角色技能"
                value={skill?.id || ""}
                onChange={(e) => pickSkill(e.target.value)}
              >
                <option value="">选择技能</option>
                {card.skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {skillModifier(card, s)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="row">
          <input
            className="input"
            style={{ flex: 2 }}
            disabled={!!card}
            value={card ? skill?.name || "请选择技能" : checkLabel}
            onChange={(e) => setCheckLabel(e.target.value)}
            placeholder="检定名称（如 手枪/闪避/察觉）"
          />
          <input
            type="number"
            className="input input-num"
            style={{ width: 62 }}
            disabled={!!card}
            value={card && skill ? skillModifier(card, skill) : card ? "" : modifier}
            onChange={(e) => setModifier(e.target.value)}
            title="基础值 (属性 + 技能)"
          />
          <button
            className="btn btn-primary btn-sm"
            disabled={!!card && !skill}
            onClick={handleCheckRoll}
          >
            <Dices size={12} /> 投 1d10
          </button>
        </div>

        {card ? (
          <small>按已保存的角色卡检定，已计算伤势和当前共情。</small>
        ) : (
          <div className="row wrap" style={{ gap: 4 }}>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>伤势减值：</span>
            {([0, -2, -4] as const).map((p) => (
              <button
                key={p}
                className={`btn btn-sm ${woundPenalty === p ? "btn-cyan" : ""}`}
                onClick={() => setWoundPenalty(p)}
              >
                {p === 0 ? "无 (0)" : p === -2 ? "重伤 (-2)" : "濒死 (-4)"}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Nd6 Weapon Damage */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">
          <span>
            <Flame size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            武器伤害 Nd6（自动检测双 6 致命伤）
          </span>
        </div>
        <div className="row wrap" style={{ gap: 5 }}>
          {["1d6", "2d6", "3d6", "4d6", "5d6", "6d6"].map((expr) => (
            <button
              key={expr}
              className="btn btn-sm"
              style={{ flex: "1 0 28%", fontFamily: "var(--font-mono)" }}
              onClick={() => handleDamageRoll(expr)}
            >
              {expr}
            </button>
          ))}
        </div>
      </div>

      {/* Roll History */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="card-title">
          <span>全房掷骰记录 · ROLL LOG ({visibleLog.length})</span>
          {isGm && visibleLog.length > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={onClearLog}>
              <Trash2 size={11} /> 清空
            </button>
          )}
        </div>

        {visibleLog.length === 0 ? (
          <div style={{ fontSize: 11, color: "var(--text-dim)", textAlign: "center", padding: 12 }}>
            暂无掷骰记录。可在上方投掷，或在「角色卡」内点击技能/武器直接一键掷骰。
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {visibleLog.slice(0, 25).map((r) => {
              const borderCol =
                r.critType === "crit_success"
                  ? "rgba(46, 229, 157, 0.55)"
                  : r.critType === "crit_fail" || r.critType === "crit_injury"
                    ? "rgba(255, 42, 60, 0.65)"
                    : "var(--border)";
              return (
                <div
                  key={r.id}
                  style={{
                    padding: "6px 8px",
                    borderRadius: 6,
                    background: "var(--bg-input)",
                    border: `1px solid ${borderCol}`,
                  }}
                >
                  <div className="row-between">
                    <div className="row" style={{ gap: 5 }}>
                      <span style={{ fontWeight: 700, fontSize: 12, color: "#fff" }}>
                        {r.rollerName}
                      </span>
                      <span style={{ fontSize: 11, color: "var(--cyan)" }}>{r.label}</span>
                      {r.isSecret && <span className="badge badge-amber">暗骰</span>}
                    </div>
                    <span
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: 15,
                        fontWeight: 900,
                        color:
                          r.critType === "crit_success"
                            ? "var(--green)"
                            : r.critType === "crit_fail" || r.critType === "crit_injury"
                              ? "var(--red-bright)"
                              : "#ffb829",
                      }}
                    >
                      {r.total}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      fontFamily: "var(--font-mono)",
                      color: r.critType === "crit_injury" ? "var(--red-bright)" : "var(--text-muted)",
                      marginTop: 2,
                    }}
                  >
                    {r.detail}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
