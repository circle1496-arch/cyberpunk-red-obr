import React from "react";
import ReactDOM from "react-dom/client";
const App = React.lazy(() => import("./App"));
const InitiativeHud = React.lazy(() => import("./components/InitiativeHud").then(m => ({default:m.InitiativeHud})));
const QuickDock = React.lazy(() => import("./components/QuickDock").then(m => ({default:m.QuickDock})));
const QuickSearchBar = React.lazy(() => import("./components/QuickSearchBar").then(m => ({default:m.QuickSearchBar})));
const TransitionOverlay = React.lazy(() => import("./components/TransitionOverlay").then(m => ({default:m.TransitionOverlay})));
const QuickTokenPopover = React.lazy(() => import("./components/QuickTokenPopover").then(m => ({default:m.QuickTokenPopover})));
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
  <React.StrictMode><React.Suspense fallback={null}>{renderRoot()}</React.Suspense></React.StrictMode>
);
