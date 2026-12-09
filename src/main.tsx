import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { InitiativeHud } from "./components/InitiativeHud";
import { QuickDock } from "./components/QuickDock";
import { QuickSearchBar } from "./components/QuickSearchBar";
import { TransitionOverlay } from "./components/TransitionOverlay";
import { QuickTokenPopover } from "./components/QuickTokenPopover";
import "./styles.css";

const params = new URLSearchParams(window.location.search);
const mode = params.get("mode");
const tokenId = params.get("tokenId") || "";

function renderRoot() {
  if (mode === "hud") return <InitiativeHud />;
  if (mode === "dock") return <QuickDock />;
  if (mode === "search") return <QuickSearchBar />;
  if (mode === "transition") return <TransitionOverlay />;
  if (mode === "quick-damage" || mode === "quick-status") {
    return <QuickTokenPopover mode={mode} tokenId={tokenId} />;
  }
  return <App />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{renderRoot()}</React.StrictMode>
);
