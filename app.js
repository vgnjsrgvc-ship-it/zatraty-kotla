const ZONT_CLIENT = "ZatratyKotla";
const ZONT_BASE = "/api/zont";

let curTab = 0, curOffset = -1, lastResult = null, scrBitmap = null;

const $ = id => document.getElementById(id);
const num = v => parseFloat(String(v || "").replace(",", ".")) || 0;
const optNum = v => { const s = String(v || "").trim().replace(",", "."); return s === "" ? null : (isNaN(parseFloat(s)) ? null : parseFloat(s)); };

function getStore(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } }
function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

let cfg = getStore("zont_cfg", { isGasMode: false, kw: "", kpd: "", dTar: "", nTar: "", sTar: "", gasFlow: "", gasTariff: "", topPct: "", city: "", mDay: "", mNight: "", mTotal: "", mEndDay: "", mEndNight: "", mEndTotal: "", mStartDate: "", mEndDate: "", gMeterStart: "", gMeterEnd: "", token: "", devId: 0, devName: "Подключить ZONT" });
let accounts = getStore("zont_accs", []);
let historyList = getStore("zont_hist", []);
let citySearchTimer = null;

window.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    const sp = $("splashScreen");
    if (sp) { sp.classList.add("fade-out"); setTimeout(() => sp.remove(), 600); }
  }, 1600);

  const fbLink = document.querySelector("#modalAbout a.btn");
  if (fbLink) fbLink.href = "https://" + "forms.yandex.ru/u/" + "6b3277b59029023c866b339a";

  const donLink = document.querySelector("a.circle-btn");
  if (donLink) donLink.href = "https://" + "dalink.to/" + "modulycia";

  $("inKw").value = cfg.kw || ""; $("inKpd").value = cfg.kpd || "";
  $("inDayTar").value = cfg.dTar || ""; $("inNightTar").value = cfg.nTar || ""; $("inSingleTar").value = cfg.sTar || "";
  $("inGasFlow").value = cfg.gasFlow || ""; $("inGasTariff").value = cfg.gasTariff || "";
  $("inTopPct").value = cfg.topPct || ""; $("inCity").value = cfg.city || "";
  $("mDay").value = cfg.mDay || ""; $("mNight").value = cfg.mNight || ""; $("mTotal").value = cfg.mTotal || "";
  $("mEndDay").value = cfg.mEndDay || ""; $("mEndNight").value = cfg.mEndNight || ""; $("mEndTotal").value = cfg.mEndTotal || "";
  $("mStartDate").value = cfg.mStartDate || ""; $("mEndDate").value = cfg.mEndDate || "";
  $("gMeterStart").value = cfg.gMeterStart || ""; $("gMeterEnd").value = cfg.gMeterEnd || "";
  $("inDate").value = fmtDate(new Date());
  applyFuelModeUI(Boolean(cfg.isGasMode));
  updateDeviceHeader(0);
  updateMeterUI();
  renderHistory();
  if (!localStorage.getItem("zont_welcome_ok")) openModal("modalWelcome");
});

function acceptWelcome() { localStorage.setItem("zont_welcome_ok", "1"); closeModal("modalWelcome"); }
function openModal(id) { $(id).classList.remove("hidden"); }
function closeModal(id) { $(id).classList.add("hidden"); }

function applyFuelModeUI(isGas) {
  $("modeBtnElec").className = !isGas ? "seg-btn gold" : "seg-btn";
  $("modeBtnGas").className = isGas ? "seg-btn gold" : "seg-btn";
  $("elecFields").classList.toggle("hidden", isGas);
  $("gasFields").classList.toggle("hidden", !isGas);
  $("elecMeterInputs").classList.toggle("hidden", isGas);
  $("gasMeterInputs").classList.toggle("hidden", !isGas);
  updateMeterUI();
}

function setFuelMode(isGas) {
  cfg.isGasMode = Boolean(isGas);
  setStore("zont_cfg", cfg);
  applyFuelModeUI(cfg.isGasMode);
  updateDeviceHeader(0);
  if (curTab === 0 && curOffset >= 0) loadZont(curOffset);
}

function saveCfg() {
  cfg.kw = $("inKw").value; cfg.kpd = $("inKpd").value;
  cfg.dTar = $("inDayTar").value; cfg.nTar = $("inNightTar").value; cfg.sTar = $("inSingleTar").value;
  cfg.gasFlow = $("inGasFlow").value; cfg.gasTariff = $("inGasTariff").value;
  cfg.topPct = $("inTopPct").value; cfg.city = $("inCity").value;
  cfg.mDay = $("mDay").value; cfg.mNight = $("mNight").value; cfg.mTotal = $("mTotal").value;
  cfg.mEndDay = $("mEndDay").value; cfg.mEndNight = $("mEndNight").value; cfg.mEndTotal = $("mEndTotal").value;
  cfg.mStartDate = $("mStartDate").value; cfg.mEndDate = $("mEndDate").value;
  cfg.gMeterStart = $("gMeterStart").value; cfg.gMeterEnd = $("gMeterEnd").value;
  setStore("zont_cfg", cfg);
  updateMeterUI();
  if (lastResult) renderResult(lastResult);
}

function updateMeterUI() {
  const hasStart = cfg.isGasMode
    ? (cfg.gMeterStart || "").trim() !== ""
    : ((cfg.mDay || "") + (cfg.mNight || "") + (cfg.mTotal || "")).trim() !== "";
  const hasEnd = cfg.isGasMode
    ? (cfg.gMeterEnd || "").trim() !== ""
    : ((cfg.mEndDay || "") + (cfg.mEndNight || "") + (cfg.mEndTotal || "")).trim() !== "";
  $("meterActiveTag").classList.toggle("hidden", !hasStart);
  $("btnRollMeter").classList.toggle("hidden", !hasEnd);
}

function rollMeterPeriod() {
  if (cfg.isGasMode) {
    $("gMeterStart").value = $("gMeterEnd").value; $("gMeterEnd").value = "";
  } else {
    $("mDay").value = $("mEndDay").value; $("mNight").value = $("mEndNight").value; $("mTotal").value = $("mEndTotal").value;
    $("mEndDay").value = ""; $("mEndNight").value = ""; $("mEndTotal").value = "";
  }
  if ($("mEndDate").value.trim()) { $("mStartDate").value = $("mEndDate").value; $("mEndDate").value = ""; }
  saveCfg();
  alert("Показания и дата перенесены в «Было» для нового периода");
}

function setTab(idx) {
  curTab = idx;
  $("tab0").className = idx === 0 ? "seg-btn gold" : "seg-btn";
  $("tab1").className = idx === 1 ? "seg-btn gold" : "seg-btn";
  $("onlineBox").classList.toggle("hidden", idx !== 0);
  $("scrBox").classList.toggle("hidden", idx !== 1);
  $("topPctWrap").classList.toggle("hidden", idx !== 1);
  $("scrCanvas").classList.toggle("hidden", idx !== 1 || !scrBitmap);
  if (idx === 1 && scrBitmap) runScreenCalc();
}

function toggleSettings(forceOpen) {
  const modal = $("modalSettings");
  const isOpen = forceOpen === true ? true : modal.classList.contains("hidden");
  modal.classList.toggle("hidden", !isOpen);
  $("btnGear").className = isOpen ? "gear-btn red-active" : "gear-btn";
  if (isOpen) $("citySavedHint").classList.add("hidden");
}

function parseDateMs(str) {
  const m = String(str || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 0, 0, 0, 0);
  return isNaN(d.getTime()) ? null : d.getTime();
}

function closeSettingsModal() {
  closeModal("modalSettings");
  $("btnGear").className = "gear-btn";
  $("citySuggestions").classList.add("hidden");
  const sMs = parseDateMs(cfg.mStartDate);
  const eMs = parseDateMs(cfg.mEndDate);
  const hasMeterVals = cfg.isGasMode
    ? ((cfg.gMeterStart || "").trim() !== "" && (cfg.gMeterEnd || "").trim() !== "")
    : (((cfg.mDay || "").trim() !== "" && (cfg.mEndDay || "").trim() !== "") ||
       ((cfg.mNight || "").trim() !== "" && (cfg.mEndNight || "").trim() !== "") ||
       ((cfg.mTotal || "").trim() !== "" && (cfg.mEndTotal || "").trim() !== ""));
  if (hasMeterVals && sMs !== null && eMs !== null && eMs >= sMs) {
    loadZont(0, [sMs, eMs + 86399000]);
  }
}

function onCityInput(val) {
  $("citySavedHint").classList.add("hidden");
  saveCfg();
  clearTimeout(citySearchTimer);
  const q = (val || "").trim();
  const box = $("citySuggestions");
  if (q.length < 2) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  citySearchTimer = setTimeout(async () => {
    try {
      const host = "open-meteo.com";
      const r = await fetch(`https://geocoding-api.${host}/v1/search?name=${encodeURIComponent(q)}&count=5&language=ru&format=json`).then(x => x.json());
      const list = (r && r.results) || [];
      box.innerHTML = "";
      if (!list.length) { box.classList.add("hidden"); return; }
      list.forEach((item, idx) => {
        const label = [item.name, item.admin1, item.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");
        const row = document.createElement("div");
        row.style.cssText = "padding:10px 12px;font-size:13px;cursor:pointer;color:#fff;" + (idx < list.length - 1 ? "border-bottom:1px solid rgba(255,255,255,0.08);" : "");
        row.textContent = "📍 " + label;
        row.onclick = () => {
          $("inCity").value = item.name;
          box.classList.add("hidden");
          $("citySavedHint").classList.remove("hidden");
          saveCfg();
        };
        box.appendChild(row);
      });
      box.classList.remove("hidden");
    } catch { box.classList.add("hidden"); }
  }, 350);
}

function toggleMeter() {
  const box = $("meterFields");
  const open = box.classList.contains("hidden");
  box.classList.toggle("hidden", !open);
  $("meterToggle").classList.toggle("open", open);
  $("meterArrow").textContent = open ? "▴" : "▾";
}

function updateDeviceHeader(liveMod = 0) {
  const hasTok = Boolean(cfg.token);
  const isBurn = hasTok && liveMod > 0.5;
  document.body.classList.toggle("burning", isBurn);
  $("statusDot").style.background = hasTok ? "var(--cyan)" : "var(--muted)";
  $("statusLabel").style.color = hasTok ? "var(--cyan)" : "var(--muted)";
  $("statusLabel").textContent = hasTok ? "ТЕЛЕМЕТРИЯ • ОНЛАЙН" : "АВТОНОМНЫЙ РЕЖИМ";

  const gauge = $("reactorGauge");
  const txt = $("reactorTxt");
  if (!hasTok) {
    gauge.className = "reactor";
    gauge.style.setProperty("--deg", "0deg");
    txt.textContent = "♨";
  } else {
    const pct = Math.max(0, Math.min(100, Math.round(liveMod)));
    gauge.className = isBurn ? "reactor burn" : "reactor";
    gauge.style.setProperty("--deg", (pct * 3.6) + "deg");
    txt.textContent = pct + "%";
  }

  const nomVal = cfg.isGasMode ? num(cfg.gasFlow) : num(cfg.kw);
  const kpdVal = cfg.isGasMode ? 1.0 : (num(cfg.kpd) || 1.0);
  const kwNow = nomVal * (liveMod / 100) * kpdVal;
  const rateUnit = cfg.isGasMode ? "м³/ч" : "кВт";
  const mainEl = $("liveMainText");
  if (!hasTok) {
    mainEl.innerHTML = "Подключить контроллер";
    mainEl.style.color = "#fff";
  } else if (isBurn && kwNow > 0) {
    mainEl.innerHTML = `Потребление сейчас:<br>${kwNow.toFixed(2)} ${rateUnit}`;
    mainEl.style.color = "#FFAB91";
  } else if (isBurn) {
    mainEl.innerHTML = "Горелка активна";
    mainEl.style.color = "#FFAB91";
  } else {
    mainEl.innerHTML = "Нагрев выключен";
    mainEl.style.color = "var(--muted)";
  }
  $("btnSwitchAcc").textContent = hasTok ? "Сменить" : "Войти";
}

function openAccountModal() {
  renderAccountsList();
  $("accErr").classList.add("hidden");
  $("devSelectBox").classList.add("hidden");
  openModal("modalAccount");
}

function renderAccountsList() {
  const box = $("accList"); box.innerHTML = "";
  accounts.forEach(acc => {
    const isCur = acc.devId === cfg.devId;
    const div = document.createElement("div");
    div.className = "meter-toggle row between";
    if (isCur) div.style.borderColor = "var(--gold)";
    div.innerHTML = `<div style="cursor:pointer;flex:1" onclick="selectAcc('${acc.id}')"><b style="color:${isCur ? '#F3C55B' : '#fff'}">${acc.devName}</b><div style="font-size:11px;color:#839FA3">${acc.login || "Токен"}</div></div><button style="background:none;border:none;color:#E57373;font-size:12px;cursor:pointer" onclick="delAcc('${acc.id}')">Удалить</button>`;
    box.appendChild(div);
  });
}

function selectAcc(id) {
  const a = accounts.find(x => x.id === id);
  if (!a) return;
  cfg.token = a.token; cfg.devId = a.devId; cfg.devName = a.devName;
  setStore("zont_cfg", cfg); updateDeviceHeader(0); closeModal("modalAccount"); loadZont(curOffset < 0 ? 0 : curOffset);
}

function delAcc(id) {
  accounts = accounts.filter(x => x.id !== id); setStore("zont_accs", accounts);
  if (!accounts.some(x => x.devId === cfg.devId)) {
    const n = accounts[0];
    cfg.token = n ? n.token : ""; cfg.devId = n ? n.devId : 0; cfg.devName = n ? n.devName : "Подключить контроллнр";
    setStore("zont_cfg", cfg); updateDeviceHeader(0);
  }
  renderAccountsList();
}

async function zontRequest(path, opts = {}) {
  const url = ZONT_BASE + "?path=" + encodeURIComponent(path);
  const headers = Object.assign({ "X-ZONT-Client": ZONT_CLIENT, "Content-Type": "application/json" }, opts.headers || {});
  let r;
  try {
    r = await fetch(url, { method: opts.method || "POST", headers, body: opts.body });
  } catch {
    throw new Error("Нет связи с сервером-мостом");
  }
  const txt = await r.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error("Ошибка ответа сервера (" + r.status + ")");
  }
}

async function connectZont() {
  const login = $("inLogin").value.trim();
  const pass = $("inPass").value;
  let tok = $("inToken").value.trim();
  $("accErr").classList.add("hidden");
  $("btnLogin").disabled = true; $("btnLogin").textContent = "Вход...";
  try {
    if (!tok) {
      if (!login || !pass) throw new Error("Введите логин и пароль (или токен)");
      const auth = "Basic " + btoa(unescape(encodeURIComponent(login + ":" + pass)));
      const tRes = await zontRequest("/api/get_authtoken", { headers: { Authorization: auth }, body: JSON.stringify({ client_name: ZONT_CLIENT }) });
      if (!tRes.ok) throw new Error(tRes.error_ui || tRes.error || "Ошибка авторизации (проверьте логин/пароль или 2FA)");
      tok = tRes.token;
      $("inToken").value = tok;
    }
    const dRes = await zontRequest("/api/devices", { headers: { "X-ZONT-Token": tok }, body: JSON.stringify({ load_io: true }) });
    if (!dRes.ok || !dRes.devices || !dRes.devices.length) throw new Error("Контроллеры ZONT не найдены");

    const box = $("devSelectBox"); box.innerHTML = ""; box.classList.remove("hidden");
    dRes.devices.forEach(d => {
      const b = document.createElement("div");
      b.className = "meter-toggle"; b.style.borderColor = "var(--gold)";
      b.innerHTML = `<b>${d.name || "ZONT #" + d.id}</b><div style="font-size:11px;color:#839FA3">ID: ${d.id}</div>`;
      b.onclick = () => {
        const pid = d.id + "_" + tok.slice(0, 6);
        accounts = [{ id: pid, login, token: tok, devId: d.id, devName: d.name || "ZONT #" + d.id }, ...accounts.filter(x => x.id !== pid)];
        setStore("zont_accs", accounts);
        cfg.token = tok; cfg.devId = d.id; cfg.devName = d.name || "ZONT #" + d.id;
        setStore("zont_cfg", cfg); updateDeviceHeader(0); closeModal("modalAccount"); loadZont(0);
      };
      box.appendChild(b);
    });
    if (dRes.devices.length === 1) box.firstChild.click();
  } catch (e) {
    $("accErr").textContent = e.message; $("accErr").classList.remove("hidden");
  } finally {
    $("btnLogin").disabled = false; $("btnLogin").textContent = "Войти";
  }
}

async function fetchCityTemp(city) {
  const q = (city || "").trim();
  if (!q) return null;
  try {
    const host = "open-meteo.com";
    const g = await fetch(`https://geocoding-api.${host}/v1/search?name=${encodeURIComponent(q)}&count=1&language=ru&format=json`).then(r => r.json());
    if (!g.results || !g.results.length) return null;
    const { latitude, longitude } = g.results[0];
    const w = await fetch(`https://api.${host}/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m`).then(r => r.json());



    const t = w.current && w.current.temperature_2m;
    return typeof t === "number" ? t.toFixed(1) : null;
  } catch { return null; }
}

async function fetchLiveMod(token, devId, fallback) {
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const res = await zontRequest("/api/load_data", {
      headers: { "X-ZONT-Token": token },
      body: JSON.stringify({ requests: [{ device_id: Number(devId), mintime: nowSec - 900, maxtime: nowSec, data_types: ["thermostat_work"] }] })
    });
    const tw = res.responses && res.responses[0] && res.responses[0].thermostat_work;
    const arr = (tw && tw.ot && tw.ot.rml) || (tw && tw.boiler_work_time) || [];
    if (!arr.length) return fallback;
    return Math.max(0, Math.min(100, arr[arr.length - 1][1]));
  } catch { return fallback; }
}
async function loadZont(offset, customRange = null) {
  if (!cfg.token || !cfg.devId) { openAccountModal(); return; }
  const isGas = Boolean(cfg.isGasMode);
  const powerVal = isGas ? num(cfg.gasFlow) : num(cfg.kw);
  const hasTar = isGas ? num(cfg.gasTariff) > 0 : (num(cfg.dTar) > 0 || num(cfg.nTar) > 0 || num(cfg.sTar) > 0);
  if (powerVal <= 0 || !hasTar) { openModal("modalSetup"); return; }

  curOffset = customRange ? -2 : offset;
  const names = ["Сегодня", "Вчера", "Неделя", "Месяц"];
  [0, 1, 2, 3].forEach(i => {
    const b = $("btnP" + i);
    b.className = (!customRange && offset === i) ? "seg-btn gold" : "seg-btn";
    b.textContent = (!customRange && offset === i) ? "..." : names[i];
  });
  $("onlineErr").classList.add("hidden");

  const cNow = new Date();
  const nowSec = Math.floor(cNow.getTime() / 1000);
  const d0 = new Date(cNow.getFullYear(), cNow.getMonth(), cNow.getDate(), 0, 0, 0, 0);
  if (offset === 1) d0.setDate(d0.getDate() - 1);
  else if (offset === 2) d0.setDate(d0.getDate() - 6);
  else if (offset === 3) d0.setDate(1);

  const startSec = customRange ? Math.floor(customRange[0] / 1000) : Math.floor(d0.getTime() / 1000);
  const endSec = customRange ? Math.min(nowSec, Math.floor(customRange[1] / 1000)) : (offset === 1 ? startSec + 86399 : nowSec);
  const pad = n => String(n).padStart(2, "0");
  let label = `Сегодня с 00:00 до ${pad(cNow.getHours())}:${pad(cNow.getMinutes())}`;
  if (customRange) {
    label = `Сверка со счётчиком: ${(cfg.mStartDate || "").trim()} — ${(cfg.mEndDate || "").trim()}`;
    $("inDate").value = `${(cfg.mStartDate || "").trim()}–${(cfg.mEndDate || "").trim()}`;
  } else if (offset === 1) { label = "За прошедшие сутки (24 ч)"; $("inDate").value = fmtDate(d0); }
  else if (offset === 2) { label = "За последние 7 дней (Неделя)"; $("inDate").value = "За неделю"; }
  else if (offset === 3) { label = `С начала месяца по ${pad(cNow.getDate())}.${pad(cNow.getMonth() + 1)}`; $("inDate").value = "С начала месяца"; }
  else { $("inDate").value = fmtDate(cNow); }

  try {
    const res = await zontRequest("/api/load_data", {
      headers: { "X-ZONT-Token": cfg.token },
      body: JSON.stringify({ requests: [{ device_id: Number(cfg.devId), mintime: startSec, maxtime: endSec, data_types: ["thermostat_work"] }] })
    });
    if (!res.ok) throw new Error(res.error_ui || res.error || "Ошибка сервера ZONT");
    const devData = res.responses && res.responses[0];
    if (!devData) throw new Error("Нет данных за выбранный период");
    const tw = devData.thermostat_work;
    if (!tw) throw new Error("Данные работы котла не найдены");
    const pts = (tw.ot && tw.ot.rml) || tw.boiler_work_time;
    if (!pts || !pts.length) throw new Error("График модуляции не найден (проверьте цифровую шину)");

    const absTimes = new Array(pts.length);
    const vals = new Array(pts.length);
    let curTime = startSec, maxM = 0;
    for (let i = 0; i < pts.length; i++) {
      const rawT = pts[i][0];
      curTime = rawT > 1000000000 ? rawT : curTime + Math.abs(rawT);
      absTimes[i] = curTime;
      const v = Math.max(0, Math.min(100, pts[i][1] || 0));
      vals[i] = v;
      if (v > maxM) maxM = v;
    }

    const kpd = isGas ? 1.0 : (num(cfg.kpd) || 1.0);
    const sTar = isGas ? num(cfg.gasTariff) : optNum(cfg.sTar);
    const isSingle = isGas || (sTar !== null && sTar > 0);
    const dTar = isSingle ? sTar : num(cfg.dTar);
    const nTar = isSingle ? sTar : num(cfg.nTar);

    let dKwh = 0, nKwh = 0, sumM = 0, sumDt = 0;
    for (let i = 0; i < pts.length; i++) {
      const t1 = absTimes[i];
      const t2 = i + 1 < pts.length ? absTimes[i + 1] : endSec;
      const dt = Math.max(1, Math.min(3600, t2 - t1));
      const pct = vals[i];
      const e = powerVal * (pct / 100) * (dt / 3600) * kpd;
      const hr = new Date(t1 * 1000).getHours();
      if (hr >= 7 && hr <= 22) dKwh += e; else nKwh += e;
      sumM += pct * dt; sumDt += dt;
    }

    const lastVal = vals[pts.length - 1];
    const liveM = (!customRange && offset === 0) ? lastVal : await fetchLiveMod(cfg.token, cfg.devId, lastVal);
    updateDeviceHeader(liveM);

    let forecast = null;
    if (!customRange && offset === 3 && sumDt > 3600) {
      const daysInMonth = new Date(cNow.getFullYear(), cNow.getMonth() + 1, 0).getDate();
      forecast = ((dKwh * dTar + nKwh * nTar) / (sumDt / 86400)) * daysInMonth;
    }

    const step = Math.max(1, Math.floor(vals.length / 60));
    const spark = [];
    for (let i = 0; i < vals.length; i += step) spark.push(vals[i]);

    lastResult = { label, offset: curOffset, isGas, dKwh, nKwh, dRub: dKwh * dTar, nRub: nKwh * nTar, avg: sumDt ? sumM / sumDt : 0, maxM, forecast, isSingle, spark };
    renderResult(lastResult);

    if (cfg.city && cfg.city.trim()) {
      fetchCityTemp(cfg.city).then(t => { if (t !== null) $("inTemp").value = t; });
    }
  } catch (e) {
    $("onlineErr").textContent = e.message; $("onlineErr").classList.remove("hidden");
  } finally {
    [0, 1, 2, 3].forEach(i => { $("btnP" + i).textContent = names[i]; });
  }
}

function drawSparkline(pts) {
  const cv = $("sparkCanvas");
  if (!pts || pts.length < 2) { cv.classList.add("hidden"); return; }
  cv.classList.remove("hidden");
  const ctx = cv.getContext("2d");
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  const stepX = w / (pts.length - 1);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(243,197,91,0.34)");
  grad.addColorStop(1, "rgba(243,197,91,0.0)");

  ctx.beginPath();
  ctx.moveTo(0, h);
  pts.forEach((v, i) => {
    const x = i * stepX;
    const y = h - 8 - (Math.max(0, Math.min(100, v)) / 100) * (h - 16);
    ctx.lineTo(x, y);
  });
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  pts.forEach((v, i) => {
    const x = i * stepX;
    const y = h - 8 - (Math.max(0, Math.min(100, v)) / 100) * (h - 16);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#F3C55B";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke();

  const lastY = h - 8 - (Math.max(0, Math.min(100, pts[pts.length - 1])) / 100) * (h - 16);
  ctx.beginPath();
  ctx.arc(w - 3, lastY, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function renderResult(r) {
  $("resCard").classList.remove("hidden");
  $("resTitle").textContent = r.label;
  const isGas = Boolean(cfg.isGasMode);
  const unitStr = isGas ? "м³" : "кВт·ч";
  const rateUnitStr = isGas ? "м³/ч" : "кВт";
  const totKwh = r.dKwh + r.nKwh, totRub = r.dRub + r.nRub;
  const parts = totRub.toFixed(2).split(".");
  $("resRub").innerHTML = `${parts[0]}<span style="font-size:24px;color:#B8CED1;font-weight:600">.${parts[1]} ₽</span>`;

  drawSparkline(r.spark);

  const kwhPrefix = r.offset === 0 ? "Текущий расход за день" : (r.offset === undefined ? "Расход за сутки" : "Расход за период");
  $("resSub").textContent = `${kwhPrefix}: ${totKwh.toFixed(2)} ${unitStr}`;

  const nomVal = isGas ? num(cfg.gasFlow) : num(cfg.kw);
  const kpdVal = isGas ? 1.0 : (num(cfg.kpd) || 1.0);
  const avgRate = nomVal * (r.avg / 100) * kpdVal;
  $("tileAvg").textContent = nomVal > 0 ? `${r.avg.toFixed(1)}% • ${avgRate.toFixed(2)} ${rateUnitStr}` : `${r.avg.toFixed(1)}%`;

  if (r.forecast) {
    $("resForecast").textContent = `Прогноз до конца месяца: ~${r.forecast.toFixed(2)} ₽`;
    $("resForecast").classList.remove("hidden");
  } else $("resForecast").classList.add("hidden");

  let mVal = null, mRub = null;
  if (isGas) {
    const gS = optNum(cfg.gMeterStart), gE = optNum(cfg.gMeterEnd);
    const gT = num(cfg.gasTariff);
    if (gS !== null && gE !== null && gE >= gS) {
      mVal = gE - gS;
      if (gT > 0) mRub = mVal * gT;
    }
  } else {
    const sD = optNum(cfg.mDay), sN = optNum(cfg.mNight), sT = optNum(cfg.mTotal);
    const eD = optNum(cfg.mEndDay), eN = optNum(cfg.mEndNight), eT = optNum(cfg.mEndTotal);
    const dD = (sD !== null && eD !== null && eD >= sD) ? eD - sD : null;
    const dN = (sN !== null && eN !== null && eN >= sN) ? eN - sN : null;
    const dT = (sT !== null && eT !== null && eT >= sT) ? eT - sT : null;
    mVal = dT !== null ? dT : ((dD !== null || dN !== null) ? (dD || 0) + (dN || 0) : null);
    if (mVal !== null) {
      const effDT = r.isSingle ? num(cfg.sTar) : num(cfg.dTar);
      const effNT = r.isSingle ? num(cfg.sTar) : num(cfg.nTar);
      mRub = dT !== null ? dT * effDT : ((dD || 0) * effDT + (dN || 0) * effNT);
    }
  }

  if (mVal !== null) {
    const delta = mVal - totKwh;
    const mRubStr = mRub !== null && mRub > 0 ? ` (${mRub.toFixed(2)} ₽)` : "";
    const dRubStr = mRub !== null && mRub > 0 ? ` (${(mRub - totRub).toFixed(2)} ₽)` : "";
    const secondLbl = isGas ? "Расхождение" : "Прочие приборы";
    $("resMeterLine1").textContent = `Итог по счётчику: ${mVal.toFixed(2)} ${unitStr}${mRubStr}`;
    $("resMeterLine2").textContent = `${secondLbl}: ${delta >= 0 ? "+" : ""}${delta.toFixed(2)} ${unitStr}${dRubStr}`;
    $("resMeterBox").classList.remove("hidden");
  } else {
    $("resMeterBox").classList.add("hidden");
  }

  $("dnSplit").classList.toggle("hidden", r.isSingle);
  $("resDayRub").textContent = r.dRub.toFixed(2) + " ₽"; $("resDayKwh").textContent = r.dKwh.toFixed(2) + " кВт·ч";
  $("resNightRub").textContent = r.nRub.toFixed(2) + " ₽"; $("resNightKwh").textContent = r.nKwh.toFixed(2) + " кВт·ч";
  const share = totRub > 0 ? Math.max(4, Math.min(96, (r.dRub / totRub) * 100)) : 50;
  $("barDay").style.width = share + "%";
  $("barNight").style.width = (100 - share) + "%";
}


function handleImage(ev) {
  const f = ev.target.files[0]; if (!f) return;
  const img = new Image();
  img.onload = () => { scrBitmap = img; runScreenCalc(); };
  img.src = URL.createObjectURL(f);
}

function runScreenCalc() {
  if (!scrBitmap) return;
  const cv = $("scrCanvas"); cv.classList.remove("hidden");
  cv.width = scrBitmap.width; cv.height = scrBitmap.height;
  const ctx = cv.getContext("2d"); ctx.drawImage(scrBitmap, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let minX = cv.width, maxX = 0, minY = cv.height, maxY = 0, hits = 0;
  for (let y = Math.floor(cv.height * 0.15); y < Math.floor(cv.height * 0.85); y++) {
    for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      if (d[i] > 160 && d[i + 1] < 95 && d[i + 2] < 95) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        hits++;
      }
    }
  }
  if (hits < 20 || maxX <= minX) { alert("Не удалось распознать красную кривую модуляции на скриншоте"); return; }
  const topScale = optNum(cfg.topPct) || 100;
  const kw = num(cfg.kw), kpd = num(cfg.kpd) || 1.0;
  const sTar = optNum(cfg.sTar); const isSingle = sTar !== null && sTar > 0;
  const dTar = isSingle ? sTar : num(cfg.dTar), nTar = isSingle ? sTar : num(cfg.nTar);
  let dKwh = 0, nKwh = 0, sumM = 0, cols = 0;
  for (let x = minX; x <= maxX; x++) {
    let sumY = 0, cnt = 0;
    for (let y = minY; y <= maxY; y++) {
      const i = (y * cv.width + x) * 4;
      if (d[i] > 160 && d[i + 1] < 95 && d[i + 2] < 95) { sumY += y; cnt++; }
    }
    const pct = cnt > 0 ? Math.max(0, Math.min(topScale, ((maxY - sumY / cnt) / Math.max(1, maxY - minY)) * topScale)) : 0;
    const hr = ((x - minX) / (maxX - minX)) * 24;
    const e = (pct / 100) * kw * kpd * (24 / (maxX - minX + 1));
    if (hr >= 7 && hr < 23) dKwh += e; else nKwh += e;
    sumM += pct; cols++;
  }
  lastResult = { label: "Расчёт по скриншоту (24 ч)", dKwh, nKwh, dRub: dKwh * dTar, nRub: nKwh * nTar, avg: cols ? sumM / cols : 0, isSingle, spark: new Array() };
  renderResult(lastResult);
}

function saveDayRecord() {
  if (!lastResult) return;
  const dt = $("inDate").value.trim() || "Сегодня";
  const unitStr = cfg.isGasMode ? "м³" : "кВт·ч";
  const rec = { date: dt, temp: $("inTemp").value.trim(), kwh: lastResult.dKwh + lastResult.nKwh, unit: unitStr, rub: lastResult.dRub + lastResult.nRub, avg: lastResult.avg };
  historyList = [rec, ...historyList.filter(x => x.date.toLowerCase() !== dt.toLowerCase())];
  setStore("zont_hist", historyList); renderHistory();
}

function renderHistory() {
  $("historyCard").classList.toggle("hidden", !historyList.length);
  const box = $("historyList"); box.innerHTML = "";
  historyList.forEach(r => {
    const u = r.unit || "кВт·ч";
    const div = document.createElement("div"); div.className = "meter-toggle row between";
    div.innerHTML = `<div><b>${r.date}</b> ${r.temp ? "• " + r.temp + "°C" : ""}<div style="font-size:11px;color:#839FA3">${r.kwh.toFixed(2)} ${u} • нагр. ${r.avg.toFixed(1)}%</div></div><b style="color:#F3C55B">${r.rub.toFixed(2)} ₽</b>`;
    box.appendChild(div);
  });
}

function clearHistory() { if (confirm("Очистить всю историю?")) { historyList = []; setStore("zont_hist", historyList); renderHistory(); } }

function copyReport() {
  if (!lastResult) return;
  const dt = $("inDate").value.trim() || "Сегодня", t = $("inTemp").value.trim();
  const totKwh = lastResult.dKwh + lastResult.nKwh, totRub = lastResult.dRub + lastResult.nRub;
  const txt = cfg.isGasMode
    ? `Учёт котла (${dt}${t ? " | Улица: " + t + "°C" : ""}):\nИтого: ${totRub.toFixed(2)} ₽ (${totKwh.toFixed(2)} м³)\nСредняя нагрузка котла: ${lastResult.avg.toFixed(1)}%`
    : `Учёт котла (${dt}${t ? " | Улица: " + t + "°C" : ""}):\nИтого: ${totRub.toFixed(2)} ₽ (${totKwh.toFixed(2)} кВт·ч)\nДень: ${lastResult.dRub.toFixed(2)} ₽ | Ночь: ${lastResult.nRub.toFixed(2)} ₽\nСредняя нагрузка котла: ${lastResult.avg.toFixed(1)}%`;
  navigator.clipboard?.writeText(txt); alert("Отчёт скопирован");
}

function fmtDate(d) { return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear(); }
