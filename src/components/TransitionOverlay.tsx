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
  const subtitle = params.get("subtitle") || "";
  const customKicker = params.get("kicker") || "";
  const variant = params.get("variant") || "combat";
  const durationMs = Math.max(
    1500,
    Math.min(8000, parseInt(params.get("duration") || "2800", 10) || 2800)
  );

  useEffect(() => {
    document.documentElement.classList.add("hud-mode");
    document.body.classList.add("hud-mode");
    return () => {
      document.documentElement.classList.remove("hud-mode");
      document.body.classList.remove("hud-mode");
    };
  }, []);

  const kicker = customKicker.trim() || VARIANT_KICKERS[variant] || VARIANT_KICKERS.combat;
  const durSec = `${(durationMs / 1000).toFixed(2)}s`;

  return (
    <div className="transition-stage">
      <div
        className={`transition-banner transition-${variant}`}
        style={{
          animationDuration: variant === "maxtac" ? `${durSec}, 0.45s` : durSec,
        }}
      >
        {kicker && <div className="transition-kicker">{kicker}</div>}
        <div className="transition-title">{title}</div>
        {subtitle && <div className="transition-sub">{subtitle}</div>}
      </div>
    </div>
  );
};
