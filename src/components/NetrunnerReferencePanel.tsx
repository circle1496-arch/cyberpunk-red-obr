import {matches as find} from "../utils/search"
import { useState } from "react";
import { NET_CATALOG } from "../data/netCatalog";

const SECTIONS = [
  ["flow", "流程与动作"], ["programs", "程序"], ["ice", "黑冰与使魔"],
  ["hardware", "赛博碟板"], ["defenses", "防御系统"],
] as const;

const ACTIONS = [
  ["扫描仪", "用一个肉身动作查找现实中的接入点。"],
  ["后门", "超过密码的 DV。已知密码可以直接通过。"],
  ["匿迹斗篷", "隐藏网行痕迹。后续探路者需要超过你的判定结果。"],
  ["控制", "超过节点 DV 后取得控制。操作所连设备另花动作，同一节点每回合只能激活一次。"],
  ["目递", "识别文件内容与价值。有 DV 时须超过该值。"],
  ["探路者", "查明前方楼层和障碍。判定可见范围受障碍 DV 限制。"],
  ["遁走", "每回合一次，交互界面 + 1d10 对抗黑冰 PER + 1d10。成功可移入相邻层，仍需处理挡路的障碍。"],
  ["病毒", "抵达底层后可留下持久改动。由 GM 设定 DV 和所需动作，清除 DV 等于植入结果。"],
  ["电火花", "交互界面 + 1d10 对抗目标 DEF 或交互界面 + 1d10。命中造成 1d6 REZ 或脑损伤。"],
];

export function NetrunnerReferencePanel() {
  const [section, setSection] = useState<(typeof SECTIONS)[number][0]>("flow");
  const [query, setQuery] = useState("");
  const matches = (...fields: string[]) => find(query,...fields);
  const programs = section === "ice" ? NET_CATALOG.ice : NET_CATALOG.programs;
  const entries = programs.filter((p) => matches(p.name, p.kind, p.effect));
  const equipment = (section === "defenses" ? NET_CATALOG.defenses : NET_CATALOG.hardware)
    .filter((p) => matches(p.name, p.description));

  return (
    <section className="reference-stack" aria-label="网行者速查">
      <div className="row wrap">
        {SECTIONS.map(([id, label]) => (
          <button key={id} className={`btn btn-sm ${section === id ? "btn-primary" : ""}`}
            aria-pressed={section === id} onClick={() => { setSection(id); setQuery(""); }}>
            {label}
          </button>
        ))}
      </div>
      {(
        <input className="input" aria-label="搜索网行资料" placeholder="搜索名称、类别或效果"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      )}
      {section === "flow" && (
        <>
          <div className="card reference-stack">
            <strong>接入 → 探索 → 安全脱出</strong>
            <p>接入需要交互界面、赛博碟板和接入点。默认距离 6 米／码且无墙阻隔。接入和安全脱出各花一个网行动作。</p>
            <p>每回合保留移动动作，另选一个肉身动作或一组网行动作。交互界面等级 1–3／4–6／7–9／10 分别对应 2／3／4／5 个网行动作。</p>
            <p>网内移动和复制文件免费。非安全脱出会触发遇过且尚未扫除的敌对黑冰效果。</p>
          </div>
          <div className="card reference-stack">
            <strong>交互界面能力</strong>
            <p>通常掷交互界面等级 + 1d10，结果须超过 DV。除扫描仪外，使用能力至少花一个网行动作。</p>
            {ACTIONS.filter(a=>matches(...a)).map(([name, detail]) => <p key={name}><strong>{name}：</strong>{detail}</p>)}
          </div>
          <div className="card reference-stack">
            <strong>网战与程序</strong>
            <p>程序攻击用交互界面 + ATK + 1d10，黑冰攻击用 ATK + 1d10。目标用交互界面或 DEF + 1d10 防御。</p>
            <p>遭遇潜伏黑冰先比较交互界面 + 速度加成 + 1d10 与 SPD + 1d10。黑冰获胜时立即生效，随后黑冰加入先攻序列首位。此处是桌面网战规则。</p>
            <p>激活或停用各花一个网行动作。每个副本每轮只能激活一次，攻击程序用完自动停用。REZ 归零后可停用再激活，已销毁程序须重新购置。</p>
          </div>
        </>
      )}
      {section === "hardware" && !query.trim() && (
        <div className="card reference-stack">
          <strong>赛博碟板和扩展</strong>
          <p>劣质 5 槽（100 eb），标准 7 槽（500 eb），优秀 9 槽（1,000 eb）。一般程序和硬件各占 1 槽，黑冰占 2 槽。</p>
          <p>附甲式接入套装（1,000 eb）为头部和躯干提供 SP11，并增加 1 个专用硬件槽。手臂型碟板改造（500 eb）增加 1 个程序或硬件槽。</p>
        </div>
      )}
      {section === "ice" && (!query.trim() || matches("使魔", "小恶魔", "Imp", "炎魔伊弗利特", "Efreet", "巴隆男爵", "Balron")) && (
        <div className="card reference-stack">
          <strong>使魔</strong>
          <p>使魔负责通过控制节点操作现实防御，不能安装到赛博碟板。普通黑冰占两个插槽。</p>
          {matches("使魔", "小恶魔", "Imp") && <p>小恶魔（Imp）· REZ 15 · 交互界面 3 · 网行动作 2 · 战力 14</p>}
          {matches("使魔", "炎魔伊弗利特", "Efreet") && <p>炎魔伊弗利特（Efreet）· REZ 25 · 交互界面 4 · 网行动作 3 · 战力 14</p>}
          {matches("使魔", "巴隆男爵", "Balron") && <p>巴隆男爵（Balron）· REZ 30 · 交互界面 7 · 网行动作 4 · 战力 14</p>}
        </div>
      )}
      {(section === "programs" || section === "ice") && entries.map((p) => (
        <div className="card reference-stack" key={p.name}>
          <div className="row-between wrap"><strong>{p.name}</strong><span>{p.price}</span></div>
          <div className="reference-meta">{p.kind} · {"per" in p ? `PER ${p.per} · SPD ${p.speed} · ` : ""}ATK {p.atk} · DEF {p.defense} · REZ {p.rez}</div>
          <p>{p.effect}</p>
        </div>
      ))}
      {(section === "defenses" || section === "hardware") && equipment.map((p) => (
        <div className="card reference-stack" key={p.name}>
          <div className="row-between wrap"><strong>{p.name}</strong>{"price" in p && <span>{p.price}</span>}</div>
          <p>{p.description}</p>
          {"data" in p && <p className="reference-meta">{p.data}</p>}
        </div>
      ))}
      {(section === "programs" || section === "ice" ? entries.length === 0 &&
        !(section === "ice" && matches("使魔", "小恶魔", "Imp", "炎魔伊弗利特", "Efreet", "巴隆男爵", "Balron")) :
        section !== "flow" && equipment.length === 0) && <p>没有匹配的网行资料。</p>}
      <small className="reference-meta">资料来源：核心规则书第 196–218 页、网行速查表。</small>
    </section>
  );
}
