// luckyslip.co.uk is served from this project's /fivefold folder.
// On that domain: "/" shows the Lucky Slip home page and every other page or file comes from /fivefold.
// /api is left alone. Every other domain (raceside etc.) passes straight through untouched.
export const config = { matcher: '/((?!api/).*)' };

export default function middleware(request) {
  const url = new URL(request.url);
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').toLowerCase();
  const lucky = /(^|\.)luckyslip\.co\.uk$/.test(host) || url.searchParams.has('ls_host_test');   // the query flag is only for checking the routing from another domain
  if (!lucky || url.pathname.startsWith('/fivefold/') || url.pathname.startsWith('/api/')) return;
  url.pathname = '/fivefold' + (url.pathname === '/' ? '/lucky.html' : url.pathname);
  return new Response(null, { headers: { 'x-middleware-rewrite': url.toString() } });
}
