const ZONT_CLIENT = "ZatratyKotla";
const ZONT_BASE = "/api/zont";

let curTab = 0, curOffset = -1, lastResult = null, scrBitmap = null, settingsDirty = false;

const $ = id => document.getElementById(id);
const num = v => parseFloat(String(v || "").replace(",", ".")) || 0;
const optNum = v => { const s = String(v || "").trim().replace(",", "."); return s === "" ? null : (isNaN(parseFloat(s)) ? null : parseFloat(s)); };

function getStore(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } }
function setStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

let cfg = getStore("zont_cfg", { isGasMode: false, kw: "", kpd: "", dTar: "", nTar: "", sTar: "", gasFlow: "", gasTariff: "", topPct: "", city: "", token: "", devId: 0, devName: "Подключить ZONT" });
let accounts = getStore("zont_accs", []);
let historyList = getStore("zont_hist", []);
let citySearchTimer = null;

function fillSettingsInputs() {
  $("inKw").value = cfg.kw || ""; $("inKpd").value = cfg.kpd || "";
  $("inDayTar").value = cfg.dTar || ""; $("inNightTar").value = cfg.nTar || ""; $("inSingleTar").value = cfg.sTar || "";
  $("inGasFlow").value = cfg.gasFlow || ""; $("inGasTariff").value = cfg.gasTariff || "";
  $("inTopPct").value = cfg.topPct || ""; $("inCity").value = cfg.city || "";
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

  fillSettingsInputs();
  $("inDate").value = fmtDate(new Date());
  applyFuelModeUI(Boolean(cfg.isGasMode));
  updateDeviceHeader(0);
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
}

function setFuelMode(isGas) {
  cfg.isGasMode = Boolean(isGas);
  setStore("zont_cfg", cfg);
  applyFuelModeUI(cfg.isGasMode);
  updateDeviceHeader(0);
  if (curTab === 0 && curOffset >= 0) loadZont(curOffset);
}

function markSettingsDirty() { settingsDirty = true; }

function saveCfg() {
  cfg.kw = $("inKw").value; cfg.kpd = $("inKpd").value;
  cfg.dTar = $("inDayTar").value; cfg.nTar = $("inNightTar").value; cfg.sTar = $("inSingleTar").value;
  cfg.gasFlow = $("inGasFlow").value; cfg.gasTariff = $("inGasTariff").value;
  cfg.topPct = $("inTopPct").value; cfg.city = $("inCity").value;
  setStore("zont_cfg", cfg);
  if (lastResult) renderResult(lastResult);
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
  const isClosed = modal.classList.contains("hidden");
  if (!isClosed && forceOpen !== true) {
    tryCloseSettingsModal();
    return;
  }
  fillSettingsInputs();
  settingsDirty = false;
  modal.classList.remove("hidden");
  $("btnGear").className = "gear-btn red-active";
  $("citySavedHint").classList.add("hidden");
}

function tryCloseSettingsModal() {
  if (settingsDirty) {
    openModal("modalDiscardSettings");
    return;
  }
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
  if (curTab === 0 && curOffset >= 0) loadZont(curOffset);
  else if (curTab === 1 && scrBitmap) runScreenCalc();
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
        row.onclick = () => {
          $("inCity").value = item.name;
          box.classList.add("hidden");
          $("citySavedHint").classList.remove("hidden");
          settingsDirty = true;
        };
        box.appendChild(row);
      });
      box.classList.remove("hidden");
    } catch { box.classList.add("hidden"); }
  }, 350);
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

  $("dnSplit").classList.toggle("hidden", r.isSingle);
  $("resDayRub").textContent = r.dRub.toFixed(2) + " ₽"; $("resDayKwh").textContent = r.dKwh.toFixed(2) + " кВт·ч";
  $("resNightRub").textContent = r.nRub.toFixed(2) + " ₽"; $("resNightKwh").textContent = r.nKwh.toFixed(2) + " кВт·ч";
  const share = totRub > 0 ? Math.max(4, Math.min(96, (r.dRub / totRub) * 100)) : 50;
  $("barDay").style.width = share + "%";
  $("barNight").style.width = (100 - share) + "%";
}

