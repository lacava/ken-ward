// People view for Ken's Slides: every slide with people in it, plus a group per named person.
(function () {
const S = window.SLIDES, ALL = S.photos;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const names = p => (p.people || '').split(';').map(s => s.trim()).filter(Boolean);
const hasPeople = p => names(p).length > 0 || (p.faces || 0) > 0;
const rollName = r => (S.rollNames && S.rollNames[r]) || r;

const withPeople = ALL.filter(hasPeople);
const byName = new Map();
for (const p of ALL) for (const n of names(p)) { if (!byName.has(n)) byName.set(n, []); byName.get(n).push(p); }
const people = [...byName.entries()].sort((a, b) => (a[0].startsWith('Ken') ? -1 : b[0].startsWith('Ken') ? 1 : b[1].length - a[1].length));

let current = 'all', lbList = [], lbIdx = 0;

$('stats').textContent = `${withPeople.length} slides with people · ${people.length} named ${people.length === 1 ? 'person' : 'people'}`;

function chips() {
  const items = [['all', 'Everyone', withPeople.length], ...people.map(([n, ps]) => [n, n, ps.length])];
  $('chips').innerHTML = items.map(([k, label, n]) =>
    `<button class="chip" data-k="${esc(k)}" aria-pressed="${k === current}">${esc(label)} <span class="n">${n}</span></button>`).join('');
  document.querySelectorAll('.chip').forEach(b => b.onclick = () => show(b.dataset.k));
}

function card(p, i) {
  const who = names(p);
  return `<div class="slide" style="--ar:${p.ar || 1.5}" tabindex="0" role="button" data-i="${i}" aria-label="${esc(p.caption || p.place || p.id)}">
    <div class="imp"><span>${esc(p.id)}</span><a class="rl" href="index.html#roll-${encodeURIComponent(p.roll)}">${esc(rollName(p.roll))} →</a></div>
    <div class="win"><img src="photos/t/${esc(p.id)}.jpg" alt="${esc(p.caption || '')}" loading="lazy"></div>
    ${who.length ? `<div class="who">${esc(who.join(', '))}</div>` : ''}
    <div class="cap">${esc(p.caption || p.place || '')}</div></div>`;
}

function show(k) {
  current = k;
  try { history.replaceState(null, '', k === 'all' ? location.pathname : '#' + encodeURIComponent(k)); } catch (e) {}
  chips();
  const list = k === 'all' ? withPeople : (byName.get(k) || []);
  $('note').textContent = k === 'all'
    ? 'Slides where faces were detected or someone has been named, in roll order. Choose a name to see only that person.'
    : `${list.length} slide${list.length === 1 ? '' : 's'} with ${k}, named in Apple Photos or by hand.`;
  // one continuous grid, in roll order (the roll shows on each photo)
  const flat = list.slice().sort((x, y) => x.roll.localeCompare(y.roll, undefined, {numeric: true}) || x.id.localeCompare(y.id));
  const html = flat.length ? '<div class="grid">' + flat.map((p, i) => card(p, i)).join('') + '</div>' : '';
  $('list').innerHTML = html || '<div class="empty">No slides yet.</div>';
  document.querySelectorAll('.slide a.rl').forEach(a => a.onclick = e => e.stopPropagation());
  document.querySelectorAll('.slide').forEach(el => {
    const open = () => openLb(flat, +el.dataset.i);
    el.onclick = open; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
}

function openLb(list, i) { lbList = list; lbIdx = i; renderLb(); $('lb').hidden = false; $('lbclose').focus(); }
function renderLb() {
  const p = lbList[lbIdx], who = names(p);
  $('lbimg').src = 'photos/l/' + p.id + '.jpg';
  $('lbmeta').innerHTML = `<strong>${esc(p.caption || p.place || 'Untitled')}</strong>` +
    (who.length ? `<span>${esc(who.join(', '))}</span>` : '') + (p.place ? `<span>${esc(p.place)}</span>` : '') +
    `<span>${esc(p.id)} · ${esc(rollName(p.roll))}</span><span>${lbIdx + 1} / ${lbList.length}</span>`;
  $('lbroll').href = 'index.html#roll-' + encodeURIComponent(p.roll);
  $('lbroll').textContent = 'Browse ' + rollName(p.roll);
}
$('lbclose').onclick = () => $('lb').hidden = true;
$('lbprev').onclick = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; renderLb(); };
$('lbnext').onclick = () => { lbIdx = (lbIdx + 1) % lbList.length; renderLb(); };
$('lb').onclick = e => { if (e.target.id === 'lb') $('lb').hidden = true; };
document.addEventListener('keydown', e => {
  if ($('lb').hidden) return;
  if (e.key === 'Escape') $('lb').hidden = true;
  if (e.key === 'ArrowLeft') $('lbprev').click();
  if (e.key === 'ArrowRight') $('lbnext').click();
});

const start = decodeURIComponent(location.hash.slice(1));
show(byName.has(start) ? start : 'all');
window.addEventListener('hashchange', () => { const k = decodeURIComponent(location.hash.slice(1)); if (byName.has(k) && k !== current) show(k); });
})();
