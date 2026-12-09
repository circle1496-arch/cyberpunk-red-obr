import React, { useEffect, useState } from "react";
import {
  Eye,
  Film,
  Music,
  BookOpen,
  Users,
  Skull,
  Link2,
  Volume2,
  VolumeX,
  PanelTop,
  Dices,
  PauseCircle,
} from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import {
  broadcastSyncViewport,
  broadcastTransition,
  getLocalAudioPrefs,
  openInitiativeHud,
  openWorkbenchPanel,
  setLocalAudioPrefs,
} from "../services/obrBridge";

export const QuickDock: React.FC = () => {
  const suite = useRedSuite();
  const [muted, setMuted] = useState(() => getLocalAudioPrefs().muted);

  useEffect(() => {
    document.documentElement.classList.add("hud-mode");
    document.body.classList.add("hud-mode");
    return () => {
      document.documentElement.classList.remove("hud-mode");
      document.body.classList.remove("hud-mode");
    };
  }, []);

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
        <div className="dock-brand" title="Cyberpunk RED Suite">
          R
        </div>

        {isGm && (
          <>
            <button
              className={`dock-btn ${suite.data.settings.timeStop ? "dock-btn-timestop" : ""}`}
              onClick={suite.toggleTimeStop}
              title={
                suite.data.settings.timeStop
                  ? "时停生效中：点击解除角色 Token 锁定"
                  : "开启时停：锁定地图上所有角色 Token"
              }
            >
              <PauseCircle size={13} />
              <span>{suite.data.settings.timeStop ? "时停中" : "时停"}</span>
            </button>

            <button
              className="dock-btn"
              onClick={broadcastSyncViewport}
              title="将 GM 当前视角同步给房间内所有玩家"
            >
              <Eye size={13} />
              <span>同步视口</span>
            </button>

            <button
              className="dock-btn"
              onClick={() =>
                broadcastTransition({
                  title: "高危交火 · COMBAT",
                  subtitle: "赛博朋克红 · 进入战斗时间 (3秒/轮)",
                  variant: "combat",
                })
              }
              title="向全房玩家播放战斗转场特效"
            >
              <Film size={13} />
              <span>转场</span>
            </button>
          </>
        )}

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("music")}
          title="共享背景音乐与 GM 控制台"
        >
          <Music size={13} />
          <span>音乐</span>
        </button>

        <span className="dock-sep" />

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("dice")}
          title="赛博朋克红 1d10 检定与 Nd6 伤害掷骰"
        >
          <Dices size={13} />
          <span>骰子</span>
        </button>

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("bestiary")}
          title="赛博朋克红 NPC / 帮派杂兵图鉴"
        >
          <Skull size={13} />
          <span>NPC图鉴</span>
        </button>

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("characters")}
          title="赛博朋克红角色卡与 JSON 导入导出"
        >
          <Users size={13} />
          <span>角色卡</span>
        </button>

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("wiki")}
          title="射程 DV 表、致命伤 2d6、护甲与核心公式"
        >
          <BookOpen size={13} />
          <span>速查</span>
        </button>

        <button
          className="dock-btn"
          onClick={() => openWorkbenchPanel("tokens")}
          title="Token 赛博血条开关与角色卡绑定"
        >
          <Link2 size={13} />
          <span>血条</span>
        </button>

        <span className="dock-sep" />

        <button
          className={`dock-icon-btn ${muted ? "" : "dock-icon-active"}`}
          onClick={toggleMute}
          title={muted ? "取消本地静音" : "本地静音背景音乐"}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>

        <button
          className="dock-icon-btn"
          onClick={openInitiativeHud}
          title="打开 / 恢复顶部先攻悬浮窗"
        >
          <PanelTop size={14} />
        </button>
      </div>
    </div>
  );
};
