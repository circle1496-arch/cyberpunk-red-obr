import { Reactor } from "../Reactor";
import { getPluginId } from "../../../util/getPluginId";
import { LightActor } from "../actors/LightActor";
import { Reconciler } from "../Reconciler";
import { Item } from "@owlbear-rodeo/sdk";

export class LightReactor extends Reactor {
  constructor(reconciler: Reconciler) {
    super(reconciler, LightActor);
  }

  // Attached lights follow position and rotation in OBR without a JS patch on every drag.
  diff(a: Item, b: Item) {
    const key = getPluginId("light");
    return a.visible !== b.visible || JSON.stringify(a.metadata[key]) !== JSON.stringify(b.metadata[key]);
  }

  filter(item: Item): boolean {
    return getPluginId("light") in item.metadata;
  }
}
