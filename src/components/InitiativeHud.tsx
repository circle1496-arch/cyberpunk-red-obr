import { labels } from "../utils/conditions";
import { useSharedRoster } from "../hooks/useSharedRoster";
import OBR from "@owlbear-rodeo/sdk";
import React, { useEffect, useState } from "react";
import {
  ChevronsRight,
  Trash2,
  Volume2,
  VolumeX,
  Play,
  EyeOff,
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
import { closeInitiativeHud, openQuickTokenPopover, resizeFloatingPopover } from "../services/obrBridge";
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
        <img draggable={false} key={attempt} src={src} alt={name} className="hud-portrait-img"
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

function HudConditions({ list, tokenId }: { list: ReturnType<typeof labels>; tokenId?: string }) {
  // Keep a single row. Long timers and additional effects are available in the full list.
  const [expanded, setExpanded] = useState(false);
  const limit = list.length > 2 ? 4 : 5;
  const count = list.length >= 2 && list[0].text.length + list[1].text.length <= limit ? 2 : 1;
  const extra = Math.max(0, list.length - count);
  const full = list.map(l => l.text).join(" · ");
  const badge = (l: (typeof list)[number]) => (
    <span key={l.text} className="hud-effect" style={{ color: l.color }}>{l.text}</span>
  );
  const content = (
    <>
      {list.length ? list.slice(0, count).map(badge) : <span className="hud-normal">正常</span>}
      {extra > 0 && <b>+{extra}</b>}
    </>
  );
  if (tokenId) return (
    <button className="condition-strip" title={full ? full + " · 管理状态" : "管理状态"}
      onClick={() => void openQuickTokenPopover("quick-status", tokenId)}>
      {content}<Plus className="hud-status-add" size={14} />
    </button>
  );
  if (!extra) return <div className="condition-strip" title={full}>{content}</div>;
  return (
    <>
      <button className="condition-strip" title={full} aria-expanded={expanded}
        onBlur={() => setExpanded(false)} onClick={() => setExpanded(!expanded)}>
        {content}
      </button>
      {expanded && <div className="hud-effects-list">{list.map(badge)}</div>}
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

  const gm = suite.playerRole === "GM";
  const shared = useSharedRoster(suite.ready && suite.isObr && !gm, gm);
  const { combat } = suite.data;
  const actor = combat.active ? combat.combatants[combat.turnIndex] : undefined;
  const mine = Boolean(!gm && actor && !actor.hidden && shared.characters.some(
    c => c.id === actor.characterId && c.editorPlayerId === OBR.player.id
  ));
  const [sound, toggleSound] = useState(false);
  const audio = React.useRef<AudioContext>();
  useEffect(() => {
    const ctx = audio.current;
    if (!mine || !sound || !ctx) return;
    const tone = ctx.createOscillator(), volume = ctx.createGain();
    volume.gain.setValueAtTime(.06, ctx.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .24);
    tone.connect(volume).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + .25);
  }, [mine, actor?.id, combat.round, sound]);

  const activeCard = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeCard.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [actor?.id, collapsed, combat.turnIndex, suite.ready, actor?.hidden]);
  if (!suite.ready) return null;

  const visibleCombatants = combat.combatants.filter((c) => gm || !c.hidden);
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

  const elapsed = (combat.round - 1) * 3;

  return (
    <div className="hud-root">
      <div className="hud-toolbar">
        <button
          className={`hud-icon-btn hud-grip drag-handle ${dragging ? "dragging" : ""}`}
          title="按住拖动调整悬浮窗位置"
          {...dragHandleProps}
        >
          <img src={import.meta.env.BASE_URL + "icon.svg"} alt="" draggable={false} />
          <GripVertical size={14} />
        </button>
        <button className="hud-icon-btn" onClick={toggleCollapse}
          title={collapsed ? "展开先攻顺序" : "折叠先攻顺序"} aria-expanded={!collapsed}>
          {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        {combat.active && (
          <div className="hud-clock" title={`第 ${combat.round} 轮 · 已过 ${elapsed} 秒`}>
            <span>第 {combat.round} 轮</span><small>{elapsed}s</small>
          </div>
        )}
        {gm ? (
          <>
            <button className="hud-action hud-advance"
              disabled={!visibleCombatants.length}
              onClick={combat.active ? () => suite.stepTurn(1) : suite.startOrEndCombat}
              title={combat.active ? "推进到下一位行动者" : "开始战斗并高亮首位行动角色"}>
              {combat.active ? <ChevronsRight size={16} /> : <Swords size={14} />}
              {combat.active ? "下一回合" : "战斗准备"}
            </button>
            <button className="hud-action hud-roll"
              disabled={!visibleCombatants.length} onClick={suite.rollAllInitiatives}
              title="全员自动投掷 1d10 + REF 先攻并排序">
              <Zap size={14} /><span><span className="hud-wide">突袭 / </span>先攻</span>
            </button>
            <button className="hud-icon-btn hud-add" onClick={suite.addSelectedTokensToCombat}
              title="将地图上选中的 Token 加入先攻列表">
              <Plus size={17} />
            </button>
            <button className="hud-icon-btn hud-clear" disabled={!visibleCombatants.length}
              onClick={suite.clearCombatants} title="一键清空当前先攻列表">
              <Trash2 size={14} /><span className="hud-wide">清空</span>
            </button>
          </>
        ) : (
          <>
            <div className={`hud-player ${mine ? "hud-player-turn" : ""}`} aria-live="polite">
              <Swords size={14} />{combat.active ? (mine ? "轮到你" : "战斗中") : "先攻顺序"}
            </div>
            <button className="hud-icon-btn" title="切换行动提示音" aria-pressed={sound}
              onClick={() => {
                audio.current ??= new AudioContext();
                void audio.current.resume();
                toggleSound(!sound);
              }}>
              {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
          </>
        )}
        <button className="hud-icon-btn" onClick={closeInitiativeHud} title="关闭顶部先攻悬浮窗">
          <X size={16} />
        </button>
      </div>

      {!collapsed && (
        <div className="hud-cards-row">
          {visibleCombatants.length === 0 ? (
            <div className="hud-empty">
              先攻列表为空 · 右键地图 Token「加入 RED 战斗」或在插件面板添加
            </div>
          ) : (
            visibleCombatants.map((c, idx) => {
              const isActive = actor?.id === c.id;
              const wound = getWoundState(c.currentHp, c.maxHp);
              const hpPct = Math.max(
                0,
                Math.min(100, (c.currentHp / Math.max(1, c.maxHp)) * 100)
              );
              const avatarSrc = (c.tokenId && tokenAvatarMap.get(c.tokenId)) || c.avatarUrl;
              const conditions = labels(suite.data, c.tokenId || "", c.currentHp, c.maxHp);
              // Keep the automatic wound visible even when several timed effects are active.
              if (wound !== "healthy" && conditions.length > 1) conditions.unshift(conditions.pop()!);
              const owned = !gm && shared.characters.some(ch => ch.id === c.characterId && ch.editorPlayerId === OBR.player.id);
              const showExactHp = gm || !c.isNpc;

              return (
                <div
                  key={c.id}
                  ref={isActive ? activeCard : undefined}
                  aria-current={isActive ? "step" : undefined}
                  draggable={gm && editingId !== c.id}
                  onDragStart={(e) => {
                    if (!gm) return;
                    setDraggingCardId(c.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", c.id);
                  }}
                  onDragOver={(e) => {
                    if (!gm || !draggingCardId || draggingCardId === c.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDragOverCardId(c.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverCardId === c.id) setDragOverCardId(null);
                  }}
                  onDrop={async (e) => {
                    if (!gm) return;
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
                  className={`hud-card ${mine && isActive ? "my-turn" : ""} ${isActive ? "hud-card-active" : ""} ${
                    c.hidden ? "hud-card-hidden" : ""
                  } ${dragOverCardId === c.id ? "hud-card-drop-target" : ""}`}
                >
                  <div className="hud-portrait-wrap">
                    <HudPortrait key={avatarSrc || ""} src={avatarSrc} name={c.name} />
                    <button className="hud-focus" onClick={() => suite.focusTokenOnMap(c.tokenId)}
                      title={showExactHp
                        ? `${c.name} · HP ${c.currentHp}/${c.maxHp} · 头${c.headSp}/躯${c.bodySp}（点击定位${gm ? "，可拖动换位" : ""}）`
                        : `${c.name}（点击定位）`}>
                      <span className="hud-rank" aria-label={`第 ${idx + 1} 位`}>
                        {isActive && <Play size={10} fill="currentColor" />}
                        {String(idx + 1).padStart(2, "0")}
                        {owned && "我"}
                        {c.hidden && <EyeOff size={11} />}
                      </span>
                      <span className="hud-id">
                        <span className="hud-name">{c.name}</span>
                        {showExactHp && <span className={`hud-hp hud-hp-${wound}`}>{c.currentHp}/{c.maxHp}</span>}
                      </span>
                    </button>
                    {gm && (
                      <button className="hud-reroll-btn" title="单人重投 1d10+REF"
                        onClick={() => suite.rollSingleInitiative(c.id)}>
                        <Dices size={14} />
                      </button>
                    )}
                  </div>
                  <div className="hud-mini-hp-track">
                    <div className={`hud-mini-hp-fill ${wound}`} style={{ width: `${hpPct}%` }} />
                  </div>

                  <HudConditions list={conditions} tokenId={gm ? c.tokenId : undefined} />

                  <div className="hud-card-footer">
                    {gm && (
                      <button className="hud-order-btn" disabled={idx === 0}
                        title="左移一位" onClick={() => suite.moveCombatantBy(c.id, -1)}>
                        <ChevronLeft size={17} />
                      </button>
                    )}
                    {owned && <span className="hud-armor">头<br/>{c.headSp}</span>}
                    <div className="hud-initiative">
                      {gm && editingId === c.id ? (
                        <input type="number" className="hud-init-input" aria-label="修改先攻数值"
                          autoFocus value={draftVal} onChange={(e) => setDraftVal(e.target.value)}
                          onBlur={() => commitEdit(c)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditingId(null);
                          }} />
                      ) : (
                        <button className="hud-init-score" disabled={!gm}
                          title={gm ? "点击手动修改先攻数值" : "先攻值"}
                          onClick={() => {
                            setEditingId(c.id);
                            setDraftVal(String(c.initiative));
                          }}>
                          {c.initiative}
                        </button>
                      )}
                      <span className="hud-init-breakdown" title={`反应 REF +${c.ref}`}>
                        {typeof c.roll === "number" ? `${c.roll}+${c.ref}` : `REF +${c.ref}`}
                      </span>
                    </div>
                    {owned && <span className="hud-armor">躯<br/>{c.bodySp}</span>}
                    {gm && (
                      <button className="hud-order-btn" disabled={idx === visibleCombatants.length - 1}
                        title="右移一位" onClick={() => suite.moveCombatantBy(c.id, 1)}>
                        <ChevronRight size={17} />
                      </button>
                    )}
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
