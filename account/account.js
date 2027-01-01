/* No Spin Media account page. Google sign-in only. Docs: claude/user-accounts-page.md
   The database calls the handle "username". Members only ever see "handle".
   Everything here is public. What a member may do is enforced by the database, not by this file. */
(() => {
'use strict';
const URL_ = 'https://dckmflnbprhmaqysuued.supabase.co', KEY = 'sb_publishable_5uAn1PjQGf2Vmr7qpwGcdg_LOtygPRB', GOOGLE = '478266422287-3ecs710uqfsavnieso63q14g874um0l2.apps.googleusercontent.com';
const TERMS = '2027-01-01';                       // must match "Last Updated" on terms.html
const $ = id => document.getElementById(id);
const sb = supabase.createClient(URL_, KEY, {auth: {flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true}});
const NAME = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
let user = null, profile = null, busy = false, closed = false;

const show = v => ['wait', 'error', 'out', 'new', 'in'].forEach(x => { $('v-' + x).hidden = x !== v; });
const say = (id, text, kind) => { $(id).textContent = text || ''; $(id).className = 'msg ' + (kind || ''); };
const fail = text => { $('error-text').textContent = text; show('error'); };
const WHY = {username_taken: 'That handle is taken. Try another.', username_change_too_soon: 'You can change your handle once every 30 days.',
  account_not_active: 'This account is suspended, so that can\'t be changed.', no_google_picture: 'Your Google account has no picture we can use.',
  terms_and_age_required: 'Please tick both boxes.', sign_in_again_first: 'Please confirm it\'s you first.'};
const why = e => WHY[e.message] || (e.code === '23505' ? WHY.username_taken : e.code === '23514' ? 'Use 3 to 20 letters, numbers or underscores, starting with a letter.'
  : 'Something went wrong. Please try again.');
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

/* ---------- Google button ---------- */
let google_, nonce, onGoogle;
const loadGoogle = () => google_ || (google_ = (async () => {
  nonce = hex(crypto.getRandomValues(new Uint8Array(24)));
  const hashed = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  if (!window.google) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = no; document.head.append(s); });
  google.accounts.id.initialize({client_id: GOOGLE, nonce: hashed, callback: r => onGoogle(r.credential), auto_select: false});
})().catch(e => { google_ = null; throw e; }));
async function googleButton(box, text, msg, then) {
  onGoogle = then;
  try { await loadGoogle(); $(box).replaceChildren(); google.accounts.id.renderButton($(box), {theme: 'outline', size: 'large', shape: 'pill', text, width: 280}); }
  catch { say(msg, 'The Google button didn\'t load. Check your connection or ad blocker, then reload.', 'bad'); }
}
const signIn = token => sb.auth.signInWithIdToken({provider: 'google', token, nonce});

/* ---------- screens ---------- */
async function start() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) return signedOut();
  const {data, error} = await sb.auth.getUser();
  if (error || !data.user) {
    if (error && !(error.status >= 400 && error.status < 500)) return fail('We couldn\'t reach the sign-in service. You are still signed in.');
    await sb.auth.signOut({scope: 'local'}); return signedOut();
  }
  user = data.user;
  const [p, a, n, s] = await Promise.all([
    sb.from('profiles').select('username,avatar_url,created_at,username_changed_at').maybeSingle(), sb.from('member_accounts').select('status').maybeSingle(),
    sb.from('newsletters').select('id,name').order('sort'), sb.from('newsletter_subscriptions').select('newsletter,subscribed')]);
  if (p.error || a.error || n.error || s.error) return fail('We couldn\'t load your account. Please try again.');
  profile = p.data;
  if (!profile) { $('new-email').textContent = user.email; say('m-new'); return show('new'); }
  signedIn(a.data && a.data.status === 'suspended', n.data, new Set(s.data.filter(x => x.subscribed).map(x => x.newsletter)));
}

async function signedOut(text, kind) {
  user = profile = null; say('m-out', text, kind); show('out');
  $('inapp').hidden = !/FBAN|FBAV|Instagram|Threads|Reddit|; wv\)/i.test(navigator.userAgent);
  googleButton('g-in', 'continue_with', 'm-out', async token => {
    if (busy) return; busy = true; say('m-out', 'Signing in…');
    const {error} = await signIn(token); busy = false;
    if (error) return say('m-out', error.code === 'signup_disabled' ? 'New registrations aren\'t open yet.' : 'Google sign-in didn\'t work. Please try again.', 'bad');
    start().catch(oops);
  });
  try { const r = await fetch(URL_ + '/auth/v1/settings', {headers: {apikey: KEY}}); closed = (await r.json()).disable_signup === true; } catch { closed = false; }
  $('closed').hidden = !closed;
}

function signedIn(suspended, list, on) {
  ['m-news', 'm-prof', 'm-del'].forEach(m => say(m));
  $('name').textContent = profile.username; $('email').textContent = user.email;
  $('since').textContent = 'Member since ' + new Date(profile.created_at).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
  $('suspended').hidden = !suspended; $('edit').hidden = suspended; editing(false);
  picture(); nameBox(); closeDelete();
  $('news').replaceChildren(...list.map(n => {
    const l = document.createElement('label'), t = document.createElement('b'), i = document.createElement('input');
    l.className = 'row'; t.textContent = n.name; i.type = 'checkbox'; i.className = 'switch'; i.setAttribute('role', 'switch'); i.checked = on.has(n.id);
    i.disabled = suspended && !i.checked;
    i.onchange = async () => {
      i.disabled = true; const want = i.checked, {error} = await sb.rpc('set_newsletter', {p_newsletter: n.id, p_on: want});
      if (error) i.checked = !want;
      i.disabled = suspended && !i.checked;
      error ? say('m-news', why(error), 'bad') : say('m-news', n.name + (want ? ' is on.' : ' is off.'), 'good');
    };
    l.append(t, i); return l;
  }));
  show('in');
}
function picture() {
  $('pic-on').checked = !!profile.avatar_url;
  if (!profile.avatar_url) { $('pic').textContent = profile.username[0].toUpperCase(); return; }
  const i = new Image(); i.referrerPolicy = 'no-referrer'; i.alt = ''; i.onerror = () => { $('pic').textContent = profile.username[0].toUpperCase(); };
  i.src = profile.avatar_url; $('pic').replaceChildren(i);
}
function nameBox() {
  const next = profile.username_changed_at && new Date(Date.parse(profile.username_changed_at) + 30 * 864e5), wait = next && next > new Date();
  $('name-in').value = profile.username; $('name-in').disabled = $('name-go').disabled = !!wait;
  $('name-help').textContent = wait ? 'You can change this again on ' + next.toLocaleDateString(undefined, {month: 'long', day: 'numeric', year: 'numeric'}) + '.' : 'You can change this once every 30 days.';
}

/* ---------- actions ---------- */
function editing(on) { $('p-profile').hidden = !on; $('edit').setAttribute('aria-expanded', on); if (on) { say('m-prof'); nameBox(); $('edit-h').focus(); } }
$('edit').onclick = () => editing($('p-profile').hidden);
$('edit-done').onclick = () => { editing(false); $('edit').focus(); };
$('new-name').oninput = () => say('m-new');
$('f-new').onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  const name = $('new-name').value.trim();
  if (!NAME.test(name)) { $('new-name').focus(); return say('m-new', why({code: '23514'}), 'bad'); }
  if (!$('new-age').checked || !$('new-terms').checked) return say('m-new', WHY.terms_and_age_required, 'bad');
  busy = $('new-go').disabled = true; say('m-new', 'Creating your account…');
  const {error} = await sb.rpc('complete_signup', {p_username: name, p_accept_terms: true, p_confirm_age: true, p_terms_version: TERMS});
  busy = $('new-go').disabled = false;
  if (error) return say('m-new', why(error), 'bad');
  $('f-new').reset(); start().catch(oops);
};
$('new-cancel').onclick = async () => {
  if (busy) return; busy = true;
  const {error} = await sb.rpc('delete_my_account'); await sb.auth.signOut({scope: 'local'}); busy = false; $('f-new').reset();
  signedOut(error ? 'You are signed out. Unfinished sign-ins are removed after 7 days.' : 'Cancelled. Your sign-in was removed.', 'good');
};
$('f-name').onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  const name = $('name-in').value.trim();
  if (name === profile.username) return say('m-prof', 'That is already your handle.');
  if (!NAME.test(name)) return say('m-prof', why({code: '23514'}), 'bad');
  busy = true; const {error} = await sb.rpc('change_username', {p_username: name}); busy = false;
  if (error) return say('m-prof', why(error), 'bad');
  profile.username = name; profile.username_changed_at = new Date().toISOString(); $('name').textContent = name; nameBox(); picture(); say('m-prof', 'Handle saved.', 'good');
};
$('pic-on').onchange = async () => {
  const on = $('pic-on').checked; $('pic-on').disabled = true;
  const {error} = await sb.rpc('use_google_picture', {p_on: on}), r = error ? null : await sb.from('profiles').select('avatar_url').maybeSingle();
  $('pic-on').disabled = false; if (r && r.data) profile.avatar_url = r.data.avatar_url;
  picture(); error ? say('m-prof', why(error), 'bad') : say('m-prof', on ? 'Google picture is on.' : 'Google picture is off.', 'good');
};
$('out').onclick = async () => {
  $('out').disabled = true; const {error} = await sb.auth.signOut({scope: 'local'}); $('out').disabled = false;
  if (error) return fail('Sign-out didn\'t finish. Please try again.');
  if (window.google) google.accounts.id.disableAutoSelect();
  signedOut('You are signed out.', 'good');
};

/* Deleting needs a Google sign-in from the last 15 minutes. The database checks this too. */
const closeDelete = () => { $('del-box').hidden = true; $('del').hidden = false; };
const sure = ok => { $('del-re').hidden = ok; $('del-sure').hidden = $('del-go').hidden = !ok; };
async function confirmAgain() {
  sure(false);
  googleButton('g-del', 'continue_with', 'm-del', async token => {
    const mine = (user.identities || []).find(i => i.provider === 'google');
    let sub; try { sub = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch { /* refused below */ }
    if (!mine || sub !== mine.identity_data.sub) return say('m-del', 'That is a different Google account. Choose the one you signed up with.', 'bad');
    const {error} = await signIn(token);
    if (error) return say('m-del', 'Google sign-in didn\'t work. Please try again.', 'bad');
    say('m-del'); sure(true); $('del-go').focus();
  });
}
$('del').onclick = async () => {
  say('m-del'); $('del').hidden = true; $('del-box').hidden = false;
  const {data} = await sb.auth.getClaims(), last = Math.max(0, ...((data && data.claims.amr) || []).map(m => m.timestamp || 0));
  Date.now() / 1000 - last < 13 * 60 ? sure(true) : confirmAgain();
};
$('del-no').onclick = () => { say('m-del'); closeDelete(); };
$('del-go').onclick = async () => {
  $('del-go').disabled = true; const {error} = await sb.rpc('delete_my_account'); $('del-go').disabled = false;
  if (error) { say('m-del', why(error), 'bad'); if (error.message === 'sign_in_again_first') confirmAgain(); return; }
  await sb.auth.signOut({scope: 'local'}); signedOut('Your account has been deleted.', 'good');
};

/* ---------- page ---------- */
const oops = () => fail('Something went wrong. Please try again.');
$('retry').onclick = () => { show('wait'); start().catch(oops); };
$('yr').textContent = new Date().getFullYear();
// Signed out in another tab. Checks again first, in case the member has already signed back in.
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') setTimeout(async () => {
  if (user && !busy && !$('v-in').hidden && !(await sb.auth.getSession()).data.session) signedOut('You are signed out.'); }, 400); });
fetch('/header.html').then(r => r.ok ? r.text() : '').then(h => {
  $('site-header').innerHTML = h; const b = $('hamburger'), n = $('mobile-nav');
  if (b && n) b.onclick = () => { n.classList.toggle('open'); b.classList.toggle('active'); };
}).catch(() => {});
start().catch(oops);
})();
