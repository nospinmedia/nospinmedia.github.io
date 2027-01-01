/* NSM community loader (live site). Docs: claude/community-system-plan.md
   Looks for <… class="nsmc-slot" data-article="news/<id>" data-theme="standard|card|pulse"> and <span class="nsmc-card" data-article data-href>.
   Visitors: plain requests with the public key. Members: the site's own copy of supabase.js, loaded only if this browser is signed in.
   If anything here fails, the page carries on without the block. What a member may do is enforced by the database. */
(() => {
'use strict';
if (window.NSMC) return;
const HOST = 'https://dckmflnbprhmaqysuued.supabase.co', KEY = 'sb_publishable_5uAn1PjQGf2Vmr7qpwGcdg_LOtygPRB', DIR = '/assets/community/', V = '?v=2';
const add = (tag, props) => new Promise((ok, no) => { const n = Object.assign(document.createElement(tag), props); n.onload = ok; n.onerror = no; document.head.append(n); });
const ready = Promise.all([add('link', {rel: 'stylesheet', href: DIR + 'community.css' + V}), add('script', {src: DIR + 'community.js' + V})]);
let client = null;
const signedIn = () => { try { return !!localStorage.getItem('sb-dckmflnbprhmaqysuued-auth-token'); } catch { return false; } };
const member = () => client ||= (async () => {
  if (!window.supabase) await add('script', {src: '/account/supabase.js'});
  const sb = supabase.createClient(HOST, KEY, {auth: {flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true}});
  return (await sb.auth.getSession()).data.session ? sb : null;
})().catch(() => null);
async function call(fn, args) {
  const sb = signedIn() ? await member() : null;
  if (sb) { const {data, error} = await sb.rpc(fn, args); if (error) throw new Error(error.message); return data; }
  const r = await fetch(HOST + '/rest/v1/rpc/' + fn, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args)}), j = await r.json();
  if (!r.ok) throw new Error(j && j.message); return j;
}
/* One block per page, loaded shortly before it scrolls into view. */
const blocks = [];
const near = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); const t = e.target;
  ready.then(() => blocks.push(NSMCommunity.mount(t, {article: t.dataset.article, theme: t.dataset.theme || 'standard', signIn: '/account/', call}))).catch(() => {}); }), {rootMargin: '700px'});
/* Story cards: one request for up to 100 cards; each story is asked for once per page view. */
const known = {}; let timer = 0;
async function cards() {
  const todo = [...document.querySelectorAll('.nsmc-card:not([data-done])')]; if (!todo.length) return; todo.forEach(n => { n.dataset.done = 1; });
  const ask = [...new Set(todo.map(n => n.dataset.article))].filter(k => !(k in known));
  try {
    for (let i = 0; i < ask.length; i += 100) { const part = ask.slice(i, i + 100), t = await call('get_community_totals', {p_articles: part}); part.forEach(k => { known[k] = t[k] || null; }); }
    await ready; todo.forEach(n => { const t = known[n.dataset.article]; if (t) NSMCommunity.card(n, t, n.dataset.href); });
  } catch {}
}
function scan() { document.querySelectorAll('.nsmc-slot:not([data-done])').forEach(n => { n.dataset.done = 1; near.observe(n); }); cards(); }
new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 60); }).observe(document.documentElement, {childList: true, subtree: true});
scan();
addEventListener('pageshow', e => { if (e.persisted) { client = null; blocks.forEach(b => b.refresh()); } });   // back from the sign-in page
window.NSMC = {scan};
})();
