// Hash router: works on GitHub Pages sub-paths and survives reloads without 404s.
const routes = [];
let notFound = null;

export function route(pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
  routes.push({ re, keys, handler });
}
export function fallback(handler) {
  notFound = handler;
}

export function current() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

export function go(hash) {
  if (location.hash === hash) dispatch();
  else location.hash = hash;
}

export function dispatch() {
  const { path, query } = current();
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      return r.handler(params, query);
    }
  }
  notFound && notFound();
}

export function start() {
  window.addEventListener('hashchange', dispatch);
  dispatch();
}
