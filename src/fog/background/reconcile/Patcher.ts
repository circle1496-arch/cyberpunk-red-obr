import OBR, { Item } from "@owlbear-rodeo/sdk";

/**
 * A helper class that buffers incoming changes to the local OBR scene and submits
 * those changes as a batch update at a later time
 */
export class Patcher {
  // Staged changes
  private additions: Item[] = [];
  private deletions: string[] = [];
  private updates: Map<string, ((item: Item) => void)[]> = new Map();
  private ready = false;
  private queue = Promise.resolve();
  constructor(private fail: (error: unknown) => void) {}

  setReady(ready: boolean) {
    this.ready = ready;
  }

  /**
   * Stage additions to the local scene that will be submitted after this reconcile step
   */
  addItems(...items: Item[]) {
    this.additions.push(...items);
  }

  /**
   * Stage deletions to the local scene that will be submitted after this reconcile step
   */
  deleteItems(...ids: string[]) {
    this.deletions.push(...ids);
  }

  /**
   * Stage updates to the local scene that will be submitted after this reconcile step
   */
  updateItems(...updates: [string, (item: Item) => void][]) {
    for (const [id, updater] of updates) {
      const values = this.updates.get(id);
      if (values) {
        values.push(updater);
      } else {
        this.updates.set(id, [updater]);
      }
    }
  }

  /**
   * Submit all staged changes to the OBR local scene
   */
  submitChanges() {
    const { additions, deletions, updates } = this;
    if (!additions.length && !deletions.length && !updates.size) return this.queue;
    this.additions = [];
    this.deletions = [];
    this.updates = new Map();
    if (!this.ready) return this.queue;
    this.queue = this.queue.then(async () => {
      if (!this.ready) return;
      if (deletions.length) await OBR.scene.local.deleteItems(deletions);
      if (this.ready && additions.length) await OBR.scene.local.addItems(additions);
      if (this.ready && updates.size) await OBR.scene.local.updateItems([...updates.keys()], items => {
        for (const item of items) for (const apply of updates.get(item.id) ?? []) apply(item);
      });
    }).catch(this.fail);
    return this.queue;
  }
}
