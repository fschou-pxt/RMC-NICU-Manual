// Public site: no password. During the soft launch the site stays out of search engines (the old manual is
// still the indexed one); remove NOINDEX at the official launch.
const NOINDEX = true;

// pages the public build leaves out (LEFT_OUT in site/src/public-scope.mjs). Cloudflare keeps an old copy of a
// removed page at its short address (/phone-numbers) for up to 7 days, so answer "not found" here first.
const GONE = /^\/(telemedicine|phone-numbers)(\.html|\.md|\/)?$/;

export async function onRequest({ request, next }) {
  if (GONE.test(new URL(request.url).pathname)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
  const res = await next();
  if (!NOINDEX) return res;
  const out = new Response(res.body, res);
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}
