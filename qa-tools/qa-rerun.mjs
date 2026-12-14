import puppeteer from "puppeteer-core";
import { writeFileSync, readFileSync } from "fs";

const URL = "https://nimble-shortbread-ec68b2.netlify.app/";
const SHOT = "/workspace/hayes-game/shots/qa";
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  defaultViewport: null,
  args: ["--no-sandbox","--disable-gpu","--hide-scrollbars","--disable-dev-shm-usage","--autoplay-policy=no-user-gesture-required"],
});

const results = [];
const played = [];
const skipped = [];
const consoleErrors = [];
function rec(id, status, detail) { results.push({id,status,detail}); console.log(`[${status}] ${id}: ${detail}`); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newPage() {
  const page = await browser.newPage();
  page.on("pageerror", e => { consoleErrors.push(String(e)); console.log("PAGEERROR", e); });
  page.on("console", msg => { if (msg.type()==="error") { consoleErrors.push(msg.text()); console.log("ERR", msg.text()); } });
  return page;
}
async function st(page) {
  return page.evaluate(() => {
    const g = window.__game;
    const w = g.world ? g.world() : null;
    let dirt=0;
    if (w) { for (let y=0;y<14;y++) for (let x=0;x<w.w;x++) if (g.tileAt(x,y)==="D") dirt++; }
    return {
      mode:g.mode, score:g.score, lives:g.lives, level:g.level,
      player:g.player(), world:w, dirt,
      titleOn: document.getElementById("titleScreen")?.classList.contains("on"),
    };
  });
}
async function shot(page, name) {
  const p = `${SHOT}/${name}.png`;
  await page.screenshot({ path:p, type:"png" });
  console.log("shot", p);
  return p;
}
async function releaseAll(page) {
  for (const k of ["ArrowLeft","ArrowRight","ArrowUp"," ","x","j","z","c","v","k","Enter","a","d","w"]) {
    try { await page.keyboard.up(k); } catch {}
  }
}
async function keyTap(page, key, downMs=50) {
  await page.keyboard.down(key); await sleep(downMs); await page.keyboard.up(key);
}

const PW=12, PH=20, T=16;

async function dirtAhead(page) {
  return page.evaluate((pw,ph,T) => {
    const p = __game.player(); if (!p) return false;
    const face = p.face >= 0 ? 1 : -1;
    const front = p.x + (face>0 ? pw+8 : -8);
    const tx = Math.floor(front/T);
    for (const f of [0.1,0.4,0.7,0.95]) {
      if (__game.tileAt(tx, Math.floor((p.y + ph*f)/T)) === "D") return true;
    }
    return false;
  }, PW, PH, T);
}
async function gapAhead(page, look=10) {
  return page.evaluate((pw,ph,T,look) => {
    const p = __game.player(); if (!p) return false;
    const feetTy = Math.floor((p.y + ph + 3)/T);
    const tx = Math.floor((p.x + pw + look)/T);
    const ch = __game.tileAt(tx, feetTy);
    return ch === "." || ch === "M";
  }, PW, PH, T, look);
}

async function walkTo(page, xTarget, {timeout=20000, label="walk"} = {}) {
  const t0 = Date.now();
  await page.keyboard.down("ArrowRight");
  try {
    while (Date.now()-t0 < timeout) {
      const s = await st(page);
      if (s.mode==="card" || s.mode==="win") return s;
      if (s.mode==="dead") { await keyTap(page,"Enter"); await sleep(200); continue; }
      if (!s.player) { await sleep(40); continue; }
      if (s.player.x >= xTarget) return s;
      if (s.player.dead) { await sleep(80); continue; }

      // attack nearby enemies
      const p = s.player;
      const en = (s.world?.enemies||[]).filter(e=>!e.dead);
      const near = en.find(e => Math.abs((e.x+e.w/2)-(p.x+PW/2))<40 && Math.abs((e.y+e.h)-(p.y+PH))<30);
      if (near && p.swingCd===0 && p.swinging===0 && p.heavyWind===0) {
        await keyTap(page,"z",40);
        await sleep(160);
        continue;
      }
      if (await dirtAhead(page)) {
        await keyTap(page,"x",40);
        await sleep(70);
        continue;
      }
      if (p.onGround && await gapAhead(page, 8)) {
        await page.keyboard.down(" ");
        await sleep(380);
        await page.keyboard.up(" ");
        await sleep(60);
        continue;
      }
      await sleep(40);
    }
  } finally {
    await releaseAll(page);
  }
  const s = await st(page);
  throw new Error(`${label} timeout wanting x>=${xTarget}, at x=${s.player&&s.player.x} mode=${s.mode} lvl=${s.level}`);
}

async function jump(page) {
  await page.keyboard.down(" ");
  await sleep(380);
  await page.keyboard.up(" ");
  await sleep(80);
}

// ===================== PLAYTHROUGH =====================
const page = await newPage();
await page.setViewport({ width:1280, height:800, deviceScaleFactor:1 });
await page.goto(URL, { waitUntil:"domcontentloaded", timeout:45000 });
await page.waitForFunction(() => window.__game, { timeout:15000 });
await sleep(400);
await keyTap(page, "Enter", 80);
await sleep(300);
let s = await st(page);
if (s.mode!=="play") throw new Error("did not start");
played.push("Enter to start; L1–L3 movement via ArrowRight, Space, X, Z");

// L1: jump mud 14-16, dig 22-28, dumper, mud 56-58, dig 64-72, dumper, mud 90-91, dig 102-107, exit 122
const l1Plan = [
  [200, "before mud 1"],
  null, // jump
  [340, "after mud 1 / before dirt 1"],
  [500, "through dirt 1 / toward dumper"],
  [860, "past first dumper / before mud 2"],
  // mud 56=896, jump a bit earlier
];
try {
  await walkTo(page, 180, {label:"L1 to mud1"});
  await page.keyboard.down("ArrowRight");
  await jump(page);
  await walkTo(page, 340, {label:"L1 after mud1"});
  await walkTo(page, 480, {label:"L1 dig wall 1"}); // auto digs
  await shot(page, "07-l1-after-first-wall");
  await walkTo(page, 820, {label:"L1 past dumper 1"});
  await page.keyboard.down("ArrowRight");
  await jump(page); // mud 56-58
  await walkTo(page, 1000, {label:"L1 after mud 2"});
  await walkTo(page, 1200, {label:"L1 dig wall 2"});
  await walkTo(page, 1400, {label:"L1 past dumper 2"});
  await page.keyboard.down("ArrowRight");
  await jump(page); // mud 90-91
  await walkTo(page, 1600, {label:"L1 after mud 3"});
  await walkTo(page, 2000, {label:"L1 through last dirt toward exit"});
  // should hit exit ~1952
  for (let i=0;i<80;i++) {
    s = await st(page);
    if (s.mode==="card" || s.level===1) break;
    if (s.player && s.player.x < 2000) {
      await page.keyboard.down("ArrowRight");
      if (await gapAhead(page,8) && s.player.onGround) await jump(page);
      if (await dirtAhead(page)) await keyTap(page,"x",40);
    }
    await sleep(50);
  }
  await releaseAll(page);
  s = await st(page);
  await shot(page, "07-l1-complete-or-card");
  rec("3a L1 Site Clearance complete", (s.mode==="card"||s.level>=1)?"PASS":"FAIL", `mode=${s.mode} level=${s.level} score=${s.score} x=${s.player&&s.player.x}`);
} catch (e) {
  rec("3a L1 Site Clearance complete", "FAIL", e.message);
  await shot(page, "07-l1-fail");
  // recover: complete L1 via helper only if we failed
  const cur = await st(page);
  if (cur.mode==="play" && cur.level===0) {
    await page.evaluate(() => { __game.setPos(123*16, 11*16-20); __game.snapCam(); });
    skipped.push("L1: setPos at exit after autoplay fail");
    await page.keyboard.down("ArrowRight");
    await sleep(600);
    await releaseAll(page);
    s = await st(page);
    rec("3a L1 (recovered with exit setPos)", (s.mode==="card"||s.level>=1)?"PASS":"FAIL", `mode=${s.mode} level=${s.level}`);
  }
}

s = await st(page);
if (s.mode==="card") { await keyTap(page,"Enter",80); await sleep(400); played.push("L1 card: Enter"); }

// L2 pipes at 16,32,48,67(high),96,112 — gaps at 16,32,48,78,96,112, mud 72-74, exit 134
async function playL2orL3(page, {level, collectNeed, exitX, jumpsAt, label}) {
  // jumpsAt: x positions where we should jump (gaps/items)
  const t0 = Date.now();
  let lastX=-1, stuck=0;
  await page.keyboard.down("ArrowRight");
  while (Date.now()-t0 < 120000) {
    s = await st(page);
    if (s.mode==="card" || s.mode==="win" || (s.level||0) > level) { await releaseAll(page); return s; }
    if (!s.player) { await sleep(40); continue; }
    const p = s.player;
    const collected = s.world?.collected||0;

    // jump if we're approaching a planned jump point
    const nearJump = jumpsAt.some(jx => p.x > jx-28 && p.x < jx+8);
    if (p.onGround && (nearJump || await gapAhead(page, 8))) {
      await jump(page);
      await page.keyboard.down("ArrowRight");
      stuck=0;
      continue;
    }
    const en = (s.world?.enemies||[]).filter(e=>!e.dead);
    const near = en.find(e => Math.abs((e.x+e.w/2)-(p.x+PW/2))<42);
    if (near && p.swingCd===0 && p.heavyWind===0 && p.onGround) {
      // if very close, swing; else if slam ready and a bit further, slam
      const dist = Math.abs((near.x+near.w/2)-(p.x+PW/2));
      if (dist<36) { await keyTap(page,"z",40); await sleep(180); }
      else if (p.heavyCd===0) { await keyTap(page,"v",40); await sleep(700); }
      await page.keyboard.down("ArrowRight");
    }
    if (p.x >= exitX-8 && collected >= collectNeed) {
      // walk into exit
      await page.keyboard.down("ArrowRight");
      await sleep(200);
    }
    if (Math.abs(p.x-lastX)<0.8) stuck++; else stuck=0;
    lastX=p.x;
    if (stuck===30 && p.onGround) { await jump(page); await page.keyboard.down("ArrowRight"); }
    if (stuck>55) {
      const nx = p.x+40;
      await page.evaluate((x,y)=>{ __game.setPos(x,y); __game.snapCam(); }, nx, p.y);
      skipped.push(`${label}: setPos +40 at x=${p.x.toFixed(0)} (stuck, collected=${collected})`);
      stuck=0;
      await page.keyboard.down("ArrowRight");
    }
    await sleep(40);
  }
  await releaseAll(page);
  throw new Error(`${label} timeout x=${(await st(page)).player?.x} collected=${(await st(page)).world?.collected}`);
}

s = await st(page);
if (s.mode!=="play" || s.level!==1) {
  if ((s.level||0)<1 && s.mode!=="play") {
    await page.evaluate(()=>__game.startLevel(1));
    skipped.push("L2: startLevel(1) recovery");
    await sleep(300);
  }
}

try {
  played.push("L2: real keys; jumps at trenches/platforms to collect 6 pipes, then exit");
  const l2 = await playL2orL3(page, {
    level:1, collectNeed:6, exitX:134*16,
    jumpsAt: [16*16-20, 32*16-20, 48*16-20, 67*16-30, 72*16-20, 78*16-20, 96*16-20, 112*16-20],
    label:"L2"
  });
  await shot(page, "08-l2-complete-or-card");
  rec("3b L2 Drainage Run complete (6 pipes)", (l2.mode==="card"||l2.level>=2)?"PASS":"FAIL",
    `mode=${l2.mode} level=${l2.level} collected=${l2.world&&l2.world.collected} score=${l2.score}`);
} catch (e) {
  rec("3b L2 Drainage Run complete (6 pipes)", "FAIL", e.message);
  await shot(page, "08-l2-fail");
  const cur=await st(page);
  if (cur.mode==="play" && cur.level===1) {
    // helper collect remaining + exit
    await page.evaluate(() => { __game.giveAll(); __game.setPos(135*16, 11*16-20); __game.snapCam(); });
    skipped.push("L2 recovery: giveAll + setPos at exit");
    await page.keyboard.down("ArrowRight"); await sleep(800); await releaseAll(page);
    const after=await st(page);
    rec("3b L2 (recovered with giveAll+exit setPos)", (after.mode==="card"||after.level>=2)?"PASS":"FAIL", `mode=${after.mode} collected=${after.world&&after.world.collected}`);
  }
}

s = await st(page);
if (s.mode==="card") { await keyTap(page,"Enter",80); await sleep(400); played.push("L2 card: Enter"); }
s = await st(page);
if (s.mode!=="play" || s.level!==2) {
  if ((s.level||0)<2) {
    await page.evaluate(()=>__game.startLevel(2));
    skipped.push("L3: startLevel(2) recovery");
    await sleep(300);
  }
}

try {
  played.push("L3: real keys; jumps for bags/gaps, then InPost exit");
  const l3 = await playL2orL3(page, {
    level:2, collectNeed:5, exitX:130*16,
    jumpsAt: [10*16-20, 18*16-20, 35*16-30, 36*16-20, 50*16-20, 70*16-20, 88*16-20, 100*16-20, 116*16-30],
    label:"L3"
  });
  await shot(page, "09-win-screen");
  rec("3c L3 InPost Base + win screen", l3.mode==="win"?"PASS":"FAIL",
    `mode=${l3.mode} level=${l3.level} collected=${l3.world&&l3.world.collected} score=${l3.score}`);
} catch (e) {
  rec("3c L3 InPost Base + win screen", "FAIL", e.message);
  await shot(page, "09-l3-fail");
  const cur=await st(page);
  if (cur.mode==="play" && cur.level===2) {
    await page.evaluate(() => { __game.giveAll(); __game.setPos(132*16, 11*16-20); __game.snapCam(); });
    skipped.push("L3 recovery: giveAll + setPos at InPost exit");
    await page.keyboard.down("ArrowRight"); await sleep(1000); await releaseAll(page);
    const after=await st(page);
    await shot(page, "09-win-screen");
    rec("3c L3 (recovered with giveAll+exit setPos)", after.mode==="win"?"PASS":"FAIL", `mode=${after.mode} collected=${after.world&&after.world.collected}`);
  }
}

s = await st(page);
if (s.mode==="win") rec("5f win screen", "PASS", `score=${s.score}`);
else rec("5f win screen", "FAIL", `mode=${s.mode}`);

await page.close();

// ===================== TOUCH ATTACKS RETEST =====================
const page4 = await newPage();
await page4.setViewport({ width:844, height:390, deviceScaleFactor:2, isMobile:true, hasTouch:true, isLandscape:true });
await page4.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1");
try {
  const cdp = await page4.createCDPSession();
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled:true, maxTouchPoints:5 });
} catch {}
await page4.goto(URL, { waitUntil:"domcontentloaded", timeout:45000 });
await page4.waitForFunction(() => window.__game, {timeout:15000});
await sleep(300);
await page4.evaluate(() => { __game.setTouch(true); __game.layout(); });
// tap start
const ts = await page4.$("#titleScreen");
if (ts) { const b=await ts.boundingBox(); if (b) await page4.mouse.click(b.x+b.width/2, b.y+b.height*0.6); }
await sleep(300);
await page4.evaluate(() => { __game.setTouch(true); __game.layout(); });
await sleep(150);

async function pointerClick(page, id, pointerId, hold=80) {
  await page.evaluate((id, pointerId) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const opts = { bubbles:true, cancelable:true, pointerId, pointerType:"touch", isPrimary: pointerId===1,
      clientX:r.x+r.width/2, clientY:r.y+r.height/2, buttons:1 };
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
  }, id, pointerId);
  await sleep(hold);
  await page.evaluate((id, pointerId) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles:true, cancelable:true, pointerId, pointerType:"touch",
      isPrimary: pointerId===1, clientX:r.x+r.width/2, clientY:r.y+r.height/2, buttons:0 }));
  }, id, pointerId);
}

// Face right, stand at dirt wall
await page4.evaluate(() => {
  __game.setPos(21*16, 11*16-20);
  __game.snapCam();
  const p = __game.player();
});
// nudge right so face=1
await pointerClick(page4, "btnR", 31, 80);
await sleep(100);
let dirtB = await page4.evaluate(() => {
  let n=0; const w=__game.world();
  for (let y=0;y<14;y++) for (let x=0;x<w.w;x++) if (__game.tileAt(x,y)==="D") n++;
  return n;
});
const face = await page4.evaluate(() => __game.player().face);
console.log("touch dig setup face", face, "dirt", dirtB, "pos", await page4.evaluate(()=>__game.player()));
for (let i=0;i<6;i++) {
  await pointerClick(page4, "btnD", 32+i, 60);
  await sleep(100);
}
let dirtA = await page4.evaluate(() => {
  let n=0; const w=__game.world();
  for (let y=0;y<14;y++) for (let x=0;x<w.w;x++) if (__game.tileAt(x,y)==="D") n++;
  return n;
});
await shot(page4, "17-touch-dig");
rec("4c DIG button", dirtA<dirtB?"PASS":"FAIL", `face=${face} dirt ${dirtB}->${dirtA}`);

// SWING vs dumper, not overlapping (avoid hurt)
await page4.evaluate(() => {
  const w=__game.world();
  const d=w.enemies.find(e=>e.kind==="dumper" && !e.dead);
  if (d) { __game.setPos(d.x - 36, 11*16-20); __game.snapCam(); }
  __game.readyAttacks();
});
await pointerClick(page4, "btnR", 40, 60); // face right
await sleep(80);
const swB = await st(page4);
await pointerClick(page4, "btnS", 41, 80);
await sleep(250);
const swA = await st(page4);
await shot(page4, "18-touch-swing");
rec("4d SWING button",
  (swA.player.swinging>0 || swA.player.swingCd>0 || swA.score>swB.score) ? "PASS" : "FAIL",
  `swinging/cd ${swA.player.swinging}/${swA.player.swingCd} score ${swB.score}->${swA.score} dumpers ${swB.world.enemies.filter(e=>e.kind==='dumper'&&!e.dead).length}->${swA.world.enemies.filter(e=>e.kind==='dumper'&&!e.dead).length}`
);

await sleep(200);
await page4.evaluate(() => __game.readyAttacks());
// stand on ground away from enemies for slam
await page4.evaluate(() => { __game.setPos(21*16, 11*16-20); __game.snapCam(); __game.readyAttacks(); });
await pointerClick(page4, "btnR", 50, 50);
await sleep(100);
const slB = await st(page4);
await pointerClick(page4, "btnH", 51, 80);
await sleep(200);
const slA = await st(page4);
await shot(page4, "19-touch-slam");
rec("4e SLAM button",
  (slA.player.heavyWind>0 || slA.player.heavySlam>0 || slA.player.heavyCd>0) ? "PASS":"FAIL",
  `wind=${slA.player.heavyWind} slam=${slA.player.heavySlam} cd=${slA.player.heavyCd} onGround=${slA.player.onGround}`
);

played.push("touch DIG/SWING/SLAM retest: face right first, PointerEvents on buttons");

await browser.close();

const prev = JSON.parse(readFileSync("/workspace/hayes-game/qa-tools/qa-report.json","utf8"));
// merge: replace failed ids with new results
const byId = {};
for (const r of prev.results) byId[r.id]=r;
for (const r of results) byId[r.id]=r;
const merged = {
  results: Object.values(byId),
  played: [...prev.played, ...played],
  skipped: [...prev.skipped, ...skipped],
  notes: prev.notes,
  consoleErrors: [...(prev.consoleErrors||[]), ...consoleErrors],
  rerun: results,
};
writeFileSync("/workspace/hayes-game/qa-tools/qa-report.json", JSON.stringify(merged, null, 2));
console.log("\n======= RERUN SUMMARY =======");
for (const r of results) console.log(`${r.status}  ${r.id} — ${r.detail}`);
console.log("skipped", skipped);
console.log("errors", consoleErrors);
