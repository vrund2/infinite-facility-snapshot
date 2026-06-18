// Vercel serverless function — same-origin proxy for the CMS Provider Data
// Catalog, which does not send CORS headers. Auto-routed to /api/cms.
// The frontend calls /api/cms?url=<full CMS datastore query URL>.
export default async function handler(req, res) {
  const target = (req.query && req.query.url) || "";

  // SSRF guard: only ever proxy the CMS Provider Data Catalog.
  if (!/^https:\/\/data\.cms\.gov\//.test(target)) {
    res.status(400).json({ error: "Missing or disallowed 'url' parameter." });
    return;
  }

  try {
    const upstream = await fetch(target, { headers: { Accept: "application/json" } });
    const body = await upstream.text();
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(upstream.status).send(body);
  } catch (e) {
    res.status(502).json({ error: "Upstream CMS fetch failed.", detail: String(e) });
  }
}
