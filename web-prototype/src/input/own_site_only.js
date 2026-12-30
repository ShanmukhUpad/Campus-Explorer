// The hand library would report usage statistics to Google. This page promises that nothing leaves the browser, so in this
// worker every request to another address is dropped. Imported first, before the library runs.
const own = (u) => { const a = new URL(typeof u === 'string' ? u : u.url ?? String(u), self.location.href); return a.origin === self.location.origin || a.protocol === 'data:' || a.protocol === 'blob:'; };
const realFetch = self.fetch.bind(self), realOpen = XMLHttpRequest.prototype.open;
self.fetch = (u, o) => (own(u) ? realFetch(u, o) : Promise.resolve(new Response(null, { status: 204 })));
XMLHttpRequest.prototype.open = function (m, u, ...rest) { return realOpen.call(this, own(u) ? m : 'GET', own(u) ? u : 'data:,', ...rest); };
if (navigator.sendBeacon) navigator.sendBeacon = () => true;
