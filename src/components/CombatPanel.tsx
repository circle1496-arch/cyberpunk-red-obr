import React, { useState } from "react";
import {
  Dices,
  Play,
  Square,
  SkipBack,
  SkipForward,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  Flame,
  Crosshair,
  Shield,
  PanelTop,
} from "lucide-react";
import { CombatState, Combatant, DamageLocation } from "../types/red";
import { calcSeriouslyWounded, getWoundState } from "../utils/redRules";
import { DamagePopover } from "./DamagePopover";

interface CombatPanelProps {
  combat: CombatState;
  playerRole: "GM" | "PLAYER";
  onAddSelectedTokens: () => Promise<void>;
  onRollAll: () => Promise<void>;
  onRollSingle: (id: string) => Promise<void>;
  onUpdateCombatant: (
    id: string,
    patch: Partial<Combatant>,
    resort?: boolean
  ) => Promise<void>;
  onRemoveCombatant: (id: string) => Promise<void>;
  onStartOrEnd: () => Promise<void>;
  onStepTurn: (delta: 1 | -1) => Promise<void>;
  onApplyDamage: (
    id: string,
    rawDamage: number,
    location: DamageLocation,
    ap: boolean
  ) => Promise<any>;
  onFocusToken: (tokenId?: string) => Promise<void>;
  onOpenHud: () => Promise<void>;
}

export const CombatPanel: React.FC<CombatPanelProps> = ({
  combat,
  playerRole,
  onAddSelectedTokens,
  onRollAll,
  onRollSingle,
  onUpdateCombatant,
  onRemoveCombatant,
  onStartOrEnd,
  onStepTurn,
  onApplyDamage,
  onFocusToken,
  onOpenHud,
}) => {
  const [expandedDamageId, setExpandedDamageId] = useState<string | null>(null);
  const [editingInitId, setEditingInitId] = useState<string | null>(null);
  const [initDraft, setInitDraft] = useState<string>("");

  const isGm = playerRole === "GM";
  const visibleCombatants = combat.combatants.filter((c) => isGm || !c.hidden);
  const activeCombatant = combat.active ? combat.combatants[combat.turnIndex] : null;
  const elapsedSeconds = Math.max(0, (combat.round - 1) * 3);

  const commitInitiativeEdit = async (c: Combatant) => {
    const val = parseInt(initDraft, 10);
    setEditingInitId(null);
    if (!Number.isFinite(val) || val === c.initiative) return;
    await onUpdateCombatant(c.id, { initiative: val, roll: undefined }, true);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* Combat Control Toolbar */}
      <div className="combat-toolbar">
        <div className="row-between">
          <div className="row">
            <button
              className={`btn btn-sm ${combat.active ? "btn-primary" : "btn-cyan"}`}
              disabled={combat.combatants.length === 0}
              onClick={onStartOrEnd}
            >
              {combat.active ? (
                <>
                  <Square size={11} /> 结束战斗
                </>
              ) : (
                <>
                  <Play size={11} /> 开始战斗
                </>
              )}
            </button>

            {combat.active && (
              <span className="round-pill" title="赛博朋克红每轮战斗为 3 秒">
                第 {combat.round} 轮 · {elapsedSeconds}s
              </span>
            )}
          </div>

          <div className="row" style={{ gap: 4 }}>
            <button
              className="btn btn-icon"
              disabled={!combat.active || combat.combatants.length === 0}
              onClick={() => onStepTurn(-1)}
              title="上一回合"
            >
              <SkipBack size={13} />
            </button>
            <button
              className="btn btn-primary btn-icon"
              disabled={combat.combatants.length === 0}
              onClick={() => onStepTurn(1)}
              title="下一回合"
            >
              <SkipForward size={13} />
            </button>
          </div>
        </div>

        <div className="row wrap">
          <button
            className="btn btn-primary btn-sm"
            disabled={combat.combatants.length === 0}
            onClick={onRollAll}
            title="按赛博朋克红规则为全员自动投掷 1d10 + REF"
          >
            <Dices size={13} /> 全员自动先攻 (1d10+REF)
          </button>

          <button
            className="btn btn-sm"
            onClick={onAddSelectedTokens}
            title="将地图上当前选中的 Token 加入战斗列表"
          >
            <Plus size={13} /> 添加选中 Token
          </button>

          <button
            className="btn btn-cyan btn-sm"
            onClick={onOpenHud}
            title="在地图顶部打开悬浮先攻顺序栏"
          >
            <PanelTop size={13} /> 顶部悬浮先攻栏
          </button>
        </div>
      </div>

      {/* Combatant List */}
      {visibleCombatants.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>
            战斗先攻列表为空
          </div>
          <div style={{ fontSize: 11 }}>
            在地图上选中 Token 点击「添加选中 Token」，右键 Token 选择「加入 RED
            战斗」，或从「角色卡」页点击剑图标加入。
          </div>
        </div>
      ) : (
        visibleCombatants.map((c) => {
          const isActive = Boolean(activeCombatant && activeCombatant.id === c.id);
          const wound = getWoundState(c.currentHp, c.maxHp);
          const swThreshold = calcSeriouslyWounded(c.maxHp);
          const isDamageOpen = expandedDamageId === c.id;

          return (
            <div
              key={c.id}
              className={`combatant-card ${isActive ? "active-turn" : ""} ${
                c.hidden ? "hidden-row" : ""
              }`}
            >
              {c.avatarUrl && (
                <div
                  className="combatant-bg"
                  style={{ backgroundImage: `url(${c.avatarUrl})` }}
                />
              )}

              <div className="combatant-inner">
                <div className="row-between">
                  {/* Left: Initiative + Avatar + Name */}
                  <div className="row" style={{ minWidth: 0, flex: 1 }}>
                    <div className="init-box" title="点击数字可手动修改先攻">
                      {editingInitId === c.id ? (
                        <input
                          type="number"
                          className="init-val"
                          autoFocus
                          value={initDraft}
                          onChange={(e) => setInitDraft(e.target.value)}
                          onBlur={() => commitInitiativeEdit(c)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitInitiativeEdit(c);
                            if (e.key === "Escape") setEditingInitId(null);
                          }}
                        />
                      ) : (
                        <button
                          className="init-val"
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            setEditingInitId(c.id);
                            setInitDraft(String(c.initiative));
                          }}
                        >
                          {c.initiative}
                        </button>
                      )}
                      <span className="init-sub">
                        {typeof c.roll === "number" ? `${c.roll}+${c.ref}` : `REF ${c.ref}`}
                      </span>
                    </div>

                    <div
                      className="avatar-thumb"
                      style={{ cursor: c.tokenId ? "pointer" : "default" }}
                      onClick={() => onFocusToken(c.tokenId)}
                      title={c.tokenId ? "点击定位地图 Token" : undefined}
                    >
                      {c.avatarUrl ? (
                        <img
                          src={c.avatarUrl}
                          alt={c.name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            borderRadius: 5,
                          }}
                        />
                      ) : (
                        c.name.slice(0, 1).toUpperCase()
                      )}
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        className="row"
                        style={{
                          gap: 4,
                          cursor: c.tokenId ? "pointer" : "default",
                        }}
                        onClick={() => onFocusToken(c.tokenId)}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 13,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            color: isActive ? "#fff" : "var(--text)",
                          }}
                        >
                          {c.name}
                        </span>
                        {c.tokenId && (
                          <Crosshair size={11} style={{ color: "var(--text-dim)", flexShrink: 0 }} />
                        )}
                      </div>

                      <div className="row wrap" style={{ gap: 4, marginTop: 2 }}>
                        {isActive && <span className="badge badge-red">当前行动</span>}
                        {wound === "seriously_wounded" && (
                          <span className="badge badge-amber" title={`HP < ${swThreshold}`}>
                            重伤 -2
                          </span>
                        )}
                        {wound === "mortally_wounded" && (
                          <span className="badge badge-red">濒死</span>
                        )}
                        <span className="badge badge-muted">
                          <Shield size={9} /> 头{c.headSp} / 躯{c.bodySp}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Action Buttons */}
                  <div className="row" style={{ gap: 2, flexShrink: 0 }}>
                    <button
                      className="btn btn-ghost btn-icon"
                      title={`重投先攻 (1d10 + REF ${c.ref})`}
                      onClick={() => onRollSingle(c.id)}
                    >
                      <Dices size={13} />
                    </button>
                    <button
                      className={`btn btn-icon ${isDamageOpen ? "btn-primary" : "btn-ghost"}`}
                      title="受击伤害 / 护甲削减结算"
                      onClick={() => setExpandedDamageId(isDamageOpen ? null : c.id)}
                    >
                      <Flame size={13} />
                    </button>
                    {isGm && (
                      <button
                        className="btn btn-ghost btn-icon"
                        title={c.hidden ? "对玩家显示" : "对玩家隐藏"}
                        onClick={() => onUpdateCombatant(c.id, { hidden: !c.hidden })}
                      >
                        {c.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    )}
                    <button
                      className="btn btn-ghost btn-icon"
                      title="移出战斗"
                      onClick={() => onRemoveCombatant(c.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* HP Bar Row */}
                <div className="row" style={{ gap: 8 }}>
                  <div className="hp-track" style={{ flex: 1 }}>
                    <div
                      className={`hp-fill ${wound}`}
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (c.currentHp / Math.max(1, c.maxHp)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      color: "var(--text-muted)",
                      minWidth: 68,
                      textAlign: "right",
                    }}
                  >
                    HP <strong style={{ color: "#fff" }}>{c.currentHp}</strong>/{c.maxHp}
                  </span>
                </div>

                {/* Inline Damage / Ablation Panel */}
                {isDamageOpen && (
                  <DamagePopover
                    currentHp={c.currentHp}
                    maxHp={c.maxHp}
                    headSp={c.headSp}
                    headMaxSp={c.headMaxSp}
                    bodySp={c.bodySp}
                    bodyMaxSp={c.bodyMaxSp}
                    onApplyDamage={(raw, loc, ap) => onApplyDamage(c.id, raw, loc, ap)}
                    onHeal={(amt) =>
                      onUpdateCombatant(c.id, {
                        currentHp: Math.min(c.maxHp, c.currentHp + amt),
                      })
                    }
                    onRepairArmor={() =>
                      onUpdateCombatant(c.id, {
                        headSp: c.headMaxSp,
                        bodySp: c.bodyMaxSp,
                      })
                    }
                    onClose={() => setExpandedDamageId(null)}
                  />
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
