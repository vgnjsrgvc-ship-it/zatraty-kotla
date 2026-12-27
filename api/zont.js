export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") return res.status(200).end();

  const path = req.url.replace(/^\/api\/zont/, "") || "/api/devices";
  const target = "https://" + "my.zont.online" + path;
  const h = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (["authorization", "x-zont-client", "x-zont-token", "content-type"].includes(k.toLowerCase())) h[k] = v;
  }
  const r = await fetch(target, { method: req.method, headers: h, body: req.method === "POST" ? JSON.stringify(req.body) : undefined });
  const txt = await r.text();
  res.status(r.status).send(txt);
}
