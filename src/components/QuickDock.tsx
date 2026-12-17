import {useSession} from "../services/session"
import React, { useEffect, useState } from "react";
import {
  PanelTop, Pause, Scan, Clapperboard, Dices, BookOpen, Contact, Search, HeartPulse,
  GripVertical,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import { usePopoverDrag } from "../hooks/usePopoverDrag";
import {
  broadcastSyncViewport,
  expandedDockWidth,
  DOCK_COLLAPSED_WIDTH,
  openInitiativeHud,
  openWorkbenchPanel,
  resizeFloatingPopover,
} from "../services/obrBridge";

const DOCK_HEIGHT = 50;

export const QuickDock: React.FC = () => {
  const suite = useRedSuite(false);
  const {check}=useSession(suite.playerRole==="GM");
  const pending=check?.rows.filter(r=>!r.result).length||0;
  const [collapsed, setCollapsed] = useState(() => new URLSearchParams(window.location.search).get("compact") === "1");

  const { dragging, dragHandleProps } = usePopoverDrag("dock", () => ({
    width: window.innerWidth,
    height: DOCK_HEIGHT,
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
      "dock",
      next ? DOCK_COLLAPSED_WIDTH : await expandedDockWidth(),
      DOCK_HEIGHT
    );
  };

  if (!suite.ready) return null;
  const isGm = suite.playerRole === "GM";

  const stopped = suite.data.settings.timeStop;
  const toggleTitle = collapsed ? "展开快捷栏" : "收起快捷栏";
  const alerts = [stopped && "时停中", pending && `待检定 ${pending}`].filter(Boolean).join(" · ");

  return (
    <div className="dock-root">
      <div className={`dock-bar${collapsed ? " is-collapsed" : ""}`} role="group" aria-label="RED 快捷栏">
        <button
          className="dock-brand"
          aria-expanded={!collapsed}
          onClick={toggleCollapse}
          title={alerts ? toggleTitle + " · " + alerts : toggleTitle}
        >
          <img src={import.meta.env.BASE_URL + "action-icon.svg"} alt="RED" draggable={false} />
        </button>

        {!collapsed && (
          <div className="dock-tools">
            {isGm && (
              <>
                <button
                  className={`dock-btn dock-gm ${suite.data.settings.timeStop ? "dock-btn-timestop" : ""}`}
                  aria-pressed={stopped}
                  onClick={suite.toggleTimeStop}
                  title="开启/解除时停（锁定角色 Token）"
                >
                  <Pause size={15} />时停
                </button>
                <button
                  className="dock-btn dock-gm"
                  onClick={broadcastSyncViewport}
                  title="同步 GM 视口给全体玩家"
                >
                  <Scan size={15} />视口
                </button>
                <button
                  className="dock-btn dock-gm"
                  onClick={() => openWorkbenchPanel("gm")}
                  title="6 种赛博朋克红转场与浮窗控制"
                >
                  <Clapperboard size={15} />转场
                </button>
                <span className="dock-sep" />
              </>
            )}

            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("dice")}
              title={pending ? `待检定 ${pending}` : "RED 1d10 检定与 Nd6 伤害掷骰"}
            >
              <Dices size={15} />{pending ? "检定" : "骰子"}
              {pending > 0 && <b className="dock-pending">{pending > 9 ? "9+" : pending}</b>}
            </button>
            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("bestiary")}
              title="赛博朋克红 NPC 图鉴"
            >
              <BookOpen size={15} />图鉴
            </button>
            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("characters")}
              title="查看赛博朋克红角色卡"
            >
              <Contact size={15} />角色
            </button>
            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("wiki")}
              title="射程 DV / 致命伤 / 护甲速查"
            >
              <Search size={15} />速查
            </button>
            {isGm && (
              <button
                className="dock-btn"
                onClick={() => openWorkbenchPanel("tokens")}
                title="Token 血条与状态联动（仅 GM）"
              >
                <HeartPulse size={15} />血条
              </button>
            )}

            <span className="dock-sep" />

            <button
              className="dock-icon-btn"
              onClick={() => void openInitiativeHud()}
              title="恢复顶部先攻悬浮窗"
            >
              <PanelTop size={16} />
            </button>
          </div>
        )}

        <button
          className="dock-icon-btn"
          onClick={toggleCollapse}
          aria-expanded={!collapsed}
          title={toggleTitle}
        >
          {collapsed && stopped && <Pause className="dock-paused" size={12} aria-label="时停中" />}
          {collapsed && pending > 0 && <b className="dock-pending" aria-label={`待检定 ${pending}`}>{pending > 9 ? "9+" : pending}</b>}
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>

        <button
          className={`dock-icon-btn drag-handle ${dragging ? "dragging" : ""}`}
          title="按住拖动快捷栏位置"
          {...dragHandleProps}
        >
          <GripVertical size={16} />
        </button>
      </div>
    </div>
  );
};
