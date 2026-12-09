import React, { useEffect } from "react";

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

  return (
    <div className="transition-stage">
      <div className={`transition-banner transition-${variant}`}>
        <div className="transition-scanline" />
        <div className="transition-kicker">// CYBERPUNK RED SYSTEM BROADCAST //</div>
        <div className="transition-title">{title}</div>
        {subtitle && <div className="transition-sub">{subtitle}</div>}
      </div>
    </div>
  );
};
