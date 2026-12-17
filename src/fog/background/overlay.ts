import OBR from "@owlbear-rodeo/sdk";
import { Reconciler } from "./reconcile/Reconciler";
import { LightOverlayReactor } from "./reconcile/reactors/LightOverlayReactor";
import { DoorOverlayReactor } from "./reconcile/reactors/DoorOverlayReactor";

export function initOverlay(reconciler: Reconciler) {
  let fresh = true;
  const off = OBR.tool.onToolChange(id => { fresh = false; handleToolChange(id, reconciler); });
  OBR.tool.getActiveTool().then(id => { if (fresh) handleToolChange(id, reconciler); }).catch(console.warn);
  return () => { fresh = false; off(); };
}

function handleToolChange(id: string, reconciler: Reconciler) {
  if (id === "rodeo.owlbear.tool/fog") {
    if (!reconciler.find(LightOverlayReactor)) showOverlay(reconciler);
  } else {
    removeOverlay(reconciler);
  }
}
async function showOverlay(reconciler: Reconciler) {
  reconciler.register(
    new LightOverlayReactor(reconciler),
    new DoorOverlayReactor(reconciler)
  );
}

async function removeOverlay(reconciler: Reconciler) {
  const lightOverlay = reconciler.find(LightOverlayReactor);
  if (lightOverlay) {
    reconciler.unregister(lightOverlay);
  }
  const doorOverlay = reconciler.find(DoorOverlayReactor);
  if (doorOverlay) {
    reconciler.unregister(doorOverlay);
  }
}
