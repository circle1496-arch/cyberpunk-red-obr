import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Swords,
  Zap,
  X,
  Dices,
  Plus,
  GripVertical,
} from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import { usePopoverDrag } from "../hooks/usePopoverDrag";
import { closeInitiativeHud, resizeFloatingPopover } from "../services/obrBridge";
import { getWoundState } from "../utils/redRules";
import { Combatant } from "../types/red";

export const InitiativeHud: React.FC = () => {
  const suite = useRedSuite();
  const [collapsed, setCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState("");

  const { dragging, dragHandleProps } = usePopoverDrag("hud", () => ({
    width: window.innerWidth || 620,
    height: collapsed ? 50 : 186,
  }));

  useEffect(() => {
    document.documentElement.classList.add("hud-mode");
    document.body.classList.add("hud-mode");
    return () => {
      document.documentElement.classList.remove("hud-mode");
      document.body.classList.remove("hud-mode");
    };
  }, []);

  const toggleCollapse = async () => {
    const next = !collapsed;
    setCollapsed(next);
    await resizeFloatingPopover("hud", undefined, next ? 50 : 186);
  };

  if (!suite.ready) return null;

  const { combat } = suite.data;
  const isGm = suite.playerRole === "GM";
  const visibleCombatants = combat.combatants.filter((c) => isGm || !c.hidden);
  const activeCombatant = combat.active ? combat.combatants[combat.turnIndex] : null;

  const commitEdit = async (c: Combatant) => {
    const num = parseInt(draftVal, 10);
    setEditingId(null);
    if (!Number.isFinite(num) || num === c.initiative) return;
    await suite.updateCombatant(c.id, { initiative: num, roll: undefined }, true);
  };

  return (
    <div className="hud-root">
      {/* Top Control Pill Strip */}
      <div className="hud-toolbar">
        <button
          className="hud-icon-btn"
          onClick={toggleCollapse}
          title={collapsed ? "展开先攻顺序" : "折叠先攻顺序"}
        >
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>

        {!combat.active ? (
          <button
            className="hud-pill hud-pill-amber"
            disabled={visibleCombatants.length === 0}
            onClick={suite.startOrEndCombat}
            title="开始战斗并高亮首位行动角色"
          >
            <Swords size={14} />
            <span>战斗准备</span>
          </button>
        ) : (
          <button
            className="hud-pill hud-pill-amber"
            onClick={() => suite.stepTurn(1)}
            title="推进到下一位行动者"
          >
            <Swords size={14} />
            <span>第 {combat.round} 轮 · 下一回合</span>
          </button>
        )}

        <button
          className="hud-pill hud-pill-red"
          disabled={visibleCombatants.length === 0}
          onClick={suite.rollAllInitiatives}
          title="全员自动投掷 1d10 + REF 先攻"
        >
          <Zap size={14} />
          <span>突袭 / 先攻</span>
        </button>

        <button
          className="hud-pill hud-pill-clear"
          disabled={visibleCombatants.length === 0}
          onClick={suite.clearCombatants}
          title="一键清空当前先攻列表"
        >
          一键清空
        </button>

        <button
          className="hud-icon-btn"
          onClick={suite.addSelectedTokensToCombat}
          title="将地图上选中的 Token 加入先攻列表"
        >
          <Plus size={15} />
        </button>

        <button
          className={`hud-icon-btn drag-handle ${dragging ? "dragging" : ""}`}
          title="按住拖动调整悬浮窗位置"
          {...dragHandleProps}
        >
          <GripVertical size={14} />
        </button>

        <button
          className="hud-icon-btn"
          onClick={closeInitiativeHud}
          title="关闭顶部先攻悬浮窗"
        >
          <X size={14} />
        </button>
      </div>

      {/* Horizontal Portrait Strip */}
      {!collapsed && (
        <div className="hud-cards-row">
          {visibleCombatants.length === 0 ? (
            <div className="hud-empty">
              先攻列表为空 · 右键地图 Token「加入 RED 战斗」或在插件面板添加
            </div>
          ) : (
            visibleCombatants.map((c) => {
              const isActive = Boolean(activeCombatant && activeCombatant.id === c.id);
              const wound = getWoundState(c.currentHp, c.maxHp);
              const hpPct = Math.max(
                0,
                Math.min(100, (c.currentHp / Math.max(1, c.maxHp)) * 100)
              );
              const rollNum = typeof c.roll === "number" ? c.roll : 0;

              return (
                <div
                  key={c.id}
                  className={`hud-card ${isActive ? "hud-card-active" : ""} ${
                    c.hidden ? "hud-card-hidden" : ""
                  }`}
                >
                  {/* Top Portrait Area */}
                  <div
                    className="hud-portrait-wrap"
                    onClick={() => suite.focusTokenOnMap(c.tokenId)}
                    title={`${c.name} · HP ${c.currentHp}/${c.maxHp} · 头${c.headSp}/躯${c.bodySp}（点击定位）`}
                  >
                    {c.avatarUrl ? (
                      <img src={c.avatarUrl} alt={c.name} className="hud-portrait-img" />
                    ) : (
                      <div className="hud-portrait-fallback">
                        {c.name.slice(0, 2)}
                      </div>
                    )}

                    {/* Top-left +REF badge */}
                    <span className="hud-ref-badge" title={`反应 REF +${c.ref}`}>
                      +{c.ref}
                    </span>

                    {/* Hover single re-roll button */}
                    <button
                      className="hud-reroll-btn"
                      title="单人重投 1d10+REF"
                      onClick={(e) => {
                        e.stopPropagation();
                        suite.rollSingleInitiative(c.id);
                      }}
                    >
                      <Dices size={11} />
                    </button>

                    {/* Bottom Cyberpunk mini HP bar inside portrait */}
                    <div className="hud-mini-hp-track">
                      <div
                        className={`hud-mini-hp-fill ${wound}`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Bottom Initiative Score Footer */}
                  <div className="hud-card-footer">
                    {editingId === c.id ? (
                      <input
                        type="number"
                        className="hud-init-input"
                        autoFocus
                        value={draftVal}
                        onChange={(e) => setDraftVal(e.target.value)}
                        onBlur={() => commitEdit(c)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitEdit(c);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                    ) : (
                      <button
                        className="hud-init-score"
                        title="点击手动修改先攻值"
                        onClick={() => {
                          setEditingId(c.id);
                          setDraftVal(String(c.initiative));
                        }}
                      >
                        {c.initiative}
                      </button>
                    )}
                    <div className="hud-init-breakdown">
                      ({rollNum}+{c.ref})
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
