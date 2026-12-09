import React, { useEffect, useMemo, useState } from "react";
import { Search, X, Swords, UserPlus, Users, GripVertical, ChevronRight } from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import { usePopoverDrag } from "../hooks/usePopoverDrag";
import { RED_BESTIARY } from "../data/redBestiary";
import {
  ARMOR_RULE_TABLE,
  BODY_CRIT_INJURIES,
  HEAD_CRIT_INJURIES,
  RANGE_BANDS,
  RANGE_DV_TABLE,
} from "../data/redWikiData";
import {
  openInitiativeHud,
  openWorkbenchPanel,
  resizeFloatingPopover,
} from "../services/obrBridge";

export const QuickSearchBar: React.FC = () => {
  const suite = useRedSuite();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const { dragging, dragHandleProps } = usePopoverDrag("search", () => ({
    width: collapsed ? 76 : 316,
    height: collapsed ? 46 : window.innerHeight || 46,
  }));

  useEffect(() => {
    document.documentElement.classList.add("hud-mode");
    document.body.classList.add("hud-mode");
    return () => {
      document.documentElement.classList.remove("hud-mode");
      document.body.classList.remove("hud-mode");
    };
  }, []);

  const q = query.trim().toLowerCase();

  const isGm = suite.playerRole === "GM";

  const results = useMemo(() => {
    if (!q) return null;

    const chars = isGm
      ? suite.data.characters.filter(
          (c) => c.handle.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)
        )
      : [];

    const bestiary = RED_BESTIARY.filter((b) => {
      const sample = b.build();
      return (
        sample.handle.toLowerCase().includes(q) ||
        b.faction.toLowerCase().includes(q) ||
        b.summary.toLowerCase().includes(q)
      );
    });

    const weapons = RANGE_DV_TABLE.filter((r) => r.weapon.toLowerCase().includes(q));
    const armors = ARMOR_RULE_TABLE.filter((a) => a.name.toLowerCase().includes(q));
    const crits = [
      ...BODY_CRIT_INJURIES.map((c) => ({ ...c, loc: "身体" })),
      ...HEAD_CRIT_INJURIES.map((c) => ({ ...c, loc: "头部" })),
    ].filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.effect.toLowerCase().includes(q) ||
        String(c.roll) === q
    );

    return { chars, bestiary, weapons, armors, crits };
  }, [q, suite.data.characters]);

  const totalCount = results
    ? results.chars.length +
      results.bestiary.length +
      results.weapons.length +
      results.armors.length +
      results.crits.length
    : 0;

  useEffect(() => {
    if (collapsed) {
      resizeFloatingPopover("search", 76, 46);
    } else if (q.length > 0 && focused) {
      resizeFloatingPopover("search", 316, Math.min(420, Math.max(120, 62 + totalCount * 46)));
    } else {
      resizeFloatingPopover("search", 316, 46);
    }
  }, [collapsed, q, focused, totalCount]);

  if (collapsed) {
    return (
      <div className="search-hud-root" style={{ alignItems: "flex-end" }}>
        <div className="search-hud-box" style={{ padding: "0 6px", gap: 4 }}>
          <button
            className="search-hud-clear"
            onClick={() => setCollapsed(false)}
            title="展开 RED 快速搜索栏"
            style={{ color: "var(--cyan)" }}
          >
            <Search size={14} />
          </button>
          <button
            className={`search-hud-clear drag-handle ${dragging ? "dragging" : ""}`}
            title="按住拖动搜索栏位置"
            {...dragHandleProps}
          >
            <GripVertical size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="search-hud-root">
      <div className={`search-hud-box ${focused ? "focused" : ""}`}>
        <Search size={13} style={{ color: "var(--cyan)", flexShrink: 0 }} />
        <input
          className="search-hud-input"
          placeholder="搜索 RED 武器 / 护甲 / 致命伤 / NPC..."
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocused(true);
          }}
        />
        {query && (
          <button
            className="search-hud-clear"
            onClick={() => {
              setQuery("");
              setFocused(false);
            }}
            title="清空"
          >
            <X size={13} />
          </button>
        )}
        <button
          className="search-hud-clear"
          onClick={() => {
            setFocused(false);
            setCollapsed(true);
          }}
          title="收起搜索栏"
        >
          <ChevronRight size={14} />
        </button>
        <button
          className={`search-hud-clear drag-handle ${dragging ? "dragging" : ""}`}
          title="按住拖动搜索栏位置"
          {...dragHandleProps}
        >
          <GripVertical size={13} />
        </button>
      </div>

      {q && focused && results && (
        <div className="search-hud-dropdown">
          {totalCount === 0 ? (
            <div style={{ padding: 10, fontSize: 11, color: "var(--text-muted)", textAlign: "center" }}>
              未找到匹配「{query}」的赛博朋克红条目
            </div>
          ) : (
            <>
              {results.chars.map((c) => (
                <div
                  key={c.id}
                  className="search-hud-item"
                  onClick={() => openWorkbenchPanel("characters", { charId: c.id })}
                >
                  <div className="row-between">
                    <span style={{ fontWeight: 700, color: "#fff" }}>
                      <Users size={11} style={{ marginRight: 4, verticalAlign: "-1px" }} />
                      {c.handle}
                    </span>
                    <span className="badge badge-cyan">角色卡 · REF {c.stats.REF}</span>
                  </div>
                </div>
              ))}

              {results.bestiary.map((b) => {
                const sample = b.build();
                return (
                  <div key={b.id} className="search-hud-item">
                    <div className="row-between">
                      <span style={{ fontWeight: 700, color: "#fff" }}>{sample.handle}</span>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: "2px 6px", fontSize: 10 }}
                          onClick={async () => {
                            await suite.addCharacterToCombat(b.build());
                            await openInitiativeHud();
                          }}
                        >
                          <Swords size={10} /> 参战
                        </button>
                        <button
                          className="btn btn-sm"
                          style={{ padding: "2px 6px", fontSize: 10 }}
                          onClick={() => suite.upsertCharacter(b.build())}
                        >
                          <UserPlus size={10} /> 入库
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                      HP {sample.currentHp} · SP {sample.armor.bodySp} · REF {sample.stats.REF}
                    </div>
                  </div>
                );
              })}

              {results.weapons.map((w) => (
                <div key={w.weapon} className="search-hud-item">
                  <div style={{ fontWeight: 700, color: "var(--cyan)" }}>{w.weapon} 射程 DV</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "var(--font-mono)", marginTop: 2 }}>
                    {RANGE_BANDS.map((band, i) =>
                      w.dvs[i] !== null ? `${band}:${w.dvs[i]}` : null
                    )
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              ))}

              {results.armors.map((a) => (
                <div key={a.name} className="search-hud-item">
                  <div className="row-between">
                    <span style={{ fontWeight: 700, color: "#fff" }}>{a.name}</span>
                    <span className="badge badge-cyan">SP {a.sp}</span>
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                    惩罚: {a.penalty} · 参考价: {a.cost}
                  </div>
                </div>
              ))}

              {results.crits.slice(0, 8).map((c) => (
                <div key={`${c.loc}_${c.roll}`} className="search-hud-item">
                  <div className="row-between">
                    <span style={{ fontWeight: 700, color: "var(--red-bright)" }}>
                      [{c.loc} {c.roll}] {c.name}
                    </span>
                    <span style={{ fontSize: 10, color: "var(--cyan)" }}>{c.fix}</span>
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                    {c.effect}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};
