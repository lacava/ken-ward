// Search page. Type anything: words are matched against captions, places, names, years and rolls,
// and (where the CLIP model can load) every slide is also ranked by how well the picture matches
// the meaning of what you typed. Offline/file:// copies fall back to the word search.
(function () {
const S = window.SLIDES, ALL = S.photos;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rollName = r => (S.rollNames && S.rollNames[r]) || r;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const pad = n => String(n).padStart(3, '0');
const printNo = new Map(), albumText = new Map();
(window.ALBUM || []).forEach(s => s.items.forEach(it => {
  if (!printNo.has(it.id)) printNo.set(it.id, it.n);
  if (!albumText.has(it.id)) albumText.set(it.id, it.text + ' ' + s.title);
}));
const docs = ALL.map(p => {
  const note = (S.rollNotes && S.rollNotes[p.roll]) || {};
  return {p, text: ' ' + norm([p.caption, p.place, p.people, p.year, p.date, p.id, rollName(p.roll), note.notes,
                               albumText.get(p.id), (p.tags || []).join(' ')].join(' | ')).replace(/[^a-z0-9]+/g, ' ') + ' '};
});
// word match: whole words, with simple plural/stem tolerance
const stem = w => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
function wordScore(d, terms) {
  let hit = 0;
  for (const t of terms) {
    const st = stem(t);
    if (d.text.includes(' ' + t + ' ') || d.text.includes(' ' + st + ' ') || d.text.includes(' ' + st + 's ') || d.text.includes(' ' + st + 'es ')) hit++;
    else if (t.length >= 4 && d.text.includes(' ' + st)) hit += 0.6;
  }
  return terms.length ? hit / terms.length : 0;
}

// ---- picture search (CLIP) ----
const E = window.CLIP_EMB;
let embOf = null, model = null, modelState = E ? 'idle' : 'none';
if (E) {
  const raw = atob(E.b64), q = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) q[i] = raw.charCodeAt(i) << 24 >> 24;
  embOf = new Map(E.ids.map((id, i) => [id, q.subarray(i * E.dim, (i + 1) * E.dim)]));
}
async function loadModel() {
  if (modelState !== 'idle') return;
  modelState = 'loading'; status();
  try {
    if (location.protocol === 'file:') throw new Error('file');
    const T = await import(new URL('lib/transformers/transformers.min.js', location.href).href);
    T.env.allowRemoteModels = false; T.env.allowLocalModels = true;
    T.env.localModelPath = new URL('lib/models/', location.href).href;
    T.env.backends.onnx.wasm.wasmPaths = new URL('lib/transformers/', location.href).href;
    T.env.backends.onnx.wasm.numThreads = 1;
    const tok = await T.AutoTokenizer.from_pretrained(E.model);
    const txt = await T.CLIPTextModelWithProjection.from_pretrained(E.model, {quantized: true});
    model = async s => {
      const {text_embeds} = await txt(tok(['a photo of ' + s], {padding: true, truncation: true}));
      const v = text_embeds.data; let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n);
      return Float32Array.from(v, x => x / n);
    };
    modelState = 'ready';
  } catch (e) { console.warn('picture search unavailable', e); modelState = 'failed'; }
  status(); if (lastQ) run(lastQ);
}
function status() {
  const m = {none: 'Word search only.', idle: '', loading: 'Loading picture search… (first time can take a few seconds)',
             ready: 'Ranked by how well each picture matches, plus captions, places and names.',
             failed: 'Picture search isn’t available in this copy (it needs to be opened from a web address); showing word matches.'};
  $('mode').textContent = m[modelState] || '';
}

let list = [], idx = 0, lastQ = '', runId = 0, shown = 60;
async function run(q) {
  lastQ = q; const my = ++runId;
  const terms = norm(q).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  try { history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname); } catch (e) {}
  if (!terms.length) { list = []; draw(0); return; }
  if (modelState === 'idle') loadModel();
  let scored = docs.map(d => ({p: d.p, w: wordScore(d, terms), s: 0}));
  if (modelState === 'ready') {
    const v = await model(q); if (my !== runId) return;
    for (const r of scored) {
      const e = embOf.get(r.p.id); if (!e) continue;
      let dot = 0; for (let i = 0; i < e.length; i++) dot += e[i] * v[i];
      r.s = dot / 127;
    }
    const top = Math.max(...scored.map(r => r.s));
    for (const r of scored) r.score = r.s + 0.12 * r.w;           // words that match captions/names give a boost
    const kw = scored.filter(r => r.w >= 0.99).length;                  // names/places that match by word: keep the picture matches tight
    scored = scored.filter(r => r.w >= 0.99 || r.s >= top - (kw >= 3 ? 0.015 : 0.035)).sort((a, b) => b.score - a.score).slice(0, 240);
  } else {
    scored = scored.filter(r => r.w >= 0.99).sort((a, b) => (a.p.year || '9999').localeCompare(b.p.year || '9999') || a.p.id.localeCompare(b.p.id));
  }
  list = scored.map(r => r.p); shown = 60; draw(list.length);
}
function draw(n) {
  $('stats').textContent = lastQ ? `${n} slides` : `${ALL.length} slides`;
  $('note').textContent = !lastQ ? 'Describe what you’re looking for: “kids on a dock”, “snow on the cars”, “Ken waterskiing”, “Longwood fountains”, “a wedding cake”.'
    : n ? (modelState === 'ready' ? 'Best matches first. Click a slide to see it large; corner numbers are album prints.' : 'Click a slide to see it large; corner numbers are album prints.')
    : 'Nothing matched. Try other words.';
  status();
  const vis = list.slice(0, shown);
  $('list').innerHTML = '<div class="grid">' + vis.map((p, i) => {
    const pn = printNo.get(p.id);
    return `<div class="slide" style="--ar:${p.ar || 1.5}" tabindex="0" role="button" data-i="${i}" aria-label="${esc(p.caption || p.place || p.id)}">
      ${pn ? `<span class="badge">${pad(pn)}</span>` : ''}
      <div class="imp"><span></span><span>${esc(p.id)}</span></div>
      <div class="win"><img src="photos/t/${esc(p.id)}.jpg" alt="${esc(p.caption || '')}" loading="lazy"></div>
      ${p.people ? `<div class="who">${esc(p.people.replace(/;/g, ','))}</div>` : ''}
      <div class="cap">${esc(p.caption || p.place || '')}</div></div>`;
  }).join('') + '</div>' + (list.length > shown ? `<p><button id="more" class="chip">Show more (${list.length - shown} left)</button></p>` : '');
  document.querySelectorAll('.slide').forEach(el => {
    const go = () => open(+el.dataset.i);
    el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  if ($('more')) $('more').onclick = () => { shown += 60; draw(list.length); };
}
function render() {
  const p = list[idx], pn = printNo.get(p.id);
  $('lbimg').src = 'photos/l/' + p.id + '.jpg';
  $('lbmeta').innerHTML = `<strong>${esc(p.caption || p.place || 'Untitled')}</strong>` +
    (p.people ? `<span>${esc(p.people.replace(/;/g, ','))}</span>` : '') + (p.place ? `<span>${esc(p.place)}</span>` : '') +
    `<span>${esc(p.id)} · ${esc(rollName(p.roll))}${pn ? ' · print ' + pad(pn) : ''}</span><span>${idx + 1} / ${list.length}</span>`;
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
$('q').oninput = () => { clearTimeout(t); t = setTimeout(() => run($('q').value.trim()), 300); };
$('sform').onsubmit = e => { e.preventDefault(); run($('q').value.trim()); };
const q0 = new URLSearchParams(location.search).get('q') || '';
$('q').value = q0; if (E) loadModel(); run(q0); $('q').focus();
})();
