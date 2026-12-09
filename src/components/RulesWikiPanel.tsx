import React, { useState } from "react";
import { Dices } from "lucide-react";
import {
  ARMOR_RULE_TABLE,
  BODY_CRIT_INJURIES,
  CriticalInjuryEntry,
  HEAD_CRIT_INJURIES,
  RANGE_BANDS,
  RANGE_DV_TABLE,
} from "../data/redWikiData";

type WikiSubTab = "range" | "crit" | "armor" | "formulas";

export const RulesWikiPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<WikiSubTab>("range");
  const [critTarget, setCritTarget] = useState<"body" | "head">("body");
  const [rolledCrit, setRolledCrit] = useState<{
    d1: number;
    d2: number;
    entry: CriticalInjuryEntry;
  } | null>(null);

  const rollCriticalInjury = () => {
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const table = critTarget === "body" ? BODY_CRIT_INJURIES : HEAD_CRIT_INJURIES;
    const entry = table.find((e) => e.roll === total) || table[0];
    setRolledCrit({ d1, d2, entry });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="row wrap">
        <button
          className={`btn btn-sm ${subTab === "range" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("range")}
        >
          射程 DV 表
        </button>
        <button
          className={`btn btn-sm ${subTab === "crit" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("crit")}
        >
          致命伤 (2d6)
        </button>
        <button
          className={`btn btn-sm ${subTab === "armor" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("armor")}
        >
          护甲 SP 表
        </button>
        <button
          className={`btn btn-sm ${subTab === "formulas" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("formulas")}
        >
          核心公式
        </button>
      </div>

      {/* 1. Weapon Range DV Table */}
      {subTab === "range" && (
        <div className="card" style={{ padding: 8, overflowX: "auto" }}>
          <div className="card-title">单发射击射程 DV 表（核心规则 p.173）</div>
          <table className="wiki-table">
            <thead>
              <tr>
                <th>武器类型</th>
                {RANGE_BANDS.map((b) => (
                  <th key={b}>{b}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RANGE_DV_TABLE.map((row) => (
                <tr key={row.weapon}>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{row.weapon}</td>
                  {row.dvs.map((dv, idx) => (
                    <td
                      key={idx}
                      style={{
                        textAlign: "center",
                        fontFamily: "var(--font-mono)",
                        color:
                          dv === null
                            ? "var(--text-dim)"
                            : dv <= 15
                            ? "var(--green)"
                            : dv <= 20
                            ? "var(--amber)"
                            : "var(--red-bright)",
                      }}
                    >
                      {dv ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 6 }}>
            注：单发命中条件为「1d10 + REF + 武器技能 &gt; 目标 DV」（严格大于）。REF ≥ 8 可主动使用闪避对抗远程攻击。
          </div>
        </div>
      )}

      {/* 2. Critical Injuries + 2d6 Roller */}
      {subTab === "crit" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="row-between">
              <div className="row">
                <button
                  className={`btn btn-sm ${critTarget === "body" ? "btn-cyan" : ""}`}
                  onClick={() => {
                    setCritTarget("body");
                    setRolledCrit(null);
                  }}
                >
                  身体致命伤
                </button>
                <button
                  className={`btn btn-sm ${critTarget === "head" ? "btn-cyan" : ""}`}
                  onClick={() => {
                    setCritTarget("head");
                    setRolledCrit(null);
                  }}
                >
                  头部致命伤
                </button>
              </div>
              <button className="btn btn-primary btn-sm" onClick={rollCriticalInjury}>
                <Dices size={12} /> 投掷 2d6 抽伤
              </button>
            </div>

            {rolledCrit && (
              <div className="damage-box">
                <div style={{ fontWeight: 800, color: "var(--red-bright)", fontSize: 13 }}>
                  2d6 = {rolledCrit.d1}+{rolledCrit.d2} = {rolledCrit.entry.roll} →{" "}
                  {rolledCrit.entry.name}
                </div>
                <div style={{ fontSize: 12 }}>
                  额外造成 <strong>5 点无视护甲伤害</strong>；{rolledCrit.entry.effect}
                </div>
                <div style={{ fontSize: 11, color: "var(--cyan)" }}>
                  处理方式：{rolledCrit.entry.fix}
                </div>
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 8 }}>
            <div className="card-title">
              {critTarget === "body" ? "身体致命伤速查表 (p.187)" : "头部致命伤速查表 (p.188)"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {(critTarget === "body" ? BODY_CRIT_INJURIES : HEAD_CRIT_INJURIES).map((item) => (
                <div
                  key={item.roll}
                  style={{
                    padding: "5px 7px",
                    background: "var(--bg-input)",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                  }}
                >
                  <div className="row-between">
                    <span style={{ fontWeight: 700, fontSize: 12 }}>
                      <span style={{ color: "var(--amber)", marginRight: 6 }}>
                        [{item.roll}]
                      </span>
                      {item.name}
                    </span>
                    <span style={{ fontSize: 10, color: "var(--cyan)" }}>{item.fix}</span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    {item.effect}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Armor Table */}
      {subTab === "armor" && (
        <div className="card" style={{ padding: 8 }}>
          <div className="card-title">官方护甲与属性惩罚表（核心规则 p.96）</div>
          <table className="wiki-table">
            <thead>
              <tr>
                <th>护甲类型</th>
                <th>SP</th>
                <th>穿戴惩罚</th>
                <th>参考价</th>
              </tr>
            </thead>
            <tbody>
              {ARMOR_RULE_TABLE.map((a) => (
                <tr key={a.name}>
                  <td style={{ fontWeight: 600 }}>{a.name}</td>
                  <td style={{ fontFamily: "var(--font-mono)", color: "var(--cyan)", textAlign: "center" }}>
                    {a.sp}
                  </td>
                  <td style={{ color: a.penalty === "无" ? "var(--green)" : "var(--amber)" }}>
                    {a.penalty}
                  </td>
                  <td style={{ fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                    {a.cost}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. Core Formulas */}
      {subTab === "formulas" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">赛博朋克红核心速查公式</div>
          <div className="formula-item">
            <strong>技能检定：</strong>1d10 + 属性 + 技能 &gt; 目标 DV（掷出 10 爆骰加掷 1d10，掷出 1 倒扣 1d10）
          </div>
          <div className="formula-item">
            <strong>战斗先攻（本插件简化版）：</strong>1d10 + REF，每轮战斗时间为 3 秒
          </div>
          <div className="formula-item">
            <strong>最大生命值：</strong>10 + 5 × ceil((BODY + WILL) / 2)
          </div>
          <div className="formula-item">
            <strong>重伤状态（Seriously Wounded）：</strong>HP 低于「最大 HP ÷ 2 向上取整」时，所有行动 -2
          </div>
          <div className="formula-item">
            <strong>濒死状态（Mortally Wounded）：</strong>HP 降至 0 时，所有行动 -4，每回合需投 1d10 严格小于 BODY（死亡豁免），且每回合惩罚 +1
          </div>
          <div className="formula-item">
            <strong>护甲穿透与削减：</strong>伤害 &gt; SP 时穿透造成 (伤害 - SP) 伤害，该部位 SP -1（穿甲弹 -2）；瞄准头部穿透伤害 ×2
          </div>
          <div className="formula-item">
            <strong>致命伤触发：</strong>任意伤害骰中出现 2 个及以上「6」时，额外造成 5 点无视护甲伤害并抽 1 项 2d6 致命伤
          </div>
        </div>
      )}
    </div>
  );
};
