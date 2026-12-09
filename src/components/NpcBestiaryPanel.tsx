import React, { useState } from "react";
import { Swords, UserPlus, Shield } from "lucide-react";
import { RED_BESTIARY, BestiaryEntry } from "../data/redBestiary";
import { RedCharacter } from "../types/red";

interface NpcBestiaryPanelProps {
  onImportCharacter: (char: RedCharacter) => Promise<void>;
  onAddToCombat: (char: RedCharacter) => Promise<void>;
  onLog: (msg: string) => void;
}

export const NpcBestiaryPanel: React.FC<NpcBestiaryPanelProps> = ({
  onImportCharacter,
  onAddToCombat,
  onLog,
}) => {
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<string>("all");

  const filtered = RED_BESTIARY.filter((entry) => {
    if (tierFilter !== "all" && entry.tier !== tierFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const preview = entry.build();
      return (
        preview.handle.toLowerCase().includes(q) ||
        entry.faction.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleQuickCombat = async (entry: BestiaryEntry) => {
    const npc = entry.build();
    await onAddToCombat(npc);
    onLog(`已从图鉴生成「${npc.handle}」并加入顶部先攻栏`);
  };

  const handleImportToRoster = async (entry: BestiaryEntry) => {
    const npc = entry.build();
    await onImportCharacter(npc);
    onLog(`已将「${npc.handle}」导入角色卡库`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="row">
        <input
          className="input"
          placeholder="搜索敌人名 / 阵营 / 装备..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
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
        </select>
      </div>

      {filtered.map((entry) => {
        const sample = entry.build();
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

              <div className="row" style={{ gap: 4, flexShrink: 0 }}>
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
              </div>
            </div>

            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{entry.summary}</div>

            <div style={{ fontSize: 10, color: "var(--text-dim)" }}>
              武器：{sample.weapons.map((w) => `${w.name}(${w.damage})`).join(" · ")}
            </div>
          </div>
        );
      })}
    </div>
  );
};
