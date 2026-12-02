// Album view: the printed photo album, section by section, in print order.
(function () {
const S = window.SLIDES, A = window.ALBUM || [];
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const byId = new Map(S.photos.map(p => [p.id, p]));
const rollName = r => (S.rollNames && S.rollNames[r]) || r;
const pad = n => String(n).padStart(3, '0');
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const flat = [];
A.forEach(s => s.items.forEach(it => flat.push(Object.assign({sec: s.title}, it))));
const total = flat.length + A.length;
$('stats').textContent = A.length ? `${flat.length} photos in ${A.length} sections · ${total} prints with title cards` : '';
$('note').textContent = A.length
  ? 'The printed album, in the order the prints go into the pockets. Numbers match the print files and the notecards. Click a photo to see it large.'
  : 'No album has been planned yet.';
$('chips').innerHTML = A.map(s => `<a class="chip" href="#${slug(s.title)}">${esc(s.title)} <span class="n">${s.items.length}</span></a>`).join('');
let html = '', k = 0;
for (const s of A) {
  const last = s.items.length ? s.items[s.items.length - 1].n : s.first;
  html += `<section class="sec" id="${slug(s.title)}"><h2>${esc(s.title)}</h2><div class="sub">${esc(s.sub)}${s.sub ? ' · ' : ''}${s.items.length} photos · prints ${pad(s.first)}–${pad(last)}</div></section><div class="grid">`;
  for (const it of s.items) {
    const p = byId.get(it.id) || {};
    html += `<div class="slide" style="--ar:${p.ar || 1.5}" tabindex="0" role="button" data-i="${k++}" aria-label="${esc(it.text)}">
      <span class="badge">${pad(it.n)}</span>
      <div class="imp"><span></span><span>${esc(it.id)}</span></div>
      <div class="win"><img src="photos/t/${esc(it.id)}.jpg" alt="${esc(it.text)}" loading="lazy"></div>
      <div class="cap">${esc(it.text)}</div></div>`;
  }
  html += '</div>';
}
$('list').innerHTML = html || '<div class="empty">No album yet.</div>';
let idx = 0;
function render() {
  const it = flat[idx], p = byId.get(it.id) || {};
  $('lbimg').src = 'photos/l/' + it.id + '.jpg';
  $('lbmeta').innerHTML = `<strong>${esc(it.text)}</strong><span>print ${pad(it.n)} · ${esc(it.sec)}</span>` +
    `<span>${esc(it.id)} · ${esc(rollName(p.roll || ''))}</span><span>${idx + 1} / ${flat.length}</span>`;
  $('lbroll').href = 'index.html#roll-' + encodeURIComponent(p.roll || '');
  $('lbroll').textContent = 'Browse ' + rollName(p.roll || '');
}
function open(i) { idx = i; render(); $('lb').hidden = false; $('lbclose').focus(); }
document.querySelectorAll('.slide').forEach(el => {
  const go = () => open(+el.dataset.i);
  el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
});
$('lbclose').onclick = () => $('lb').hidden = true;
$('lbprev').onclick = () => { idx = (idx - 1 + flat.length) % flat.length; render(); };
$('lbnext').onclick = () => { idx = (idx + 1) % flat.length; render(); };
$('lb').onclick = e => { if (e.target.id === 'lb') $('lb').hidden = true; };
document.addEventListener('keydown', e => {
  if ($('lb').hidden) return;
  if (e.key === 'Escape') $('lb').hidden = true;
  if (e.key === 'ArrowLeft') $('lbprev').click();
  if (e.key === 'ArrowRight') $('lbnext').click();
});
})();
