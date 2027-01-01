/* NSM community block: reactions, stars and comments for one page.
   NSMCommunity.mount(element, {article:'watch/<id>', call:async(fn,args)=>result, signIn:'/account/', theme:'standard'|'card'|'pulse'})
   NSMCommunity.card(element, totals, href): one-line summary for a story card. Totals come from get_community_totals.
   Everything members write is added with textContent, never as HTML. */
window.NSMCommunity = (() => {
'use strict';
const SAY = {feature_off: 'This is switched off right now.', not_signed_in: 'Please sign in first.', account_not_active: 'Your account can’t do this right now.',
  hour_limit: 'That’s a lot in one hour. Please take a break and try again later.', slow_down: 'Please wait 30 seconds between comments.',
  new_member_day_limit: 'New members can post 5 comments a day in their first week. Please come back tomorrow.', network_limit: 'Too many ratings of this page came from your network today.',
  empty: 'Please write something first.', too_long: 'Please keep it under 2,000 characters.', already_said: 'You already posted that here today.', comment_gone: 'That comment is no longer available.',
  too_deep: 'This thread can’t go any deeper.', comments_closed: 'Comments are closed on this page.', not_yours: 'You can only change your own comments.', own_comment: 'You can’t report your own comment.',
  already_reported: 'You already reported this comment. Thank you.', report_limit: 'You’ve reached today’s limit for reports. For something urgent, email contact@nospin.media.'};
const REASONS = [['threat', 'Threat or violence'], ['hate', 'Attack on people for who they are'], ['private_info', 'Private information'], ['sexual', 'Sexual content'], ['spam', 'Spam or scam'],
  ['false_claim', 'False claim about someone'], ['impersonation', 'Pretending to be someone else'], ['other', 'Something else']];
// Tenths of a star → how wide to fill it so that share of its area is gold. 3.8 = three full stars and 80% of the fourth.
const WIDTH = [0, 26, 33, 39, 45, 50, 55, 61, 67, 74, 100];
const say = e => { const m = String(e && e.message || e); for (const k in SAY) if (m.includes(k)) return SAY[k]; return 'Something went wrong. Please try again.'; };
const remember = v => { try { if (v === undefined) return sessionStorage.nsmTalk === 'open'; sessionStorage.nsmTalk = v ? 'open' : 'closed'; } catch { return false; } };   // this tab only, gone when it closes
let uid = 0;
const el = (tag, props, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); } n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n; };
const ago = t => { const s = (Date.now() - new Date(t)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' hr ago'; if (s < 604800) { const d = Math.floor(s / 86400); return d + (d === 1 ? ' day ago' : ' days ago'); } return new Date(t).toLocaleDateString('en-US', {year: 'numeric', month: 'short', day: 'numeric'}); };
const date = t => new Date(t).toLocaleDateString('en-US', {year: 'numeric', month: 'long', day: 'numeric'});

function mount(root, o) {
  let d = null, list = [], more = false, busy = false, tip = '', tipOff = 0, talk = remember(); const open = {}, note = {}, drafts = {};
  root.classList.add('nsmc'); root.setAttribute('aria-label', 'Community'); if (o.theme) root.dataset.theme = o.theme;
  const call = (f, a) => o.call(f, a), member = () => d.me && !d.me.suspended_until;
  // One action at a time; a failure is shown beside the thing that failed.
  async function act(place, fn) { if (busy) return; busy = true; delete note[place]; try { const m = await fn(); if (m) note[place] = [m, 0]; } catch (e) { note[place] = [say(e), 1]; } busy = false; draw(); }
  const msg = place => note[place] ? el('p', {className: 'msg' + (note[place][1] ? ' bad' : ''), role: note[place][1] ? 'alert' : 'status'}, note[place][0]) : null;
  const need = () => d.me ? (note.top = ['Your account is suspended until ' + date(d.me.suspended_until) + '.', 1]) : (note.top = ['Please sign in to take part.', 1]);

  function reactionRow(types, counts, mine, pick, label) {
    return el('div', {className: 'rx', role: 'group', 'aria-label': label}, ...types.map(t => el('button', {type: 'button', 'aria-pressed': String(mine === t.id), 'data-k': label + t.id, onclick: () => pick(mine === t.id ? null : t.id)},
      el('span', {className: 'e', 'aria-hidden': 'true'}, t.emoji), t.label, counts[t.id] ? el('b', {}, String(counts[t.id])) : null)));
  }
  // Shows a reaction's name for a moment after a tap. With a mouse or keyboard, hovering or focusing shows it.
  function named(id) { tip = id; clearTimeout(tipOff); tipOff = setTimeout(() => { tip = ''; root.querySelectorAll('.tip').forEach(n => n.classList.remove('tip')); }, 1800); }
  function quick() {
    const row = d.reactions_on && el('div', {className: 'em', role: 'group', 'aria-label': 'How does this make you feel?'}, ...d.types.filter(t => t.article).map(t => { const n = d.reactions[t.id] || 0;
      return el('button', {type: 'button', className: tip === t.id ? 'tip' : '', 'aria-pressed': String(d.my_reaction === t.id), 'aria-label': t.label + (n ? ', ' + n : ''), 'data-name': t.label, 'data-k': 'em' + t.id,
        onclick: () => { named(t.id); if (!member()) { need(); return draw(); } const r = d.my_reaction === t.id ? null : t.id; act('top', async () => { d = await call('set_article_reaction', {p_article: o.article, p_reaction: r}); }); }},
        el('span', {className: 'e', 'aria-hidden': 'true'}, t.emoji), n ? el('b', {'aria-hidden': 'true'}, String(n)) : null); }));
    return el('section', {className: 'quick'}, row, d.ratings_on && average(), msg('stars'));
  }
  function average() {
    const avg = d.average === null ? 0 : Number(d.average), name = 'nsmc-stars-' + (root.id || o.article), spans = [];
    const fill = v => spans.forEach((s, i) => s.style.setProperty('--f', WIDTH[Math.round(Math.min(1, Math.max(0, v - i)) * 10)] + '%'));
    const rate = n => member() ? act('stars', async () => { d = await call('set_article_rating', {p_article: o.article, p_stars: n}); return n ? (d.me.new ? 'Saved. Ratings from new accounts count after 24 hours.' : 'Thanks, your rating is saved.') : 'Your rating was removed.'; }) : (need(), draw());
    const row = el('div', {className: 'avg', onmouseleave: () => fill(avg)});
    for (let i = 1; i <= 5; i++) { const s = el('span', {'aria-hidden': 'true'}); spans.push(s);
      row.append(el('label', {onmouseenter: () => fill(i)}, el('input', {type: 'radio', name, value: i, checked: d.my_stars === i, 'data-k': 'star' + i, 'aria-label': 'Rate ' + i + ' out of 5', onchange: () => rate(i)}), s)); }
    fill(avg);
    const count = d.ratings ? d.ratings + (d.ratings === 1 ? ' rating' : ' ratings') : 'No ratings yet';
    return el('fieldset', {className: 'rate'}, el('legend', {}, 'How well did we explain this story?'),
      el('div', {className: 'line'}, row, el('p', {className: 'score'}, d.average === null ? null : el('b', {}, avg.toFixed(1) + '/5'), el('span', {className: 'soft'}, count + (d.ratings && d.average === null ? '. Score shows after 5' : '')))),
      d.my_stars ? el('p', {className: 'soft own'}, 'Your rating: ' + d.my_stars + ' ', el('button', {type: 'button', onclick: () => rate(null)}, 'Remove')) : null);
  }
  function box(key, label, button, send, first) {
    const id = 'nsmc-' + (++uid), count = el('span', {className: 'soft'}), ta = el('textarea', {id, maxLength: 2000, value: drafts[key] ?? first ?? '', 'data-k': key});
    const upd = () => { drafts[key] = ta.value; count.textContent = ta.value.length > 1700 ? (2000 - ta.value.length) + ' characters left' : ''; }; ta.addEventListener('input', upd); upd();
    return el('div', {className: 'panel'}, el('label', {className: 'lab', htmlFor: id}, label), ta, el('div', {className: 'bar'}, count,
      key !== 'new' ? el('button', {type: 'button', onclick: () => { delete open[key]; delete drafts[key]; delete note[key]; draw(); }}, 'Cancel') : null,
      el('button', {type: 'button', className: 'go', onclick: () => act(key, async () => { await send(ta.value); delete drafts[key]; delete open[key]; await load(); note[key === 'new' ? 'new' : 'posted'] = ['Thank you. Your comment will appear after a quick check.', 0]; })}, button)), msg(key));
  }
  function one(c, kids) {
    const li = el('li', {id: 'comment-' + c.id}), b = el('div', {className: 'c'}), types = d.types.filter(t => t.comment);
    if (c.body === null) b.append(el('p', {className: 'gone'}, {deleted: 'Comment deleted by its author', removed: 'Comment removed by a moderator', hidden: 'Comment hidden while we review it', checking: 'Comment edited and being checked'}[c.state] || 'Comment unavailable'));
    else {
      const name = c.former ? 'Former member' : c.handle, pic = el('span', {className: 'pic', 'aria-hidden': 'true'}, c.former ? '–' : name[0].toUpperCase());
      if (c.picture && /^https:\/\/lh\d+\.googleusercontent\.com\//.test(c.picture)) pic.replaceChildren(el('img', {src: c.picture, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer'}));
      b.append(el('div', {className: 'who'}, pic, el('b', {}, name), el('time', {className: 'soft', dateTime: c.at, title: new Date(c.at).toLocaleString()}, ago(c.at)), c.edited ? el('span', {className: 'soft'}, 'edited') : null, c.mine && c.state === 'visible' ? el('span', {className: 'soft'}, 'you') : null,
        c.state === 'waiting' ? el('span', {className: 'wait'}, 'Waiting for review. Only you can see this') : null));
      const E = 'e' + c.id, R = 'r' + c.id, X = 'x' + c.id, P = 'p' + c.id, D = 'd' + c.id, tog = k => () => { const was = open[k]; for (const z of [E, R, X, P, D]) delete open[z]; if (!was) open[k] = 1; draw(k); };
      if (open[E]) b.append(box(E, 'Edit your comment', 'Save', v => call('edit_comment', {p_comment: c.id, p_body: v}), c.body)); else b.append(el('p', {className: 'words'}, c.body));
      const a = el('div', {className: 'acts'}), can = member() && c.state === 'visible', tally = types.filter(t => c.reactions[t.id]);
      if (can && c.level < 3 && d.can_post) a.append(el('button', {type: 'button', 'aria-expanded': String(!!open[R]), onclick: tog(R)}, 'Reply'));
      if (can && d.comment_reactions_on) a.append(el('button', {type: 'button', 'aria-expanded': String(!!open[X]), onclick: tog(X)}, c.my_reaction ? 'Change reaction' : 'React'));
      if (c.mine && member()) a.append(el('button', {type: 'button', onclick: tog(E)}, 'Edit'));
      if (c.mine) a.append(el('button', {type: 'button', 'aria-expanded': String(!!open[D]), onclick: tog(D)}, 'Delete'));
      if (can && !c.mine) a.append(el('button', {type: 'button', 'aria-expanded': String(!!open[P]), onclick: tog(P)}, 'Report'));
      if (tally.length) a.append(el('span', {className: 'tally'}, ...tally.map(t => el('span', {title: t.label, role: 'img', 'aria-label': c.reactions[t.id] + ' ' + t.label}, t.emoji + ' ' + c.reactions[t.id]))));
      b.append(a);
      if (open[X]) b.append(el('div', {className: 'panel'}, reactionRow(types, {}, c.my_reaction, r => act(X, async () => { const z = await call('set_comment_reaction', {p_comment: c.id, p_reaction: r}); c.reactions = z.reactions; c.my_reaction = z.my_reaction; delete open[X]; }), 'React to ' + name), msg(X)));
      if (open[R]) b.append(box(R, 'Reply to ' + name, 'Post reply', v => call('post_comment', {p_article: o.article, p_body: v, p_parent: c.id})));
      if (open[D]) b.append(el('div', {className: 'panel'}, el('p', {}, 'Delete this comment? Its words are erased and can’t be brought back.'), el('div', {className: 'bar'}, el('button', {type: 'button', className: 'go', 'data-k': D, onclick: () => act(D, async () => { await call('delete_comment', {p_comment: c.id}); delete open[D]; await load(); })}, 'Delete comment'), el('button', {type: 'button', onclick: tog(D)}, 'Keep it')), msg(D)));
      if (open[P]) { const s = el('select', {id: 'nsmc-' + (++uid), 'data-k': P, onchange: () => { drafts[P + 's'] = s.value; }}, ...REASONS.map(([v, t]) => el('option', {value: v}, t))); s.value = drafts[P + 's'] || 'threat';
        const nt = el('textarea', {id: 'nsmc-' + (++uid), maxLength: 500, value: drafts[P] || '', oninput: () => { drafts[P] = nt.value; }});
        b.append(el('div', {className: 'panel'}, el('label', {className: 'lab', htmlFor: s.id}, 'What’s wrong with this comment?'), s, el('label', {className: 'lab', htmlFor: nt.id, style: 'margin-top:.7rem'}, 'Anything to add? (optional)'), nt,
          el('div', {className: 'bar'}, el('button', {type: 'button', className: 'go', onclick: () => act(P, async () => { await call('report_comment', {p_comment: c.id, p_reason: s.value, p_note: nt.value}); delete open[P]; delete drafts[P]; await load(); note.posted = ['Thank you. We’ll take a look.', 0]; })}, 'Send report'), el('button', {type: 'button', onclick: tog(P)}, 'Cancel')), msg(P))); }
    }
    li.append(b); if (kids.length) li.append(el('ul', {style: 'margin-top:0'}, ...kids)); return li;
  }
  function comments() {
    const total = d.comments === 1 ? '1 comment' : d.comments ? d.comments + ' comments' : '', s = el('section', {});
    s.className = 'talk'; const body = 'nsmc-talk-' + (root.id || 'x');
    s.append(el('h2', {}, el('button', {type: 'button', 'aria-expanded': String(talk), 'aria-controls': body, 'data-k': 'talk', onclick: () => { talk = !talk; remember(talk); draw('talk'); }}, el('span', {}, 'Join the conversation'), el('span', {className: 'n'}, total || 'No comments yet'))));
    const inner = el('div', {id: body, hidden: !talk}); if (talk) fillTalk(inner); s.append(inner); return s;
  }
  function fillTalk(s) {
    if (!d.can_post) s.append(el('p', {className: 'soft'}, 'Comments are closed on this page.'));
    else if (member()) s.append(box('new', 'Add a comment as ' + d.me.handle, 'Post comment', v => call('post_comment', {p_article: o.article, p_body: v})));
    s.append(msg('posted') || '');
    const by = {}; for (const c of list) (by[c.parent || ''] ||= []).push(c);
    const tree = p => (by[p] || []).map(c => one(c, tree(c.id))), top = (by[''] || []).slice().sort((a, b) => a.at < b.at ? 1 : -1);
    if (top.length) s.append(el('ul', {}, ...top.map(c => one(c, tree(c.id))))); else if (d.can_post) s.append(el('p', {className: 'soft', style: 'margin-top:1rem'}, 'No comments yet. Start the conversation.'));
    if (more) s.append(el('button', {type: 'button', className: 'more', onclick: () => act('more', async () => { const z = await call('get_comments', {p_article: o.article, p_before: top[top.length - 1].at}); list = list.concat(z.comments); more = z.more; })}, 'Show older comments'));
  }
  function join() {
    if (!d.me) return el('div', {className: 'join'}, el('p', {}, d.comments_on ? 'Sign in to react, rate or comment.' : 'Sign in to react or rate.'), el('a', {href: o.signIn || '/account/'}, 'Sign in'));
    if (d.me.suspended_until) return el('div', {className: 'join'}, el('p', {}, 'Your account is suspended until ' + date(d.me.suspended_until) + '. You can read, but not take part. You can appeal by emailing contact@nospin.media.'));
    return null;
  }
  function draw(focus) {
    const was = focus || (root.contains(document.activeElement) && document.activeElement.dataset.k);
    root.hidden = !(d.reactions_on || d.ratings_on || d.comments_on); const j = root.hidden ? null : join();
    root.replaceChildren(...[j, msg('top'), (d.reactions_on || d.ratings_on) && quick(), d.comments_on && comments()].filter(Boolean));
    if (was) { const n = [...root.querySelectorAll('[data-k]')].find(x => x.dataset.k === was); if (n) { n.focus(); if (n.tagName === 'TEXTAREA') n.setSelectionRange(n.value.length, n.value.length); } }
  }
  async function load() { d = await call('get_article_community', {p_article: o.article}); if (d.comments_on) { const z = await call('get_comments', {p_article: o.article}); list = z.comments; more = z.more; } else list = []; }
  // If anything fails, the block stays hidden and the article is unaffected.
  const start = () => load().then(() => draw()).catch(() => { root.hidden = true; });
  root.hidden = true; return {refresh: start, theme: t => { root.dataset.theme = t; }, ready: start()};
}
const TYPES = {heart: '❤️', happy: '😊', sad: '😢', angry: '😠', surprised: '😮', laughing: '😂', worried: '😟'};
function card(root, t, href) {
  const r = Object.entries(t && t.reactions || {}).filter(([k]) => TYPES[k]).sort((a, b) => b[1] - a[1]), n = r.reduce((s, x) => s + x[1], 0), avg = t && t.average !== null ? Number(t.average).toFixed(1) : '', c = t && t.comments || 0;
  const words = [n && n + (n === 1 ? ' reaction' : ' reactions'), avg && 'rated ' + avg + ' out of 5', c && c + (c === 1 ? ' comment' : ' comments')].filter(Boolean).join(', ');
  const a = el('a', {className: 'nsmc-sum', href, 'aria-label': words || 'React to this story'}, ...(words ? [n && el('span', {}, r.slice(0, 3).map(x => TYPES[x[0]]).join('') + ' ' + n), avg && el('span', {}, el('i', {}), avg + '/5'), c && el('span', {}, '💬 ' + c)].filter(Boolean) : [el('span', {className: 'none'}, '😊 React')]));
  a.addEventListener('click', e => e.stopPropagation()); root.replaceChildren(a);
}
return {mount, card};
})();
