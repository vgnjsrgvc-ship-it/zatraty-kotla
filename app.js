const ZONT_CLIENT = "ZatratyKotla";
const ZONT_BASE = "https://" + "functions.yandexcloud.net/d4ej16nqat8r9d9ac14c?version-id=d4e287mukdepvec2oj4j";

let curTab = 0, curOffset = 0, lastResult = null, scrBitmap = null;

const $ = id => document.getElementById(id);
const num = v => parseFloat(String(v || "").replace(",", ".")) || 0;
const optNum = v => { const s = String(v || "").trim().replace(",", "."); return s === "" ? null : (isNaN(parseFloat(s)) ? null : parseFloat(s)); };

function getStore(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } }
function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

let cfg = getStore("zont_cfg", { kw: "", kpd: "", dTar: "", nTar: "", sTar: "", topPct: "", mDay: "", mNight: "", mTotal: "", mEndDay: "", mEndNight: "", mEndTotal: "", token: "", devId: 0, devName: "Подключить ZONT" });
let accounts = getStore("zont_accs", []);
let historyList = getStore("zont_hist", []);

window.addEventListener("DOMContentLoaded", () => {
  const fbLink = document.querySelector("#modalAbout a.btn");
  if (fbLink) fbLink.href = "https://" + "forms.yandex.ru/u/" + "6b3108064a052de6b075156c";
  const donLink = document.querySelector("a.circle-btn");
  if (donLink) donLink.href = "https://" + "dalink.to/" + "modulycia";

  $("inKw").value = cfg.kw; $("inKpd").value = cfg.kpd;
  $("inDayTar").value = cfg.dTar; $("inNightTar").value = cfg.nTar; $("inSingleTar").value = cfg.sTar;
  $("inTopPct").value = cfg.topPct;
  $("mDay").value = cfg.mDay; $("mNight").value = cfg.mNight; $("mTotal").value = cfg.mTotal;
  $("mEndDay").value = cfg.mEndDay; $("mEndNight").value = cfg.mEndNight; $("mEndTotal").value = cfg.mEndTotal;
  $("inDate").value = fmtDate(new Date());
  updateDeviceHeader();
  updateMeterUI();
  renderHistory();
  if (!localStorage.getItem("zont_welcome_ok")) openModal("modalWelcome");
});

function acceptWelcome() { localStorage.setItem("zont_welcome_ok", "1"); closeModal("modalWelcome"); }
function openModal(id) { $(id).classList.remove("hidden"); }
function closeModal(id) { $(id).classList.add("hidden"); }

function saveCfg() {
  cfg.kw = $("inKw").value; cfg.kpd = $("inKpd").value;
  cfg.dTar = $("inDayTar").value; cfg.nTar = $("inNightTar").value; cfg.sTar = $("inSingleTar").value;
  cfg.topPct = $("inTopPct").value;
  cfg.mDay = $("mDay").value; cfg.mNight = $("mNight").value; cfg.mTotal = $("mTotal").value;
  cfg.mEndDay = $("mEndDay").value; cfg.mEndNight = $("mEndNight").value; cfg.mEndTotal = $("mEndTotal").value;
  setStore("zont_cfg", cfg);
  updateMeterUI();
  if (lastResult) renderResult(lastResult);
}

function updateMeterUI() {
  const hasStart = (cfg.mDay + cfg.mNight + cfg.mTotal).trim() !== "";
  const hasEnd = (cfg.mEndDay + cfg.mEndNight + cfg.mEndTotal).trim() !== "";
  $("meterActiveTag").classList.toggle("hidden", !hasStart);
  $("btnRollMeter").classList.toggle("hidden", !hasEnd);
}

function rollMeterPeriod() {
  $("mDay").value = $("mEndDay").value; $("mNight").value = $("mEndNight").value; $("mTotal").value = $("mEndTotal").value;
  $("mEndDay").value = ""; $("mEndNight").value = ""; $("mEndTotal").value = "";
  saveCfg();
  alert("Показания перенесены в «Было» для нового периода");
}
function setTab(idx) {
  curTab = idx;
  $("tab0").className = idx === 0 ? "btn gold" : "btn";
  $("tab1").className = idx === 1 ? "btn gold" : "btn";
  $("onlineBox").classList.toggle("hidden", idx !== 0);
  $("scrBox").classList.toggle("hidden", idx !== 1);
  $("topPctWrap").classList.toggle("hidden", idx !== 1);
  $("scrCanvas").classList.toggle("hidden", idx !== 1 || !scrBitmap);
  if (idx === 1 && scrBitmap) runScreenCalc();
}

function toggleSettings(forceOpen) {
  const card = $("settingsCard");
  const isOpen = forceOpen === true ? true : card.classList.contains("hidden");
  card.classList.toggle("hidden", !isOpen);
  $("btnGear").className = isOpen ? "btn red-active" : "btn";
  $("btnGear").style.color = isOpen ? "#EF5350" : "#F3C55B";
}

function toggleMeter() {
  const box = $("meterFields");
  const open = box.classList.contains("hidden");
  box.classList.toggle("hidden", !open);
  $("meterToggle").classList.toggle("open", open);
  $("meterArrow").textContent = open ? "▴" : "▾";
}

function updateDeviceHeader() {
  $("devTitle").textContent = cfg.token ? cfg.devName : "Подключить ZONT";
  $("devSub").textContent = cfg.token ? `Аккаунтов: ${accounts.length} • Нажмите для смены` : "Нажмите, чтобы войти или добавить аккаунт";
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
    if (isCur) div.style.borderColor = "#F3C55B";
    div.innerHTML = `<div style="cursor:pointer;flex:1" onclick="selectAcc('${acc.id}')"><b style="color:${isCur ? '#F3C55B' : '#fff'}">${acc.devName}</b><div style="font-size:11px;color:#8FA8AA">${acc.login || "Токен"}</div></div><button style="background:none;border:none;color:#E57373;font-size:12px;cursor:pointer" onclick="delAcc('${acc.id}')">Удалить</button>`;
    box.appendChild(div);
  });
}

function selectAcc(id) {
  const a = accounts.find(x => x.id === id);
  if (!a) return;
  cfg.token = a.token; cfg.devId = a.devId; cfg.devName = a.devName;
  setStore("zont_cfg", cfg); updateDeviceHeader(); closeModal("modalAccount"); loadZont(curOffset);
}

function delAcc(id) {
  accounts = accounts.filter(x => x.id !== id); setStore("zont_accs", accounts);
  if (!accounts.some(x => x.devId === cfg.devId)) {
    const n = accounts[0];
    cfg.token = n ? n.token : ""; cfg.devId = n ? n.devId : 0; cfg.devName = n ? n.devName : "Подключить ZONT";
    setStore("zont_cfg", cfg); updateDeviceHeader();
  }
  renderAccountsList();
}

async function zontRequest(path, opts = {}) {
  const headers = Object.assign({ "X-ZONT-Client": ZONT_CLIENT, "Content-Type": "application/json" }, opts.headers || {});
  let r;
  try {
    r = await fetch(ZONT_BASE, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ path, headers, body: opts.body || "{}" })
    });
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
        if (!dRes.ok || !dRes.devices || !dRes.devices.length) throw new Error("Ответ ZONT: " + JSON.stringify(dRes).slice(0, 150));

    const box = $("devSelectBox"); box.innerHTML = ""; box.classList.remove("hidden");
    dRes.devices.forEach(d => {
      const b = document.createElement("div");
      b.className = "meter-toggle"; b.style.borderColor = "#F3C55B";
      b.innerHTML = `<b>${d.name || "ZONT #" + d.id}</b><div style="font-size:11px;color:#8FA8AA">ID: ${d.id}</div>`;
      b.onclick = () => {
        const pid = d.id + "_" + tok.slice(0, 6);
        accounts = [{ id: pid, login, token: tok, devId: d.id, devName: d.name || "ZONT #" + d.id }, ...accounts.filter(x => x.id !== pid)];
        setStore("zont_accs", accounts);
        cfg.token = tok; cfg.devId = d.id; cfg.devName = d.name || "ZONT #" + d.id;
        setStore("zont_cfg", cfg); updateDeviceHeader(); closeModal("modalAccount"); loadZont(0);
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
  } catch {
    return fallback;
  }
}

async function loadZont(offset) {
  if (!cfg.token || !cfg.devId) { openAccountModal(); return; }
  const kw = num(cfg.kw);
  const hasTar = num(cfg.dTar) > 0 || num(cfg.nTar) > 0 || num(cfg.sTar) > 0;
  if (kw <= 0 || !hasTar) { openModal("modalSetup"); return; }

  curOffset = offset;
  [0, 1, 2, 3].forEach(i => {
    const b = $("btnP" + i);
    b.className = i === 0 ? (offset === 0 ? "btn gold" : "btn dark") : (offset === i ? "btn sm gold" : "btn sm dark");
  });
  $("onlineErr").classList.add("hidden");
  $("btnP0").textContent = offset === 0 ? "Загрузка данных..." : "↻ Сегодня (с 00:00)";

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
    if (!pts || !pts.length) throw new Error("График модуляции не найден в архиве (проверьте цифровую шину)");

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

    const kpd = num(cfg.kpd) || 1.0;
    const sTar = optNum(cfg.sTar);
    const isSingle = sTar !== null && sTar > 0;
    const dTar = isSingle ? sTar : num(cfg.dTar);
    const nTar = isSingle ? sTar : num(cfg.nTar);

    let dKwh = 0, nKwh = 0, sumM = 0, sumDt = 0;
    for (let i = 0; i < pts.length; i++) {
      const t1 = absTimes[i];
      const t2 = i + 1 < pts.length ? absTimes[i + 1] : endSec;
      const dt = Math.max(1, Math.min(3600, t2 - t1));
      const pct = vals[i];
      const e = kw * (pct / 100) * (dt / 3600) * kpd;
      const hr = new Date(t1 * 1000).getHours();
      if (hr >= 7 && hr <= 22) dKwh += e; else nKwh += e;
      sumM += pct * dt; sumDt += dt;
    }

    const lastVal = vals[pts.length - 1];
    const liveM = offset === 0 ? lastVal : await fetchLiveMod(cfg.token, cfg.devId, lastVal);
    const badge = $("liveBadge"); badge.classList.remove("hidden");
    badge.textContent = `Модуляция: ${Math.round(liveM)}%`;
    badge.className = liveM > 0.5 ? "badge burn" : "badge";

    let forecast = null;
    if (offset === 3 && sumDt > 3600) {
      const daysInMonth = new Date(cNow.getFullYear(), cNow.getMonth() + 1, 0).getDate();
      forecast = ((dKwh * dTar + nKwh * nTar) / (sumDt / 86400)) * daysInMonth;
    }

    lastResult = { label, dKwh, nKwh, dRub: dKwh * dTar, nRub: nKwh * nTar, avg: sumDt ? sumM / sumDt : 0, maxM, forecast, isSingle };
    renderResult(lastResult);
  } catch (e) {
    $("onlineErr").textContent = e.message; $("onlineErr").classList.remove("hidden");
  } finally {
    $("btnP0").textContent = "↻ Сегодня (с 00:00)";
  }
}
function renderResult(r) {
  $("resCard").classList.remove("hidden");
  $("resTitle").textContent = r.label;
  const totKwh = r.dKwh + r.nKwh, totRub = r.dRub + r.nRub;
  $("resRub").textContent = totRub.toFixed(2) + " ₽";
  $("resSub").textContent = r.maxM !== undefined
    ? `Расход: ${totKwh.toFixed(2)} кВт·ч • Средняя: ${r.avg.toFixed(1)}% • Макс: ${Math.round(r.maxM)}%`
    : `Расход: ${totKwh.toFixed(2)} кВт·ч • Средняя модуляция: ${r.avg.toFixed(1)}%`;

  if (r.forecast) { $("resForecast").textContent = `Ориентировочный прогноз за месяц: ~${r.forecast.toFixed(2)} ₽`; $("resForecast").classList.remove("hidden"); }
  else $("resForecast").classList.add("hidden");

  const sD = optNum(cfg.mDay), sN = optNum(cfg.mNight), sT = optNum(cfg.mTotal);
  const eD = optNum(cfg.mEndDay), eN = optNum(cfg.mEndNight), eT = optNum(cfg.mEndTotal);
  const dD = (sD !== null && eD !== null && eD >= sD) ? eD - sD : null;
  const dN = (sN !== null && eN !== null && eN >= sN) ? eN - sN : null;
  const dT = (sT !== null && eT !== null && eT >= sT) ? eT - sT : null;
  const mVal = dT !== null ? dT : ((dD !== null || dN !== null) ? (dD || 0) + (dN || 0) : null);
  if (mVal !== null) {
    const delta = mVal - totKwh;
    $("resMeter").textContent = `Счётчик за период: ${mVal.toFixed(2)} кВт·ч • Прочие приборы: ${delta >= 0 ? "+" : ""}${delta.toFixed(2)} кВт·ч`;
    $("resMeter").classList.remove("hidden");
  } else $("resMeter").classList.add("hidden");

  $("dnSplit").classList.toggle("hidden", r.isSingle);
  $("resDayRub").textContent = r.dRub.toFixed(2) + " ₽"; $("resDayKwh").textContent = r.dKwh.toFixed(2) + " кВт·ч";
  $("resNightRub").textContent = r.nRub.toFixed(2) + " ₽"; $("resNightKwh").textContent = r.nKwh.toFixed(2) + " кВт·ч";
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
  lastResult = { label: "Расчёт по скриншоту (24 ч)", dKwh, nKwh, dRub: dKwh * dTar, nRub: nKwh * nTar, avg: cols ? sumM / cols : 0, isSingle };
  renderResult(lastResult);
}

function saveDayRecord() {
  if (!lastResult) return;
  const dt = $("inDate").value.trim() || "Сегодня";
  const rec = { date: dt, temp: $("inTemp").value.trim(), kwh: lastResult.dKwh + lastResult.nKwh, rub: lastResult.dRub + lastResult.nRub, avg: lastResult.avg };
  historyList = [rec, ...historyList.filter(x => x.date.toLowerCase() !== dt.toLowerCase())];
  setStore("zont_hist", historyList); renderHistory();
}

function renderHistory() {
  $("historyCard").classList.toggle("hidden", !historyList.length);
  const box = $("historyList"); box.innerHTML = "";
  historyList.forEach(r => {
    const div = document.createElement("div"); div.className = "meter-toggle row between";
    div.innerHTML = `<div><b>${r.date}</b> ${r.temp ? "• " + r.temp + "°C" : ""}<div style="font-size:11px;color:#8FA8AA">${r.kwh.toFixed(2)} кВт·ч • ср. ${r.avg.toFixed(1)}%</div></div><b style="color:#F3C55B">${r.rub.toFixed(2)} ₽</b>`;
    box.appendChild(div);
  });
}

function clearHistory() { if (confirm("Очистить всю историю?")) { historyList = []; setStore("zont_hist", []); renderHistory(); } }

function copyReport() {
  if (!lastResult) return;
  const dt = $("inDate").value.trim() || "Сегодня", t = $("inTemp").value.trim();
  const totKwh = lastResult.dKwh + lastResult.nKwh, totRub = lastResult.dRub + lastResult.nRub;
  const txt = `Учёт котла (${dt}${t ? " | Улица: " + t + "°C" : ""}):\nИтого: ${totRub.toFixed(2)} ₽ (${totKwh.toFixed(2)} кВт·ч)\nДень: ${lastResult.dRub.toFixed(2)} ₽ | Ночь: ${lastResult.nRub.toFixed(2)} ₽\nСредняя модуляция: ${lastResult.avg.toFixed(1)}%`;
  navigator.clipboard?.writeText(txt); alert("Отчёт скопирован");
}

function fmtDate(d) { return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear(); }
