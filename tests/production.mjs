// Run against a local VITE_BASE=/cyberpunk-red-obr/ build. Simulate only the OBR host.
import {preview} from "vite";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const base = "/cyberpunk-red-obr/";
const server = await preview({base,preview:{host:"127.0.0.1",port:4219}});
const browser = await chromium.launch({channel:process.env.RED_BROWSER || "chrome"});
try {
  const p=await browser.newPage();
  p.setDefaultTimeout(8000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  let attempts=0;
  await p.route("**/*.wasm",r=>++attempts===1?r.fulfill({status:503,body:"unavailable"}):r.continue());
  await p.goto(server.resolvedUrls.local[0]+"Dynamic-Fog-LICENSE.txt");
  await p.evaluate(async base=>{
    document.body.innerHTML="";
    window.sent=[];
    window.mount=async name=>{
      const frame=document.createElement("iframe");
      frame.width="250";frame.height="194";
      frame.src=base+name+"?obrref="+encodeURIComponent(btoa(location.origin+" test-room"));
      const loaded=new Promise(r=>frame.onload=r);
      document.body.append(frame);
      await loaded;
      frame.contentWindow.postMessage({id:"OBR_READY",data:{userId:"gm",ref:"test"}},location.origin);
    };
    window.addEventListener("message",e=>{
      const {id,data,nonce}=e.data;
      if (!nonce) return;
      sent.push({id,data});
      const result={ready:true,role:"GM",players:[],connectionId:"test",dpi:150,width:1200,height:800,
        selection:["lamp"],metadata:id==="OBR_SCENE_GET_METADATA"?{"com.redsuite.obr/fog-enabled":true}:{},
        items:[{type:"IMAGE",layer:"PROP",id:"lamp",position:{x:0,y:0},scale:{x:1,y:1},rotation:0,visible:true,
          metadata:{"rodeo.owlbear.dynamic-fog/light":{attenuationRadius:900}}}]};
      e.source.postMessage({id:id+"_RESPONSE"+nonce,data:result},location.origin);
    });
    await mount("background.html");
  },base);
  await p.waitForFunction(()=>sent.filter(m=>m.id==="OBR_POPOVER_OPEN").length===3 && sent.some(m=>m.data?.data?.report?.动态雾?.includes("异常")));
  await p.evaluate(()=>document.querySelector("iframe").contentWindow.postMessage({id:"OBR_BROADCAST_MESSAGE_com.redsuite.obr/diagnostics",data:{connectionId:"test",data:{kind:"repair"}}},location.origin));
  await p.waitForFunction(()=>sent.some(m=>m.data?.data?.report?.动态雾==="已启动"));
  assert.equal(attempts,2);
  assert.equal(await p.evaluate(()=>sent.filter(m=>m.id==="OBR_POPOVER_OPEN").length),3);
  assert.ok(await p.evaluate(()=>sent.some(m=>m.id==="OBR_SCENE_LOCAL_ADD_ITEMS"&&m.data.items[0].type==="LIGHT")));
  await p.evaluate(()=>mount("light.html"));
  const menu=p.frameLocator("iframe").last();
  await menu.locator("button").first().click();
  await menu.getByText("已应用").waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS packaged SDK handshake, subpath, 503 isolation, manual recovery, three windows and light menu");
} finally {
  await browser.close();
  server.httpServer.close();
}
