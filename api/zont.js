module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") return res.status(200).end();

  const u = new URL(req.url, "http://localhost");
  const path = u.searchParams.get("path") || "/api/devices";
  const target = "https://" + "my.zont.online" + path;
  const h = {
    "Content-Type": "application/json",
    "X-ZONT-Client": req.headers["x-zont-client"] || "ZatratyKotla"
  };
  if (req.headers["authorization"]) h["Authorization"] = req.headers["authorization"];
  if (req.headers["x-zont-token"]) h["X-ZONT-Token"] = req.headers["x-zont-token"];

  let bodyStr;
  if (req.method === "POST") {
    bodyStr = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  }
  const r = await fetch(target, { method: req.method, headers: h, body: bodyStr });
  const txt = await r.text();
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.status(r.status).send(txt);
};
