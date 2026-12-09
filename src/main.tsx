import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { InitiativeHud } from "./components/InitiativeHud";
import "./styles.css";

const params = new URLSearchParams(window.location.search);
const isHudMode = params.get("mode") === "hud";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{isHudMode ? <InitiativeHud /> : <App />}</React.StrictMode>
);
