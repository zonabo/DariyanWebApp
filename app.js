import { initFlasher } from "./flasher.js";

const JUMLAH_PLAN = 120, JUMLAH_CP = 10, TRACE_SIZE = 20;
const EXPECTED_LEN = (JUMLAH_PLAN * TRACE_SIZE * 3) + (JUMLAH_CP * 10 * 3) + (6 * 3);
const CHUNK_SIZE = 256;
const STRING_MAX = 50;

let hardSensor = 1;
let hasLoadedData = false;
let bbPinnedPlans = new Set();
let bbZoom = 1;
const BB_ZOOM_MIN = 0.5;
const BB_ZOOM_MAX = 1.6;
const BB_ZOOM_STEP = 0.1;
let audioCtx = null;
let audioOut = null;

function getAudioOut() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, audioCtx.currentTime);
    comp.knee.setValueAtTime(18, audioCtx.currentTime);
    comp.ratio.setValueAtTime(5, audioCtx.currentTime);
    comp.attack.setValueAtTime(0.002, audioCtx.currentTime);
    comp.release.setValueAtTime(0.08, audioCtx.currentTime);
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(1.8, audioCtx.currentTime);
    comp.connect(master).connect(audioCtx.destination);
    audioOut = comp;
  }
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioOut;
}

function playSfx(type) {
  const out = getAudioOut();
  if (!out || !audioCtx) return;
  const now = audioCtx.currentTime;

  if (type === "drop") {
    const len = Math.floor(audioCtx.sampleRate * 0.045);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1950, now);
    filter.Q.setValueAtTime(2.4, now);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + 0.045);
    src.connect(filter).connect(gain).connect(out);
    src.start(now);

    const thump = audioCtx.createOscillator();
    const tg = audioCtx.createGain();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(260, now);
    thump.frequency.exponentialRampToValueAtTime(95, now + 0.035);
    tg.gain.setValueAtTime(0.32, now);
    tg.gain.exponentialRampToValueAtTime(0.002, now + 0.038);
    thump.connect(tg).connect(out);
    thump.start(now);
    thump.stop(now + 0.04);
  } else if (type === "insert") {
    [560, 860].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.002, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.1);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  } else if (type === "delete") {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    const lp = audioCtx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1400, now);
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.13);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + 0.135);
    osc.connect(lp).connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  } else if (type === "reset") {
    [0, 0.075].forEach((off, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(idx === 0 ? 390 : 280, now + off);
      gain.gain.setValueAtTime(0.22, now + off);
      gain.gain.exponentialRampToValueAtTime(0.002, now + off + 0.065);
      osc.connect(gain).connect(out);
      osc.start(now + off);
      osc.stop(now + off + 0.07);
    });
  } else if (type === "warn") {
    [620, 440].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.002, t);
      gain.gain.linearRampToValueAtTime(0.26, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.12);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  } else if (type === "success") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.002, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.002, t + 0.26);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }
}

function showToast(title, message, type = "ok") {
  playSfx(type === "warn" ? "warn" : "drop");
  const wrap = document.getElementById("toastWrap");
  if (!wrap) return;
  const el = document.createElement("div");
  el.className = `toast ${type === "warn" ? "warn" : ""}`;
  el.innerHTML = `<strong>${title}</strong><div>${message}</div>`;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 250);
  }, 4200);
}

async function notifyStorageDone(detailMsg) {
  playSfx("success");
  showToast("Penulisan berhasil", detailMsg, "ok");
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Dariyan Web APP", { body: detailMsg });
  }
}

const KODE_LABEL = { 0:"AND", 1:"OR", 2:"XOR", 3:"XNOR", 4:"directly", 5:"blank", 6:"out line" };
const SENSOR_PRESETS = {
  1: { bitCount: 16, cls: "s16", list: [
    [0b0000000000000000,4],[0b1110011111100111,3],[0b1111001111001111,2],[0b0000011111100111,3],
    [0b0000011111100111,2],[0b1110011111100000,3],[0b1110011111100000,2],[0b1111110000111111,3],
    [0b1110000000000111,2],[0b0011100000011100,2],[0b0001110000111000,2],[0b0111011111101110,2],
    [0b1110000000000000,1],[0b1110000000000000,3],[0b0011100000000000,1],[0b0000000000000111,1],
    [0b0000000000000111,3],[0b0000000000011100,1],[0b1110000000000111,1],[0b0000000000000000,6],
    [0b1111111111111111,5]
  ]},
  2: { bitCount: 14, cls: "s14", list: [
    [0b00000000000000,4],[0b11100111100111,3],[0b11110011001111,2],[0b00000111100111,3],
    [0b00000111100111,2],[0b11100111100000,3],[0b11100111100000,2],[0b11111100111111,3],
    [0b11100000000111,2],[0b00111000011100,2],[0b00011100111000,2],[0b01110111101110,2],
    [0b11100000000000,1],[0b11100000000000,3],[0b00111000000000,1],[0b00000000000111,1],
    [0b00000000000111,3],[0b00000000011100,1],[0b11100000000111,1],[0b00000000000000,6],
    [0b11111111111111,5]
  ]},
  0: { bitCount: 8, cls: "s8", list: [
    [0b00000000,4],[0b10111101,3],[0b11011011,2],[0b00111101,3],
    [0b00111101,2],[0b10111100,3],[0b10111100,2],[0b11100111,3],
    [0b11000011,2],[0b01000010,2],[0b01100110,2],[0b01011010,2],
    [0b10000000,0],[0b10000000,3],[0b01000000,0],[0b00000001,0],
    [0b00000001,3],[0b00000010,0],[0b10000001,1],[0b00000000,6],
    [0b11111111,5]
  ]},
  3: { bitCount: 5, cls: "s5", list: [
    [0b00000,4],[0b10101,3],[0b10101,2],[0b00101,3],
    [0b00101,2],[0b10100,3],[0b10100,2],[0b10001,3],
    [0b10001,2],[0b01010,2],[0b01010,2],[0b01110,2],
    [0b10000,0],[0b10000,3],[0b01000,0],[0b00001,0],
    [0b00001,3],[0b00010,0],[0b10001,1],[0b00000,6],
    [0b11111,5]
  ]}
};

function getStringKode(idx) {
  const preset = SENSOR_PRESETS[hardSensor] || SENSOR_PRESETS[1];
  const entry = preset.list[idx];
  return entry ? entry[1] : 4;
}

function isPlanConfigured(p) {
  const kode = getStringKode(p.stringPlan);
  if (kode !== 4) return true;
  if (p.linePlan > 0) return true;
  if (p.sensitifityPlan !== 0) return true;
  if (p.optionPlan !== 0) return true;
  if (p.gripperPlan < 10) return true;
  if (p.fanPlan === 1) return true;
  if (p.driftPlan > 0) return true;
  for (let q = 0; q < 3; q++) {
    if (p[`distancePlan_${q}`] > 0) return true;
  }
  return false;
}

function renderOledStringHtml(idx, mirrorBit) {
  const preset = SENSOR_PRESETS[hardSensor] || SENSOR_PRESETS[1];
  const entry = preset.list[idx];
  if (!entry) return `<span class="oled-text">Custom string</span>`;
  const [bentuk, kode] = entry;
  if (kode > 3) return `<span class="oled-text">${KODE_LABEL[kode] || ""}</span>`;
  let bars = "";
  if (!mirrorBit) {
    for (let i = preset.bitCount - 1; i >= 0; i--) {
      bars += ((bentuk >> i) & 1) ? `<span class="oled-bar-on"></span>` : `<span class="oled-bar-off"></span>`;
    }
  } else {
    for (let i = 0; i < preset.bitCount; i++) {
      bars += ((bentuk >> i) & 1) ? `<span class="oled-bar-on"></span>` : `<span class="oled-bar-off"></span>`;
    }
  }
  return `<div class="oled-str"><span class="oled-code">${KODE_LABEL[kode]}</span><div class="oled-bars ${preset.cls}">${bars}</div></div>`;
}

function renderStringPickerHtml(val, mirror, prefix) {
  const opts = Array.from({ length: STRING_MAX + 1 }, (_, i) => `
    <div class="str-opt ${i === val ? "active" : ""}" data-${prefix}-str-opt="${i}">
      <span class="str-idx">${i}</span>
      ${renderOledStringHtml(i, mirror)}
    </div>
  `).join("");
  return `
    <div class="str-picker" data-${prefix}-str-picker>
      <button type="button" class="str-trigger" data-${prefix}-str-trigger>
        <span class="str-idx" data-${prefix}-str-idx>${val}</span>
        <span data-${prefix}-str-preview style="display:flex;flex:1;min-width:0;">${renderOledStringHtml(val, mirror)}</span>
        <span style="color:#94a3b8;font-size:10px;">&#9662;</span>
      </button>
      <div class="str-menu" data-${prefix}-str-menu>${opts}</div>
    </div>`;
}

const PLAN_FIELDS = [
  ["stringPlan",0,50,1],["brakePlan",0,40,1],["actionPlan",0,4,1],["speedactionPlan",0,255,5],
  ["balancePlan",0,200,1],["throttle0Plan",0,3,1],["searchlinePlan",0,1,1],["oppbrakePlan",0,40,1],
  ["pidPlan_0",0,4,1],["pidPlan_1",0,4,1],["pidPlan_2",0,4,1],
  ["scanPlan_0",0,2,1],["scanPlan_1",0,2,1],["scanPlan_2",0,2,1],
  ["positionPlan_0",-15,15,1],["positionPlan_1",-15,15,1],["positionPlan_2",-15,15,1],
  ["autonversPlan_0",0,1,1],["autonversPlan_1",0,1,1],["autonversPlan_2",0,1,1],
  ["throttlePlan_0",0,3,1],["throttlePlan_1",0,3,1],["throttlePlan_2",0,3,1],
  ["linePlan",0,2,1],["optionPlan",0,5,1],["gripperPlan",0,10,1],["readmirrorPlan",0,1,1],["fanPlan",0,1,1],
  ["driftPlan",0,999,1],["distancePlan_0",0,999,1],["distancePlan_1",0,999,1],["distancePlan_2",0,999,1],
  ["speedPlan_0",-255,255,5],["speedPlan_1",-255,255,5],["speedPlan_2",-255,255,5],
  ["sensitifityPlan",-100,100,1],["driftPlanby",0,3,1],
  ["distancePlanby_0",0,3,1],["distancePlanby_1",0,3,1],["distancePlanby_2",0,3,1]
];
const SPEC = Object.fromEntries(PLAN_FIELDS.map(([k,lo,hi,st]) => [k,{lo,hi,st}]));

const FIELD_LABELS = {
  stringPlan: "String", brakePlan: "Brake", actionPlan: "Action", driftPlan: "Drift", driftPlanby: "Drift by",
  speedactionPlan: "Speed Action", balancePlan: "Balance", throttle0Plan: "Throttle", searchlinePlan: "Resume Drift",
  oppbrakePlan: "Opponent Brake", distancePlan_0: "Distance A", distancePlanby_0: "Distance by", speedPlan_0: "Speed",
  throttlePlan_0: "Throttle", scanPlan_0: "Scan", positionPlan_0: "Position", pidPlan_0: "PID", autonversPlan_0: "Autoinvers",
  distancePlan_1: "Distance B", distancePlanby_1: "Distance by", speedPlan_1: "Speed", throttlePlan_1: "Throttle",
  scanPlan_1: "Scan", positionPlan_1: "Position", pidPlan_1: "PID", autonversPlan_1: "Autoinvers",
  distancePlan_2: "Distance C", distancePlanby_2: "Distance by", speedPlan_2: "Speed", throttlePlan_2: "Throttle",
  scanPlan_2: "Scan", positionPlan_2: "Position", pidPlan_2: "PID", autonversPlan_2: "Autoinvers",
  linePlan: "Line", sensitifityPlan: "Sensitifity", optionPlan: "Option", gripperPlan: "Gripper", fanPlan: "Fan", readmirrorPlan: "Readmirror"
};

const MORE_ORDER = ["gripperPlan","fanPlan","readmirrorPlan"];
const TYPE_RANK = { string: 0, action: 1, distA: 2, distB: 3, distC: 4, line: 5, more: 6 };

function sortPlanItems(bp) {
  bp.items.sort((a, b) => {
    const ra = TYPE_RANK[a.type] ?? 99;
    const rb = TYPE_RANK[b.type] ?? 99;
    if (ra !== rb) return ra - rb;
    if (a.type === "more" && b.type === "more") {
      return (MORE_ORDER.indexOf(a.key) - MORE_ORDER.indexOf(b.key));
    }
    return 0;
  });
}

const PLAN_COLUMNS = [
  { title: "Main / Action", cls: "main", keys: ["stringPlan","brakePlan","actionPlan","driftPlan","driftPlanby","speedactionPlan","balancePlan","throttle0Plan","searchlinePlan","oppbrakePlan"] },
  { title: "Distance A", cls: "dist", distIdx: 0, keys: ["distancePlan_0","distancePlanby_0","speedPlan_0","throttlePlan_0","scanPlan_0","positionPlan_0","pidPlan_0","autonversPlan_0"] },
  { title: "Distance B", cls: "dist", distIdx: 1, keys: ["distancePlan_1","distancePlanby_1","speedPlan_1","throttlePlan_1","scanPlan_1","positionPlan_1","pidPlan_1","autonversPlan_1"] },
  { title: "Distance C", cls: "dist", distIdx: 2, keys: ["distancePlan_2","distancePlanby_2","speedPlan_2","throttlePlan_2","scanPlan_2","positionPlan_2","pidPlan_2","autonversPlan_2"] },
  {
    groups: [
      { title: "Line", cls: "line", isLineGroup: true, keys: ["linePlan","sensitifityPlan","optionPlan"] },
      { title: "More", cls: "more", keys: ["gripperPlan","fanPlan","readmirrorPlan"] }
    ]
  }
];

const META_KEYS = ["planke","setPlan","cpke","lastPlan","lastAction","stopAfter"];

const THROTTLE_OPTS = [[0,"A"],[1,"B"],[2,"C"],[3,"OFF"]];
const PID_OPTS = [[0,"A"],[1,"B"],[2,"C"],[3,"D"],[4,"E"]];
const GRIPPER_OPTS = [
  [0,"Pick-A"],[1,"Pick-B"],[2,"Pick-C"],[3,"Pick-D"],[4,"Pick-E"],
  [5,"Drop-A"],[6,"Drop-B"],[7,"Drop-C"],[8,"Drop-D"],[9,"Drop-E"],[10,"Last Command"]
];
const SCAN_OPTS = [[0,"Left"],[1,"Center"],[2,"Right"]];
const BY_OPTS = [[0,"timer"],[1,"encoder Left"],[2,"encoder Right"],[3,"encoder Left+Right"]];
const OFF_ON_OPTS = [[0,"OFF"],[1,"ON"]];
const SEARCH_OPTS = [[0,"ON"],[1,"OFF"]];
const OPTION_OPTS = [[0,"A"],[1,"B"],[2,"C"],[3,"D"],[4,"E"],[5,"F"]];
const LINE_OPTS = [[0,"Last Command"],[1,"Positive"],[2,"Negative"]];
const ACTION_OPTS = [[0,"No Action"],[1,"Left"],[2,"Straight"],[3,"Right"],[4,"Retreat"]];

const LAST_ACTION_OPTS = Array.from({ length: 13 }, (_, i) => [i, `to Storage ${String.fromCharCode(65 + i)}`]).concat([[13, "Stop"]]);
const STOP_AFTER_OPTS = [[0,"String"],[1,"Drift"],[2,"Distance A"],[3,"Distance B"],[4,"Distance C"]];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function snap(k, v) {
  const {lo, hi, st} = SPEC[k];
  let n = clamp(parseInt(v,10) || 0, lo, hi);
  if (st > 1) n = clamp(Math.round(n/st)*st, lo, hi);
  return n;
}
const isSpeedField = (k) => k === "speedactionPlan" || k.startsWith("speedPlan_");

function isTimerScaledKey(k, p) {
  if (k === "driftPlan") return p.driftPlanby === 0;
  if (k.startsWith("distancePlan_")) {
    const idx = k.split("_")[1];
    if (k === "distancePlan_2" && p.distancePlan_2 === 999) return false;
    return p[`distancePlanby_${idx}`] === 0;
  }
  return false;
}
function toDisplayVal(k, rawVal, p) {
  if (k === "distancePlan_2" && rawVal === 999) return 999;
  return isTimerScaledKey(k, p) ? rawVal * 10 : rawVal;
}
function fromDisplayVal(k, dispVal, p, maxOverride = null) {
  const { lo, hi } = SPEC[k];
  const maxVal = maxOverride !== null ? maxOverride : hi;
  let parsed = parseInt(dispVal, 10);
  if (Number.isNaN(parsed)) parsed = 0;
  if (isTimerScaledKey(k, p)) {
    const roundedMs = Math.round(parsed / 10) * 10;
    const stored = Math.round(roundedMs / 10);
    return clamp(stored, lo, maxVal);
  }
  return clamp(parsed, lo, maxVal);
}

const formatThrottle = (v) => (THROTTLE_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatPid = (v) => (PID_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatGripper = (v) => (GRIPPER_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatOption = (v) => (OPTION_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatOffOn = (v) => (OFF_ON_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatSearch = (v) => (SEARCH_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
const formatLine = (v) => (LINE_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);

function formatActionDisplay(v, mirror) {
  let lbl = (ACTION_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
  if (mirror) lbl = lbl === "Left" ? "Right" : (lbl === "Right" ? "Left" : lbl);
  return lbl;
}
function formatScanDisplay(v, mirror) {
  let lbl = (SCAN_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
  if (mirror) lbl = lbl === "Left" ? "Right" : (lbl === "Right" ? "Left" : lbl);
  return lbl;
}
function formatByDisplay(v, mirror) {
  let lbl = (BY_OPTS.find(([k])=>k===v)?.[1]) ?? String(v);
  if (mirror) lbl = lbl === "encoder Left" ? "encoder Right" : (lbl === "encoder Right" ? "encoder Left" : lbl);
  return lbl;
}
function formatPositionDisplay(v, mirror) {
  const shown = mirror ? -v : v;
  if (shown === 0) return "<< 0 >>";
  return shown > 0 ? `${shown} >>` : `<< ${Math.abs(shown)}`;
}

function getUnitForField(k, p) {
  if (k === "brakePlan" || k === "oppbrakePlan") return "ms";
  if (k.startsWith("distancePlan_")) {
    const idx = k.split("_")[1];
    if (k === "distancePlan_2" && p.distancePlan_2 === 999) return "";
    return p[`distancePlanby_${idx}`] === 0 ? "ms" : "cm";
  }
  if (k === "driftPlan") {
    if (p.driftPlanby === 0) return "ms";
    if (p.actionPlan === 1 || p.actionPlan === 3) return "deg";
    if (p.actionPlan === 2 || p.actionPlan === 4) return "cm";
    return "";
  }
  return null;
}

function getBalanceMeter(balancePlan, mirror) {
  const b = clamp(Number(balancePlan) || 0, 0, 200);
  const uiVal = mirror ? (200 - b) : b;
  const leftPct = mirror ? (200 - b) : b;
  const rightPct = mirror ? b : (200 - b);
  const delta = (uiVal - 100) / 100;
  let fillLeft = 50, fillWidth = 0;
  if (delta > 0) { fillLeft = 50; fillWidth = delta * 50; }
  else if (delta < 0) { fillWidth = Math.abs(delta) * 50; fillLeft = 50 - fillWidth; }
  return { uiVal, left: leftPct, right: rightPct, fillLeft, fillWidth };
}

function applyActionDefaultPreset(p, actionVal) {
  const mirror = Boolean(p.readmirrorPlan);
  if (actionVal === 0) {
    p.brakePlan = 0; p.driftPlan = 0; p.driftPlanby = 0; p.speedactionPlan = 0;
    p.balancePlan = 100; p.throttle0Plan = 3; p.searchlinePlan = 1; p.oppbrakePlan = 0;
  } else if (actionVal === 1) {
    p.brakePlan = 0; p.driftPlan = 90; p.driftPlanby = 3; p.speedactionPlan = 100;
    p.balancePlan = mirror ? 150 : 50; p.throttle0Plan = 1; p.searchlinePlan = 0; p.oppbrakePlan = 4;
  } else if (actionVal === 3) {
    p.brakePlan = 0; p.driftPlan = 90; p.driftPlanby = 3; p.speedactionPlan = 100;
    p.balancePlan = mirror ? 50 : 150; p.throttle0Plan = 1; p.searchlinePlan = 0; p.oppbrakePlan = 4;
  } else if (actionVal === 2 || actionVal === 4) {
    p.brakePlan = 0; p.driftPlan = 10; p.driftPlanby = 3; p.speedactionPlan = 60;
    p.balancePlan = 100; p.throttle0Plan = 1; p.searchlinePlan = 0; p.oppbrakePlan = 0;
  }
}

function bindBalanceTrack(trackEl, opts) {
  let dragging = false, startX = 0, startUiVal = 100, moved = false;
  const applyFromDelta = (clientX) => {
    const dx = clientX - startX;
    if (!moved && Math.abs(dx) < 3) return;
    moved = true;
    const rect = trackEl.getBoundingClientRect();
    const uiVal = snap("balancePlan", Math.round(startUiVal + (dx / Math.max(1, rect.width)) * 200));
    opts.onChangeUiVal(uiVal);
  };
  trackEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    dragging = true; moved = false; startX = e.clientX; startUiVal = opts.getUiVal();
    trackEl.setPointerCapture(e.pointerId);
  });
  trackEl.addEventListener("pointermove", (e) => { if (dragging) applyFromDelta(e.clientX); });
  const finish = (e) => {
    if (!dragging) return;
    dragging = false;
    try { trackEl.releasePointerCapture(e.pointerId); } catch (_) {}
    if (opts.onCommit) opts.onCommit();
  };
  trackEl.addEventListener("pointerup", finish);
  trackEl.addEventListener("pointercancel", finish);
}

function getDropdownConfig(key, mirror) {
  if (key === "throttle0Plan" || key.startsWith("throttlePlan_")) return { opts: THROTTLE_OPTS, fmt: formatThrottle };
  if (key.startsWith("pidPlan_")) return { opts: PID_OPTS, fmt: formatPid };
  if (key === "gripperPlan") return { opts: GRIPPER_OPTS, fmt: formatGripper };
  if (key.startsWith("scanPlan_")) return { opts: SCAN_OPTS, fmt: (v) => formatScanDisplay(v, mirror) };
  if (key === "driftPlanby" || key.startsWith("distancePlanby_")) return { opts: BY_OPTS, fmt: (v) => formatByDisplay(v, mirror) };
  if (key.startsWith("autonversPlan_") || key === "fanPlan" || key === "readmirrorPlan") return { opts: OFF_ON_OPTS, fmt: formatOffOn };
  if (key === "searchlinePlan") return { opts: SEARCH_OPTS, fmt: formatSearch };
  if (key === "optionPlan") return { opts: OPTION_OPTS, fmt: formatOption };
  if (key === "linePlan") return { opts: LINE_OPTS, fmt: formatLine };
  if (key === "actionPlan") return { opts: ACTION_OPTS, fmt: (v) => formatActionDisplay(v, mirror) };
  return null;
}

function defaultPlan() {
  const p = {
    stringPlan:0, brakePlan:0, actionPlan:0, speedactionPlan:0, balancePlan:100,
    throttle0Plan:3, searchlinePlan:1, oppbrakePlan:0, linePlan:0, optionPlan:0,
    gripperPlan:10, readmirrorPlan:0, fanPlan:0, driftPlan:0, sensitifityPlan:0, driftPlanby:0
  };
  for (let q=0;q<3;q++) {
    p[`pidPlan_${q}`]=2; p[`scanPlan_${q}`]=1; p[`positionPlan_${q}`]=0; p[`autonversPlan_${q}`]=0;
    p[`distancePlan_${q}`]=0; p[`speedPlan_${q}`]=60; p[`distancePlanby_${q}`]=3; p[`throttlePlan_${q}`]=1;
  }
  return p;
}
const clonePlan = (p) => ({ ...defaultPlan(), ...p });
const defaultCP = () => ({ jumpcp:0, timecp:0, speedcp:60, scancp:1, pidcp:2, positioncp:0, autoinvcp:0, distBycp:3, throttlecp:1, mirrorcp:0 });
const defaultMeta = () => ({ planke:0, setPlan:0, cpke:0, lastPlan:120, lastAction:13, stopAfter:4 });

function packTrace20(p) {
  let x = 0n;
  const mulAdd = (base, add) => { x = x * BigInt(base) + BigInt(add); };
  mulAdd(51, snap("stringPlan", p.stringPlan));
  mulAdd(41, snap("brakePlan", p.brakePlan));
  mulAdd(5, snap("actionPlan", p.actionPlan));
  mulAdd(52, Math.floor(snap("speedactionPlan", p.speedactionPlan) / 5));
  mulAdd(201, snap("balancePlan", p.balancePlan));
  mulAdd(4, snap("throttle0Plan", p.throttle0Plan));
  mulAdd(2, snap("searchlinePlan", p.searchlinePlan));
  mulAdd(41, snap("oppbrakePlan", p.oppbrakePlan));
  for (let i=0;i<3;i++) mulAdd(5, snap(`pidPlan_${i}`, p[`pidPlan_${i}`]));
  for (let i=0;i<3;i++) mulAdd(3, snap(`scanPlan_${i}`, p[`scanPlan_${i}`]));
  for (let i=0;i<3;i++) mulAdd(31, snap(`positionPlan_${i}`, p[`positionPlan_${i}`]) + 15);
  for (let i=0;i<3;i++) mulAdd(2, snap(`autonversPlan_${i}`, p[`autonversPlan_${i}`]));
  for (let i=0;i<3;i++) mulAdd(4, snap(`throttlePlan_${i}`, p[`throttlePlan_${i}`]));
  mulAdd(3, snap("linePlan", p.linePlan));
  mulAdd(6, snap("optionPlan", p.optionPlan));
  mulAdd(11, snap("gripperPlan", p.gripperPlan));
  mulAdd(2, snap("readmirrorPlan", p.readmirrorPlan));
  mulAdd(2, snap("fanPlan", p.fanPlan));
  mulAdd(1000, snap("driftPlan", p.driftPlan));
  for (let i=0;i<3;i++) mulAdd(1000, snap(`distancePlan_${i}`, p[`distancePlan_${i}`]));
  for (let i=0;i<3;i++) mulAdd(103, Math.floor((snap(`speedPlan_${i}`, p[`speedPlan_${i}`]) + 255) / 5));
  mulAdd(201, snap("sensitifityPlan", p.sensitifityPlan) + 100);
  mulAdd(4, snap("driftPlanby", p.driftPlanby));
  for (let i=0;i<3;i++) mulAdd(4, snap(`distancePlanby_${i}`, p[`distancePlanby_${i}`]));
  const bytes = new Array(TRACE_SIZE).fill(0);
  for (let i=0;i<TRACE_SIZE;i++) { bytes[i] = Number(x & 0xffn); x >>= 8n; }
  return bytes;
}

function unpackTrace20(bytes) {
  let x = 0n;
  for (let i=TRACE_SIZE-1;i>=0;i--) x = (x << 8n) | BigInt(bytes[i] ?? 0);
  const divMod = (div) => { const d = BigInt(div); const r = Number(x % d); x /= d; return r; };
  const p = defaultPlan();
  for (let i=2;i>=0;i--) p[`distancePlanby_${i}`] = divMod(4);
  p.driftPlanby = divMod(4);
  p.sensitifityPlan = divMod(201) - 100;
  for (let i=2;i>=0;i--) p[`speedPlan_${i}`] = divMod(103) * 5 - 255;
  for (let i=2;i>=0;i--) p[`distancePlan_${i}`] = divMod(1000);
  p.driftPlan = divMod(1000);
  p.fanPlan = divMod(2);
  p.readmirrorPlan = divMod(2);
  p.gripperPlan = divMod(11);
  p.optionPlan = divMod(6);
  p.linePlan = divMod(3);
  for (let i=2;i>=0;i--) p[`throttlePlan_${i}`] = divMod(4);
  for (let i=2;i>=0;i--) p[`autonversPlan_${i}`] = divMod(2);
  for (let i=2;i>=0;i--) p[`positionPlan_${i}`] = divMod(31) - 15;
  for (let i=2;i>=0;i--) p[`scanPlan_${i}`] = divMod(3);
  for (let i=2;i>=0;i--) p[`pidPlan_${i}`] = divMod(5);
  p.oppbrakePlan = divMod(41);
  p.searchlinePlan = divMod(2);
  p.throttle0Plan = divMod(4);
  p.balancePlan = divMod(201);
  p.speedactionPlan = divMod(52) * 5;
  p.actionPlan = divMod(5);
  p.brakePlan = divMod(41);
  p.stringPlan = divMod(51);
  return p;
}

let plans = Array.from({length:JUMLAH_PLAN}, defaultPlan);
let cps = Array.from({length:JUMLAH_CP}, defaultCP);
let meta = defaultMeta();
let curPlan = 0;
let port = null, reader = null, keepReading = false, rxBuf = "";

let bbPlans = [];
let bbDragToken = null;

const $ = (id) => document.getElementById(id);
const log = (m) => { const b = $("logBox"); b.textContent += `[${new Date().toLocaleTimeString()}] ${m}\n`; b.scrollTop = b.scrollHeight; };

function setBbZoom(nextZoom) {
  bbZoom = Math.min(BB_ZOOM_MAX, Math.max(BB_ZOOM_MIN, Math.round(nextZoom * 100) / 100));
  const canvas = $("bbCanvas");
  if (canvas) canvas.style.zoom = String(bbZoom);
  const badge = $("bbZoomBadge");
  if (badge) badge.textContent = `${Math.round(bbZoom * 100)}%`;
}

function compileBlockPlanToData(bp) {
  const p = defaultPlan();
  for (const it of bp.items) if (it.type === "more") p[it.key] = snap(it.key, it.val);
  for (const it of bp.items) {
    if (it.type === "string") p.stringPlan = snap("stringPlan", it.val);
    else if (it.type === "action") {
      p.actionPlan = snap("actionPlan", it.val);
      applyActionDefaultPreset(p, p.actionPlan);
      for (const sub of it.subs || []) p[sub.key] = snap(sub.key, sub.val);
    } else if (it.type === "distA" || it.type === "distB" || it.type === "distC") {
      const idx = it.type === "distA" ? 0 : (it.type === "distB" ? 1 : 2);
      const dk = `distancePlan_${idx}`;
      p[dk] = it.type === "distC" && it.val === 999 ? 999 : snap(dk, it.val);
      for (const sub of it.subs || []) {
        const fullKey = `${sub.baseKey}_${idx}`;
        p[fullKey] = snap(fullKey, sub.val);
      }
    } else if (it.type === "line") {
      p.linePlan = snap("linePlan", it.val);
      if (p.linePlan === 0) {
        p.sensitifityPlan = 0;
        p.optionPlan = 0;
      } else {
        for (const sub of it.subs || []) p[sub.key] = snap(sub.key, sub.val);
      }
    }
  }
  return p;
}

function syncPlanToBlockBuilder(planIdx, forceShow = false) {
  const p = plans[planIdx];
  if (!p) return;
  if (isPlanConfigured(p) || forceShow) {
    hasLoadedData = true;
    bbPinnedPlans.add(planIdx);
  }
  const existingPos = bbPlans.findIndex(bp => bp.planIdx === planIdx);
  const built = buildBlockForPlanIndex(planIdx);
  if (existingPos !== -1) {
    bbPlans[existingPos] = built;
  } else if (isPlanConfigured(p) || forceShow) {
    bbPlans.push(built);
    bbPlans.sort((a, b) => a.planIdx - b.planIdx);
  }
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  if (document.getElementById("tab-blocks")?.classList.contains("active")) {
    renderBlockBuilder();
  }
}

function syncPlansToStorageAndBlocks(planIndices = null) {
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  if (Array.isArray(planIndices)) {
    for (const idx of planIndices) {
      syncPlanToBlockBuilder(idx, false);
    }
  }
}

function syncBlocksToStorage() {
  if (bbPlans.length) {
    for (const bp of bbPlans) plans[bp.planIdx] = compileBlockPlanToData(bp);
  }
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  renderAllPlanColumns();
}

function buildBlockForPlanIndex(i) {
  const p = plans[i];
  const def = defaultPlan();
  const items = [];
  if (getStringKode(p.stringPlan) !== 4 || p.stringPlan !== 0) {
    items.push({ type: "string", val: p.stringPlan });
  }
  const actSubs = [];
  const actKeys = ["brakePlan","driftPlan","driftPlanby","speedactionPlan","balancePlan","throttle0Plan","searchlinePlan","oppbrakePlan"];
  if (p.actionPlan === 0) {
    for (const k of actKeys) {
      if (p[k] !== def[k]) actSubs.push({ key: k, val: p[k] });
    }
  } else {
    const preset = { ...def, readmirrorPlan: p.readmirrorPlan };
    applyActionDefaultPreset(preset, p.actionPlan);
    for (const k of actKeys) {
      if (p[k] !== preset[k]) actSubs.push({ key: k, val: p[k] });
    }
  }
  if (p.actionPlan !== 0 || actSubs.length > 0) {
    items.push({ type: "action", val: p.actionPlan, subs: actSubs });
  }
  const distDefs = [
    ["distA", 0, "distancePlan_0"],
    ["distB", 1, "distancePlan_1"],
    ["distC", 2, "distancePlan_2"]
  ];
  for (const [type, idx, dk] of distDefs) {
    const dVal = p[dk];
    const subs = [];
    const subBases = ["distancePlanby","speedPlan","throttlePlan","scanPlan","positionPlan","pidPlan","autonversPlan"];
    for (const base of subBases) {
      const fullK = `${base}_${idx}`;
      if (p[fullK] !== def[fullK]) subs.push({ baseKey: base, val: p[fullK] });
    }
    if (dVal > 0 || subs.length > 0) {
      items.push({ type, val: dVal, subs });
    }
  }
  if (p.linePlan !== 0) {
    const lineSubs = [];
    if (p.sensitifityPlan !== def.sensitifityPlan) lineSubs.push({ key: "sensitifityPlan", val: p.sensitifityPlan });
    if (p.optionPlan !== def.optionPlan) lineSubs.push({ key: "optionPlan", val: p.optionPlan });
    items.push({ type: "line", val: p.linePlan, subs: lineSubs });
  }
  for (const k of MORE_ORDER) {
    if (p[k] !== def[k]) items.push({ type: "more", key: k, val: p[k] });
  }
  const bp = { planIdx: i, items };
  sortPlanItems(bp);
  return bp;
}

function buildBlocksFromLoadedPlans() {
  let maxIdx = -1;
  for (let i = 0; i < JUMLAH_PLAN; i++) {
    if (isPlanConfigured(plans[i])) maxIdx = i;
  }
  for (const idx of bbPinnedPlans) {
    if (idx >= 0 && idx < JUMLAH_PLAN && idx > maxIdx) maxIdx = idx;
  }
  const built = [];
  if (maxIdx >= 0) {
    for (let i = 0; i <= maxIdx; i++) {
      built.push(buildBlockForPlanIndex(i));
    }
  }
  bbPlans = built;
  renderBlockBuilder();
  log(`Auto-build blok berurutan: ${bbPlans.length} Plan ditampilkan.`);
}

function shiftDeletePlan(removedIdx) {
  for (let i = removedIdx; i < JUMLAH_PLAN - 1; i++) {
    plans[i] = clonePlan(plans[i + 1]);
  }
  plans[JUMLAH_PLAN - 1] = defaultPlan();
  const nextPinned = new Set();
  for (const idx of bbPinnedPlans) {
    if (idx > removedIdx) nextPinned.add(idx - 1);
  }
  bbPinnedPlans = nextPinned;
  hasLoadedData = plans.some(isPlanConfigured) || bbPinnedPlans.size > 0;
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  renderAllPlanColumns();
  buildBlocksFromLoadedPlans();
  playSfx("delete");
  log(`Delete P:${String(removedIdx + 1).padStart(3, "0")} -> plan berikutnya digeser ke atas.`);
}

function shiftInsertPlan(insertIdx) {
  for (let i = JUMLAH_PLAN - 1; i > insertIdx; i--) {
    plans[i] = clonePlan(plans[i - 1]);
  }
  plans[insertIdx] = defaultPlan();
  const nextPinned = new Set([insertIdx]);
  for (const idx of bbPinnedPlans) {
    if (idx >= insertIdx && idx + 1 < JUMLAH_PLAN) nextPinned.add(idx + 1);
    else if (idx < insertIdx) nextPinned.add(idx);
  }
  bbPinnedPlans = nextPinned;
  hasLoadedData = true;
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  renderAllPlanColumns();
  buildBlocksFromLoadedPlans();
  playSfx("insert");
  log(`Insert blok kosong di P:${String(insertIdx + 1).padStart(3, "0")} -> plan digeser ke bawah.`);
}

function packAllToDigits() {
  let out = "";
  for (let i=0;i<JUMLAH_PLAN;i++) for (const b of packTrace20(plans[i])) out += String(b).padStart(3,"0");
  for (let i=0;i<JUMLAH_CP;i++) {
    const c = cps[i];
    const vals = [c.jumpcp,c.timecp,c.speedcp,c.scancp,c.pidcp,c.positioncp+15,c.autoinvcp,c.distBycp,c.throttlecp,c.mirrorcp];
    for (const v of vals) out += String(clamp(v,0,999)).padStart(3,"0");
  }
  for (const k of META_KEYS) out += String(clamp(meta[k],0,999)).padStart(3,"0");
  return out;
}

function unpackDigitsToAll(rawStr) {
  const d = (rawStr || "").replace(/\D+/g,"");
  hasLoadedData = d.length > 0;
  bbPinnedPlans.clear();
  let pos = 0;
  const next3 = () => (pos+3<=d.length ? (pos+=3, parseInt(d.slice(pos-3,pos),10)) : 0);
  for (let i=0;i<JUMLAH_PLAN;i++) {
    const bytes = [];
    for (let b=0;b<TRACE_SIZE;b++) bytes.push(next3() & 0xff);
    plans[i] = unpackTrace20(bytes);
  }
  for (let i=0;i<JUMLAH_CP;i++) {
    cps[i] = { jumpcp:next3(), timecp:next3(), speedcp:next3(), scancp:next3(), pidcp:next3(), positioncp:next3()-15, autoinvcp:next3(), distBycp:next3(), throttlecp:next3(), mirrorcp:next3() };
  }
  for (const k of META_KEYS) meta[k] = next3();
  renderPlanSelect();
  renderAllPlanColumns();
  renderCPTable();
  renderMeta();
  $("rawText").value = packAllToDigits();
  updateLenBadge();
  buildBlocksFromLoadedPlans();
  log(`Unpack selesai (${d.length} digits).`);
}

function updateLenBadge() {
  const raw = $("rawText").value.replace(/\D+/g,"");
  const b = $("lenBadge");
  b.textContent = `Digits: ${raw.length} / ${EXPECTED_LEN}`;
  b.className = "badge " + (raw.length === EXPECTED_LEN ? "ok" : "warn");
}

function renderPlanSelect() {
  const sel = $("planSelect");
  sel.innerHTML = "";
  for (let i=0;i<JUMLAH_PLAN;i++) {
    const opt = document.createElement("option");
    opt.value = i; opt.textContent = `Plan ${i + 1}`;
    if (i === curPlan) opt.selected = true;
    sel.appendChild(opt);
  }
}

function bindStringPicker(root, prefix, onSelect) {
  const trigger = root.querySelector(`[data-${prefix}-str-trigger]`);
  const menu = root.querySelector(`[data-${prefix}-str-menu]`);
  if (!trigger || !menu) return;
  trigger.addEventListener("click", () => menu.classList.toggle("open"));
  root.querySelectorAll(`[data-${prefix}-str-opt]`).forEach(opt => {
    opt.addEventListener("click", () => {
      const val = parseInt(opt.getAttribute(`data-${prefix}-str-opt`), 10);
      menu.classList.remove("open");
      onSelect(val);
    });
  });
}

function renderFieldCard(k, p, mirror, isHidden = false) {
  const lbl = FIELD_LABELS[k] || k;
  const {lo,hi,st} = SPEC[k];
  const hidCls = isHidden ? " hidden" : "";

  if (k === "stringPlan") return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label>${renderStringPickerHtml(p.stringPlan, mirror, "pf")}</div>`;
  if (k === "balancePlan") {
    const m = getBalanceMeter(p.balancePlan, mirror);
    return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label><div class="bal-wrap"><span class="bal-pct" id="balLeftPct">${m.left}%</span><div class="bal-track-box" id="balTrack"><div class="bal-fill" id="balFill" style="left:${m.fillLeft}%;width:${m.fillWidth}%;"></div></div><span class="bal-pct" id="balRightPct">${m.right}%</span></div></div>`;
  }
  const dd = getDropdownConfig(k, mirror);
  if (dd) return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label><select data-pf="${k}">${dd.opts.map(([val]) => `<option value="${val}" ${p[k]===val?"selected":""}>${dd.fmt(val)}</option>`).join("")}</select></div>`;
  if (k.startsWith("positionPlan_")) return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label><select data-pf="${k}">${Array.from({length:hi-lo+1},(_,idx)=>lo+idx).map(v=>`<option value="${v}" ${p[k]===v?"selected":""}>${formatPositionDisplay(v, mirror)}</option>`).join("")}</select></div>`;
  if (k === "sensitifityPlan") return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label><div class="slider-only"><input type="range" data-pf-range="${k}" min="${lo}" max="${hi}" step="1" value="${p[k]}" /><span class="slider-val" data-pf-val="${k}">${p[k]}%</span></div></div>`;
  if (isSpeedField(k)) return `<div class="field${hidCls}" data-card="${k}"><label>${lbl}</label><div class="slider-only"><input type="range" data-pf-range="${k}" min="${lo}" max="${hi}" step="5" value="${p[k]}" /><span class="slider-val" data-pf-val="${k}">${p[k]}</span></div></div>`;
  if (k === "distancePlan_2") {
    const isNoSkip = p.distancePlan_2 === 999;
    const unit = getUnitForField(k, p);
    const dispVal = toDisplayVal(k, p.distancePlan_2, p);
    return `<div class="field${hidCls}" data-card="${k}"><label>${lbl} (0..998)</label><div class="unit-wrap"><input type="text" inputmode="numeric" data-pf="${k}" value="${isNoSkip ? "No Skip" : dispVal}" /><span class="unit-badge" data-unit="${k}">${unit || "-"}</span></div><button type="button" class="mini-btn" id="btnNoSkipC">sett ke no skip</button></div>`;
  }
  const unit = getUnitForField(k, p);
  if (unit !== null) {
    const dispVal = toDisplayVal(k, p[k], p);
    const scaled = isTimerScaledKey(k, p);
    const dispLo = scaled ? lo * 10 : lo;
    const dispHi = scaled ? hi * 10 : hi;
    const dispSt = scaled ? 10 : st;
    return `<div class="field${hidCls}" data-card="${k}"><label>${lbl} (${dispLo}..${dispHi})</label><div class="unit-wrap"><input type="number" data-pf="${k}" value="${dispVal}" min="${dispLo}" max="${dispHi}" step="${dispSt}" /><span class="unit-badge" data-unit="${k}">${unit || "-"}</span></div></div>`;
  }
  return `<div class="field${hidCls}" data-card="${k}"><label>${lbl} (${lo}..${hi})</label><input type="number" data-pf="${k}" value="${p[k]}" min="${lo}" max="${hi}" step="${st}" /></div>`;
}

function updateUnitBadges(p) {
  ["driftPlan", "distancePlan_0", "distancePlan_1", "distancePlan_2"].forEach(k => {
    const el = document.querySelector(`[data-unit="${k}"]`);
    if (el) el.textContent = getUnitForField(k, p) || "-";
  });
}

function renderColumnGroup(col, p, mirror) {
  const distIdx = col.distIdx;
  const hideDistExtras = distIdx !== undefined && p[`distancePlan_${distIdx}`] === 0;
  const hideLineExtras = Boolean(col.isLineGroup) && p.linePlan === 0;
  const stackHtml = col.keys.map((k, i) => {
    const isHidden = (hideDistExtras && i >= 2) || (hideLineExtras && (k === "sensitifityPlan" || k === "optionPlan"));
    return renderFieldCard(k, p, mirror, isHidden);
  }).join("");
  return `<div class="col-group"><div class="col-header ${col.cls}">${col.title}</div><div class="col-stack">${stackHtml}</div></div>`;
}

function renderAllPlanColumns() {
  const wrap = $("allPlanColumns");
  const p = plans[curPlan], mirror = Boolean(p.readmirrorPlan);
  wrap.innerHTML = PLAN_COLUMNS.map(col => {
    if (Array.isArray(col.groups)) {
      return `<div class="col-pane">${col.groups.map(g => renderColumnGroup(g, p, mirror)).join("")}</div>`;
    }
    return renderColumnGroup(col, p, mirror);
  }).join("");
  bindStringPicker(wrap, "pf", (val) => { p.stringPlan = val; syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); });
  const balTrack = $("balTrack");
  if (balTrack) {
    bindBalanceTrack(balTrack, {
      getUiVal: () => getBalanceMeter(p.balancePlan, Boolean(p.readmirrorPlan)).uiVal,
      onChangeUiVal: (uiVal) => {
        const mir = Boolean(p.readmirrorPlan);
        p.balancePlan = mir ? (200 - uiVal) : uiVal;
        const m = getBalanceMeter(p.balancePlan, mir);
        $("balLeftPct").textContent = `${m.left}%`; $("balRightPct").textContent = `${m.right}%`;
        $("balFill").style.left = `${m.fillLeft}%`; $("balFill").style.width = `${m.fillWidth}%`;
        syncPlanToBlockBuilder(curPlan, true);
      }
    });
  }
  const btnNoSkipC = $("btnNoSkipC");
  if (btnNoSkipC) btnNoSkipC.addEventListener("click", () => { p.distancePlan_2 = 999; syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); });
  wrap.querySelectorAll("[data-pf-range]").forEach(rng => {
    const k = rng.dataset.pfRange, valEl = wrap.querySelector(`[data-pf-val="${k}"]`);
    let notifiedNoActionSpeed = false;
    rng.addEventListener("pointerdown", () => { notifiedNoActionSpeed = false; });
    rng.addEventListener("input", () => {
      const s = snap(k, rng.value);
      p[k] = s;
      rng.value = s;
      if (valEl) valEl.textContent = k === "sensitifityPlan" ? `${s}%` : String(s);
      syncPlanToBlockBuilder(curPlan, true);
    });
    const enforceNoActionSpeed = () => {
      if (k === "speedactionPlan" && p.actionPlan === 0 && p.speedactionPlan !== 0) {
        p.speedactionPlan = 0;
        rng.value = "0";
        if (valEl) valEl.textContent = "0";
        if (!notifiedNoActionSpeed) {
          notifiedNoActionSpeed = true;
          showToast("Info Action", "No Action speed actionnya hanya bisa 0.", "warn");
        }
      }
      syncPlanToBlockBuilder(curPlan, true);
    };
    rng.addEventListener("change", enforceNoActionSpeed);
    rng.addEventListener("pointerup", enforceNoActionSpeed);
    if (k.startsWith("speedPlan_")) {
      const commitZeroSpeed = () => {
        let changedBy = false;
        if (p[k] <= 0) {
          const idx = k.split("_")[1], byKey = `distancePlanby_${idx}`;
          if (p[byKey] !== 0) {
            p[byKey] = 0;
            changedBy = true;
            updateUnitBadges(p);
            showToast("Info Encoder", "Speed 0 atau di bawahnya tidak bisa menggunakan encoder. Dikembalikan ke timer.", "warn");
          }
        }
        syncPlanToBlockBuilder(curPlan, true);
        if (changedBy) renderAllPlanColumns();
      };
      rng.addEventListener("change", commitZeroSpeed); rng.addEventListener("pointerup", commitZeroSpeed);
    }
  });
  wrap.querySelectorAll("select[data-pf]").forEach(el => el.addEventListener("change", () => {
    const k = el.dataset.pf, nextVal = snap(k, el.value);
    if (k === "actionPlan") { const prevVal = p.actionPlan; p.actionPlan = nextVal; if (nextVal !== prevVal) { applyActionDefaultPreset(p, nextVal); syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); } }
    else if (k === "linePlan") {
      p.linePlan = nextVal;
      if (nextVal === 0) {
        p.sensitifityPlan = 0;
        p.optionPlan = 0;
      }
      syncPlanToBlockBuilder(curPlan, true);
      renderAllPlanColumns();
    }
    else if (k === "driftPlanby") { if (p.actionPlan === 0 && nextVal !== 0) { p.driftPlanby = 0; el.value = "0"; updateUnitBadges(p); showToast("Info Encoder", "Aksi No Action tidak bisa menggunakan encoder.", "warn"); } else { p.driftPlanby = nextVal; syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); } }
    else if (k.startsWith("distancePlanby_")) { const idx = k.split("_")[1]; if (p[`speedPlan_${idx}`] <= 0 && nextVal !== 0) { p[k] = 0; el.value = "0"; updateUnitBadges(p); showToast("Info Encoder", "Speed 0 atau di bawahnya tidak bisa menggunakan selain timer. Distance by dikembalikan ke timer.", "warn"); syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); } else { p[k] = nextVal; syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); } }
    else { p[k] = nextVal; syncPlanToBlockBuilder(curPlan, true); if (k === "readmirrorPlan") renderAllPlanColumns(); }
  }));
  wrap.querySelectorAll('input[data-pf]').forEach(inp => {
    const k = inp.dataset.pf;
    if (k.startsWith("distancePlan_")) {
      const commitDistance = () => {
        if (k === "distancePlan_2" && inp.value.trim().toLowerCase() === "no skip") { p[k] = 999; syncPlanToBlockBuilder(curPlan, true); renderAllPlanColumns(); return; }
        const maxVal = k === "distancePlan_2" ? 998 : SPEC[k].hi;
        p[k] = fromDisplayVal(k, inp.value, p, maxVal);
        syncPlanToBlockBuilder(curPlan, true);
        renderAllPlanColumns();
      };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitDistance(); } });
      inp.addEventListener("change", commitDistance);
      inp.addEventListener("blur", commitDistance);
      return;
    }
    if (k === "driftPlan") {
      const commitDrift = () => {
        p.driftPlan = fromDisplayVal("driftPlan", inp.value, p);
        inp.value = toDisplayVal("driftPlan", p.driftPlan, p);
        syncPlanToBlockBuilder(curPlan, true);
      };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitDrift(); } });
      inp.addEventListener("change", commitDrift);
      inp.addEventListener("blur", commitDrift);
      return;
    }
    const applySnap = () => { const s = snap(k, inp.value); p[k] = s; inp.value = s; syncPlanToBlockBuilder(curPlan, true); };
    inp.addEventListener("input", applySnap); inp.addEventListener("change", applySnap);
  });
}

function renderBbInput(key, val, mirror, dataAttr, planObj = null) {
  const {lo, hi, st} = SPEC[key];
  const dd = getDropdownConfig(key, mirror);
  if (dd) return `<select ${dataAttr}>${dd.opts.map(([v]) => `<option value="${v}" ${val===v?"selected":""}>${dd.fmt(v)}</option>`).join("")}</select>`;
  if (key.startsWith("positionPlan_")) return `<select ${dataAttr}>${Array.from({length:hi-lo+1},(_,idx)=>lo+idx).map(v=>`<option value="${v}" ${val===v?"selected":""}>${formatPositionDisplay(v, mirror)}</option>`).join("")}</select>`;
  if (isSpeedField(key) || key === "sensitifityPlan") {
    const unit = key === "sensitifityPlan" ? "%" : "";
    return `<span class="slider-only" style="min-width:134px;flex-shrink:0;"><input type="range" ${dataAttr} min="${lo}" max="${hi}" step="${key==="sensitifityPlan"?1:5}" value="${val}" /><span class="slider-val" style="min-width:32px;color:#fef08a;">${val}${unit}</span></span>`;
  }
  const dispVal = planObj ? toDisplayVal(key, val, planObj) : val;
  return `<input type="number" ${dataAttr} min="${lo}" max="${hi}" step="${st}" value="${dispVal}" />`;
}

function renderBlockBuilder() {
  $("bbCountBadge").textContent = `Plan Blok: ${bbPlans.length} / ${JUMLAH_PLAN}`;
  setBbZoom(bbZoom);
  const canvas = $("bbCanvas");
  if (!bbPlans.length) {
    canvas.innerHTML = `<div class="bb-empty">Belum ada blok puzzle Plan.<br/>Klik tombol lingkaran <strong>+</strong> di pojok kanan bawah untuk memunculkan <strong>P:001</strong>, atau import file <strong>.txt</strong> / <strong>Baca Storage</strong>.</div>`;
    return;
  }

  canvas.innerHTML = bbPlans.map((bp, pPos) => {
    sortPlanItems(bp);
    const compiled = compileBlockPlanToData(bp);
    const mirror = Boolean(compiled.readmirrorPlan);
    const pCode = `P:${String(bp.planIdx + 1).padStart(3, "0")}`;

    const itemsHtml = bp.items.length ? bp.items.map((it, iPos) => {
      if (it.type === "string") {
        return `<div class="puz-block no-subs bb-cat-str"><div class="puz-head"><span>Str</span><div style="min-width:155px;">${renderStringPickerHtml(it.val, mirror, `bb-${pPos}-${iPos}`)}</div><button type="button" class="bb-x" data-bb-del-item="${pPos}:${iPos}">x</button></div></div>`;
      }
      if (it.type === "action") {
        const subsHtml = (it.subs || []).length ? it.subs.map((sub, sPos) => {
          const lbl = FIELD_LABELS[sub.key] || sub.key;
          if (sub.key === "balancePlan") {
            const m = getBalanceMeter(sub.val, mirror);
            return `<div class="puz-sub-item bb-cat-actsub"><span>${lbl}</span><div class="bal-wrap"><span class="bal-pct" data-bb-bal-left="${pPos}:${iPos}:${sPos}">${m.left}%</span><div class="bal-track-box" data-bb-bal-track="${pPos}:${iPos}:${sPos}"><div class="bal-fill" data-bb-bal-fill="${pPos}:${iPos}:${sPos}" style="left:${m.fillLeft}%;width:${m.fillWidth}%;"></div></div><span class="bal-pct" data-bb-bal-right="${pPos}:${iPos}:${sPos}">${m.right}%</span></div><button type="button" class="bb-x" data-bb-del-sub="${pPos}:${iPos}:${sPos}">x</button></div>`;
          }
          const unit = getUnitForField(sub.key, compiled);
          const unitHtml = unit ? `<span class="puz-unit">${unit}</span>` : "";
          return `<div class="puz-sub-item bb-cat-actsub"><span>${lbl}</span>${renderBbInput(sub.key, sub.val, mirror, `data-bb-sub="${pPos}:${iPos}:${sPos}"`, compiled)}${unitHtml}<button type="button" class="bb-x" data-bb-del-sub="${pPos}:${iPos}:${sPos}">x</button></div>`;
        }).join("") : `<span class="puz-sub-hint">+ sub Action</span>`;
        return `<div class="puz-block bb-cat-act"><div class="puz-head"><span>Act</span><select data-bb-act="${pPos}:${iPos}">${ACTION_OPTS.map(([v]) => `<option value="${v}" ${it.val===v?"selected":""}>${formatActionDisplay(v, mirror)}</option>`).join("")}</select><button type="button" class="bb-x" data-bb-del-item="${pPos}:${iPos}">x</button></div><div class="puz-sub-body" data-bb-drop-act="${pPos}:${iPos}">${subsHtml}</div></div>`;
      }
      if (it.type === "distA" || it.type === "distB" || it.type === "distC") {
        const idx = it.type === "distA" ? 0 : (it.type === "distB" ? 1 : 2);
        const distKey = `distancePlan_${idx}`;
        const title = it.type === "distA" ? "Dist A" : (it.type === "distB" ? "Dist B" : "Dist C");
        const isNoSkip = it.type === "distC" && it.val === 999;
        const dUnit = getUnitForField(distKey, compiled);
        const dispDist = toDisplayVal(distKey, it.val, compiled);
        const subsHtml = (it.subs || []).length ? it.subs.map((sub, sPos) => {
          const fullKey = `${sub.baseKey}_${idx}`;
          const lbl = FIELD_LABELS[fullKey] || sub.baseKey;
          return `<div class="puz-sub-item bb-cat-distsub"><span>${lbl}</span>${renderBbInput(fullKey, sub.val, mirror, `data-bb-sub="${pPos}:${iPos}:${sPos}"`, compiled)}<button type="button" class="bb-x" data-bb-del-sub="${pPos}:${iPos}:${sPos}">x</button></div>`;
        }).join("") : `<span class="puz-sub-hint">+ sub Dist</span>`;
        return `<div class="puz-block bb-cat-dist"><div class="puz-head"><span>${title}</span><input type="text" inputmode="numeric" style="width:58px;" data-bb-dist="${pPos}:${iPos}" value="${isNoSkip ? "No Skip" : dispDist}" /><span class="puz-unit" data-bb-dist-unit="${pPos}:${iPos}">${dUnit || "-"}</span>${it.type === "distC" ? `<button type="button" class="mini-btn" style="padding:1px 5px;font-size:10px;" data-bb-noskip="${pPos}:${iPos}">NS</button>` : ""}<button type="button" class="bb-x" data-bb-del-item="${pPos}:${iPos}">x</button></div><div class="puz-sub-body" data-bb-drop-dist="${pPos}:${iPos}">${subsHtml}</div></div>`;
      }
      if (it.type === "line") {
        const subsHtml = (it.subs || []).length
          ? it.subs.map((sub, sPos) => {
              const lbl = FIELD_LABELS[sub.key] || sub.key;
              return `<div class="puz-sub-item bb-cat-linesub"><span>${lbl}</span>${renderBbInput(sub.key, sub.val, mirror, `data-bb-sub="${pPos}:${iPos}:${sPos}"`, compiled)}<button type="button" class="bb-x" data-bb-del-sub="${pPos}:${iPos}:${sPos}">x</button></div>`;
            }).join("")
          : (it.val === 0 ? `<span class="puz-sub-hint">Last Command</span>` : `<span class="puz-sub-hint">+ sub Line</span>`);
        return `<div class="puz-block bb-cat-line"><div class="puz-head"><span>Line</span><select data-bb-line="${pPos}:${iPos}">${LINE_OPTS.map(([v]) => `<option value="${v}" ${it.val===v?"selected":""}>${formatLine(v)}</option>`).join("")}</select><button type="button" class="bb-x" data-bb-del-item="${pPos}:${iPos}">x</button></div><div class="puz-sub-body" data-bb-drop-line="${pPos}:${iPos}">${subsHtml}</div></div>`;
      }
      if (it.type === "more") {
        const lbl = FIELD_LABELS[it.key] || it.key;
        return `<div class="puz-block no-subs bb-cat-more"><div class="puz-head"><span>${lbl}</span>${renderBbInput(it.key, it.val, mirror, `data-bb-more="${pPos}:${iPos}"`, compiled)}<button type="button" class="bb-x" data-bb-del-item="${pPos}:${iPos}">x</button></div></div>`;
      }
      return "";
    }).join("") : `<div class="puz-drop-hint">+ blok</div>`;

    return `
      <div class="puz-plan">
        <div class="puz-plan-top">
          <span class="puz-gear">&#9881;</span>
          <span>${pCode}</span>
          <button type="button" class="bb-act-btn" data-bb-reset-plan="${pPos}" title="Kosongkan isi & reset plan ini ke default">Reset</button>
          <button type="button" class="bb-act-btn" data-bb-ins-plan="${pPos}" title="Sisipkan blok kosong di sini & geser ke bawah">Insert</button>
          <button type="button" class="bb-act-btn" data-bb-shift-del="${pPos}" title="Hapus plan ini & geser plan berikutnya ke atas">Del</button>
        </div>
        <div class="puz-plan-body" data-bb-drop-plan="${pPos}">${itemsHtml}</div>
        <div class="puz-plan-foot"><span>end</span></div>
      </div>`;
  }).join("");

  bbPlans.forEach((bp, pPos) => bp.items.forEach((it, iPos) => {
    if (it.type === "string") bindStringPicker(canvas, `bb-${pPos}-${iPos}`, (val) => { it.val = val; playSfx("drop"); syncBlocksToStorage(); renderBlockBuilder(); });
  }));

  canvas.querySelectorAll("[data-bb-bal-track]").forEach(trackEl => {
    const keyStr = trackEl.dataset.bbBalTrack;
    const [pPos, iPos, sPos] = keyStr.split(":").map(Number);
    const bp = bbPlans[pPos], sub = bp.items[iPos].subs[sPos];
    bindBalanceTrack(trackEl, {
      getUiVal: () => getBalanceMeter(sub.val, Boolean(compileBlockPlanToData(bp).readmirrorPlan)).uiVal,
      onChangeUiVal: (uiVal) => {
        const mir = Boolean(compileBlockPlanToData(bp).readmirrorPlan);
        sub.val = mir ? (200 - uiVal) : uiVal;
        const m = getBalanceMeter(sub.val, mir);
        const leftEl = canvas.querySelector(`[data-bb-bal-left="${keyStr}"]`);
        const rightEl = canvas.querySelector(`[data-bb-bal-right="${keyStr}"]`);
        const fillEl = canvas.querySelector(`[data-bb-bal-fill="${keyStr}"]`);
        if (leftEl) leftEl.textContent = `${m.left}%`;
        if (rightEl) rightEl.textContent = `${m.right}%`;
        if (fillEl) { fillEl.style.left = `${m.fillLeft}%`; fillEl.style.width = `${m.fillWidth}%`; }
      },
      onCommit: () => syncBlocksToStorage()
    });
  });

  canvas.querySelectorAll("[data-bb-reset-plan]").forEach(btn => btn.addEventListener("click", () => {
    const bp = bbPlans[+btn.dataset.bbResetPlan];
    bp.items = [];
    plans[bp.planIdx] = defaultPlan();
    bbPinnedPlans.add(bp.planIdx);
    hasLoadedData = true;
    playSfx("reset");
    syncBlocksToStorage();
    renderBlockBuilder();
  }));

  canvas.querySelectorAll("[data-bb-ins-plan]").forEach(btn => btn.addEventListener("click", () => {
    const bp = bbPlans[+btn.dataset.bbInsPlan];
    syncBlocksToStorage();
    shiftInsertPlan(bp.planIdx);
  }));

  canvas.querySelectorAll("[data-bb-shift-del]").forEach(btn => btn.addEventListener("click", () => {
    const bp = bbPlans[+btn.dataset.bbShiftDel];
    syncBlocksToStorage();
    shiftDeletePlan(bp.planIdx);
  }));

  canvas.querySelectorAll("[data-bb-del-item]").forEach(btn => btn.addEventListener("click", () => {
    const [pPos, iPos] = btn.dataset.bbDelItem.split(":").map(Number);
    bbPlans[pPos].items.splice(iPos, 1);
    playSfx("delete");
    syncBlocksToStorage();
    renderBlockBuilder();
  }));
  canvas.querySelectorAll("[data-bb-del-sub]").forEach(btn => btn.addEventListener("click", () => {
    const [pPos, iPos, sPos] = btn.dataset.bbDelSub.split(":").map(Number);
    bbPlans[pPos].items[iPos].subs.splice(sPos, 1);
    playSfx("delete");
    syncBlocksToStorage();
    renderBlockBuilder();
  }));

  canvas.querySelectorAll("[data-bb-act]").forEach(sel => sel.addEventListener("change", () => {
    const [pPos, iPos] = sel.dataset.bbAct.split(":").map(Number);
    const bp = bbPlans[pPos], it = bp.items[iPos];
    const prevVal = it.val;
    const nextVal = snap("actionPlan", sel.value);
    it.val = nextVal;
    if (nextVal !== prevVal) {
      const temp = defaultPlan();
      temp.readmirrorPlan = compileBlockPlanToData(bp).readmirrorPlan;
      applyActionDefaultPreset(temp, nextVal);
      for (const sub of it.subs || []) {
        sub.val = temp[sub.key];
      }
      syncBlocksToStorage();
      renderBlockBuilder();
    }
  }));

  canvas.querySelectorAll("[data-bb-line]").forEach(sel => sel.addEventListener("change", () => {
    const [pPos, iPos] = sel.dataset.bbLine.split(":").map(Number);
    const bp = bbPlans[pPos], it = bp.items[iPos];
    const nextVal = snap("linePlan", sel.value);
    it.val = nextVal;
    if (nextVal === 0) {
      it.subs = [];
      plans[bp.planIdx].sensitifityPlan = 0;
      plans[bp.planIdx].optionPlan = 0;
    }
    syncBlocksToStorage();
    renderBlockBuilder();
  }));

  canvas.querySelectorAll("[data-bb-dist]").forEach(inp => {
    const commitDist = () => {
      const [pPos, iPos] = inp.dataset.bbDist.split(":").map(Number);
      const bp = bbPlans[pPos], it = bp.items[iPos];
      const idx = it.type === "distA" ? 0 : (it.type === "distB" ? 1 : 2);
      const dk = `distancePlan_${idx}`;
      if (it.type === "distC" && inp.value.trim().toLowerCase() === "no skip") { it.val = 999; syncBlocksToStorage(); renderBlockBuilder(); return; }
      const maxVal = it.type === "distC" ? 998 : SPEC[dk].hi;
      const compiled = compileBlockPlanToData(bp);
      it.val = fromDisplayVal(dk, inp.value, compiled, maxVal);
      syncBlocksToStorage();
      renderBlockBuilder();
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitDist(); } });
    inp.addEventListener("change", commitDist);
    inp.addEventListener("blur", commitDist);
  });

  canvas.querySelectorAll("[data-bb-noskip]").forEach(btn => btn.addEventListener("click", () => { const [pPos, iPos] = btn.dataset.bbNoskip.split(":").map(Number); bbPlans[pPos].items[iPos].val = 999; syncBlocksToStorage(); renderBlockBuilder(); }));

  canvas.querySelectorAll("[data-bb-more]").forEach(el => {
    const update = (shouldRerender) => {
      const [pPos, iPos] = el.dataset.bbMore.split(":").map(Number), it = bbPlans[pPos].items[iPos];
      it.val = snap(it.key, el.value);
      if (el.type === "number") el.value = it.val;
      if (el.type === "range" && el.nextElementSibling) el.nextElementSibling.textContent = `${it.val}${it.key==="sensitifityPlan"?"%":""}`;
      syncBlocksToStorage();
      if (shouldRerender || it.key === "readmirrorPlan") renderBlockBuilder();
    };
    if (el.type === "range") {
      el.addEventListener("pointerdown", (e) => e.stopPropagation());
      el.addEventListener("mousedown", (e) => e.stopPropagation());
      el.addEventListener("input", () => update(false));
      el.addEventListener("change", () => update(true));
    } else {
      el.addEventListener("change", () => update(true));
      if (el.type === "number") el.addEventListener("blur", () => update(true));
    }
  });

  canvas.querySelectorAll("[data-bb-sub]").forEach(el => {
    let lastNotifiedZeroSpeed = false;

    const commitSubZeroSpeedCheck = (bp, parent, sub) => {
      if (parent.type === "line") return;
      if (parent.type === "action" && sub.key === "speedactionPlan" && parent.val === 0 && sub.val !== 0) {
        sub.val = 0;
        plans[bp.planIdx].speedactionPlan = 0;
        if (el.type === "range") {
          el.value = "0";
          if (el.nextElementSibling) el.nextElementSibling.textContent = "0";
        }
        if (!lastNotifiedZeroSpeed) {
          lastNotifiedZeroSpeed = true;
          showToast("Info Action", "No Action speed actionnya hanya bisa 0.", "warn");
        }
        syncBlocksToStorage();
        renderBlockBuilder();
        return;
      }
      const isAct = parent.type === "action";
      const distIdx = parent.type === "distA" ? 0 : (parent.type === "distB" ? 1 : 2);
      if (isAct) {
        if (sub.key === "driftPlanby") renderBlockBuilder();
        return;
      }
      if (sub.baseKey === "distancePlanby") {
        renderBlockBuilder();
        return;
      }
      if (sub.baseKey !== "speedPlan") return;
      if (sub.val > 0) {
        lastNotifiedZeroSpeed = false;
        return;
      }
      parent.subs = parent.subs || [];
      let bySub = parent.subs.find(s => s.baseKey === "distancePlanby");
      const prevDistBy = bySub ? bySub.val : plans[bp.planIdx][`distancePlanby_${distIdx}`];
      if (bySub) bySub.val = 0;
      else parent.subs.push({ baseKey: "distancePlanby", val: 0 });
      plans[bp.planIdx][`distancePlanby_${distIdx}`] = 0;

      if (prevDistBy !== 0 && !lastNotifiedZeroSpeed) {
        lastNotifiedZeroSpeed = true;
        showToast("Info Encoder", "Speed 0 atau di bawahnya tidak bisa menggunakan encoder. Dikembalikan ke timer.", "warn");
      }
      syncBlocksToStorage();
      renderBlockBuilder();
    };

    const update = (shouldRerender, checkZeroSpeedOnRelease = false) => {
      const [pPos, iPos, sPos] = el.dataset.bbSub.split(":").map(Number);
      const bp = bbPlans[pPos], parent = bp.items[iPos], sub = parent.subs[sPos];
      const isAct = parent.type === "action";
      const isLine = parent.type === "line";
      const distIdx = parent.type === "distA" ? 0 : (parent.type === "distB" ? 1 : 2);
      const fullKey = (isAct || isLine) ? sub.key : `${sub.baseKey}_${distIdx}`;
      const compiled = compileBlockPlanToData(bp);
      const nextVal = (el.type === "number" && fullKey === "driftPlan")
        ? fromDisplayVal(fullKey, el.value, compiled)
        : snap(fullKey, el.value);

      if (isAct && sub.key === "driftPlanby" && parent.val === 0 && nextVal !== 0) {
        sub.val = 0;
        if (el.tagName === "SELECT") el.value = "0";
        showToast("Info Encoder", "Aksi No Action tidak bisa menggunakan encoder.", "warn");
        syncBlocksToStorage();
        renderBlockBuilder();
        return;
      }

      if (!isAct && !isLine && sub.baseKey === "distancePlanby" && nextVal !== 0) {
        if (compiled[`speedPlan_${distIdx}`] <= 0) {
          sub.val = 0;
          if (el.tagName === "SELECT") el.value = "0";
          showToast("Info Encoder", "Speed 0 atau di bawahnya tidak bisa menggunakan selain timer. Distance by dikembalikan ke timer.", "warn");
          syncBlocksToStorage();
          renderBlockBuilder();
          return;
        }
      }

      if (isAct && sub.key === "speedactionPlan" && parent.val === 0 && nextVal !== 0) {
        sub.val = 0;
        if (el.type === "range") {
          el.value = "0";
          if (el.nextElementSibling) el.nextElementSibling.textContent = "0";
        } else if (el.type === "number") {
          el.value = "0";
        }
        if (!lastNotifiedZeroSpeed) {
          lastNotifiedZeroSpeed = true;
          showToast("Info Action", "No Action speed actionnya hanya bisa 0.", "warn");
        }
        syncBlocksToStorage();
        if (shouldRerender) renderBlockBuilder();
        return;
      }
      sub.val = nextVal;
      if (el.type === "number") el.value = toDisplayVal(fullKey, sub.val, compiled);
      if (el.type === "range" && el.nextElementSibling) el.nextElementSibling.textContent = `${sub.val}${fullKey === "sensitifityPlan" ? "%" : ""}`;

      syncBlocksToStorage();
      if (checkZeroSpeedOnRelease) {
        commitSubZeroSpeedCheck(bp, parent, sub);
        return;
      }
      if (shouldRerender || sub.key === "driftPlanby" || sub.baseKey === "distancePlanby") {
        renderBlockBuilder();
      }
    };

    if (el.type === "range") {
      let released = false;
      const onRelease = () => {
        if (released) return;
        released = true;
        update(true, true);
        setTimeout(() => { released = false; }, 120);
      };
      el.addEventListener("pointerdown", (e) => { released = false; e.stopPropagation(); });
      el.addEventListener("mousedown", (e) => { released = false; e.stopPropagation(); });
      el.addEventListener("input", () => update(false, false));
      el.addEventListener("change", onRelease);
      el.addEventListener("pointerup", onRelease);
    } else {
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); update(true, true); } });
      el.addEventListener("change", () => update(true, true));
      if (el.type === "number") el.addEventListener("blur", () => update(true, true));
    }
  });

  canvas.querySelectorAll("[data-bb-drop-plan]").forEach(zone => {
    zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag-over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
    zone.addEventListener("drop", e => {
      e.preventDefault(); zone.classList.remove("drag-over");
      if (!bbDragToken) return;
      const bp = bbPlans[+zone.dataset.bbDropPlan];
      const pLabel = `P:${String(bp.planIdx + 1).padStart(3, "0")}`;
      const srcPlan = hasLoadedData ? plans[bp.planIdx] : defaultPlan();

      if (bbDragToken === "string" || bbDragToken === "action" || bbDragToken === "distA" || bbDragToken === "distB" || bbDragToken === "distC" || bbDragToken === "line") {
        if (bp.items.some(it => it.type === bbDragToken)) {
          log(`Ditolak: ${pLabel} sudah punya blok ${bbDragToken}.`);
          bbDragToken = null;
          return;
        }
        if (bbDragToken === "string") bp.items.push({ type:"string", val: srcPlan.stringPlan });
        else if (bbDragToken === "action") bp.items.push({ type:"action", val: hasLoadedData ? srcPlan.actionPlan : 0, subs:[] });
        else if (bbDragToken === "line") bp.items.push({ type:"line", val: hasLoadedData ? srcPlan.linePlan : 0, subs:[] });
        else {
          const idx = bbDragToken === "distA" ? 0 : (bbDragToken === "distB" ? 1 : 2);
          bp.items.push({ type:bbDragToken, val: srcPlan[`distancePlan_${idx}`], subs:[] });
        }
      } else if (bbDragToken.startsWith("more:")) {
        const key = bbDragToken.slice(5);
        if (bp.items.some(it => it.type === "more" && it.key === key)) {
          log(`Ditolak: ${pLabel} sudah punya blok ${FIELD_LABELS[key] || key}.`);
          bbDragToken = null;
          return;
        }
        bp.items.push({ type:"more", key, val: srcPlan[key] });
      }
      sortPlanItems(bp);
      bbDragToken = null;
      playSfx("drop");
      syncBlocksToStorage();
      renderBlockBuilder();
    });
  });

  canvas.querySelectorAll("[data-bb-drop-act]").forEach(zone => {
    zone.addEventListener("dragover", e => { e.preventDefault(); e.stopPropagation(); zone.classList.add("drag-over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
    zone.addEventListener("drop", e => {
      e.preventDefault(); e.stopPropagation(); zone.classList.remove("drag-over");
      if (!bbDragToken || !bbDragToken.startsWith("act:")) return;
      const [pPos, iPos] = zone.dataset.bbDropAct.split(":").map(Number);
      const bp = bbPlans[pPos], parent = bp.items[iPos], key = bbDragToken.slice(4);
      parent.subs = parent.subs || [];
      if (parent.subs.some(s => s.key === key)) {
        log(`Ditolak: ${FIELD_LABELS[key] || key} sudah ada di Action P:${String(bp.planIdx + 1).padStart(3, "0")}.`);
        bbDragToken = null;
        return;
      }
      const temp = defaultPlan();
      temp.readmirrorPlan = compileBlockPlanToData(bp).readmirrorPlan;
      applyActionDefaultPreset(temp, parent.val);
      const val = hasLoadedData ? plans[bp.planIdx][key] : temp[key];
      parent.subs.push({ key, val });
      bbDragToken = null;
      playSfx("drop");
      syncBlocksToStorage();
      renderBlockBuilder();
    });
  });

  canvas.querySelectorAll("[data-bb-drop-line]").forEach(zone => {
    zone.addEventListener("dragover", e => { e.preventDefault(); e.stopPropagation(); zone.classList.add("drag-over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
    zone.addEventListener("drop", e => {
      e.preventDefault(); e.stopPropagation(); zone.classList.remove("drag-over");
      if (!bbDragToken || !bbDragToken.startsWith("line:")) return;
      const [pPos, iPos] = zone.dataset.bbDropLine.split(":").map(Number);
      const bp = bbPlans[pPos], parent = bp.items[iPos], key = bbDragToken.slice(5);
      if (parent.val === 0) {
        showToast("Info Line", "Line Last Command tidak bisa ditempel Sensitifity atau Option.", "warn");
        bbDragToken = null;
        return;
      }
      parent.subs = parent.subs || [];
      if (parent.subs.some(s => s.key === key)) {
        log(`Ditolak: ${FIELD_LABELS[key] || key} sudah ada di Line P:${String(bp.planIdx + 1).padStart(3, "0")}.`);
        bbDragToken = null;
        return;
      }
      const val = hasLoadedData ? plans[bp.planIdx][key] : defaultPlan()[key];
      parent.subs.push({ key, val });
      bbDragToken = null;
      playSfx("drop");
      syncBlocksToStorage();
      renderBlockBuilder();
    });
  });

  canvas.querySelectorAll("[data-bb-drop-dist]").forEach(zone => {
    zone.addEventListener("dragover", e => { e.preventDefault(); e.stopPropagation(); zone.classList.add("drag-over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
    zone.addEventListener("drop", e => {
      e.preventDefault(); e.stopPropagation(); zone.classList.remove("drag-over");
      if (!bbDragToken || !bbDragToken.startsWith("dist:")) return;
      const [pPos, iPos] = zone.dataset.bbDropDist.split(":").map(Number);
      const bp = bbPlans[pPos], parent = bp.items[iPos];
      const idx = parent.type === "distA" ? 0 : (parent.type === "distB" ? 1 : 2), baseKey = bbDragToken.slice(5);
      parent.subs = parent.subs || [];
      if (parent.subs.some(s => s.baseKey === baseKey)) {
        log(`Ditolak: ${FIELD_LABELS[`${baseKey}_${idx}`] || baseKey} sudah ada di ${parent.type} P:${String(bp.planIdx + 1).padStart(3, "0")}.`);
        bbDragToken = null;
        return;
      }
      const fullKey = `${baseKey}_${idx}`;
      const val = hasLoadedData ? plans[bp.planIdx][fullKey] : defaultPlan()[fullKey];
      parent.subs.push({ baseKey, val });
      bbDragToken = null;
      playSfx("drop");
      syncBlocksToStorage();
      renderBlockBuilder();
    });
  });
}

document.querySelectorAll("[data-bb-pal]").forEach(el => el.addEventListener("dragstart", () => { bbDragToken = el.dataset.bbPal; }));
$("bbZoomOut").addEventListener("click", () => setBbZoom(bbZoom - BB_ZOOM_STEP));
$("bbZoomIn").addEventListener("click", () => setBbZoom(bbZoom + BB_ZOOM_STEP));
$("bbZoomReset").addEventListener("click", () => setBbZoom(1));
document.querySelector(".bb-workspace").addEventListener("wheel", (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  setBbZoom(bbZoom + (e.deltaY < 0 ? BB_ZOOM_STEP : -BB_ZOOM_STEP));
}, { passive: false });
$("bbFabAddPlan").addEventListener("click", () => {
  if (bbPlans.length >= JUMLAH_PLAN) return showToast("Batas Plan", "Maksimal 120 plan.", "warn");
  const used = new Set(bbPlans.map(x => x.planIdx));
  let nextIdx = 0; while (used.has(nextIdx) && nextIdx < JUMLAH_PLAN) nextIdx++;
  bbPinnedPlans.add(nextIdx);
  bbPlans.push({ planIdx: nextIdx, items: [] });
  bbPlans.sort((a, b) => a.planIdx - b.planIdx);
  playSfx("insert");
  syncBlocksToStorage();
  renderBlockBuilder();
});
$("btnBbClear").addEventListener("click", () => {
  bbPlans = [];
  bbPinnedPlans.clear();
  plans = Array.from({ length: JUMLAH_PLAN }, defaultPlan);
  hasLoadedData = false;
  playSfx("reset");
  syncBlocksToStorage();
  renderBlockBuilder();
});

function renderCPTable() {
  const tbl = $("cpTable");
  const headers = ["CP", "Jump to:", "Distance", "Distance by", "Speed", "Scan", "PID", "Position", "Autoinvers", "Throttle", "Read mirror"];
  let html = "<thead><tr>" + headers.map(h => `<th>${h}</th>`).join("") + "</tr></thead><tbody>";
  for (let i = 0; i < JUMLAH_CP; i++) {
    const c = cps[i], mirror = Boolean(c.mirrorcp), isNoSkip = c.timecp === 255, isTimer = c.distBycp === 0, unit = isNoSkip ? "-" : (isTimer ? "ms" : "cm"), dispTimecp = isNoSkip ? "No Skip" : (isTimer ? c.timecp * 10 : c.timecp);
    const jumpOpts = Array.from({ length: 120 }, (_, idx) => `<option value="${idx}" ${c.jumpcp === idx ? "selected" : ""}>${idx === 0 ? "P:-" : `P:${idx + 1}`}</option>`).join("");
    const byOpts = BY_OPTS.map(([v]) => `<option value="${v}" ${c.distBycp === v ? "selected" : ""}>${formatByDisplay(v, mirror)}</option>`).join("");
    const scanOpts = SCAN_OPTS.map(([v]) => `<option value="${v}" ${c.scancp === v ? "selected" : ""}>${formatScanDisplay(v, mirror)}</option>`).join("");
    const pidOpts = PID_OPTS.map(([v]) => `<option value="${v}" ${c.pidcp === v ? "selected" : ""}>${formatPid(v)}</option>`).join("");
    const posOpts = Array.from({ length: 31 }, (_, idx) => idx - 15).map(v => `<option value="${v}" ${c.positioncp === v ? "selected" : ""}>${formatPositionDisplay(v, mirror)}</option>`).join("");
    const autoOpts = OFF_ON_OPTS.map(([v, lbl]) => `<option value="${v}" ${c.autoinvcp === v ? "selected" : ""}>${lbl}</option>`).join("");
    const thrOpts = THROTTLE_OPTS.map(([v, lbl]) => `<option value="${v}" ${c.throttlecp === v ? "selected" : ""}>${lbl}</option>`).join("");
    const mirOpts = OFF_ON_OPTS.map(([v, lbl]) => `<option value="${v}" ${c.mirrorcp === v ? "selected" : ""}>${lbl}</option>`).join("");
    html += `<tr><td><strong>CP ${i + 1}</strong></td><td><select data-cp="${i}" data-k="jumpcp">${jumpOpts}</select></td><td><div class="cp-dist-cell"><div class="cp-dist-row"><input type="text" inputmode="numeric" data-cp="${i}" data-k="timecp" value="${dispTimecp}" /><span class="unit-badge">${unit}</span></div><button type="button" class="mini-btn" data-cp-noskip="${i}">No Skip</button></div></td><td><select data-cp="${i}" data-k="distBycp">${byOpts}</select></td><td><input type="number" data-cp="${i}" data-k="speedcp" value="${c.speedcp}" min="0" max="255" step="1" /></td><td><select data-cp="${i}" data-k="scancp">${scanOpts}</select></td><td><select data-cp="${i}" data-k="pidcp">${pidOpts}</select></td><td><select data-cp="${i}" data-k="positioncp">${posOpts}</select></td><td><select data-cp="${i}" data-k="autoinvcp">${autoOpts}</select></td><td><select data-cp="${i}" data-k="throttlecp">${thrOpts}</select></td><td><select data-cp="${i}" data-k="mirrorcp">${mirOpts}</select></td></tr>`;
  }
  html += "</tbody>"; tbl.innerHTML = html;
  tbl.querySelectorAll("[data-cp-noskip]").forEach(btn => btn.addEventListener("click", () => { cps[+btn.dataset.cpNoskip].timecp = 255; renderCPTable(); }));
  tbl.querySelectorAll("select[data-cp]").forEach(sel => sel.addEventListener("change", () => { const i = +sel.dataset.cp, k = sel.dataset.k; cps[i][k] = parseInt(sel.value, 10) || 0; if (k === "distBycp" || k === "mirrorcp") renderCPTable(); }));
  tbl.querySelectorAll("input[data-cp]").forEach(inp => {
    const i = +inp.dataset.cp, k = inp.dataset.k;
    const commitCpInput = () => {
      if (k === "timecp") {
        if (inp.value.trim().toLowerCase() === "no skip") {
          cps[i].timecp = 255;
        } else {
          const parsed = parseInt(inp.value, 10);
          const val = Number.isNaN(parsed) ? 0 : parsed;
          const stored = cps[i].distBycp === 0 ? Math.round(val / 10) : val;
          cps[i].timecp = clamp(stored, 0, 254);
        }
        renderCPTable();
      }
      else if (k === "speedcp") { const parsed = parseInt(inp.value, 10); cps[i].speedcp = clamp(Number.isNaN(parsed) ? 0 : parsed, 0, 255); inp.value = cps[i].speedcp; }
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitCpInput(); } });
    inp.addEventListener("change", commitCpInput);
  });
}

function renderMeta() {
  const startFromOpts = Array.from({ length: 120 }, (_, i) => `<option value="${i}" ${meta.planke === i ? "selected" : ""}>P:${i + 1}</option>`).join("");
  const cpkeOpts = Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${meta.cpke === i ? "selected" : ""}>CP:${i}</option>`).join("");
  const lastPlanOpts = Array.from({ length: 120 }, (_, i) => `<option value="${i}" ${meta.lastPlan === i ? "selected" : ""}>P:${i + 1}</option>`).concat([`<option value="120" ${meta.lastPlan === 120 ? "selected" : ""}>Auto</option>`]).join("");
  const lastActionOpts = LAST_ACTION_OPTS.map(([v, lbl]) => `<option value="${v}" ${meta.lastAction === v ? "selected" : ""}>${lbl}</option>`).join("");
  const stopAfterOpts = STOP_AFTER_OPTS.map(([v, lbl]) => `<option value="${v}" ${meta.stopAfter === v ? "selected" : ""}>${lbl}</option>`).join("");
  const stopAfterLabel = meta.lastAction === 13 ? "Stop After :" : `${(LAST_ACTION_OPTS.find(([v]) => v === meta.lastAction)?.[1]) || "to Storage"} After :`;
  $("metaGrid").innerHTML = `<div class="field"><label>Start From :</label><select data-meta="planke">${startFromOpts}</select></div><div class="field"><label>Start from CP:</label><select data-meta="cpke">${cpkeOpts}</select></div><div class="field"><label>Last Plan :</label><select data-meta="lastPlan">${lastPlanOpts}</select></div><div class="field"><label>Last Action :</label><select data-meta="lastAction">${lastActionOpts}</select></div><div class="field"><label id="stopAfterLabel">${stopAfterLabel}</label><select data-meta="stopAfter">${stopAfterOpts}</select></div>`;
  $("metaGrid").querySelectorAll("select[data-meta]").forEach(sel => sel.addEventListener("change", () => {
    const k = sel.dataset.meta, val = parseInt(sel.value, 10) || 0; meta[k] = val;
    if (k === "lastAction") {
      if (val !== 13) showToast("Peringatan Storage", `Setelah Last Plan, robot memulai plan baru ke storage ${String.fromCharCode(65 + val)} dari plan 1.`, "warn");
      const lblEl = $("stopAfterLabel"); if (lblEl) lblEl.textContent = val === 13 ? "Stop After :" : `to Storage ${String.fromCharCode(65 + val)} After :`;
    }
  }));
}

function renderAll() { renderPlanSelect(); renderAllPlanColumns(); renderBlockBuilder(); renderCPTable(); renderMeta(); $("rawText").value = packAllToDigits(); updateLenBadge(); setBbZoom(bbZoom); }

$("hardSensorSelect").addEventListener("change", (e) => {
  hardSensor = parseInt(e.target.value, 10);
  renderAllPlanColumns();
  if (hasLoadedData) buildBlocksFromLoadedPlans();
  else renderBlockBuilder();
});
document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".panel").forEach(x=>x.classList.remove("active"));
  t.classList.add("active"); $("tab-" + t.dataset.tab).classList.add("active");
  const isBlocks = t.dataset.tab === "blocks";
  $("mainContent").classList.toggle("full-bleed", isBlocks);
  $("bbFabAddPlan").classList.toggle("show", isBlocks);
  if (t.dataset.tab === "raw") { syncBlocksToStorage(); }
  else if (t.dataset.tab === "blocks") { renderBlockBuilder(); }
  else if (t.dataset.tab === "plan") { renderPlanSelect(); renderAllPlanColumns(); }
}));

const switchPlan = (idx) => { curPlan = clamp(idx,0,JUMLAH_PLAN-1); renderPlanSelect(); renderAllPlanColumns(); };
$("planSelect").addEventListener("change", e => switchPlan(+e.target.value));
$("btnPrevPlan").addEventListener("click", () => switchPlan(curPlan - 1));
$("btnNextPlan").addEventListener("click", () => switchPlan(curPlan + 1));
$("btnResetPlan").addEventListener("click", () => {
  plans[curPlan] = defaultPlan();
  bbPinnedPlans.add(curPlan);
  hasLoadedData = true;
  const pos = bbPlans.findIndex(bp => bp.planIdx === curPlan);
  if (pos !== -1) {
    bbPlans[pos] = { planIdx: curPlan, items: [] };
  } else {
    bbPlans.push({ planIdx: curPlan, items: [] });
    bbPlans.sort((a, b) => a.planIdx - b.planIdx);
  }
  playSfx("reset");
  syncPlansToStorageAndBlocks();
  renderAllPlanColumns();
  renderBlockBuilder();
});
$("btnResetCp").addEventListener("click", () => { cps = Array.from({length:JUMLAH_CP}, defaultCP); playSfx("reset"); renderCPTable(); });
$("btnResetMeta").addEventListener("click", () => { meta = defaultMeta(); playSfx("reset"); renderMeta(); });
$("btnResetAll").addEventListener("click", () => { plans = Array.from({length:JUMLAH_PLAN}, defaultPlan); bbPlans = []; bbPinnedPlans.clear(); hasLoadedData = false; cps = Array.from({length:JUMLAH_CP}, defaultCP); meta = defaultMeta(); curPlan = 0; playSfx("reset"); renderAll(); });
$("btnSyncFromStruct").addEventListener("click", () => { $("rawText").value = packAllToDigits(); updateLenBadge(); });
$("btnSyncToStruct").addEventListener("click", () => unpackDigitsToAll($("rawText").value));
$("fileInput").addEventListener("change", async e => { const f = e.target.files[0]; if (f) unpackDigitsToAll(await f.text()); });
$("btnExportTxt").addEventListener("click", () => {
  syncBlocksToStorage();
  const blob = new Blob([packAllToDigits()], {type:"text/plain;charset=utf-8"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Dariyan_PC_Plan.txt"; a.click();
});

function setConn(state) { $("btnConnect").disabled = state; $("btnDisconnect").disabled = !state; $("btnRead").disabled = !state; $("btnWrite").disabled = !state; $("connBadge").textContent = state ? "Connected" : "Disconnected"; $("connBadge").className = "badge " + (state ? "ok" : "warn"); }
async function disconnectPort(reason="") { keepReading = false; try { if (reader) await reader.cancel(); } catch (_) {} try { if (port) await port.close(); } catch (_) {} port = null; reader = null; setConn(false); if (reason) log(`Disconnected (${reason}).`); }
async function writeChunked(str) { if (!port || !port.writable) return; const writer = port.writable.getWriter(), enc = new TextEncoder(); try { for (let i=0;i<str.length;i+=CHUNK_SIZE) { await writer.write(enc.encode(str.slice(i, i+CHUNK_SIZE))); await new Promise(r => setTimeout(r, 4)); } } finally { writer.releaseLock(); } }
async function readLoop() {
  const dec = new TextDecoder();
  while (port && port.readable && keepReading) {
    reader = port.readable.getReader();
    try {
      while (true) {
        const {value, done} = await reader.read(); if (done) break; if (!value) continue;
        rxBuf += dec.decode(value, {stream:true});
        let idx;
        while ((idx = rxBuf.indexOf("\n")) !== -1) {
          const line = rxBuf.slice(0, idx).replace(/\r/g,"").trim(); rxBuf = rxBuf.slice(idx+1); if (!line) continue;
          const digits = line.replace(/\D+/g,"");
          if (digits.length >= 7000) { log(`Backup diterima: ${digits.length} digits`); unpackDigitsToAll(digits); }
          else {
            log(`RX: ${line}`);
            if (line.includes("OK_TULIS_STORAGE")) {
              await disconnectPort("OK_TULIS_STORAGE / robot restart");
              await notifyStorageDone("Path planning sudah tersimpan ke robot.");
              return;
            }
          }
        }
      }
    } catch (err) { if (keepReading) log(`READ ERR: ${err.message}`); } finally { reader.releaseLock(); reader = null; }
  }
}
$("btnConnect").addEventListener("click", async () => { if (!("serial" in navigator)) return showToast("Browser Tidak Didukung", "Gunakan Chrome atau Edge.", "warn"); try { port = await navigator.serial.requestPort(); await port.open({baudRate:115200}); keepReading = true; setConn(true); log("USB terhubung."); readLoop(); } catch (err) { log(`CONNECT ERR: ${err.message}`); } });
$("btnDisconnect").addEventListener("click", () => disconnectPort("manual"));
$("btnRead").addEventListener("click", async () => { rxBuf = ""; log("Kirim baca_storage..."); await writeChunked("baca_storage\n"); });
$("btnWrite").addEventListener("click", async () => {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
  syncBlocksToStorage();
  const data = packAllToDigits();
  $("rawText").value = data;
  updateLenBadge();
  log(`Kirim tulis_storage (${data.length} digits)...`);
  showToast("Menulis path planning ke robot", "Mohon tunggu sebentar...", "warn");
  await writeChunked("tulis_storage" + data + "\n");
});

/* ================= INIT FLASHER MODULE ================= */
initFlasher({
  $,
  log,
  showToast,
  notifyStorageDone,
  getPort: () => port,
  disconnectPort
});

/* ================= FULLSCREEN MODE ================= */
const btnFs = $("btnToggleFullscreen");
let fsDesired = false;
function updateFsBtn() {
  if (!btnFs) return;
  const isFs = Boolean(document.fullscreenElement);
  btnFs.textContent = isFs ? "✕ Exit Full" : "⛶ Full Screen";
}
async function enterFullScreen() {
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } catch (_) {}
}
if (btnFs) {
  btnFs.addEventListener("click", async () => {
    if (document.fullscreenElement) {
      fsDesired = false;
      try { await document.exitFullscreen(); } catch (_) {}
    } else {
      fsDesired = true;
      await enterFullScreen();
    }
  });
}
document.addEventListener("fullscreenchange", updateFsBtn);
let fsReenterPending = false;
function clearSelectionSafe() {
  const sel = window.getSelection ? window.getSelection() : null;
  if (sel && sel.removeAllRanges) sel.removeAllRanges();
}
document.addEventListener("pointerdown", (e) => {
  if (fsDesired && !document.fullscreenElement && e.button === 0) {
    fsReenterPending = true;
  }
});
document.addEventListener("pointerup", async () => {
  if (!fsReenterPending) return;
  fsReenterPending = false;
  if (fsDesired && !document.fullscreenElement) {
    clearSelectionSafe();
    await enterFullScreen();
    clearSelectionSafe();
  }
});
document.addEventListener("mouseup", () => {
  if (fsReenterPending) {
    fsReenterPending = false;
    clearSelectionSafe();
  }
});
window.addEventListener("focus", () => {
  clearSelectionSafe();
});

renderAll();
