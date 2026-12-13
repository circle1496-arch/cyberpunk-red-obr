import {matches} from "../utils/search"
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

type WikiSubTab = "range" | "crit" | "armor" | "formulas" | "actions" | "healing";

export const RulesWikiPanel: React.FC = () => {
  const [query,search]=useState("")
  const [subTab, setSubTab] = useState<WikiSubTab>("range");
  const [critTarget, setCritTarget] = useState<"body" | "head">("body");
  const [rolledCrit, setRolledCrit] = useState<{
    d1: number;
    d2: number;
    entry: CriticalInjuryEntry;
  } | null>(null);

  React.useEffect(()=>search(""),[subTab,critTarget]);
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
          严重伤势 (2d6)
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
        <button className={`btn btn-sm ${subTab === "actions" ? "btn-primary" : ""}`} onClick={() => setSubTab("actions")}>战斗行动</button>
        <button className={`btn btn-sm ${subTab === "healing" ? "btn-primary" : ""}`} onClick={() => setSubTab("healing")}>伤势与治疗</button>
      </div>

      {["range","crit","armor"].includes(subTab)&&<input className="input" type="search" placeholder="在当前表内搜索…" value={query} onChange={e=>search(e.target.value)}/>}
      {subTab === "actions" && (
        <div className="card reference-stack">
          <strong>战斗与行动 · 核心规则 p.168–185</strong>
          <p>每轮约 3 秒。每回合有一次移动和一次动作，移动距离为 MOVE × 2 米／码。可把移动拆在动作前后，冲刺再获得一次移动。</p>
          <p>固定 DV 须超过。对抗检定平手由防守方获胜。REF 8+ 的目标可以尝试闪避远程攻击。</p>
          <p>瞄准射击为 ROF 1、命中 −8。瞄准头部时，穿透护甲后的伤害翻倍。</p>
          <p>近战用 DEX + 近战武器对抗 DEX + 闪避。近战武器按一半 SP（向上取整）计算，搏击照常计算 SP。</p>
          <p>掩体须完全遮挡。普通攻击打掩体时伤害扣其 HP，摧毁后可对目标射击。</p>
          <p>霰弹用 DV13 判定，对前方 6 米／码内可见目标投一次 3d6，共用伤害结果。高爆攻击通常覆盖 5 × 5 格。</p>
          <p>全自动与压制各花一次动作及 10 发弹药。全自动命中后投 2d6，乘以超过 DV 的点数，受武器倍率上限限制。</p>
          <p>压制针对 25 米／码内未掩护且可见的目标，用 REF + 全自动射击对抗 WILL + 专注，失败者下次移动须寻找掩体。</p>
        </div>
      )}
      {subTab === "healing" && (
        <div className="card reference-stack">
          <strong>死亡豁免与急救 · 核心规则 p.186–188、222–223</strong>
          <p>轻伤稳定 DV10，重伤 DV13，致命伤 DV15。用 TECH + 急救或强化急救 + 1d10，花一个动作。</p>
          <p>致命伤时动作检定 −4，MOVE −6（最低 1）。回合开始掷 1d10，加死亡豁免惩罚后必须低于 BODY。自然 10 自动失败。</p>
          <p>每次死亡豁免后惩罚 +1。致命伤期间再次被攻击造成伤害会增加惩罚并造成新的严重伤势。</p>
          <p>稳定致命伤后回到 1 HP，昏迷 1 分钟。稳定后休息一整天恢复 BODY 点 HP。</p>
          <p>紧急处理与治愈的技能、DV 和持续时间可能不同，请按严重伤势表处理。</p>
        </div>
      )}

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
              {RANGE_DV_TABLE.filter(r=>matches(query,r.weapon)).map((row) => (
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
          <div className="card-title">全自动射击 DV（核心规则 p.173）</div>
          <table className="wiki-table">
            <thead><tr><th>武器</th>{RANGE_BANDS.slice(0, 5).map((band) => <th key={band}>{band}</th>)}</tr></thead>
            <tbody>
              <tr><th>冲锋枪</th>{[20, 17, 20, 25, 30].map((dv, index) => <td key={index}>{dv}</td>)}</tr>
              <tr><th>突击步枪</th>{[22, 20, 17, 20, 25].map((dv, index) => <td key={index}>{dv}</td>)}</tr>
            </tbody>
          </table>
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
              {(critTarget === "body" ? BODY_CRIT_INJURIES : HEAD_CRIT_INJURIES).filter(r=>matches(query,r.name,r.roll,r.effect,r.fix)).map((item) => (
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
          <div className="card-title">护甲与属性惩罚（核心规则 p.97）</div>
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
              {ARMOR_RULE_TABLE.filter(r=>matches(query,...Object.values(r))).map((a) => (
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
            <strong>严重伤势触发：</strong>攻击伤害骰出现至少两个 6 时，额外造成 5 点直扣 HP 的伤害，再投相应部位的 2d6 伤势表。已有同项伤势则重骰。
          </div>
        </div>
      )}
    </div>
  );
};
