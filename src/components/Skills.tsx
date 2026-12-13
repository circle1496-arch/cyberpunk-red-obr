import { matches } from "../utils/search";
import { useState } from "react";
import { catalog, entry, modifier, abilities } from "../data/skills";
import { uid, STAT_KEYS } from "../utils/redRules";
import { rollRedCheck } from "../utils/redDice";
import { BODY_CRIT_INJURIES, HEAD_CRIT_INJURIES } from "../data/redWikiData";
import type { RedCharacter, RedSkill, DiceRollRecord } from "../types/red";

export function Skills({
  c,
  set,
  roll,
}: {
  c: RedCharacter;
  set: (c: RedCharacter) => void;
  roll: (r: DiceRollRecord) => Promise<void>;
}) {
  const [q, search] = useState(""),
    [group, filter] = useState(""),
    [extra, adjust] = useState(0);
  const known = c.skills.map(entry);
  const [filterKnown, filterKnownBy] = useState("");
  const [only, showOnly] = useState(false);
  const available = catalog.filter(
    (k) =>
      (!k.med || c.role === "Medtech") &&
      (!group || k.group === group) &&
      matches(q, k.name, k.en, k.stat, k.source, k.group),
  );
  const needed = catalog.filter(
    (k) => k.basic && (!known.includes(k) || c.skills[known.indexOf(k)].level < 2),
  );
  function add(list: typeof catalog) {
    const skills = c.skills.map((s, i) =>
      known[i] && list.includes(known[i]!) ? { ...s, level: Math.max(2, s.level) } : s,
    );
    list
      .filter((k) => !known.includes(k))
      .forEach((k) =>
        skills.push({ id: uid("sk"), name: k.name, stat: k.stat, level: k.basic ? 2 : 0 }),
      );
    set({ ...c, skills });
  }
  function patch(i: number, p: Partial<RedSkill>) {
    set({ ...c, skills: c.skills.map((s, j) => (i === j ? { ...s, ...p } : s)) });
  }
  return (
    <section className="card ops" id="skills">
      <div className="card-title">
        技能库 / {c.skills.length} 项 · 折算{" "}
        {c.skills.reduce((n, s, i) => n + s.level * (known[i]?.cost || 1), 0)} 点
      </div>
      <div>
        {abilities[c.role] || "无职业能力"} · Lv.{c.roleRank}
      </div>
      <div className="row">
        <input
          className="input"
          placeholder="技能名 / English / 属性"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select className="select" value={group} onChange={(e) => filter(e.target.value)}>
          <option value="">全部分类</option>
          {Array.from(new Set(catalog.map((k) => k.group))).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </div>
      <select
        className="select"
        aria-label="添加目录技能"
        value=""
        onChange={(e) => add(available.filter((k) => k.name === e.target.value))}
      >
        <option value="">选择技能加入 · 匹配 {available.length} 项</option>
        {available.map((k) => (
          <option key={k.name} disabled={known.includes(k)} value={k.name}>
            {known.includes(k) ? "✓ " : ""}
            {k.name} · {k.stat} ×{k.cost} {k.basic ? "★" : ""}
            {k.med ? "医专" : ""}
          </option>
        ))}
      </select>
      <div className="row wrap">
        <button
          className="btn btn-sm"
          disabled={!needed.length}
          title={needed.map((x) => x.name).join("、")}
          onClick={() => add(needed)}
        >
          补齐基础至 Lv.2 ({needed.length})
        </button>
        <button
          className="btn btn-sm"
          onClick={() =>
            set({
              ...c,
              skills: [...c.skills, { id: uid("sk"), name: "自定义", stat: "INT", level: 0 }],
            })
          }
        >
          ＋ 自定义
        </button>
      </div>
      <div className="row wrap">
        临时修正
        <input
          type="number"
          className="input input-num"
          value={extra}
          onChange={(e) => adjust(+e.target.value)}
        />
        含伤势和当前共情
      </div>
      <div className="row">
        <input
          className="input"
          type="search"
          placeholder="筛选已学技能 / 属性"
          value={filterKnown}
          onChange={(e) => filterKnownBy(e.target.value)}
        />
        <button className="btn" onClick={() => showOnly(!only)}>
          {only ? "显示全部" : "只看基础"}
        </button>
      </div>
      {c.skills.map((s, i) => {
        if (
          (only && !known[i]?.basic) ||
          !matches(filterKnown, s.name, s.stat, known[i]?.en, known[i]?.group)
        )
          return null;
        const mod = modifier(c, s) + extra;
        return (
          <div className="skill-line" key={s.id}>
            <input
              className="input"
              title={known[i]?.en || s.name}
              value={s.name}
              onChange={(e) => {
                const name = e.target.value,
                  k = catalog.find((x) => x.name === name);
                patch(i, { name, stat: k?.stat || s.stat });
              }}
            />
            <select
              className="select"
              value={s.stat}
              onChange={(e) => patch(i, { stat: e.target.value as RedSkill["stat"] })}
            >
              {STAT_KEYS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <input
              aria-label={s.name + "等级"}
              className="input"
              type="number"
              min={0}
              max={10}
              value={s.level}
              onChange={(e) =>
                patch(i, { level: Math.min(10, Math.max(0, Math.floor(+e.target.value))) })
              }
            />
            <button
              className="btn btn-sm btn-cyan"
              title={"掷 1d10 · " + s.stat + " + 等级 " + s.level + "，含修正"}
              onClick={() => roll(rollRedCheck({ rollerName: c.handle, label: s.name, modifier: mod }))}
            >
              {mod >= 0 ? "+" : ""}
              {mod} ⚄
            </button>
            <button
              className="btn btn-sm"
              aria-label="移除技能"
              onClick={() => set({ ...c, skills: c.skills.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        );
      })}
      <div className="card-title">资源与伤情</div>
      <div className="row wrap">
        幸运
        <input
          className="input input-num"
          type="number"
          value={c.currentLuck}
          onChange={(e) =>
            set({ ...c, currentLuck: Math.max(0, Math.min(c.stats.LUCK, Math.floor(+e.target.value))) })
          }
        />{" "}
        / {c.stats.LUCK}
        <button className="btn btn-sm" onClick={() => set({ ...c, currentLuck: c.stats.LUCK })}>
          恢复
        </button>
        死亡豁免惩罚
        <input
          className="input input-num"
          type="number"
          value={c.deathSavePenalty}
          onChange={(e) => set({ ...c, deathSavePenalty: Math.max(0, +e.target.value) })}
        />
      </div>
      <select
        className="select"
        value=""
        onChange={(e) => set({ ...c, criticalInjuries: [...c.criticalInjuries, e.target.value] })}
      >
        <option value="" disabled>
          记录致命伤（手动结算）
        </option>
        {[BODY_CRIT_INJURIES, HEAD_CRIT_INJURIES].map((a, i) => (
          <optgroup key={i} label={i ? "头部" : "身体"}>
            {a.map((x) => (
              <option key={x.roll}>{x.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {c.criticalInjuries.map((x, i) => (
        <button
          key={i}
          className="btn"
          onClick={() => set({ ...c, criticalInjuries: c.criticalInjuries.filter((_, j) => j !== i) })}
        >
          {x} ×
        </button>
      ))}
    </section>
  );
}
