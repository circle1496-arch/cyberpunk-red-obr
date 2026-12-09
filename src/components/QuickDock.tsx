import React, { useEffect, useState } from "react";
import {
  Volume2,
  VolumeX,
  PanelTop,
  GripVertical,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import { usePopoverDrag } from "../hooks/usePopoverDrag";
import {
  broadcastSyncViewport,
  getLocalAudioPrefs,
  openInitiativeHud,
  openWorkbenchPanel,
  resizeFloatingPopover,
  setLocalAudioPrefs,
} from "../services/obrBridge";

const DOCK_EXPANDED_WIDTH = 528;
const DOCK_COLLAPSED_WIDTH = 86;
const DOCK_HEIGHT = 50;

export const QuickDock: React.FC = () => {
  const suite = useRedSuite();
  const [muted, setMuted] = useState(() => getLocalAudioPrefs().muted);
  const [collapsed, setCollapsed] = useState(false);

  const { dragging, dragHandleProps } = usePopoverDrag("dock", () => ({
    width: collapsed ? DOCK_COLLAPSED_WIDTH : DOCK_EXPANDED_WIDTH,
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
      next ? DOCK_COLLAPSED_WIDTH : DOCK_EXPANDED_WIDTH,
      DOCK_HEIGHT
    );
  };

  const toggleMute = async () => {
    const prefs = getLocalAudioPrefs();
    const nextMuted = !muted;
    setMuted(nextMuted);
    await setLocalAudioPrefs({ volume: prefs.volume, muted: nextMuted });
  };

  if (!suite.ready) return null;
  const isGm = suite.playerRole === "GM";

  return (
    <div className="dock-root">
      <div className="dock-bar">
        <button
          className="dock-brand"
          style={{ border: "none", cursor: "pointer" }}
          onClick={toggleCollapse}
          title={collapsed ? "展开快捷栏" : "收起快捷栏"}
        >
          R
        </button>

        {!collapsed && (
          <>
            {isGm && (
              <>
                <button
                  className={`dock-btn ${suite.data.settings.timeStop ? "dock-btn-timestop" : ""}`}
                  onClick={suite.toggleTimeStop}
                  title="开启/解除时停（锁定角色 Token）"
                >
                  时停
                </button>
                <button
                  className="dock-btn"
                  onClick={broadcastSyncViewport}
                  title="同步 GM 视口给全体玩家"
                >
                  视口
                </button>
                <button
                  className="dock-btn"
                  onClick={() => openWorkbenchPanel("music")}
                  title="6 种赛博朋克红转场与 GM 控制"
                >
                  转场
                </button>
              </>
            )}

            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("music")}
              title="共享背景音乐"
            >
              音乐
            </button>

            <span className="dock-sep" />

            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("dice")}
              title="RED 1d10 检定与 Nd6 伤害掷骰"
            >
              骰子
            </button>
            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("bestiary")}
              title="赛博朋克红 NPC 图鉴"
            >
              图鉴
            </button>
            {isGm && (
              <button
                className="dock-btn"
                onClick={() => openWorkbenchPanel("characters")}
                title="赛博朋克红角色卡与 JSON 导入导出（仅 GM）"
              >
                角色
              </button>
            )}
            <button
              className="dock-btn"
              onClick={() => openWorkbenchPanel("wiki")}
              title="射程 DV / 致命伤 / 护甲速查"
            >
              速查
            </button>
            {isGm && (
              <button
                className="dock-btn"
                onClick={() => openWorkbenchPanel("tokens")}
                title="Token 血条与状态联动（仅 GM）"
              >
                血条
              </button>
            )}

            <span className="dock-sep" />

            <button
              className={`dock-icon-btn ${muted ? "" : "dock-icon-active"}`}
              onClick={toggleMute}
              title={muted ? "取消静音" : "本地静音"}
            >
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>

            <button
              className="dock-icon-btn"
              onClick={openInitiativeHud}
              title="恢复顶部先攻悬浮窗"
            >
              <PanelTop size={13} />
            </button>
          </>
        )}

        <button
          className="dock-icon-btn"
          onClick={toggleCollapse}
          title={collapsed ? "展开快捷栏" : "收起快捷栏"}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>

        <button
          className={`dock-icon-btn drag-handle ${dragging ? "dragging" : ""}`}
          title="按住拖动快捷栏位置"
          {...dragHandleProps}
        >
          <GripVertical size={13} />
        </button>
      </div>
    </div>
  );
};
