import React, { useState } from "react";
import { Users, Skull, BookOpen, Link2, Music, PanelTop } from "lucide-react";
import { useRedSuite } from "./hooks/useRedSuite";
import { CharacterPanel } from "./components/CharacterPanel";
import { NpcBestiaryPanel } from "./components/NpcBestiaryPanel";
import { RulesWikiPanel } from "./components/RulesWikiPanel";
import { TokenSyncPanel } from "./components/TokenSyncPanel";
import { MusicAndGmPanel } from "./components/MusicAndGmPanel";
import { openInitiativeHud, PanelTabId } from "./services/obrBridge";

const VALID_TABS: PanelTabId[] = ["characters", "bestiary", "wiki", "tokens", "music"];

function getInitialTab(): PanelTabId {
  const t = new URLSearchParams(window.location.search).get("tab") as PanelTabId | null;
  return t && VALID_TABS.includes(t) ? t : "characters";
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<PanelTabId>(getInitialTab);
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

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-badge">R</div>
          <div>
            <div className="brand-title">Cyberpunk RED Suite</div>
            <div className="brand-sub">工作台 · 角色卡 · 图鉴 · 速查 · 联动</div>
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

      {/* Navigation Tabs (5 non-duplicate modules; Initiative lives exclusively in Top HUD) */}
      <nav className="tab-bar tab-bar-5">
        <button
          className={`tab-btn ${tab === "characters" ? "active" : ""}`}
          onClick={() => setTab("characters")}
        >
          <Users size={12} />
          <span>角色卡</span>
        </button>

        <button
          className={`tab-btn ${tab === "bestiary" ? "active" : ""}`}
          onClick={() => setTab("bestiary")}
        >
          <Skull size={12} />
          <span>图鉴</span>
        </button>

        <button
          className={`tab-btn ${tab === "wiki" ? "active" : ""}`}
          onClick={() => setTab("wiki")}
        >
          <BookOpen size={12} />
          <span>速查</span>
        </button>

        <button
          className={`tab-btn ${tab === "tokens" ? "active" : ""}`}
          onClick={() => setTab("tokens")}
        >
          <Link2 size={12} />
          <span>血条</span>
        </button>

        <button
          className={`tab-btn ${tab === "music" ? "active" : ""}`}
          onClick={() => setTab("music")}
        >
          <Music size={12} />
          <span>GM/音乐</span>
        </button>
      </nav>

      {/* Main Content */}
      <main className="app-body">
        {tab === "characters" && (
          <CharacterPanel
            characters={suite.data.characters}
            tokenLinks={suite.data.tokenLinks}
            onUpsert={suite.upsertCharacter}
            onDelete={suite.deleteCharacter}
            onImport={suite.importCharacters}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              if (suite.isObr) await openInitiativeHud();
            }}
            onApplyDamage={suite.applyDamageToCharacter}
            onLog={suite.setLastLog}
          />
        )}

        {tab === "bestiary" && (
          <NpcBestiaryPanel
            onImportCharacter={suite.upsertCharacter}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              if (suite.isObr) await openInitiativeHud();
            }}
            onLog={suite.setLastLog}
          />
        )}

        {tab === "wiki" && <RulesWikiPanel />}

        {tab === "tokens" && (
          <TokenSyncPanel
            isObr={suite.isObr}
            tokens={suite.sceneTokens}
            characters={suite.data.characters}
            tokenLinks={suite.data.tokenLinks}
            settings={suite.data.settings}
            onRefreshTokens={suite.refreshTokens}
            onLinkToken={suite.linkTokenToCharacter}
            onToggleTokenBar={suite.toggleTokenBarVisibility}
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

        {tab === "music" && (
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
