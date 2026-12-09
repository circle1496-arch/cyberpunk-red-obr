import React, { useState } from "react";
import {
  Play,
  Pause,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  Eye,
  Film,
  PanelTop,
  PanelBottom,
  Repeat,
} from "lucide-react";
import { MusicState } from "../types/red";
import {
  broadcastSyncViewport,
  broadcastTransition,
  closeInitiativeHud,
  closeQuickDock,
  closeQuickSearch,
  getLocalAudioPrefs,
  openInitiativeHud,
  openQuickDock,
  openQuickSearch,
  resetAllPopoverPositions,
  setLocalAudioPrefs,
} from "../services/obrBridge";
import { uid } from "../utils/redRules";

interface MusicAndGmPanelProps {
  music: MusicState;
  playerRole: "GM" | "PLAYER";
  onUpdateMusic: (patch: Partial<MusicState>) => Promise<void>;
  onLog: (msg: string) => void;
}

export const MusicAndGmPanel: React.FC<MusicAndGmPanelProps> = ({
  music,
  playerRole,
  onUpdateMusic,
  onLog,
}) => {
  const [audioPrefs, setAudioPrefs] = useState(getLocalAudioPrefs);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [customTransTitle, setCustomTransTitle] = useState("沃森区 · 歌舞伎市场");
  const [customTransSub, setCustomTransSub] = useState("2045 · 红色时代 · 23:40");

  const isGm = playerRole === "GM";

  const handleVolumeChange = async (volume: number) => {
    const next = { ...audioPrefs, volume, muted: volume === 0 ? true : audioPrefs.muted };
    setAudioPrefs(next);
    await setLocalAudioPrefs(next);
  };

  const handleToggleMute = async () => {
    const next = { ...audioPrefs, muted: !audioPrefs.muted };
    setAudioPrefs(next);
    await setLocalAudioPrefs(next);
  };

  const handleAddTrack = async () => {
    const url = newUrl.trim();
    if (!url) return;
    const title = newTitle.trim() || "自定义音轨";
    const track = { id: uid("bgm"), title, url, category: "自定义" };
    await onUpdateMusic({
      tracks: [...music.tracks, track],
      currentTrackId: music.currentTrackId || track.id,
    });
    setNewTitle("");
    setNewUrl("");
    onLog(`已添加背景音乐：${title}`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Floating HUD Controls */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">悬浮窗布局控制 · HUD OVERLAYS</div>
        <div className="row wrap">
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              await openInitiativeHud();
              onLog("已打开顶部先攻顺序悬浮窗");
            }}
          >
            <PanelTop size={12} /> 打开顶部先攻栏
          </button>
          <button className="btn btn-sm" onClick={closeInitiativeHud}>
            关闭顶部先攻栏
          </button>
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              await openQuickDock();
              onLog("已打开左下角快捷栏");
            }}
          >
            <PanelBottom size={12} /> 打开左下角快捷栏
          </button>
          <button className="btn btn-sm" onClick={closeQuickDock}>
            关闭快捷栏
          </button>
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              await openQuickSearch();
              onLog("已打开右上角快速搜索浮窗");
            }}
          >
            打开搜索浮窗
          </button>
          <button className="btn btn-sm" onClick={closeQuickSearch}>
            关闭搜索浮窗
          </button>
          <button
            className="btn btn-sm"
            onClick={async () => {
              await resetAllPopoverPositions();
              onLog("已重置全部浮窗到默认位置");
            }}
          >
            重置浮窗位置
          </button>
        </div>
      </div>

      {/* GM Sync Viewport & 6 Cyberpunk RED Transitions */}
      {isGm && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">GM 视口同步与赛博红转场 · GM TOOLS</div>
          <div className="row wrap">
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                await broadcastSyncViewport();
                onLog("已广播同步视口给全体玩家");
              }}
            >
              <Eye size={12} /> 同步当前视口给全体玩家
            </button>
          </div>

          <div className="grid-2" style={{ gap: 5 }}>
            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(255,42,60,0.55)", color: "#ff6b78" }}
              onClick={() =>
                broadcastTransition({
                  title: "高危交火 · COMBAT TIME",
                  subtitle: "进入战斗时间 · 每轮 3 秒 · 投掷 1d10+REF",
                  variant: "combat",
                })
              }
            >
              <Film size={11} /> 高危交火 / 战斗
            </button>

            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(46,229,157,0.5)", color: "#2ee59d" }}
              onClick={() =>
                broadcastTransition({
                  title: "暗网潜入 · NETRUN",
                  subtitle: "接入 NET 架构 · 黑客接口行动",
                  variant: "netrun",
                })
              }
            >
              <Film size={11} /> 暗网潜入 / NET
            </button>

            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(255,176,32,0.5)", color: "#ffb829" }}
              onClick={() =>
                broadcastTransition({
                  title: "休整期 · DOWNTIME",
                  subtitle: "疗伤恢复 · 护甲修复 · 街头打工结算",
                  variant: "downtime",
                })
              }
            >
              <Film size={11} /> 休整期 / 疗伤
            </button>

            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(0,229,255,0.45)", color: "#00e5ff" }}
              onClick={() =>
                broadcastTransition({
                  title: customTransTitle.trim() || "夜之城 · NIGHT CITY",
                  subtitle: customTransSub.trim() || "2045 · 红色时代",
                  variant: "nightcity",
                })
              }
            >
              <Film size={11} /> 夜之城区域过场
            </button>

            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(255,42,60,0.75)", color: "#ff2a3c" }}
              onClick={() =>
                broadcastTransition({
                  title: "致命警报 · CRITICAL",
                  subtitle: "生命体征危急 · 致命伤 / 赛博精神病警告",
                  variant: "critical",
                })
              }
            >
              <Film size={11} /> 致命伤 / 精神病
            </button>

            <button
              className="btn btn-sm"
              style={{ borderColor: "rgba(56,189,248,0.65)", color: "#7dd3fc" }}
              onClick={() =>
                broadcastTransition({
                  title: "MAXTAC / 创伤小组抵达",
                  subtitle: "重装浮空车已进入空域 · 请立即避让",
                  variant: "maxtac",
                })
              }
            >
              <Film size={11} /> 暴恐 / 创伤小组
            </button>
          </div>

          <div className="row" style={{ gap: 5 }}>
            <select
              className="select"
              style={{ width: 120 }}
              value=""
              onChange={(e) => {
                if (e.target.value) setCustomTransTitle(e.target.value);
              }}
            >
              <option value="">夜之城区域...</option>
              <option value="沃森区 · 歌舞伎市场">沃森区</option>
              <option value="市政中心 · 企业广场">市政中心</option>
              <option value="海伍德 · 谷地区">海伍德</option>
              <option value="威斯布鲁克 · 日本街">日本街</option>
              <option value="太平洲 · 战区">太平洲</option>
              <option value="圣多明戈 · 工业区">圣多明戈</option>
              <option value="夜之城外 · 恶土荒原">恶土荒原</option>
            </select>
            <input
              className="input"
              value={customTransTitle}
              onChange={(e) => setCustomTransTitle(e.target.value)}
              placeholder="自定义转场主标题"
            />
          </div>
          <div className="row" style={{ gap: 5 }}>
            <input
              className="input"
              value={customTransSub}
              onChange={(e) => setCustomTransSub(e.target.value)}
              placeholder="副标题 / 时间地点"
            />
            <button
              className="btn btn-cyan btn-sm"
              disabled={!customTransTitle.trim()}
              onClick={() =>
                broadcastTransition({
                  title: customTransTitle.trim(),
                  subtitle: customTransSub.trim(),
                  variant: "nightcity",
                })
              }
            >
              发送转场
            </button>
          </div>
        </div>
      )}

      {/* Shared Background Music Player */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">
          <span>共享背景音乐 · SHARED BGM</span>
          <button
            className={`btn btn-sm ${music.loop ? "btn-cyan" : ""}`}
            onClick={() => onUpdateMusic({ loop: !music.loop })}
            title="循环播放"
          >
            <Repeat size={11} /> {music.loop ? "循环开" : "循环关"}
          </button>
        </div>

        {/* Local volume */}
        <div className="row">
          <button className="btn btn-icon" onClick={handleToggleMute}>
            {audioPrefs.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={audioPrefs.muted ? 0 : audioPrefs.volume}
            onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
            style={{ flex: 1, accentColor: "var(--red-bright)" }}
          />
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              width: 36,
              textAlign: "right",
              color: "var(--text-muted)",
            }}
          >
            {audioPrefs.muted ? "0%" : `${Math.round(audioPrefs.volume * 100)}%`}
          </span>
        </div>

        {/* Track list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {music.tracks.map((track) => {
            const isCurrent = music.currentTrackId === track.id;
            const isPlayingThis = isCurrent && music.isPlaying;
            return (
              <div
                key={track.id}
                className="row-between"
                style={{
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: isCurrent ? "rgba(230, 25, 46, 0.14)" : "var(--bg-input)",
                  border: `1px solid ${isCurrent ? "var(--border-red)" : "var(--border)"}`,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {track.title}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "var(--text-dim)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {track.url}
                  </div>
                </div>

                <div className="row" style={{ gap: 4 }}>
                  <button
                    className={`btn btn-icon ${isPlayingThis ? "btn-primary" : "btn-cyan"}`}
                    onClick={() =>
                      onUpdateMusic({
                        currentTrackId: track.id,
                        isPlaying: isPlayingThis ? false : true,
                      })
                    }
                    title={isPlayingThis ? "暂停全房播放" : "全房播放此曲目"}
                  >
                    {isPlayingThis ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                  {isGm && (
                    <button
                      className="btn btn-ghost btn-icon"
                      onClick={() =>
                        onUpdateMusic({
                          tracks: music.tracks.filter((t) => t.id !== track.id),
                          currentTrackId: isCurrent ? null : music.currentTrackId,
                          isPlaying: isCurrent ? false : music.isPlaying,
                        })
                      }
                      title="移除曲目"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Custom Track */}
        {isGm && (
          <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 4 }}>
            <div className="grid-2">
              <input
                className="input"
                placeholder="曲目名称"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <input
                className="input"
                placeholder="音频直链 (.mp3 / .ogg)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-sm"
                disabled={!newUrl.trim()}
                onClick={handleAddTrack}
              >
                <Plus size={12} /> 添加音频链接
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
