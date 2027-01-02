const ZONT_CLIENT = "ZatratyKotla";
const ZONT_BASE = "/api/zont";

let curOffset = -1, lastResult = null, settingsDirty = false;

const $ = id => document.getElementById(id);
const num = v => parseFloat(String(v || "").replace(",", ".")) || 0;
const optNum = v => { const s = String(v || "").trim().replace(",", "."); return s === "" ? null : (isNaN(parseFloat(s)) ? null : parseFloat(s)); };

function getStore(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } }
function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

let cfg = getStore("zont_cfg", { isGasMode: false, kw: "", kpd: "", dTar: "", nTar: "", sTar: "", gasFlow: "", gasTariff: "", city: "", token: "", devId: 0, devName: "Подключить ZONT" });
let accounts = getStore("zont_accs", []);
let historyList = getStore("zont_hist", []);
let citySearchTimer = null;

const STARTUP_TIPS = [
  "Ночной тариф (23:00–07:00) почти в 2 раза дешевле дневного — основной прогрев дома ночью экономит до 25% бюджета.",
  "Для максимальной точности (99%) сверьте расход за сутки со счётчиком и скорректируйте «Поправку КПД» в настройках ⚙.",
  "Указывайте в настройках полную паспортную мощность котла в кВт, даже если мощность программно ограничена в меню.",
  "Плавная модуляция горелки/ТЭНов по цифровой шине снижает пиковые нагрузки и продлевает ресурс оборудования.",
  "На вкладке «Месяц» приложение автоматически рассчитывает ориентировочный прогноз затрат до конца календарного месяца."
];

function updateStartupShowcase() {
  const box = $("startupShowcase");
  if (!box) return;
  if (lastResult !== null) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");

  const isLinked = Boolean(cfg.token) && Number(cfg.devId) !== 0;
  const stepsCard = $("startStepsCard");
  if (stepsCard) stepsCard.classList.toggle("hidden", isLinked);

  const isGas = Boolean(cfg.isGasMode);
  const titleEl = $("startSpecTitle");
  const textEl = $("startSpecText");
  if (titleEl) titleEl.textContent = isGas ? "🔥 Профиль газового котла" : "⚡ Профиль электрокотла";
  if (textEl) {
    if (isGas) {
      textEl.textContent = `Расход: ${cfg.gasFlow || "—"} м³/ч • Тариф: ${cfg.gasTariff || "—"} ₽/м³ • КПД: 1.0`;
    } else {
      const tStr = (cfg.sTar && String(cfg.sTar).trim()) ? `Общий: ${cfg.sTar} ₽` : `День: ${cfg.dTar || "—"} ₽ / Ночь: ${cfg.nTar || "—"} ₽`;
      textEl.textContent = `Мощность: ${cfg.kw || "—"} кВт • ${tStr} • КПД: ${cfg.kpd || "1.0"}`;
    }
  }
}

function fillSettingsInputs() {
  $("inKw").value = cfg.kw || ""; $("inKpd").value = cfg.kpd || "";
  $("inDayTar").value = cfg.dTar || ""; $("inNightTar").value = cfg.nTar || ""; $("inSingleTar").value = cfg.sTar || "";
  $("inGasFlow").value = cfg.gasFlow || ""; $("inGasTariff").value = cfg.gasTariff || "";
  $("inCity").value = cfg.city || "";
}
window.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    const sp = $("splashScreen");
    if (sp) { sp.classList.add("fade-out"); setTimeout(() => sp.remove(), 600); }
  }, 1600);

  const fbLink = document.querySelector("#modalAbout a.btn");
  if (fbLink) fbLink.href = "https://" + "forms.yandex.ru/u/" + "6b3277b59029023c866b339a";

  const donLink = document.querySelector("a.circle-btn");
  if (donLink) donLink.href = "https://" + "dalink.to/" + "modulycia";

  const tipEl = $("startTipText");
  if (tipEl) tipEl.textContent = STARTUP_TIPS[Math.floor(Math.random() * STARTUP_TIPS.length)];

  fillSettingsInputs();
  $("inDate").value = fmtDate(new Date());
  applyFuelModeUI(Boolean(cfg.isGasMode));
  updateDeviceHeader(0);
  updateStartupShowcase();
  renderHistory();
  initAssistant();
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
}

function setFuelMode(isGas) {
  cfg.isGasMode = Boolean(isGas);
  setStore("zont_cfg", cfg);
  applyFuelModeUI(cfg.isGasMode);
  updateDeviceHeader(0);
  updateStartupShowcase();
  if (curOffset >= 0) loadZont(curOffset);
}

function markSettingsDirty() { settingsDirty = true; }

function saveCfg() {
  cfg.kw = $("inKw").value; cfg.kpd = $("inKpd").value;
  cfg.dTar = $("inDayTar").value; cfg.nTar = $("inNightTar").value; cfg.sTar = $("inSingleTar").value;
  cfg.gasFlow = $("inGasFlow").value; cfg.gasTariff = $("inGasTariff").value;
  cfg.city = $("inCity").value;
  setStore("zont_cfg", cfg);
  updateStartupShowcase();
  if (lastResult) renderResult(lastResult);
}

function toggleSettings(forceOpen) {
  const modal = $("modalSettings");
  const isClosed = modal.classList.contains("hidden");
  if (!isClosed && forceOpen !== true) { tryCloseSettingsModal(); return; }
  fillSettingsInputs();
  settingsDirty = false;
  modal.classList.remove("hidden");
  $("btnGear").className = "gear-btn red-active";
  $("citySavedHint").classList.add("hidden");
  const restoreBtn = $("btnRestoreAssistant");
  if (restoreBtn) restoreBtn.classList.toggle("hidden", !asstState.hidden);
}

function tryCloseSettingsModal() {
  if (settingsDirty) { openModal("modalDiscardSettings"); return; }
  closeModal("modalSettings");
  $("btnGear").className = "gear-btn";
  $("citySuggestions").classList.add("hidden");
}

function discardSettingsChanges() {
  closeModal("modalDiscardSettings");
  fillSettingsInputs();
  settingsDirty = false;
  closeModal("modalSettings");
  $("btnGear").className = "gear-btn";
  $("citySuggestions").classList.add("hidden");
}

function applyAndCloseSettings() {
  saveCfg();
  settingsDirty = false;
  closeModal("modalSettings");
  $("btnGear").className = "gear-btn";
  $("citySuggestions").classList.add("hidden");
  if (curOffset >= 0) loadZont(curOffset);
}

function onCityInput(val) {
  $("citySavedHint").classList.add("hidden");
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
        row.onclick = () => { $("inCity").value = item.name; box.classList.add("hidden"); $("citySavedHint").classList.remove("hidden"); settingsDirty = true; };
        box.appendChild(row);
      });
      box.classList.remove("hidden");
    } catch { box.classList.add("hidden"); }
  }, 350);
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
  setStore("zont_cfg", cfg); updateDeviceHeader(0); updateStartupShowcase(); closeModal("modalAccount"); loadZont(curOffset < 0 ? 0 : curOffset);
}

function delAcc(id) {
  accounts = accounts.filter(x => x.id !== id); setStore("zont_accs", accounts);
  if (!accounts.some(x => x.devId === cfg.devId)) {
    const n = accounts[0];
    cfg.token = n ? n.token : ""; cfg.devId = n ? n.devId : 0; cfg.devName = n ? n.devName : "Подключить контроллер";
    setStore("zont_cfg", cfg); updateDeviceHeader(0); updateStartupShowcase();
  }
  renderAccountsList();
}

async function zontRequest(path, opts = {}) {
  const url = ZONT_BASE + "?path=" + encodeURIComponent(path);
  const headers = Object.assign({ "X-ZONT-Client": ZONT_CLIENT, "Content-Type": "application/json" }, opts.headers || {});
  let r;
  try { r = await fetch(url, { method: opts.method || "POST", headers, body: opts.body }); }
  catch { throw new Error("Нет связи с сервером-мостом"); }
  const txt = await r.text();
  try { return JSON.parse(txt); }
  catch { throw new Error("Ошибка ответа сервера (" + r.status + ")"); }
}

async function connectZont() {
  const login = $("inLogin").value.trim(), pass = $("inPass").value;
  let tok = $("inToken").value.trim();
  $("accErr").classList.add("hidden");
  $("btnLogin").disabled = true; $("btnLogin").textContent = "Вход...";
  try {
    if (!tok) {
      if (!login || !pass) throw new Error("Введите логин и пароль (или токен)");
      const auth = "Basic " + btoa(unescape(encodeURIComponent(login + ":" + pass)));
      const tRes = await zontRequest("/api/get_authtoken", { headers: { Authorization: auth }, body: JSON.stringify({ client_name: ZONT_CLIENT }) });
      if (!tRes.ok) throw new Error(tRes.error_ui || tRes.error || "Ошибка авторизации");
      tok = tRes.token; $("inToken").value = tok;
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
        setStore("zont_cfg", cfg); updateDeviceHeader(0); updateStartupShowcase(); closeModal("modalAccount"); loadZont(0);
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

async function loadZont(offset) {
  if (!cfg.token || !cfg.devId) { openAccountModal(); return; }
  const isGas = Boolean(cfg.isGasMode);
  const powerVal = isGas ? num(cfg.gasFlow) : num(cfg.kw);
  const hasTar = isGas ? num(cfg.gasTariff) > 0 : (num(cfg.dTar) > 0 || num(cfg.nTar) > 0 || num(cfg.sTar) > 0);
  if (powerVal <= 0 || !hasTar) { openModal("modalSetup"); return; }

  curOffset = offset;
  const names = ["Сегодня", "Вчера", "Неделя", "Месяц"];
  [0, 1, 2, 3].forEach(i => {
    const b = $("btnP" + i);
    b.className = offset === i ? "seg-btn gold" : "seg-btn";
    b.textContent = offset === i ? "..." : names[i];
  });
  $("onlineErr").classList.add("hidden");
  const cNow = new Date();
  const nowSec = Math.floor(cNow.getTime() / 1000);
  const d0 = new Date(cNow.getFullYear(), cNow.getMonth(), cNow.getDate(), 0, 0, 0, 0);
  if (offset === 1) d0.setDate(d0.getDate() - 1);
  else if (offset === 2) d0.setDate(d0.getDate() - 6);
  else if (offset === 3) d0.setDate(1);

  const startSec = Math.floor(d0.getTime() / 1000);
  const endSec = offset === 1 ? startSec + 86399 : nowSec;
  const pad = n => String(n).padStart(2, "0");
  let label = `Сегодня с 00:00 до ${pad(cNow.getHours())}:${pad(cNow.getMinutes())}`;
  if (offset === 1) { label = "За прошедшие сутки (24 ч)"; $("inDate").value = fmtDate(d0); }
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

    const absTimes = new Array(pts.length), vals = new Array(pts.length);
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
    const dTar = isSingle ? sTar : num(cfg.dTar), nTar = isSingle ? sTar : num(cfg.nTar);

    let dKwh = 0, nKwh = 0, sumM = 0, sumDt = 0;
    for (let i = 0; i < pts.length; i++) {
      const t1 = absTimes[i], t2 = i + 1 < pts.length ? absTimes[i + 1] : endSec;
      const dt = Math.max(1, Math.min(3600, t2 - t1));
      const pct = vals[i];
      const e = powerVal * (pct / 100) * (dt / 3600) * kpd;
      const hr = new Date(t1 * 1000).getHours();
      if (hr >= 7 && hr <= 22) dKwh += e; else nKwh += e;
      sumM += pct * dt; sumDt += dt;
    }

    const lastVal = vals[pts.length - 1];
    const liveM = offset === 0 ? lastVal : await fetchLiveMod(cfg.token, cfg.devId, lastVal);
    updateDeviceHeader(liveM);

    let forecast = null;
    if (offset === 3 && sumDt > 3600) {
      const daysInMonth = new Date(cNow.getFullYear(), cNow.getMonth() + 1, 0).getDate();
      forecast = ((dKwh * dTar + nKwh * nTar) / (sumDt / 86400)) * daysInMonth;
    }

    const step = Math.max(1, Math.floor(vals.length / 60));
    const spark = [];
    for (let i = 0; i < vals.length; i += step) spark.push(vals[i]);

    lastResult = { label, offset: curOffset, isGas, dKwh, nKwh, dRub: dKwh * dTar, nRub: nKwh * nTar, avg: sumDt ? sumM / sumDt : 0, maxM, forecast, isSingle, spark };
    updateStartupShowcase();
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
  const ctx = cv.getContext("2d"), w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  const stepX = w / (pts.length - 1);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(243,197,91,0.34)");
  grad.addColorStop(1, "rgba(243,197,91,0.0)");

  ctx.beginPath(); ctx.moveTo(0, h);
  pts.forEach((v, i) => ctx.lineTo(i * stepX, h - 8 - (Math.max(0, Math.min(100, v)) / 100) * (h - 16)));
  ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();

  ctx.beginPath();
  pts.forEach((v, i) => {
    const x = i * stepX, y = h - 8 - (Math.max(0, Math.min(100, v)) / 100) * (h - 16);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#F3C55B"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();

  const lastY = h - 8 - (Math.max(0, Math.min(100, pts[pts.length - 1])) / 100) * (h - 16);
  ctx.beginPath(); ctx.arc(w - 3, lastY, 4, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
}

function renderResult(r) {
  $("resCard").classList.remove("hidden");
  $("resTitle").textContent = r.label;
  const isGas = Boolean(cfg.isGasMode);
  const unitStr = isGas ? "м³" : "кВт·ч", rateUnitStr = isGas ? "м³/ч" : "кВт";
  const totKwh = r.dKwh + r.nKwh, totRub = r.dRub + r.nRub;
  const parts = totRub.toFixed(2).split(".");
  $("resRub").innerHTML = `${parts[0]}<span style="font-size:24px;color:#B8CED1;font-weight:600">.${parts[1]} ₽</span>`;
  drawSparkline(r.spark);

  const kwhPrefix = r.offset === 0 ? "Текущий расход за день" : "Расход за период";
  $("resSub").textContent = `${kwhPrefix}: ${totKwh.toFixed(2)} ${unitStr}`;

  const nomVal = isGas ? num(cfg.gasFlow) : num(cfg.kw);
  const kpdVal = isGas ? 1.0 : (num(cfg.kpd) || 1.0);
  const avgRate = nomVal * (r.avg / 100) * kpdVal;
  $("tileAvg").textContent = nomVal > 0 ? `${r.avg.toFixed(1)}% • ${avgRate.toFixed(2)} ${rateUnitStr}` : `${r.avg.toFixed(1)}%`;

  if (r.forecast) {
    $("resForecast").textContent = `Прогноз до конца месяца: ~${r.forecast.toFixed(2)} ₽`;
    $("resForecast").classList.remove("hidden");
  } else $("resForecast").classList.add("hidden");

  $("dnSplit").classList.toggle("hidden", r.isSingle);
  $("resDayRub").textContent = r.dRub.toFixed(2) + " ₽"; $("resDayKwh").textContent = r.dKwh.toFixed(2) + " кВт·ч";
  $("resNightRub").textContent = r.nRub.toFixed(2) + " ₽"; $("resNightKwh").textContent = r.nKwh.toFixed(2) + " кВт·ч";
  const share = totRub > 0 ? Math.max(4, Math.min(96, (r.dRub / totRub) * 100)) : 50;
  $("barDay").style.width = share + "%"; $("barNight").style.width = (100 - share) + "%";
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
let asstState = getStore("zont_asst", { persona: "nika", hidden: false, x: null, y: null, msgs: [] });

const ASST_PERSONAS = {
  nika: { name: "Ника", emoji: "👩🏻‍💻", role: "Помощник по настройке", switchLabel: "👨🏻‍🔧 Сменить на Евгения" },
  evgeny: { name: "Евгений", emoji: "👨🏻‍🔧", role: "Инженер по отоплению", switchLabel: "👩🏻‍💻 Сменить на Нику" }
};

const ASST_CHIPS = [
  "Тарифы день/ночь",
  "Сухой контакт",
  "Поправка КПД",
  "Расчёт газа",
  "Прогноз на месяц"
];

const ASST_KB = [
  { keys: ["тариф", "день", "ноч"], ans: "Учёт делится на две зоны: День (07:00–23:00) и Ночь (23:00–07:00). Если у вас однотарифный счётчик, заполните только поле «Общ. ₽» в настройках ⚙, а День и Ночь оставьте пустыми." },
  { keys: ["сух", "контакт", "реле", "шин", "opentherm", "ebus"], ans: "По «сухому контакту» (просто вкл/выкл) котёл не передаёт процент модуляции горелки. Для точного расчёта нужна цифровая шина: OpenTherm, E-BUS, Navien и др." },
  { keys: ["кпд", "точн", "поправк", "счетчик", "счётчик"], ans: "Точность расчёта по цифровой шине составляет 97–99%. Если нужно подогнать цифры вплоть до 99.5% под реальный счётчик (учитывая насос и напряжение сети), скорректируйте «Поправку КПД» (например, 1.02 или 0.98) в настройках ⚙." },
  { keys: ["газ", "м3", "куб"], ans: "Переключите режим на «🔥 Газ» в окне настроек ⚙, укажите максимальный расход котла в м³/ч по паспорту и цену за 1 м³ газа." },
  { keys: ["прогноз", "месяц"], ans: "Нажмите кнопку «Месяц» — приложение рассчитает фактические затраты с 1-го числа и покажет ориентировочный прогноз расходов до конца календарного месяца." },
  { keys: ["погод", "город", "улиц"], ans: "Откройте настройки ⚙ и начните вводить название вашего города (от 2 букв) — выберите подсказку из списка, и уличная температура будет подставляться автоматически." },
  { keys: ["мощност", "квт"], ans: "В поле «Мощность котла, кВт» указывайте полную паспортную мощность котла, даже если в меню котла мощность программно ограничена." }
];

function buildAsstReply(q) {
  const s = (q || "").toLowerCase();
  if (/^(привет|здравствуй|хай|добрый)/.test(s)) {
    return "Привет! Я помогу настроить «Учёт котла»:\n• Подсказать по тарифам День/Ночь и расчёту газа.\n• Объяснить калибровку через «Поправку КПД».\n• Настроить автопогоду по городу или прогноз на месяц.";
  }
  const hit = ASST_KB.find(item => item.keys.some(k => s.includes(k)));
  if (hit) return hit.ans;
  return "Я могу подсказать по настройкам программы. Попробуйте спросить короче, например: «тарифы день/ночь», «сухой контакт», «поправка КПД», «расчёт газа» или «прогноз на месяц».";
}
function initAssistant() {
  const fab = $("assistantFab");
  if (!fab) return;
  applyAssistantPersonaUI();

  if (asstState.hidden) {
    fab.classList.add("hidden");
  } else {
    fab.classList.remove("hidden");
    const w = window.innerWidth, h = window.innerHeight;
    const x = asstState.x !== null ? Math.max(10, Math.min(w - 64, asstState.x)) : (w - 66);
    const y = asstState.y !== null ? Math.max(70, Math.min(h - 74, asstState.y)) : Math.round(h * 0.35);
    fab.style.left = x + "px";
    fab.style.top = y + "px";
  }

  let drag = false, moved = false, startX = 0, startY = 0, origX = 0, origY = 0;
  fab.onpointerdown = e => {
    drag = true; moved = false;
    startX = e.clientX; startY = e.clientY;
    origX = parseFloat(fab.style.left) || 0;
    origY = parseFloat(fab.style.top) || 0;
    fab.setPointerCapture(e.pointerId);
  };
  fab.onpointermove = e => {
    if (!drag) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    const w = window.innerWidth, h = window.innerHeight;
    fab.style.left = Math.max(10, Math.min(w - 64, origX + dx)) + "px";
    fab.style.top = Math.max(60, Math.min(h - 68, origY + dy)) + "px";
  };
  fab.onpointerup = e => {
    if (!drag) return;
    drag = false;
    fab.releasePointerCapture(e.pointerId);
    if (!moved) { openAssistantChat(); return; }
    const w = window.innerWidth;
    const curX = parseFloat(fab.style.left) || 0;
    const snapX = curX + 27 < w / 2 ? 12 : (w - 66);
    fab.style.transition = "left 0.2s ease";
    fab.style.left = snapX + "px";
    setTimeout(() => { fab.style.transition = ""; }, 220);
    asstState.x = snapX;
    asstState.y = parseFloat(fab.style.top) || 0;
    setStore("zont_asst", asstState);
  };
}

function applyAssistantPersonaUI() {
  const p = ASST_PERSONAS[asstState.persona] || ASST_PERSONAS.nika;
  const fab = $("assistantFab"); if (fab) fab.textContent = p.emoji;
  if ($("asstAvatar")) $("asstAvatar").textContent = p.emoji;
  if ($("asstName")) $("asstName").textContent = p.name;
  if ($("asstRole")) $("asstRole").textContent = p.role;
  if ($("menuSwitchPersona")) $("menuSwitchPersona").textContent = p.switchLabel;
}

function renderAssistantChat() {
  const box = $("chatMessages"); if (!box) return;
  box.innerHTML = "";
  const msgs = asstState.msgs && asstState.msgs.length ? asstState.msgs : [{ role: "bot", text: "Привет! Я помогу настроить котёл, тарифы День/Ночь, поправку КПД или автопогоду. Выберите вопрос ниже или напишите свой." }];
  msgs.forEach(m => {
    const div = document.createElement("div");
    div.className = "chat-msg " + (m.role === "user" ? "user" : "bot");
    div.textContent = m.text;
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;

  const chips = $("chatChips"); if (!chips) return;
  chips.innerHTML = "";
  ASST_CHIPS.forEach(txt => {
    const b = document.createElement("button");
    b.className = "chip-btn";
    b.textContent = txt;
    b.onclick = () => sendAssistantMsg(txt);
    chips.appendChild(b);
  });
}

function openAssistantChat() {
  $("assistantMenu").classList.add("hidden");
  applyAssistantPersonaUI();
  renderAssistantChat();
  openModal("modalAssistant");
}

function closeAssistantChat() {
  $("assistantMenu").classList.add("hidden");
  closeModal("modalAssistant");
}

function toggleAssistantMenu() {
  $("assistantMenu").classList.toggle("hidden");
}

function switchAssistantPersona() {
  asstState.persona = asstState.persona === "nika" ? "evgeny" : "nika";
  setStore("zont_asst", asstState);
  applyAssistantPersonaUI();
  $("assistantMenu").classList.add("hidden");
}

function clearAssistantHistory() {
  asstState.msgs = [];
  setStore("zont_asst", asstState);
  renderAssistantChat();
  $("assistantMenu").classList.add("hidden");
}

function hideAssistant() {
  asstState.hidden = true;
  asstState.x = null;
  asstState.y = null;
  setStore("zont_asst", asstState);
  $("assistantFab").classList.add("hidden");
  closeAssistantChat();
}

function restoreAssistant() {
  asstState.hidden = false;
  asstState.x = null;
  asstState.y = null;
  setStore("zont_asst", asstState);
  initAssistant();
  const btn = $("btnRestoreAssistant");
  if (btn) btn.classList.add("hidden");
}

function sendAssistantMsg(preset) {
  const inp = $("inChatMsg");
  const text = (preset || inp.value || "").trim();
  if (!text) return;
  if (!preset) inp.value = "";
  if (!Array.isArray(asstState.msgs)) asstState.msgs = [];
  asstState.msgs.push({ role: "user", text });
  asstState.msgs.push({ role: "bot", text: buildAsstReply(text) });
  if (asstState.msgs.length > 30) asstState.msgs = asstState.msgs.slice(-30);
  setStore("zont_asst", asstState);
  renderAssistantChat();
}
