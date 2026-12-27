module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") return res.status(200).end();

  const u = new URL(req.url, "http://localhost");
  const path = u.searchParams.get("path") || "/api/devices";
  const target = "https://" + "my.zont.online" + path;
  const h = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (["authorization", "x-zont-client", "x-zont-token", "content-type"].includes(k.toLowerCase())) h[k] = v;
  }
  const bodyStr = req.method === "POST" ? (typeof req.body === "string" ? req.body : JSON.stringify(req.body || {})) : undefined;
  const r = await fetch(target, { method: req.method, headers: h, body: bodyStr });
  const txt = await r.text();
  res.status(r.status).send(txt);
};
