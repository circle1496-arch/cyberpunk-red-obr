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
  RotateCcw,
  Send,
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
  TransitionPayload,
} from "../services/obrBridge";
import { uid } from "../utils/redRules";

interface TransitionTemplate {
  id: NonNullable<TransitionPayload["variant"]>;
  name: string;
  color: string;
  kicker: string;
  title: string;
  subtitle: string;
}

const TRANSITION_TEMPLATES: TransitionTemplate[] = [
  {
    id: "combat",
    name: "高危交火 / 战斗",
    color: "#ff6b78",
    kicker: "// COMBAT TIME · 3 SECONDS PER ROUND //",
    title: "高危交火 · COMBAT TIME",
    subtitle: "进入战斗时间 · 每轮 3 秒 · 投掷 1d10+REF",
  },
  {
    id: "netrun",
    name: "暗网潜入 / NET",
    color: "#2ee59d",
    kicker: "// NET ARCHITECTURE · INTERFACE CONNECTED //",
    title: "暗网潜入 · NETRUN",
    subtitle: "接入 NET 架构 · 黑客接口行动",
  },
  {
    id: "downtime",
    name: "休整期 / 疗伤",
    color: "#ffb829",
    kicker: "// DOWNTIME · RECOVERY · REPAIR · HUSTLE //",
    title: "休整期 · DOWNTIME",
    subtitle: "疗伤恢复 · 护甲修复 · 街头打工结算",
  },
  {
    id: "nightcity",
    name: "夜之城区域过场",
    color: "#00e5ff",
    kicker: "// NIGHT CITY · 2045 TIME OF THE RED //",
    title: "沃森区 · 歌舞伎市场",
    subtitle: "2045 · 红色时代 · 23:40",
  },
  {
    id: "critical",
    name: "致命伤 / 精神病",
    color: "#ff2a3c",
    kicker: "// ⚠ CRITICAL BIO-MONITOR ALERT ⚠ //",
    title: "致命警报 · CRITICAL",
    subtitle: "生命体征危急 · 致命伤 / 赛博精神病警告",
  },
  {
    id: "maxtac",
    name: "暴恐 / 创伤小组",
    color: "#7dd3fc",
    kicker: "// ⚠ TRAUMA TEAM · MAXTAC AIRBORNE INBOUND ⚠ //",
    title: "MAXTAC / 创伤小组抵达",
    subtitle: "重装浮空车已进入空域 · 请立即避让",
  },
];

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

  // Transition editor state (selecting a template populates this without mutating the template)
  const [selectedTplId, setSelectedTplId] =
    useState<NonNullable<TransitionPayload["variant"]>>("combat");
  const [transKicker, setTransKicker] = useState(TRANSITION_TEMPLATES[0].kicker);
  const [transTitle, setTransTitle] = useState(TRANSITION_TEMPLATES[0].title);
  const [transSub, setTransSub] = useState(TRANSITION_TEMPLATES[0].subtitle);
  const [transDuration, setTransDuration] = useState<number>(2800);

  const loadTemplateToEditor = (tpl: TransitionTemplate) => {
    setSelectedTplId(tpl.id);
    setTransKicker(tpl.kicker);
    setTransTitle(tpl.title);
    setTransSub(tpl.subtitle);
  };

  const resetCurrentTemplate = () => {
    const tpl = TRANSITION_TEMPLATES.find((t) => t.id === selectedTplId);
    if (tpl) loadTemplateToEditor(tpl);
  };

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

      {/* GM Sync Viewport & Fully Customizable Cyberpunk RED Transitions */}
      {isGm && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">
            <span>GM 视口同步与自定义转场 · GM TOOLS</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                await broadcastSyncViewport();
                onLog("已广播同步视口给全体玩家");
              }}
            >
              <Eye size={11} /> 同步视口
            </button>
          </div>

          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
            点击模板载入下方编辑区临时改字（不会修改原模板），或点右侧 ▶ 直接播放原模板：
          </div>

          <div className="grid-2" style={{ gap: 5 }}>
            {TRANSITION_TEMPLATES.map((tpl) => {
              const active = selectedTplId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="row"
                  style={{
                    gap: 3,
                    padding: 2,
                    borderRadius: 6,
                    background: active ? "rgba(255,255,255,0.06)" : "transparent",
                    border: `1px solid ${active ? tpl.color : "var(--border)"}`,
                  }}
                >
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{
                      flex: 1,
                      justifyContent: "flex-start",
                      color: tpl.color,
                      padding: "4px 6px",
                    }}
                    onClick={() => loadTemplateToEditor(tpl)}
                    title="载入此模板到下方编辑区（可临时修改文字）"
                  >
                    <Film size={11} /> {tpl.name}
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    style={{ width: 22, height: 22, color: tpl.color }}
                    title="直接按原模板立即广播"
                    onClick={() =>
                      broadcastTransition({
                        variant: tpl.id,
                        kicker: tpl.kicker,
                        title: tpl.title,
                        subtitle: tpl.subtitle,
                        durationMs: transDuration,
                      })
                    }
                  >
                    <Play size={10} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Live Customizable Transition Editor */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: 8,
              borderRadius: 6,
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
            }}
          >
            <div className="row-between">
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--cyan)" }}>
                临时自定义本次转场内容
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={resetCurrentTemplate}
                title="恢复当前模板默认文字"
              >
                <RotateCcw size={11} /> 还原模板默认
              </button>
            </div>

            <div className="row" style={{ gap: 5 }}>
              <select
                className="select"
                style={{ width: 120 }}
                value={selectedTplId}
                onChange={(e) =>
                  setSelectedTplId(e.target.value as NonNullable<TransitionPayload["variant"]>)
                }
                title="切换视觉特效风格"
              >
                {TRANSITION_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    风格：{t.name}
                  </option>
                ))}
              </select>

              <select
                className="select"
                style={{ width: 92 }}
                value={transDuration}
                onChange={(e) => setTransDuration(parseInt(e.target.value, 10) || 2800)}
                title="显示时长"
              >
                <option value={2000}>时长 2 秒</option>
                <option value={2800}>时长 3 秒</option>
                <option value={4000}>时长 4 秒</option>
                <option value={5500}>时长 5.5 秒</option>
              </select>

              <select
                className="select"
                style={{ flex: 1 }}
                value=""
                onChange={(e) => {
                  if (e.target.value) setTransTitle(e.target.value);
                }}
              >
                <option value="">快捷区域...</option>
                <option value="沃森区 · 歌舞伎市场">沃森区</option>
                <option value="市政中心 · 企业广场">市政中心</option>
                <option value="海伍德 · 谷地区">海伍德</option>
                <option value="威斯布鲁克 · 日本街">日本街</option>
                <option value="太平洲 · 战区">太平洲</option>
                <option value="圣多明戈 · 工业区">圣多明戈</option>
                <option value="夜之城外 · 恶土荒原">恶土荒原</option>
              </select>
            </div>

            <input
              className="input"
              value={transKicker}
              onChange={(e) => setTransKicker(e.target.value)}
              placeholder="顶部角标（留空则隐藏）"
              style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
            />
            <input
              className="input"
              value={transTitle}
              onChange={(e) => setTransTitle(e.target.value)}
              placeholder="转场主标题（必填）"
              style={{ fontWeight: 700 }}
            />
            <input
              className="input"
              value={transSub}
              onChange={(e) => setTransSub(e.target.value)}
              placeholder="副标题 / 时间地点说明（留空则隐藏）"
            />

            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-primary btn-sm"
                disabled={!transTitle.trim()}
                onClick={() =>
                  broadcastTransition({
                    variant: selectedTplId,
                    kicker: transKicker.trim(),
                    title: transTitle.trim(),
                    subtitle: transSub.trim(),
                    durationMs: transDuration,
                  })
                }
              >
                <Send size={11} /> 广播此转场给全房玩家
              </button>
            </div>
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
