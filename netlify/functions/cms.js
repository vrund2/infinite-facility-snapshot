// Netlify function — same-origin proxy for the CMS Provider Data Catalog,
// which does not send CORS headers. Exposed at /api/cms via netlify.toml.
// Requires Node 18+ (global fetch), which is Netlify's current default.
exports.handler = async (event) => {
  const target = (event.queryStringParameters && event.queryStringParameters.url) || "";

  // SSRF guard: only ever proxy the CMS Provider Data Catalog.
  if (!/^https:\/\/data\.cms\.gov\//.test(target)) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing or disallowed 'url' parameter." }) };
  }

  try {
    const upstream = await fetch(target, { headers: { Accept: "application/json" } });
    const body = await upstream.text();
    return {
      statusCode: upstream.status,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
      body,
    };
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: "Upstream CMS fetch failed.", detail: String(e) }) };
  }
};
