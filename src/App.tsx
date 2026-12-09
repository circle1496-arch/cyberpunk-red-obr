import React, { useState } from "react";
import { Users, Skull, BookOpen, Link2, Music, PanelTop, Dices } from "lucide-react";
import { useRedSuite } from "./hooks/useRedSuite";
import { CharacterPanel } from "./components/CharacterPanel";
import { NpcBestiaryPanel } from "./components/NpcBestiaryPanel";
import { RulesWikiPanel } from "./components/RulesWikiPanel";
import { DicePanel } from "./components/DicePanel";
import { TokenSyncPanel } from "./components/TokenSyncPanel";
import { MusicAndGmPanel } from "./components/MusicAndGmPanel";
import { openInitiativeHud, PanelTabId } from "./services/obrBridge";

const VALID_TABS: PanelTabId[] = [
  "characters",
  "bestiary",
  "dice",
  "wiki",
  "tokens",
  "music",
];

function getInitialTab(): PanelTabId {
  const t = new URLSearchParams(window.location.search).get("tab") as PanelTabId | null;
  return t && VALID_TABS.includes(t) ? t : "characters";
}

function getInitialCharId(): string | null {
  return new URLSearchParams(window.location.search).get("charId");
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<PanelTabId>(getInitialTab);
  const initialCharId = getInitialCharId();
  const suite = useRedSuite();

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

  const isGm = suite.playerRole === "GM";
  const activeTab: PanelTabId =
    !isGm && (tab === "characters" || tab === "tokens") ? "dice" : tab;

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-badge">R</div>
          <div>
            <div className="brand-title">Cyberpunk RED Suite</div>
            <div className="brand-sub">角色卡 · 图鉴 · 骰子 · 速查 · 血条联动</div>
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

      {/* Navigation Tabs (Character Sheets & HP Bar menu are GM-only) */}
      <nav className={`tab-bar ${isGm ? "tab-bar-6" : "tab-bar-4"}`}>
        {isGm && (
          <button
            className={`tab-btn ${activeTab === "characters" ? "active" : ""}`}
            onClick={() => setTab("characters")}
          >
            <Users size={12} />
            <span>角色卡</span>
          </button>
        )}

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
          className={`tab-btn ${activeTab === "music" ? "active" : ""}`}
          onClick={() => setTab("music")}
        >
          <Music size={12} />
          <span>{isGm ? "GM/音" : "音乐"}</span>
        </button>
      </nav>

      {/* Main Content */}
      <main className="app-body">
        {isGm && activeTab === "characters" && (
          <CharacterPanel
            characters={suite.data.characters}
            tokenLinks={suite.data.tokenLinks}
            initialCharId={initialCharId}
            onUpsert={suite.upsertCharacter}
            onDelete={suite.deleteCharacter}
            onImport={suite.importCharacters}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              if (suite.isObr) await openInitiativeHud();
            }}
            onApplyDamage={suite.applyDamageToCharacter}
            onRecordRoll={suite.recordDiceRoll}
            onLog={suite.setLastLog}
          />
        )}

        {activeTab === "bestiary" && (
          <NpcBestiaryPanel
            onImportCharacter={suite.upsertCharacter}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              if (suite.isObr) await openInitiativeHud();
            }}
            onLog={suite.setLastLog}
          />
        )}

        {activeTab === "dice" && (
          <DicePanel
            diceLog={suite.data.diceLog || []}
            playerRole={suite.playerRole}
            rollerName={suite.playerRole === "GM" ? "GM" : "玩家"}
            onRecordRoll={suite.recordDiceRoll}
            onClearLog={suite.clearDiceLog}
          />
        )}

        {activeTab === "wiki" && <RulesWikiPanel />}

        {isGm && activeTab === "tokens" && (
          <TokenSyncPanel
            isObr={suite.isObr}
            tokens={suite.sceneTokens}
            characters={suite.data.characters}
            tokenLinks={suite.data.tokenLinks}
            tokenAuras={suite.data.tokenAuras || {}}
            settings={suite.data.settings}
            onRefreshTokens={suite.refreshTokens}
            onLinkToken={suite.linkTokenToCharacter}
            onToggleTokenBar={suite.toggleTokenBarVisibility}
            onUpdateTokenAura={suite.updateTokenAura}
            onUpdateSettings={suite.updateSettings}
            onFocusToken={suite.focusTokenOnMap}
            onAddCharacterToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              if (suite.isObr) await openInitiativeHud();
            }}
            onApplyDamageToCharacter={suite.applyDamageToCharacter}
            onUpsertCharacter={suite.upsertCharacter}
          />
        )}

        {activeTab === "music" && (
          <MusicAndGmPanel
            music={suite.data.music}
            playerRole={suite.playerRole}
            onUpdateMusic={suite.updateMusic}
            onLog={suite.setLastLog}
          />
        )}
      </main>

      {/* Status Log Footer */}
      {suite.lastLog && <footer className="log-bar">▸ {suite.lastLog}</footer>}
    </div>
  );
};

export default App;
