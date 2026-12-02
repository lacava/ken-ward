// Search page: find slides by caption, place, names, year, roll and (when present) picture tags.
(function () {
const S = window.SLIDES, ALL = S.photos;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rollName = r => (S.rollNames && S.rollNames[r]) || r;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const printNo = new Map();
(window.ALBUM || []).forEach(s => s.items.forEach(it => { if (!printNo.has(it.id)) printNo.set(it.id, it.n); }));
const albumText = new Map();
(window.ALBUM || []).forEach(s => s.items.forEach(it => { if (!albumText.has(it.id)) albumText.set(it.id, it.text + ' ' + s.title); }));
const docs = ALL.map(p => {
  const note = (S.rollNotes && S.rollNotes[p.roll]) || {};
  const fields = [p.caption, p.place, p.people, p.year, p.date, p.id, rollName(p.roll), note.notes,
                  albumText.get(p.id), (p.tags || []).join(' ')];
  return {p, text: norm(fields.join(' | '))};
});
let list = [], idx = 0;
function search(q) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  try { history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname); } catch (e) {}
  if (!terms.length) { list = []; $('stats').textContent = `${ALL.length} slides`; $('note').textContent = 'Type a word or two; every word has to match. Besides captions, places and names, slides carry automatic picture tags (snow, waterfall, Christmas tree, boat, parade…), which can be wrong now and then.'; $('list').innerHTML = ''; return; }
  list = docs.filter(d => terms.every(t => d.text.includes(t))).map(d => d.p)
             .sort((a, b) => (a.year || '9999').localeCompare(b.year || '9999') || a.id.localeCompare(b.id));
  $('stats').textContent = `${list.length} of ${ALL.length} slides`;
  $('note').textContent = list.length ? 'Click a slide to see it large. Numbers in the corner are album print numbers.' : 'Nothing matched. Try fewer or different words.';
  $('list').innerHTML = '<div class="grid">' + list.map((p, i) => {
    const n = printNo.get(p.id);
    return `<div class="slide" style="--ar:${p.ar || 1.5}" tabindex="0" role="button" data-i="${i}" aria-label="${esc(p.caption || p.place || p.id)}">
      ${n ? `<span class="badge">${String(n).padStart(3, '0')}</span>` : ''}
      <div class="imp"><span></span><span>${esc(p.id)}</span></div>
      <div class="win"><img src="photos/t/${esc(p.id)}.jpg" alt="${esc(p.caption || '')}" loading="lazy"></div>
      ${p.people ? `<div class="who">${esc(p.people.replace(/;/g, ','))}</div>` : ''}
      <div class="cap">${esc(p.caption || p.place || '')}</div></div>`;
  }).join('') + '</div>';
  document.querySelectorAll('.slide').forEach(el => {
    const go = () => open(+el.dataset.i);
    el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
}
function render() {
  const p = list[idx], n = printNo.get(p.id);
  $('lbimg').src = 'photos/l/' + p.id + '.jpg';
  $('lbmeta').innerHTML = `<strong>${esc(p.caption || p.place || 'Untitled')}</strong>` +
    (p.people ? `<span>${esc(p.people.replace(/;/g, ','))}</span>` : '') + (p.place ? `<span>${esc(p.place)}</span>` : '') +
    `<span>${esc(p.id)} · ${esc(rollName(p.roll))}${n ? ' · print ' + String(n).padStart(3, '0') : ''}</span><span>${idx + 1} / ${list.length}</span>`;
  $('lbroll').href = 'index.html#roll-' + encodeURIComponent(p.roll);
  $('lbroll').textContent = 'Browse ' + rollName(p.roll);
}
function open(i) { idx = i; render(); $('lb').hidden = false; $('lbclose').focus(); }
$('lbclose').onclick = () => $('lb').hidden = true;
$('lbprev').onclick = () => { idx = (idx - 1 + list.length) % list.length; render(); };
$('lbnext').onclick = () => { idx = (idx + 1) % list.length; render(); };
$('lb').onclick = e => { if (e.target.id === 'lb') $('lb').hidden = true; };
document.addEventListener('keydown', e => {
  if ($('lb').hidden) return;
  if (e.key === 'Escape') $('lb').hidden = true;
  if (e.key === 'ArrowLeft') $('lbprev').click();
  if (e.key === 'ArrowRight') $('lbnext').click();
});
let t;
$('q').oninput = () => { clearTimeout(t); t = setTimeout(() => search($('q').value.trim()), 150); };
$('sform').onsubmit = e => { e.preventDefault(); search($('q').value.trim()); };
const q0 = new URLSearchParams(location.search).get('q') || '';
$('q').value = q0; search(q0); $('q').focus();
})();
