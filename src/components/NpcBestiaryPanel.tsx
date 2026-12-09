import React, { useState } from "react";
import { Swords, UserPlus, Shield } from "lucide-react";
import { findBestiaryEntries, BestiaryEntry } from "../data/redBestiary";
import { RedCharacter } from "../types/red";
import { ARMOR_RULE_TABLE } from "../data/redWikiData";
import { EQUIPMENT_REFERENCE, WEAPON_CATALOG } from "../data/redEquipment";
import { NET_CATALOG } from "../data/netCatalog";

interface NpcBestiaryPanelProps {
  onImportCharacter: (char: RedCharacter) => Promise<void>;
  onAddToCombat: (char: RedCharacter) => Promise<void>;
  isGm: boolean;
}

export const NpcBestiaryPanel: React.FC<NpcBestiaryPanelProps> = ({
  onImportCharacter,
  onAddToCombat,
  isGm,
}) => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"npc" | "weapons" | "armor" | "gear" | "defense">("npc");
  const [tierFilter, setTierFilter] = useState<string>("all");

  const filtered = findBestiaryEntries(search).filter(({ entry }) => tierFilter === "all" || entry.tier === tierFilter);
  const query = search.trim().toLowerCase();
  const weapons = WEAPON_CATALOG.filter((w) => `${w.name} ${w.skill} ${w.notes}`.toLowerCase().includes(query));
  const armor = ARMOR_RULE_TABLE.filter((a) => a.name.toLowerCase().includes(query));
  const gear = EQUIPMENT_REFERENCE.filter(([name, , detail]) => `${name} ${detail}`.toLowerCase().includes(query));
  const defenses = NET_CATALOG.defenses.filter((d) => `${d.name} ${d.description}`.toLowerCase().includes(query));
  const counts = { npc: filtered.length, weapons: weapons.length, armor: armor.length, gear: gear.length, defense: defenses.length };

  const handleQuickCombat = async (entry: BestiaryEntry) => {
    const npc = entry.build();
    await onAddToCombat(npc);
  };

  const handleImportToRoster = async (entry: BestiaryEntry) => {
    const npc = entry.build();
    await onImportCharacter(npc);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="row wrap">
        {([ ["npc", "NPC 模板"], ["weapons", "武器"], ["armor", "护甲"], ["gear", "装备"], ["defense", "无人机与安防"] ] as const).map(([id, label]) => (
          <button key={id} className={`btn btn-sm ${category === id ? "btn-primary" : ""}`} onClick={() => setCategory(id)}>{label}</button>
        ))}
      </div>
      <div className="row">
        <input
          className="input"
          aria-label="搜索图鉴"
          placeholder="搜索当前分类..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {category === "npc" && <select
          className="select"
          style={{ width: 96 }}
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
        >
          <option value="all">全部等级</option>
              <option value="Mook">杂兵/机械</option>
          <option value="Lieutenant">精英</option>
          <option value="Mini-Boss">强敌</option>
          <option value="Boss">头目</option>
        </select>}
      </div>

      {counts[category] === 0 && <div className="empty-state">没有匹配的条目。</div>}
      {category === "weapons" && weapons.map((w) => (
        <div key={w.id} className="card"><div className="row-between"><strong>{w.name}</strong><span className="badge badge-cyan">{w.damage} · ROF {w.rof}</span></div><div style={{ fontSize: 11, color: "var(--text-muted)" }}>{w.skill} · 弹容量 {w.ammo || "—"} · {w.cost} · {w.notes || "标准武器"}</div></div>
      ))}
      {category === "armor" && armor.map((a) => (
        <div key={a.name} className="card"><div className="row-between"><strong>{a.name}</strong><span className="badge badge-cyan">SP {a.sp}</span></div><div style={{ fontSize: 11, color: "var(--text-muted)" }}>{a.penalty} · {a.cost}</div></div>
      ))}
      {category === "gear" && gear.map(([name, cost, detail]) => (
        <div className="card reference-stack" key={name}>
          <div className="row-between wrap"><strong>{name}</strong><span>{cost} eb</span></div>
          <p className="reference-meta">{detail}</p>
        </div>
      ))}
      {category === "defense" && defenses.map((entry) => (
        <div className="card reference-stack" key={entry.name}>
          <strong>{entry.name}</strong><p>{entry.description}</p><p className="reference-meta">{entry.data}</p>
        </div>
      ))}
      {category === "npc" && filtered.map(({ entry, sample }) => {
        const tierBadge =
          entry.tier === "Boss"
            ? "badge-red"
            : entry.tier === "Mini-Boss"
            ? "badge-amber"
            : entry.tier === "Lieutenant"
            ? "badge-cyan"
            : "badge-muted";

        return (
          <div
            key={entry.id}
            className="card"
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
          >
            <div className="row-between">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{sample.handle}</div>
                <div className="row wrap" style={{ gap: 4, marginTop: 2 }}>
                  <span className={`badge ${tierBadge}`}>{entry.tierZh}</span>
                  <span className="badge badge-muted">{entry.faction}</span>
                  <span className="badge badge-cyan">REF {sample.stats.REF}</span>
                  <span className="badge badge-muted">HP {sample.currentHp}</span>
                  <span className="badge badge-muted">
                    <Shield size={9} /> SP {sample.armor.bodySp}
                  </span>
                </div>
              </div>

              {isGm && <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                <button
                  className="btn btn-primary btn-sm"
                  title="生成实例并直接加入顶部先攻栏 (自动投 1d10+REF)"
                  onClick={() => handleQuickCombat(entry)}
                >
                  <Swords size={12} /> 参战
                </button>
                <button
                  className="btn btn-sm"
                  title="保存到角色卡库以便编辑与绑定地图 Token"
                  onClick={() => handleImportToRoster(entry)}
                >
                  <UserPlus size={12} /> 入库
                </button>
              </div>}
            </div>

            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{entry.source ? entry.summary : `插件自制 · ${entry.summary}`}</div>

            <div style={{ fontSize: 10, color: "var(--text-dim)" }}>
              武器：{sample.weapons.map((w) => `${w.name}(${w.damage})`).join(" · ")}
            </div>
          </div>
        );
      })}
    </div>
  );
};
