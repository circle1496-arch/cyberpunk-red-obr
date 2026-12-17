import { RosterRecovery } from "./components/RosterRecovery";
import {History,Team} from "./components/Operations"
import {NetworkBoard} from "./components/Network"
import React, { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { Users, Skull, BookOpen, Link2, Sliders, PanelTop, Dices, Network } from "lucide-react";
import { useRedSuite } from "./hooks/useRedSuite";
import { useSharedRoster } from "./hooks/useSharedRoster";
import { CharacterPanel } from "./components/CharacterPanel";
import { NpcBestiaryPanel } from "./components/NpcBestiaryPanel";
import { RulesWikiPanel } from "./components/RulesWikiPanel";
import { NetrunnerReferencePanel } from "./components/NetrunnerReferencePanel";
import { DicePanel } from "./components/DicePanel";
import { TokenSyncPanel } from "./components/TokenSyncPanel";
import { GmControlPanel } from "./components/GmControlPanel";
import { openInitiativeHud, PanelTabId, TransitionPayload } from "./services/obrBridge";

const VALID_TABS: PanelTabId[] = [
  "characters",
  "bestiary",
  "dice",
  "wiki",
  "netrunner",
  "tokens",
  "gm",
];

function getInitialTab(): PanelTabId {
  const raw = new URLSearchParams(window.location.search).get("tab");
  if (raw === "music") return "gm";
  const t = raw as PanelTabId | null;
  return t && VALID_TABS.includes(t) ? t : "characters";
}

function getInitialCharId(): string | null {
  return new URLSearchParams(window.location.search).get("charId");
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<PanelTabId>(getInitialTab);
  const [localTransition, setLocalTransition] = useState<TransitionPayload | null>(null);
  const initialCharId = getInitialCharId();
  const suite = useRedSuite();
  const isGm = suite.playerRole === "GM";
  const sharedRoster = useSharedRoster(suite.ready && suite.isObr, isGm);

  useEffect(() => {
    let timer: number | null = null;
    const onLocalTrans = (e: Event) => {
      const payload = (e as CustomEvent<TransitionPayload>).detail;
      if (!payload) return;
      setLocalTransition(payload);
      if (timer) window.clearTimeout(timer);
      const dur = Math.max(1500, Math.min(8000, payload.durationMs || 2800));
      timer = window.setTimeout(() => setLocalTransition(null), dur);
    };
    window.addEventListener("red-suite-local-transition", onLocalTrans);
    return () => {
      window.removeEventListener("red-suite-local-transition", onLocalTrans);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!suite.ready) {
    return (
      <div
        className="app-shell"
        style={{ alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}
      >
        正在连接赛博朋克红神经接口...
      </div>
    );
  }

  if (suite.initFailed) return <main style={{padding:16, overflow:"auto", height:"100vh"}}>
    <h2>初始化失败，已暂停操作</h2>
    <p>请检查房间连接和浏览器存储。请勿清除站点数据。</p>
    {isGm ? <RosterRecovery failed /> : <button className="btn" onClick={() => location.reload()}>重新连接</button>}
  </main>;

  const activeTab: PanelTabId =
    !isGm && tab === "tokens" ? "characters" : tab;

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <img className="brand-badge" src={import.meta.env.BASE_URL + "icon.svg"} alt="" />
          <div>
            <div className="brand-title">Cyberpunk <b>RED</b> Suite</div>
            <div className="brand-sub">{suite.data.combat.active ? `战斗中 · 第 ${suite.data.combat.round} 轮` : "夜之城 / 跑团工作台"}</div>
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              if (suite.isObr) {
                await openInitiativeHud();
                suite.setLastLog("已打开顶部先攻顺序悬浮窗");
              } else {
                window.open(`${import.meta.env.BASE_URL}?mode=hud`, "_blank", "width=640,height=210");
              }
            }}
            title="呼出顶部先攻顺序悬浮窗"
          >
            <PanelTop size={12} /> 先攻栏
          </button>
          <span className={`env-pill ${suite.isObr ? "obr" : ""}`}>
            {suite.isObr ? `OBR · ${suite.playerRole}` : "预览"}
          </span>
        </div>
      </header>

      <nav className={`tab-bar ${isGm ? "tab-bar-7" : "tab-bar-6"}`}>
          <button
            className={`tab-btn ${activeTab === "characters" ? "active" : ""}`}
            onClick={() => setTab("characters")}
          >
            <Users size={12} />
            <span>角色卡</span>
          </button>

        <button
          className={`tab-btn ${activeTab === "bestiary" ? "active" : ""}`}
          onClick={() => setTab("bestiary")}
        >
          <Skull size={12} />
          <span>图鉴</span>
        </button>

        <button
          className={`tab-btn ${activeTab === "dice" ? "active" : ""}`}
          onClick={() => setTab("dice")}
        >
          <Dices size={12} />
          <span>骰子</span>
        </button>

        <button
          className={`tab-btn ${activeTab === "wiki" ? "active" : ""}`}
          onClick={() => setTab("wiki")}
        >
          <BookOpen size={12} />
          <span>速查</span>
        </button>

        <button className={`tab-btn ${activeTab === "netrunner" ? "active" : ""}`} onClick={() => setTab("netrunner")}>
          <Network size={12} /><span>网行者</span>
        </button>

        {isGm && (
          <button
            className={`tab-btn ${activeTab === "tokens" ? "active" : ""}`}
            onClick={() => setTab("tokens")}
          >
            <Link2 size={12} />
            <span>血条</span>
          </button>
        )}

        <button
          className={`tab-btn ${activeTab === "gm" ? "active" : ""}`}
          onClick={() => setTab("gm")}
        >
          <Sliders size={12} />
          <span>{isGm ? "场控" : "浮窗"}</span>
        </button>
      </nav>

      {/* Main Content */}
      <main key={activeTab} className="app-body">
        {isGm && activeTab === "characters" && <RosterRecovery />}
        {!isGm && activeTab === "characters" && sharedRoster.status && (
          <div className="card" role="status">{sharedRoster.status}</div>
        )}
        {activeTab === "characters" && (
          <CharacterPanel
            key={suite.playerRole}
            npcContext={isGm ? suite : undefined}
            isGm={isGm}
            viewerId={suite.isObr && !isGm ? OBR.player.id : undefined}
            assignablePlayers={sharedRoster.players}
            characters={isGm ? suite.data.characters : sharedRoster.characters}
            tokenLinks={isGm ? suite.data.tokenLinks : {}}
            initialCharId={initialCharId}
            onUpsert={isGm ? suite.upsertCharacter : sharedRoster.save}
            onDelete={suite.deleteCharacter}
            onImport={suite.importCharacters}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
            }}
            onAddAllToCombat={suite.addAllCharactersToCombat}
            onRecordRoll={suite.recordDiceRoll}
            onLog={suite.setLastLog}
          />
        )}

        {activeTab === "bestiary" && (
          <NpcBestiaryPanel
            isGm={isGm}
            onImportCharacter={suite.upsertCharacter}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
            }}
          />
        )}

        {activeTab === "dice" && <Team gm={isGm} cards={isGm?suite.data.characters:sharedRoster.characters}/>}
        {activeTab === "netrunner" && <NetworkBoard cards={isGm?suite.data.characters:sharedRoster.characters} gm={isGm} combat={suite.data.combat}/>}
        {activeTab === "gm" && isGm && <History/>}
        {activeTab === "dice" && (
          <DicePanel
            cards={isGm?suite.data.characters:sharedRoster.characters.filter(c=>c.editorPlayerId===OBR.player.id)}
            diceLog={suite.data.diceLog || []}
            playerRole={suite.playerRole}
            rollerName={suite.playerRole === "GM" ? "GM" : "玩家"}
            onRecordRoll={suite.recordDiceRoll}
            onClearLog={suite.clearDiceLog}
          />
        )}

        {activeTab === "wiki" && <RulesWikiPanel />}
        {activeTab === "netrunner" && <NetrunnerReferencePanel />}

        {isGm && activeTab === "tokens" && (
          <TokenSyncPanel
            isObr={suite.isObr}
            tokens={suite.sceneTokens}
            characters={suite.data.characters}
            npcContext={suite}
            onSyncSheets={suite.syncSheets}
            tokenLinks={suite.data.tokenLinks}
            tokenAuras={suite.data.tokenAuras || {}}
            settings={suite.data.settings}
            onRefreshTokens={suite.refreshTokens}
            onLinkToken={suite.linkTokenToCharacter}
            onToggleTokenBar={suite.toggleTokenBarVisibility}
            onUpdateTokenAura={suite.updateTokenAura}
            onUpdateSettings={suite.updateSettings}
            onFocusToken={suite.focusTokenOnMap}
            onAddTokenToCombat={suite.addTokenToCombat}
            onAddAllTokensToCombat={suite.addAllSceneTokensToCombat}
            onApplyDamageToCharacter={suite.applyDamageToCharacter}
            onUpsertCharacter={suite.upsertCharacter}
          />
        )}

        {activeTab === "gm" && (
          <GmControlPanel
            playerRole={suite.playerRole}
            onLog={suite.setLastLog}
          />
        )}
      </main>

      {/* Status Log Footer */}
      {suite.lastLog && <footer className="log-bar">▸ {suite.lastLog}</footer>}

      {/* Local Preview Transition Overlay (for standalone browser testing) */}
      {localTransition && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className={`transition-banner transition-${localTransition.variant || "combat"}`}
            style={{
              animationDuration: `${((localTransition.durationMs || 2800) / 1000).toFixed(2)}s`,
            }}
          >
            {localTransition.kicker && (
              <div className="transition-kicker">{localTransition.kicker}</div>
            )}
            <div className="transition-title">{localTransition.title}</div>
            {localTransition.subtitle && (
              <div className="transition-sub">{localTransition.subtitle}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
