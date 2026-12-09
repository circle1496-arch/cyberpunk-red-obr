import React, { useEffect } from "react";

const VARIANT_KICKERS: Record<string, string> = {
  combat: "// COMBAT TIME · 3 SECONDS PER ROUND //",
  netrun: "// NET ARCHITECTURE · INTERFACE CONNECTED //",
  downtime: "// DOWNTIME · RECOVERY · REPAIR · HUSTLE //",
  nightcity: "// NIGHT CITY · 2045 TIME OF THE RED //",
  critical: "// ⚠ CRITICAL BIO-MONITOR ALERT ⚠ //",
  maxtac: "// ⚠ TRAUMA TEAM · MAXTAC AIRBORNE INBOUND ⚠ //",
  scene: "// NIGHT CITY · SCENE TRANSITION //",
  alert: "// SYSTEM ALERT //",
};

export const TransitionOverlay: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const title = params.get("title") || "COMBAT INITIATED";
  const subtitle = params.get("subtitle") || "CYBERPUNK RED · NIGHT CITY";
  const variant = params.get("variant") || "combat";

  useEffect(() => {
    document.documentElement.classList.add("hud-mode");
    document.body.classList.add("hud-mode");
    return () => {
      document.documentElement.classList.remove("hud-mode");
      document.body.classList.remove("hud-mode");
    };
  }, []);

  const kicker = VARIANT_KICKERS[variant] || VARIANT_KICKERS.combat;

  return (
    <div className="transition-stage">
      <div className={`transition-banner transition-${variant}`}>
        <div className="transition-kicker">{kicker}</div>
        <div className="transition-title">{title}</div>
        {subtitle && <div className="transition-sub">{subtitle}</div>}
      </div>
    </div>
  );
};
