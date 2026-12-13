import {labels} from "../utils/conditions"
import {useSharedRoster} from "../hooks/useSharedRoster"
import {openQuickTokenPopover} from "../services/obrBridge"
import OBR from "@owlbear-rodeo/sdk"
import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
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

const HUD_EXPANDED_HEIGHT = 200;
const HUD_COLLAPSED_HEIGHT = 50;

function HudPortrait({ src, name }: { src?: string; name: string }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!src || state !== "loading") return;
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [src, state, attempt]);

  return (
    <>
      {state !== "loaded" && <div className="hud-portrait-fallback">{name.slice(0, 2)}</div>}
      {src && state !== "failed" && (
        <img key={attempt} src={src} alt={name} className="hud-portrait-img"
          style={{ display: state === "loaded" ? undefined : "none" }}
          onLoad={() => setState("loaded")} onError={() => setState("failed")} />
      )}
      {src && (state === "failed" || (slow && state === "loading")) && (
        <button className="hud-portrait-retry" title="重试加载头像" aria-label={`重试加载 ${name} 的头像`}
          onClick={(event) => {
            event.stopPropagation();
            setState("loading");
            setSlow(false);
            setAttempt((value) => value + 1);
          }}>
          ↻
        </button>
      )}
    </>
  );
}

export const InitiativeHud: React.FC = () => {
  const suite = useRedSuite();
  const [collapsed, setCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState("");
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  const { dragging, dragHandleProps } = usePopoverDrag("hud", () => ({
    width: window.innerWidth || 620,
    height: collapsed ? HUD_COLLAPSED_HEIGHT : HUD_EXPANDED_HEIGHT,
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
    await resizeFloatingPopover(
      "hud",
      undefined,
      next ? HUD_COLLAPSED_HEIGHT : HUD_EXPANDED_HEIGHT
    );
  };

  const gm=suite.playerRole==="GM"
  const shared=useSharedRoster(suite.ready&&suite.isObr&&!gm,gm)
  const turn=suite.data.combat
  const actor=turn.active?turn.combatants[turn.turnIndex]:undefined
  const mine=Boolean(!gm&&actor&&!actor.hidden&&shared.characters.some(c=>c.id===actor.characterId&&c.editorPlayerId===OBR.player.id))
  const [sound,toggleSound]=useState(false)
  const audio=React.useRef<AudioContext>()
  useEffect(()=>{
    const ctx=audio.current
    if(!mine||!sound||!ctx)return
    const tone=ctx.createOscillator(),volume=ctx.createGain()
    volume.gain.setValueAtTime(.06,ctx.currentTime)
    volume.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.24)
    tone.connect(volume).connect(ctx.destination);tone.start();tone.stop(ctx.currentTime+.25)
  },[mine,actor?.id,turn.round,sound])
  if (!suite.ready) return null;

  const { combat } = suite.data;
  const isGm = suite.playerRole === "GM";
  const visibleCombatants = combat.combatants.filter((c) => isGm || !c.hidden);
  const activeCombatant = combat.active ? combat.combatants[combat.turnIndex] : null;
  const tokenAvatarMap = new Map<string, string>();
  for (const t of suite.sceneTokens) {
    if (t.imageUrl) tokenAvatarMap.set(t.id, t.imageUrl);
  }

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
        {!gm&&<button className="hud-icon-btn" title="切换行动提示音" onClick={()=>{audio.current??=new AudioContext();void audio.current.resume();toggleSound(!sound)}}>{sound?"♫":"静"}</button>}
        <button
          className="hud-icon-btn"
          onClick={toggleCollapse}
          title={collapsed ? "展开先攻顺序" : "折叠先攻顺序"}
        >
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>

        {isGm ? (
          <>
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
                <span>第 {combat.round} 轮 · {(combat.round-1)*3}s · 下一回合</span>
              </button>
            )}

            <button
              className="hud-pill hud-pill-red"
              disabled={visibleCombatants.length === 0}
              onClick={suite.rollAllInitiatives}
              title="全员自动投掷 1d10 + REF 先攻并排序"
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
          </>
        ) : (
          <div className="hud-pill hud-pill-clear" style={{ cursor: "default" }}>
            <Swords size={13} />
            <span>
              {combat.active ? `${mine?"轮到你":"战斗中"} · 第 ${combat.round} 轮 · ${(combat.round-1)*3}s` : "先攻顺序"}
            </span>
          </div>
        )}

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
            visibleCombatants.map((c, idx) => {
              const isActive = Boolean(activeCombatant && activeCombatant.id === c.id);
              const wound = getWoundState(c.currentHp, c.maxHp);
              const hpPct = Math.max(
                0,
                Math.min(100, (c.currentHp / Math.max(1, c.maxHp)) * 100)
              );
              const rollNum = typeof c.roll === "number" ? c.roll : 0;
              const showExactHp = isGm || !c.isNpc;

              return (
                <div
                  key={c.id}
                  draggable={isGm}
                  onDragStart={(e) => {
                    if (!isGm) return;
                    setDraggingCardId(c.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", c.id);
                  }}
                  onDragOver={(e) => {
                    if (!isGm || !draggingCardId || draggingCardId === c.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDragOverCardId(c.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverCardId === c.id) setDragOverCardId(null);
                  }}
                  onDrop={async (e) => {
                    if (!isGm) return;
                    e.preventDefault();
                    const fromId =
                      draggingCardId || e.dataTransfer.getData("text/plain");
                    setDraggingCardId(null);
                    setDragOverCardId(null);
                    if (fromId && fromId !== c.id) {
                      await suite.reorderCombatants(fromId, c.id);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggingCardId(null);
                    setDragOverCardId(null);
                  }}
                  className={`hud-card ${mine&&isActive?"my-turn":""} ${isActive ? "hud-card-active" : ""} ${
                    c.hidden ? "hud-card-hidden" : ""
                  } ${dragOverCardId === c.id ? "hud-card-drop-target" : ""}`}
                >
                  {/* Top Portrait Area */}
                  <div
                    className="hud-portrait-wrap"
                    onClick={() => suite.focusTokenOnMap(c.tokenId)}
                    title={
                      showExactHp
                        ? `${c.name} · HP ${c.currentHp}/${c.maxHp} · 头${c.headSp}/躯${c.bodySp}（点击定位${
                            isGm ? "，可左右拖动换位" : ""
                          }）`
                        : `${c.name}（点击定位）`
                    }
                  >
                    {(() => {
                      const avatarSrc =
                        (c.tokenId ? tokenAvatarMap.get(c.tokenId) : undefined) || c.avatarUrl;
                      return <HudPortrait key={avatarSrc || ""} src={avatarSrc} name={c.name} />;
                    })()}

                    {/* Top-left +REF badge */}
                    <span className="hud-ref-badge" title={`反应 REF +${c.ref}`}>
                      +{c.ref}
                    </span>

                    {/* GM hover controls: single re-roll + left/right order buttons */}
                    {isGm && (
                      <>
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

                        <div
                          className="hud-order-controls"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            className="hud-order-btn"
                            disabled={idx === 0}
                            title="左移一位"
                            onClick={() => suite.moveCombatantBy(c.id, -1)}
                          >
                            <ChevronLeft size={11} />
                          </button>
                          <button
                            className="hud-order-btn"
                            disabled={idx === visibleCombatants.length - 1}
                            title="右移一位"
                            onClick={() => suite.moveCombatantBy(c.id, 1)}
                          >
                            <ChevronRight size={11} />
                          </button>
                        </div>
                      </>
                    )}

                    {c.tokenId&&<button className="condition-strip" title={labels(suite.data,c.tokenId,c.currentHp,c.maxHp).map(l=>l.text).join(" · ")||"管理状态"}
                     onClick={e=>{e.stopPropagation();if(isGm)void openQuickTokenPopover("quick-status",c.tokenId!)}}>
                     {labels(suite.data,c.tokenId,c.currentHp,c.maxHp).map(l=><span key={l.text} style={{color:l.color}}>{l.text}</span>)}{isGm&&<span>＋</span>}</button>}
                    {/* HP pill overlaid above mini HP bar (GM sees all, players see PCs only) */}
                    {showExactHp && (
                      <div className={`hud-hp-pill hud-hp-${wound}`}>
                        {c.currentHp}/{c.maxHp}
                      </div>
                    )}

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
                    {isGm && editingId === c.id ? (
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
                        style={{ cursor: isGm ? "pointer" : "default" }}
                        title={isGm ? "点击手动修改先攻数值" : undefined}
                        onClick={() => {
                          if (!isGm) return;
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
