import React, { useState } from "react";
import { Swords, Users, Link2 } from "lucide-react";
import { useRedSuite } from "./hooks/useRedSuite";
import { CombatPanel } from "./components/CombatPanel";
import { CharacterPanel } from "./components/CharacterPanel";
import { TokenSyncPanel } from "./components/TokenSyncPanel";
import { openInitiativeHud } from "./services/obrBridge";

type TabId = "combat" | "characters" | "tokens";

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>("combat");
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
            <div className="brand-sub">1d10+REF · 角色卡 · Token 联动</div>
          </div>
        </div>
        <span className={`env-pill ${suite.isObr ? "obr" : ""}`}>
          {suite.isObr ? `OBR · ${suite.playerRole}` : "本地预览模式"}
        </span>
      </header>

      {/* Navigation Tabs */}
      <nav className="tab-bar">
        <button
          className={`tab-btn ${tab === "combat" ? "active" : ""}`}
          onClick={() => setTab("combat")}
        >
          <Swords size={13} />
          <span>战斗先攻</span>
          <span className="tab-count">{suite.data.combat.combatants.length}</span>
        </button>

        <button
          className={`tab-btn ${tab === "characters" ? "active" : ""}`}
          onClick={() => setTab("characters")}
        >
          <Users size={13} />
          <span>角色卡</span>
          <span className="tab-count">{suite.data.characters.length}</span>
        </button>

        <button
          className={`tab-btn ${tab === "tokens" ? "active" : ""}`}
          onClick={() => setTab("tokens")}
        >
          <Link2 size={13} />
          <span>Token 联动</span>
          <span className="tab-count">{suite.sceneTokens.length}</span>
        </button>
      </nav>

      {/* Main Content */}
      <main className="app-body">
        {tab === "combat" && (
          <CombatPanel
            combat={suite.data.combat}
            playerRole={suite.playerRole}
            onAddSelectedTokens={suite.addSelectedTokensToCombat}
            onRollAll={suite.rollAllInitiatives}
            onRollSingle={suite.rollSingleInitiative}
            onUpdateCombatant={suite.updateCombatant}
            onRemoveCombatant={suite.removeCombatant}
            onStartOrEnd={suite.startOrEndCombat}
            onStepTurn={suite.stepTurn}
            onApplyDamage={suite.applyDamageToCombatant}
            onFocusToken={suite.focusTokenOnMap}
            onOpenHud={async () => {
              if (suite.isObr) {
                await openInitiativeHud();
                suite.setLastLog("已打开顶部先攻顺序悬浮窗");
              } else {
                window.open(`${import.meta.env.BASE_URL}?mode=hud`, "_blank", "width=620,height=220");
              }
            }}
          />
        )}

        {tab === "characters" && (
          <CharacterPanel
            characters={suite.data.characters}
            tokenLinks={suite.data.tokenLinks}
            onUpsert={suite.upsertCharacter}
            onDelete={suite.deleteCharacter}
            onImport={suite.importCharacters}
            onAddToCombat={async (char) => {
              await suite.addCharacterToCombat(char);
              setTab("combat");
            }}
            onApplyDamage={suite.applyDamageToCharacter}
            onLog={suite.setLastLog}
          />
        )}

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
              setTab("combat");
            }}
            onApplyDamageToCharacter={suite.applyDamageToCharacter}
            onUpsertCharacter={suite.upsertCharacter}
          />
        )}
      </main>

      {/* Status Log Footer */}
      {suite.lastLog && <footer className="log-bar">▸ {suite.lastLog}</footer>}
    </div>
  );
};

export default App;
