// Ken's Slide Map — runs from local files (no server, no internet needed).
(function () {
const CONF_LABEL = {landmark: 'Landmark', area: 'Town / area', guess: 'Best guess'};
const ALL = window.SLIDES.photos;                      // every slide
const located = ALL.filter(p => p.lat != null);
const thumb = p => 'photos/t/' + p.id + '.jpg';
const large = p => 'photos/l/' + p.id + '.jpg';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const $ = id => document.getElementById(id);

let places = [], filters = {landmark: true, area: true, guess: true};
let selected = null, lbList = [], lbIdx = 0;
const svg = d3.select('#svg'), gTiles = svg.append('g'), gWorld = svg.append('g'), gDetail = svg.append('g'), gPins = svg.append('g');
let proj, path, zoom, transform = d3.zoomIdentity, detailDrawn = false;

function regionOf(p) {
  const {lon, lat} = p;
  if (lon < -30) return 'North America';
  if (lat > 50.5 && lon < 2) return 'England';
  if (lat > 51 && lon > 3 && lon < 8) return 'Netherlands';
  if (lat > 48 && lat < 50 && lon < 3.5) return 'Paris';
  if (lat > 45.8 && lat < 48 && lon > 6 && lon < 10.5) return 'Switzerland';
  if (lat > 43 && lat < 44.2 && lon > 6 && lon < 8) return 'French Riviera & Monaco';
  if (lat > 41 && lat < 42.5 && lon > 12 && lon < 13) return 'Rome & Vatican';
  return 'Elsewhere';
}

function buildPlaces() {
  const m = new Map();
  for (const p of located) {
    if (!filters[p.conf]) continue;
    if (!m.has(p.place)) m.set(p.place, {key: p.place, place: p.place, lat: p.lat, lon: p.lon, conf: p.conf, photos: []});
    const e = m.get(p.place); e.photos.push(p);
    if (p.conf === 'landmark' || (p.conf === 'area' && e.conf === 'guess')) e.conf = p.conf;
  }
  places = [...m.values()];
  places.forEach(pl => { pl.region = regionOf(pl); pl.photos.sort((a, b) => a.id.localeCompare(b.id)); });
}

const size = () => { const r = $('map').getBoundingClientRect(); return [r.width, r.height]; };
const fitPts = () => ({type: 'MultiPoint', coordinates: located.map(p => [p.lon, p.lat])});

function initMap() {
  const [w, h] = size();
  proj = d3.geoMercator().fitExtent([[40, 40], [w - 40, h - 40]], fitPts());
  path = d3.geoPath(proj);
  const land = topojson.feature(window.WORLD, window.WORLD.objects.countries);
  gWorld.selectAll('path').data(land.features).join('path').attr('class', 'land').attr('d', path);
  zoom = d3.zoom().scaleExtent([0.5, 4000]).on('zoom', e => {
    transform = e.transform;
    gWorld.attr('transform', transform); gDetail.attr('transform', transform);
    updateDetail(); updateTiles(); drawPins();
  }).on('end', () => scheduleViewUpdate());
  svg.call(zoom);
  d3.select('#zin').on('click', () => svg.transition().duration(250).call(zoom.scaleBy, 2));
  d3.select('#zout').on('click', () => svg.transition().duration(250).call(zoom.scaleBy, .5));
  d3.select('#zfit').on('click', () => svg.transition().duration(400).call(zoom.transform, d3.zoomIdentity));
}

// Street-map tiles (OpenStreetMap) when online; the built-in outline map is the offline fallback
let tilesOK = false;
const darkQ = matchMedia('(prefers-color-scheme: dark)');
function tileURL(x, y, z) {
  const n = 1 << z, xx = ((x % n) + n) % n;
  return `https://tile.openstreetmap.org/${z}/${xx}/${y}.png`;
}
function updateTiles() {
  if (!proj || !d3.tile) return;
  const [w, h] = size(), t = transform;
  const tiler = d3.tile().extent([[0, 0], [w, h]]).tileSize(256).clampX(false)
    .scale(proj.scale() * t.k * 2 * Math.PI)
    .translate([t.applyX(proj.translate()[0]), t.applyY(proj.translate()[1])]);
  const tiles = tiler(), [tx, ty] = tiles.translate, k = tiles.scale;
  if (tiles.length && tiles[0][2] > 19) return;
  gTiles.selectAll('image').data(tiles, d => d.join('/')).join(
    enter => enter.append('image')
      .attr('href', ([x, y, z]) => tileURL(x, y, z))
      .on('load', () => { if (!tilesOK) { tilesOK = true; updateDetail(); $('attrib').hidden = false; } }),
    update => update, exit => exit.remove())
    .attr('x', ([x]) => (x + tx) * k).attr('y', ([, y]) => (y + ty) * k)
    .attr('width', k).attr('height', k);
}

// Detailed coastlines once zoomed in on a region
function updateDetail() {
  if (tilesOK) { gWorld.attr('display', 'none'); gDetail.attr('display', 'none'); return; }
  const show = transform.k > 5;
  if (show && !detailDrawn && window.LAND10) {
    const land = topojson.feature(window.LAND10, window.LAND10.objects.land);
    gDetail.append('path').datum(land).attr('class', 'coast').attr('d', path);
    detailDrawn = true;
  }
  gDetail.attr('display', show ? null : 'none');
  gWorld.attr('display', show ? 'none' : null);
}

function cluster() {
  const pts = places.map(pl => { const [x, y] = proj([pl.lon, pl.lat]); return {pl, x: transform.applyX(x), y: transform.applyY(y)}; });
  pts.sort((a, b) => b.pl.photos.length - a.pl.photos.length);
  const out = [];
  for (const p of pts) {
    const c = out.find(c => Math.hypot(c.x - p.x, c.y - p.y) < 26);
    if (c) { c.members.push(p.pl); c.n += p.pl.photos.length; }
    else out.push({x: p.x, y: p.y, members: [p.pl], n: p.pl.photos.length});
  }
  return out;
}
const confOf = c => c.members.some(m => m.conf === 'landmark') ? 'landmark' : c.members.some(m => m.conf === 'area') ? 'area' : 'guess';
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const radius = d => 8 + Math.min(14, Math.sqrt(d.n) * 2.2);

function drawPins() {
  if (!proj) return;
  const cl = cluster();
  const sel = gPins.selectAll('g.cl').data(cl, d => d.members.map(m => m.key).sort().join('/'));
  sel.exit().remove();
  const en = sel.enter().append('g').attr('class', 'cl').attr('tabindex', 0).attr('role', 'button');
  en.append('circle'); en.append('text').attr('class', 'num'); en.append('text').attr('class', 'lbl');
  const all = en.merge(sel);
  all.attr('transform', d => `translate(${d.x},${d.y})`)
    .attr('aria-label', d => d.members.length === 1 ? `${d.members[0].place}, ${d.n} slides` : `${d.members.length} places, ${d.n} slides`)
    .on('click', (e, d) => pick(d))
    .on('keydown', (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(d); } });
  all.select('circle').attr('r', radius)
    .attr('fill', d => { const c = confOf(d); return c === 'landmark' ? css('--pin') : c === 'area' ? css('--area') : css('--panel'); })
    .attr('stroke', d => confOf(d) === 'guess' ? css('--guess') : css('--panel'))
    .attr('stroke-width', d => confOf(d) === 'guess' ? 2 : 1.5)
    .attr('stroke-dasharray', d => confOf(d) === 'guess' ? '3 2' : null)
    .attr('opacity', d => selected && !d.members.some(m => selected.includes(m)) ? .55 : 1);
  all.select('text.num').text(d => d.n).attr('fill', d => confOf(d) === 'guess' ? css('--ink') : css('--pin-ink'));
  const showLbl = transform.k >= 6;
  all.select('text.lbl').attr('x', d => radius(d) + 4).text(d => showLbl && d.members.length === 1 ? d.members[0].place.split(',')[0] : '');
}

function flyTo(list, minK) {
  const xs = list.map(m => proj([m.lon, m.lat])), [w, h] = size();
  const x0 = d3.min(xs, d => d[0]), x1 = d3.max(xs, d => d[0]), y0 = d3.min(xs, d => d[1]), y1 = d3.max(xs, d => d[1]);
  let k = Math.min(400, 0.7 / Math.max((x1 - x0) / w, (y1 - y0) / h, 1e-6));
  if (minK) k = Math.max(Math.min(k, 400), Math.min(minK, 400));
  if (list.length === 1) k = Math.max(transform.k, minK || 150);
  const t = d3.zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  svg.transition().duration(600).call(zoom.transform, t);
}

function pick(c) {
  if (c.members.length > 1 && transform.k < 300) { flyTo(c.members); showPlaces(c.members, `${c.members.length} places`); return; }
  showPlace(c.members);
}

function placeRow(pl) {
  return `<div class="place" tabindex="0" role="button" data-key="${esc(pl.key)}">
    <img src="${thumb(pl.photos[0])}" alt="" loading="lazy">
    <div><div class="n">${esc(pl.place)}</div><div class="s">${CONF_LABEL[pl.conf]}</div></div>
    <div class="c">${pl.photos.length}</div></div>`;
}

function slideCards(list) {
  return `<div class="slides">${list.map((p, i) => `
    <div class="slide" style="--ar:${p.ar || 1.5}" tabindex="0" role="button" data-i="${i}" aria-label="${esc(p.caption || p.place || p.id)}">
      <div class="imp"><span>${esc(p.id)}</span><a class="rl" href="#roll-${encodeURIComponent(p.roll)}" data-roll="${esc(p.roll)}">${esc(window.SLIDES.rollNames[p.roll] || p.roll)} →</a></div>
      <div class="win"><img src="${thumb(p)}" alt="${esc(p.caption || p.place || '')}" loading="lazy"></div>
      ${p.people ? `<div class="who">${esc(p.people.split(';').map(x => x.trim()).filter(Boolean).join(', '))}</div>` : ''}
      <div class="cap">${esc(p.caption || p.place || '')}</div>
    </div>`).join('')}</div>`;
}
function bindRollLinks() {
  document.querySelectorAll('a.rl').forEach(a => a.onclick = e => { e.preventDefault(); e.stopPropagation(); $('lb').hidden = true; showRolls(a.dataset.roll); });
}
function bindSlides(list) {
  bindRollLinks();
  document.querySelectorAll('.slide').forEach(el => {
    const open = () => openLb(list, +el.dataset.i);
    el.onclick = open; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
}
function bindRows() {
  document.querySelectorAll('.place').forEach(el => {
    const go = () => { const pl = places.find(p => p.key === el.dataset.key); flyTo([pl], 150); showPlace([pl]); };
    el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
}

function setTab(t) {
  $('tab-places').setAttribute('aria-selected', t === 'places');
  $('tab-rolls').setAttribute('aria-selected', t === 'rolls');
}

// The side panel follows the map: it lists what's inside the current view.
let mode = 'overview', viewTimer = null;
function inView() {
  const [w, h] = size(), pad = 12;
  return places.filter(pl => {
    const [x, y] = proj([pl.lon, pl.lat]), X = transform.applyX(x), Y = transform.applyY(y);
    return X >= -pad && X <= w + pad && Y >= -pad && Y <= h + pad;
  });
}
function showOverview() {
  setTab('places'); selected = null; mode = 'overview';
  const vis = inView(), all = vis.length === places.length;
  const nSlides = d3.sum(vis, d => d.photos.length);
  $('ahead').innerHTML = all
    ? `<h2>All places</h2><p>Grouped by region. Move or zoom the map and this list follows it.</p>`
    : `<button class="back" id="back">⤢ Show the whole map</button><h2>In view: ${vis.length} place${vis.length === 1 ? '' : 's'}</h2><p>${nSlides} slide${nSlides === 1 ? '' : 's'} · the list follows the map</p>`;
  if (!all) $('back').onclick = () => svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity);
  if (!vis.length) {
    $('list').innerHTML = '<div class="empty">No pins here. Zoom out or drag the map.</div>';
  } else if (!all && nSlides <= 120) {
    // few enough to show the photos themselves, nearest-to-centre place first
    const [w, h] = size();
    const d = pl => { const [x, y] = proj([pl.lon, pl.lat]); return Math.hypot(transform.applyX(x) - w / 2, transform.applyY(y) - h / 2); };
    const ph = vis.slice().sort((a, b) => d(a) - d(b)).flatMap(pl => pl.photos);
    $('list').innerHTML = slideCards(ph); bindSlides(ph);
  } else {
    const groups = d3.groups(vis, d => d.region).sort((a, b) => d3.sum(b[1], d => d.photos.length) - d3.sum(a[1], d => d.photos.length));
    $('list').innerHTML = groups.map(([r, pls]) =>
      `<div class="group">${esc(r)} · ${d3.sum(pls, d => d.photos.length)}</div>` +
      pls.sort((a, b) => b.photos.length - a.photos.length).map(placeRow).join('')).join('');
    bindRows();
  }
  $('list').scrollTop = 0;
  drawPins();
}
function scheduleViewUpdate() {
  if (mode !== 'overview') return;
  clearTimeout(viewTimer); viewTimer = setTimeout(showOverview, 200);
}

function showPlaces(list, title) {
  setTab('places'); selected = list; mode = 'place';
  $('ahead').innerHTML = `<button class="back" id="back">← All places</button><h2>${esc(title)}</h2><p>${d3.sum(list, d => d.photos.length)} slides. Choose a place.</p>`;
  $('list').innerHTML = list.slice().sort((a, b) => b.photos.length - a.photos.length).map(placeRow).join('');
  $('back').onclick = showOverview; bindRows(); drawPins();
}

function showPlace(list) {
  setTab('places'); selected = list; mode = 'place';
  const ph = list.flatMap(pl => pl.photos);
  const title = list.length === 1 ? list[0].place : `${list.length} places`;
  $('ahead').innerHTML = `<button class="back" id="back">← All places</button><h2>${esc(title)}</h2>
    <p>${ph.length} slide${ph.length > 1 ? 's' : ''} · ${CONF_LABEL[list[0].conf]}</p>`;
  $('list').innerHTML = slideCards(ph);
  $('back').onclick = showOverview; bindSlides(ph); $('list').scrollTop = 0; drawPins();
}

function showRolls(target) {
  mode = 'rolls';
  if (typeof target !== 'string') target = null;
  setTab('rolls'); selected = null;
  $('ahead').innerHTML = `<h2>All slides by roll</h2><p>Every slide, including the ones not yet on the map.</p>`;
  const rolls = d3.groups(ALL, p => p.roll).sort((a, b) => a[0].localeCompare(b[0]));
  const flat = [];
  $('list').innerHTML = rolls.map(([roll, ps]) => {
    const start = flat.length; flat.push(...ps);
    const n = (window.SLIDES.rollNotes || {})[roll];
    const note = n ? [n.who && 'With ' + n.who, n.notes].filter(Boolean).join('. ') : '';
    return `<div class="group" id="roll-${esc(roll)}">${esc(window.SLIDES.rollNames[roll] || roll)} · ${ps.length}</div>` +
      (note ? `<p class="rollnote">${esc(note)}</p>` : '') +
      slideCards(ps).replace(/data-i="(\d+)"/g, (_, i) => `data-i="${+i + start}"`);
  }).join('');
  bindSlides(flat); drawPins();
  try { history.replaceState(null, '', target ? '#roll-' + encodeURIComponent(target) : location.pathname); } catch (e) {}
  if (target) { const g = document.getElementById('roll-' + target); if (g) g.scrollIntoView(); } else $('list').scrollTop = 0;
}

function openLb(list, i) { lbList = list; lbIdx = i; renderLb(); $('lb').hidden = false; $('lbclose').focus(); }
function renderLb() {
  const p = lbList[lbIdx];
  $('lbimg').src = large(p); $('lbimg').alt = p.caption || p.place || p.id;
  const who = (p.people || '').split(';').map(x => x.trim()).filter(Boolean);
  $('lbmeta').innerHTML = `<strong>${esc(p.caption || p.place || 'Untitled')}</strong>` +
    (who.length ? `<span class="who">${who.map(n => `<a href="people.html#${encodeURIComponent(n)}">${esc(n)}</a>`).join(', ')}</span>` : '') +
    `${p.place ? `<span>${esc(p.place)}</span>` : ''}
    <span>${esc(p.id)} · ${esc(window.SLIDES.rollNames[p.roll] || p.roll)}${p.conf && p.lat != null ? ' · ' + CONF_LABEL[p.conf] : ''}</span><span>${lbIdx + 1} / ${lbList.length}</span>`;
  $('lbmap').hidden = p.lat == null;
  $('lbroll').textContent = 'Browse ' + (window.SLIDES.rollNames[p.roll] || p.roll);
}
$('lbclose').onclick = () => $('lb').hidden = true;
$('lbprev').onclick = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; renderLb(); };
$('lbnext').onclick = () => { lbIdx = (lbIdx + 1) % lbList.length; renderLb(); };
$('lbmap').onclick = () => {
  const p = lbList[lbIdx]; $('lb').hidden = true;
  const pl = places.find(x => x.key === p.place);
  if (pl) { flyTo([pl], 150); showPlace([pl]); }
};
$('lbroll').onclick = () => { const p = lbList[lbIdx]; $('lb').hidden = true; showRolls(p.roll); };
$('lb').onclick = e => { if (e.target.id === 'lb') $('lb').hidden = true; };
document.addEventListener('keydown', e => {
  if ($('lb').hidden) return;
  if (e.key === 'Escape') $('lb').hidden = true;
  if (e.key === 'ArrowLeft') $('lbprev').click();
  if (e.key === 'ArrowRight') $('lbnext').click();
});

['landmark', 'area', 'guess'].forEach(k => {
  const b = $('f-' + k);
  b.onclick = () => { filters[k] = !filters[k]; b.setAttribute('aria-pressed', filters[k]); buildPlaces(); updateStats(); showOverview(); };
});
$('tab-places').onclick = showOverview;
$('tab-rolls').onclick = () => showRolls();

function updateStats() {
  $('stats').innerHTML = `<span><b>${d3.sum(places, d => d.photos.length)}</b> slides on the map</span><span><b>${places.length}</b> places</span><span><b>${ALL.length}</b> slides in all</span>`;
}

buildPlaces(); updateStats(); initMap(); updateTiles();
const h0 = decodeURIComponent(location.hash);
if (h0.startsWith('#roll-')) showRolls(h0.slice(6)); else showOverview();
window.addEventListener('resize', () => {
  const [w, h] = size(); proj.fitExtent([[40, 40], [w - 40, h - 40]], fitPts());
  gWorld.selectAll('path').attr('d', path); gDetail.selectAll('path').attr('d', path); updateTiles(); drawPins();
});
darkQ.addEventListener('change', drawPins);
})();
