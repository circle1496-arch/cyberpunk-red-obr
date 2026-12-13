import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 5199 } });
await server.listen();
const url = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: process.env.RED_BROWSER || "chrome", headless: true });
  const errors = [];
  async function page() {
    const p = await browser.newPage({ viewport: { width: 460, height: 640 } });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    return p;
  }
  {
    const p = await page();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    console.log(
      await p.evaluate(async () => {
        const { default: obr } = await import(
          performance.getEntriesByType("resource").find((x) => x.name.includes("owlbear-rodeo_sdk.js"))
            .name
        );
        const m = await import("/src/services/obrBridge.ts");
        const items = [
          {
            id: "token",
            type: "IMAGE",
            layer: "CHARACTER",
            position: { x: 100, y: 100 },
            visible: true,
          },
        ];
        Object.defineProperty(obr, "isAvailable", { value: true, configurable: true });
        Object.defineProperty(obr.player, "id", { value: "gm" });
        obr.player.getRole = async () => "GM";
        obr.scene.isReady = async () => true;
        obr.scene.grid.getDpi = async () => 150;
        Object.assign(obr.scene.items, {
          getItems: async () => items,
          addItems: async (a) => items.push(...a),
          updateItems: async (ids, fn) => fn(items.filter((x) => ids.includes(x.id))),
          deleteItems: async (ids) => {
            for (const id of ids)
              items.splice(
                items.findIndex((x) => x.id === id),
                1,
              );
          },
        });
        const c = { tokenId: "token", currentHp: 100, maxHp: 100 };
        const data = {
          tokenStatuses: {},
          characters: [],
          settings: { showTokenHealthBar: true },
          combat: { combatants: [c] },
          tokenLinks: {},
        };
        const sync = () => m.syncTokenOverlaysOnScene(data);
        const check = (ok, msg) => {
          if (!ok) throw Error(msg);
        };
        const now = Date.now;
        Date.now = () => 12345678;
        await sync();
        Date.now = now;
        const bg = items.find((i) => i.metadata?.[m.OVERLAY_PART_KEY] === "bar-bg");
        const f = items.find((i) => i.metadata?.[m.OVERLAY_PART_KEY] === "bar-fill");
        check(f.zIndex > bg.zIndex && f.style.fillColor === "#FF2A3C" && f.visible, "new");
        f.zIndex = bg.zIndex + -2;
        c.currentHp = 25;
        await sync();
        check(
          f.zIndex > bg.zIndex &&
            f.style.fillColor === "#FFB020" &&
            f.width === 34 &&
            items.length === 4,
          "legacy",
        );
        c.currentHp = 0;
        await sync();
        check(!f.visible, "zero");
        c.currentHp = 1;
        c.maxHp = 500;
        await sync();
        check(f.visible && f.width === 1, "low");
        c.hidden = true;
        await sync();
        check(!f.visible && !bg.visible, "hidden");
        c.hidden = false;
        c.currentHp = 500;
        await sync();
        check(f.visible && f.style.fillColor === "#FF2A3C", "heal");
        items.splice(items.indexOf(bg), 1);
        await sync();
        check(items.length === 3 && f.zIndex > items.at(-1).zIndex, "missing bg");
        data.settings.showTokenHealthBar = false;
        await sync();
        check(items.length === 1, "off");
        data.tokenStatuses = { token: ["prone", "on_fire", "stunned", "hold"] };
        data.timers = { token: { on_fire: 3 } };
        await sync();
        check(
          items.length === 5 &&
            items.slice(1).every((x) => x.text.type === "PLAIN") &&
            items[2].text.plainText === "着火3" &&
            items[4].position.y < items[1].position.y,
          "status",
        );
        items[1].text.type = "RICH";
        data.tokenStatuses.token = ["poison"];
        await sync();
        check(
          items.length === 2 && items[1].text.type === "PLAIN" && items[1].text.plainText === "中毒",
          "repair",
        );
        c.hidden = true;
        await sync();
        check(!items[1].visible, "hide");
        Object.defineProperty(obr, "isAvailable", { value: false, configurable: true });
        const u = await import("/src/services/session.ts");
        const cards = m.loadCharactersLocal();
        const v = cards[0];
        v.editorPlayerId = "alice";
        m.saveCharactersLocal(cards);
        const q = {
          id: "x",
          skill: "察觉",
          hidden: true,
          secret: true,
          luck: true,
          dv: 16,
          rows: [{ id: v.id, name: v.handle }],
        };
        await u.change({ check: q });
        await u.respond("x", v.id, 1, false, "bob");
        check(!u.readSession(true).check.rows[0].result, "permission");
        await Promise.all([
          u.respond("x", v.id, 1, false, "alice"),
          u.respond("x", v.id, 1, false, "alice"),
        ]);
        check(m.loadCharactersLocal()[0].currentLuck === v.currentLuck - 1, "dedup");
        check(
          u.readSession(false).check.rows[0].result === "已处理" &&
            u.readSession(false).check.dv === undefined,
          "secret",
        );
        const h = await import("/src/services/combat.ts");
        const a = await m.loadRoomSyncData();
        a.combat.combatants = [
          { id: "a", name: "same", isNpc: true, currentHp: 50 },
          { id: "b", name: "same", isNpc: true, currentHp: 50 },
        ];
        const before = await m.saveRoomSyncData(a);
        const after = structuredClone(before);
        after.combat.combatants[0].currentHp = 22;
        const state = await m.saveRoomSyncData(after);
        await h.recordChange(before, state);
        const key = await h.historyKey(),
          log = h.logs(key)[0];
        await h.undo(key, log.time);
        check(
          (await m.loadRoomSyncData()).combat.combatants.every((c) => c.currentHp === 50),
          "undo",
        );
        return "PASS HP, status, repair, visibility, authorization, duplicate rolls, secret DV, undo";
      }),
    );
  }
  {
    const p = await page();
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    for (const tab of await p.locator(".tab-btn").all()) {
      await tab.click();
      assert.equal(
        await p.locator(".app-body").evaluate((e) => e.scrollWidth - e.clientWidth),
        0,
        await tab.innerText(),
      );
    }
    await click("角色卡");
    await p.getByTitle("编辑角色卡").first().click();
    await p.locator("button").filter({ hasText: "跳至技能库" }).click();
    await p.getByPlaceholder("技能名 / English / 属性").fill("Judo");
    await p.getByLabel("添加目录技能").selectOption("武术：柔道");
    await p.getByPlaceholder("技能名 / English / 属性").fill("");
    await p.locator("button").filter({ hasText: "补齐基础" }).click();
    await p.locator("button").filter({ hasText: "保存" }).first().click();
    await click("骰子");
    await p.getByLabel("检定角色").selectOption({index:1});
    await p.getByLabel("角色技能").selectOption({index:1});
    await p.getByText("投 1d10",{exact:true}).click();
    await p.getByText("发起团队检定").waitFor();
    await click("发起团队检定");
    await p.getByText("发起检定 ·", { exact: false }).first().click();
    await p.getByText("代投").first().click();
    await p
      .locator(".ops")
      .filter({ hasText: /成功|失败/ })
      .first()
      .waitFor();
    await click("网行者");
    await p.locator("summary").first().click();
    await click("＋ 添加楼层");
    await p.locator(".node input[type=checkbox]").first().check();
    await click("同步公开节点");
    await click("已同步公开节点");
    console.log(
      await p.evaluate(async () => {
        const m = await import("/src/services/session.ts");
        const d = m.readSession(false);
        if (d.board.floors.length !== 1 || d.check.dv !== undefined || !d.check.rows[0].result)
          throw Error("view");
        const x = await import("/src/services/obrBridge.ts");
        const o = await x.loadRoomSyncData();
        const a = {
          ...o,
          tokenStatuses: { A: ["prone", "hold", "emp"], B: ["out"] },
          timers: { A: { prone: 1, hold: -2, emp: 2 }, B: { out: -1 } },
          combat: { turnIndex: 0, round: 1, combatants: [{ tokenId: "A" }, { tokenId: "B" }] },
        };
        const t = (await import("/src/utils/conditions.ts")).advance(a, 1, 2);
        if (t.tokenStatuses.B || t.tokenStatuses.A.join() !== "emp" || t.timers.A.emp !== 1)
          throw Error("advance");
        return "PASS session, advance";
      }),
    );
    await p.goto(url + "?mode=quick-status&tokenId=A");
    await click("着火");
    await p.getByText("着火 ✓").waitFor();
    await p.goto(url + "?tab=gm");
    await p.locator("summary").first().click();
    await click("撤销");
    await p.getByText("暂无可撤销操作").waitFor();
    await p.goto(url + "?mode=quick-status&tokenId=A");
    await click("着火");
    await p.getByText("着火 ✓").waitFor();
    await p.goto(url + "?mode=search");
    await p.locator("input").fill("ＤＥＸ 柔道");
    await p.getByText("武术：柔道", { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS workbench, skills, team, floor visibility, status, search");
  }
} finally {
  await browser?.close();
  await server.close();
}
