// The world: camera, zones, terminal, routing and the unzip entrance.
//
//  Overview  → the whole landscape (the home page)
//  Approach  → hover / focus / first tap: the object glows, a label shows, the camera leans in
//  Focus     → click: the camera flies to the object and the terminal powers on
//  Back      → Esc, the browser back button, or "step back": zoom out one level
const cfg = JSON.parse(document.getElementById('world-config').textContent);
const W = 1920;
const H = 1080;
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // calm in-out, no bounce

// Where the camera goes for each object: the middle of its click area (a "hit" layer in its
// SVG file, or else the whole drawing), on the object's own layer, and how close to zoom.
const ZOOM = { mountains: 1.75, dock: 2.5, cabin: 2.2, workbench: 3, easel: 3, grill: 2.8, radio: 3.3 };
const areaOf = (el) => el.querySelector('.w-hit') || el;
const OBJ = Object.fromEntries(
  $$('[data-object]').map((el) => {
    const b = areaOf(el).getBBox();
    const o = el.dataset.object;
    return [o, { x: b.x + b.width / 2, y: b.y + b.height / 2, z: ZOOM[o] || 2.6, d: Number(el.closest('.layer').dataset.depth) }];
  }),
);
const camFor = (o) => ({ x: W / 2 + (o.x - W / 2) / o.d, y: H / 2 + (o.y - H / 2) / o.d, z: 1 + (o.z - 1) / o.d });
const OVERVIEW = { x: W / 2, y: H / 2, z: 1 };

const layers = $$('.layer').map((el) => ({ el, d: Number(el.dataset.depth), last: '' }));
const terminal = $('[data-terminal]');
const dimmer = $('[data-dimmer]');
const label = $('[data-zlabel]');
const blip = $('[data-blip]');

/* ───────────── routing ───────────── */
const base = cfg.base.replace(/\/$/, '');
const routeOf = (path) => path.replace(base, '').replace(/^\/+|\/+$/g, '');
const zoneOf = (route) => cfg.zones.find((z) => z.slug === route.split('/')[0]);
const panelFor = (route) => (route ? terminal.querySelector(`[data-panel="${CSS.escape(route)}"]`) : null);
let route = routeOf(location.pathname);

/* ───────────── camera ───────────── */
let vw = innerWidth;
let vh = innerHeight;
const mobile = () => vw < 760;
let cur = { ...OVERVIEW, sx: 0.5, sy: 0.5 };
let tween = null;
let pan = 0; // swipe-to-look-around on narrow screens (overview only)
let mx = 0, my = 0, dmx = 0, dmy = 0; // mouse drift
let lean = 0, leanTo = null; // approach
let hovered = null;

// Screen spot where the focused object should sit (beside the terminal, or above the bottom sheet)
const anchor = (open) => {
  if (!open) return { sx: 0.5, sy: 0.5 };
  // the terminal fills most of the screen; the object sits centred behind the glass
  if (mobile()) return { sx: 0.5, sy: 0.06 };
  return { sx: 0.5, sy: 0.5 };
};
const targetFor = (r) => {
  const z = zoneOf(r);
  const open = !!panelFor(r);
  const spot = z?.object && open ? camFor(OBJ[z.object]) : OVERVIEW;
  return { ...spot, ...anchor(open) };
};
const fly = (to, dur = 1250) => {
  if (reduce) dur = 1;
  tween = { from: { ...cur }, to, t0: performance.now(), dur };
};

function render(v) {
  const bs = Math.max(vw / W, vh / H);
  for (const L of layers) {
    const s = bs * (1 + (v.z - 1) * L.d);
    const cx = clamp(W / 2 + (v.x - W / 2) * L.d, (v.sx * vw) / s, W - ((1 - v.sx) * vw) / s);
    const cy = clamp(H / 2 + (v.y - H / 2) * L.d, (v.sy * vh) / s, H - ((1 - v.sy) * vh) / s);
    const t = `translate(${(v.sx * vw - cx * s).toFixed(1)}px,${(v.sy * vh - cy * s).toFixed(1)}px) scale(${s.toFixed(4)})`;
    if (t !== L.last) L.el.style.transform = L.last = t;
  }
}

function frame(now) {
  if (tween) {
    const k = clamp((now - tween.t0) / tween.dur, 0, 1);
    const e = ease(k);
    for (const key of ['x', 'y', 'z', 'sx', 'sy']) cur[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * e;
    if (k === 1) tween = null;
  }
  const overview = !route || !panelFor(route);
  dmx += ((overview && !reduce ? mx : 0) - dmx) * 0.05;
  dmy += ((overview && !reduce ? my : 0) - dmy) * 0.05;
  lean += ((leanTo && overview && !tween ? 1 : 0) - lean) * 0.07;
  const v = { ...cur };
  if (overview) {
    const maxPan = Math.max(0, (W - vw / Math.max(vw / W, vh / H)) / 2);
    pan = clamp(pan, -maxPan, maxPan);
    v.x += pan + dmx * 28;
    v.y += dmy * 14;
    if (leanTo) {
      const c = camFor(leanTo);
      v.x += (c.x - v.x) * 0.05 * lean;
      v.y += (c.y - v.y) * 0.05 * lean;
      v.z += 0.04 * lean;
    }
  }
  render(v);
  requestAnimationFrame(frame);
}

/* ───────────── terminal ───────────── */
let offTimer, onTimer;
function showPanel(r, delay) {
  clearTimeout(offTimer);
  clearTimeout(onTimer);
  const panel = panelFor(r);
  closeViewer();
  if (!panel) {
    document.body.classList.remove('focused');
    if (!terminal.hidden) {
      terminal.classList.add('off');
      offTimer = setTimeout(() => {
        terminal.hidden = true;
        terminal.classList.remove('off', 'on');
      }, reduce ? 0 : 260);
    }
    return;
  }
  document.body.classList.add('focused');
  onTimer = setTimeout(() => {
    $$('[data-panel]', terminal).forEach((p) => (p.hidden = p !== panel));
    terminal.hidden = false;
    terminal.classList.remove('off', 'on');
    void terminal.offsetWidth;
    terminal.classList.add('on');
    $('[data-screen]', terminal).scrollTop = 0;
    const h = $('.t-title', panel);
    h?.setAttribute('tabindex', '-1');
    h?.focus({ preventScroll: true });
  }, delay);
}

function go(r, { push = true, instant = false } = {}) {
  if (r && !panelFor(r)) r = '';
  const from = route;
  route = r;
  document.body.dataset.route = r;
  if (push && location.pathname !== cfg.base + (r ? r + '/' : '')) history.pushState({ r }, '', cfg.base + (r ? r + '/' : ''));
  const z = zoneOf(r);
  document.title = r ? `${panelFor(r).querySelector('.t-title')?.textContent} · Made by Vinny` : 'Made by Vinny';
  setHover(null);
  const to = targetFor(r);
  // Moving between panels of the same zone doesn't need the camera to move again
  const sameSpot = from && r && zoneOf(from)?.slug === z?.slug;
  if (instant) {
    cur = to;
    tween = null;
  } else if (!sameSpot) fly(to);
  showPanel(r, instant || sameSpot || !z?.object ? 0 : reduce ? 0 : 950);
  if (!r) {
    // hand keyboard focus back to the thing you came from
    const back = from && $(`.zone[data-zone="${zoneOf(from)?.slug}"]`);
    back?.focus?.({ preventScroll: true });
  }
}
const parent = (r) => (r.includes('/') ? r.split('/')[0] : '');
const stepBack = () => go(parent(route));

/* ───────────── approach (hover / focus / first tap) ───────────── */
const zoneEls = $$('.zone');
function setHover(el) {
  if (hovered === el) return;
  if (hovered) {
    hovered.classList.remove('approach');
    document.body.classList.remove(`hov-${hovered.dataset.object}`);
  }
  hovered = el;
  leanTo = el ? OBJ[el.dataset.object] : null;
  if (!el || route) {
    label.hidden = true;
    if (!el) return;
  }
  el.classList.add('approach');
  document.body.classList.add(`hov-${el.dataset.object}`);
  if (route) return;
  const z = cfg.zones.find((x) => x.slug === el.dataset.zone);
  $('[data-zlabel-name]').textContent = el.dataset.object === 'cabin' ? 'Cabin' : z?.name || '';
  $('[data-zlabel-sub]').textContent = el.classList.contains('locked')
    ? cfg.cabin
    : el.classList.contains('soon')
      ? 'Coming soon'
      : mobile()
        ? 'Tap again to go in'
        : 'Click to go in';
  label.hidden = false;
  placeLabel();
}
function placeLabel() {
  if (!hovered || label.hidden) return;
  const r = areaOf(hovered).getBoundingClientRect();
  const x = clamp(r.left + r.width / 2, 90, vw - 90);
  const y = clamp(r.top + (hovered.dataset.object === 'mountains' ? r.height * 0.12 : 0), 70, vh - 120);
  label.style.transform = `translate(${x}px, ${y}px)`;
}

let lastPointer = 'mouse';
addEventListener('pointerdown', (e) => (lastPointer = e.pointerType), true);
for (const el of zoneEls) {
  el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && !route && setHover(el));
  el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hovered === el && setHover(null));
  el.addEventListener('focus', () => !route && setHover(el));
  el.addEventListener('blur', () => hovered === el && setHover(null));
  if (!el.classList.contains('live')) {
    const deny = (e) => {
      e.preventDefault();
      if (lastPointer === 'touch' && hovered !== el && e.type === 'click') return setHover(el);
      setHover(el);
      el.classList.remove('shake');
      void el.getBoundingClientRect();
      el.classList.add('shake');
      const r = areaOf(el).getBoundingClientRect();
      const z = cfg.zones.find((x) => x.slug === el.dataset.zone);
      say(
        el.classList.contains('locked') ? `ACCESS DENIED\n> ${cfg.cabin}` : `${(z?.name || '').toUpperCase()}\n> COMING SOON. STILL TUNING IT.`,
        r.left + r.width / 2,
        r.top + r.height / 2,
        el.classList.contains('locked'),
      );
    };
    el.addEventListener('click', deny);
    el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && deny(e));
  }
}
let blipTimer;
function say(text, x, y, bad) {
  blip.textContent = text;
  blip.classList.toggle('bad', !!bad);
  blip.hidden = false;
  blip.style.transform = `translate(${clamp(x, 140, vw - 140)}px, ${clamp(y, 80, vh - 120)}px)`;
  blip.classList.remove('on');
  void blip.offsetWidth;
  blip.classList.add('on');
  clearTimeout(blipTimer);
  blipTimer = setTimeout(() => (blip.hidden = true), 2600);
}

/* ───────────── links ───────────── */
let dragged = false;
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-go]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
  if (dragged) return e.preventDefault();
  // phones: first tap on an object highlights it, second tap goes in
  if (a.classList.contains('zone') && lastPointer === 'touch' && hovered !== a) {
    e.preventDefault();
    return setHover(a);
  }
  const r = routeOf(new URL(a.getAttribute('href'), location.href).pathname);
  if (r && !panelFor(r)) return; // not part of the world (shouldn't happen)
  e.preventDefault();
  go(r);
});
$$('[data-back]').forEach((b) => b.addEventListener('click', stepBack));
addEventListener('popstate', () => go(routeOf(location.pathname), { push: false }));
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!viewer.hidden) return closeViewer();
  if (route) stepBack();
  else setHover(null);
});
dimmer.addEventListener('click', stepBack);

/* ───────────── look around: mouse drift, swipe pan ───────────── */
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    mx = (e.clientX / vw) * 2 - 1;
    my = (e.clientY / vh) * 2 - 1;
    placeLabel();
  }
});
const world = $('[data-world]');
let drag = null;
world.addEventListener('pointerdown', (e) => {
  if (route) return;
  drag = { x: e.clientX, moved: 0 };
  dragged = false;
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  drag.x = e.clientX;
  drag.moved += Math.abs(dx);
  if (drag.moved > 8) {
    dragged = true;
    if (hovered && lastPointer === 'touch') setHover(null);
  }
  pan -= dx / Math.max(vw / W, vh / H);
});
addEventListener('pointerup', () => {
  drag = null;
  setTimeout(() => (dragged = false));
});
addEventListener('resize', () => {
  vw = innerWidth;
  vh = innerHeight;
  if (!tween) cur = { ...cur, ...targetFor(route) };
  placeLabel();
});
// tap on empty ground clears the highlight
world.addEventListener('click', (e) => !e.target.closest('.zone') && setHover(null));

/* ───────────── browse: type tabs + sort + artist + dials ───────────── */
for (const box of $$('[data-browse]')) {
  const panel = box.closest('.panel');
  const list = $('[data-rows]', panel);
  const rows = $$(':scope > li', list);
  const none = $('[data-none]', panel);
  const count = $('[data-count]', box);
  const sortSel = $('[data-sort]', box);
  const artistSel = $('[data-artist]', box);
  let tab = box.dataset.defaultTab || '';
  const dials = $$('[data-dial]', box).map((el) => ({ el, key: el.dataset.dial, values: JSON.parse(el.dataset.values), i: -1 }));
  const n = (li, k) => parseFloat(li.dataset[k]);
  const desc = (k) => (a, b) => (isNaN(n(b, k)) ? -1 : isNaN(n(a, k)) ? 1 : n(b, k) - n(a, k));
  const asc = (k) => (a, b) => (isNaN(n(a, k)) ? 1 : isNaN(n(b, k)) ? -1 : n(a, k) - n(b, k));
  const txt = (k) => (a, b) => (a.dataset[k] || '￿').localeCompare(b.dataset[k] || '￿', undefined, { sensitivity: 'base' });
  const SORTS = {
    date: desc('date'),
    'date-asc': asc('date'),
    released: desc('released'),
    rating: desc('rating'),
    by: (a, b) => txt('by')(a, b) || txt('title')(a, b),
    title: txt('title'),
  };
  const inTab = (li) => !tab || li.dataset.tab === tab;
  const fillArtists = () => {
    if (!artistSel) return;
    const keep = artistSel.value;
    const names = [...new Set(rows.filter(inTab).map((li) => li.dataset.by).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );
    artistSel.replaceChildren(new Option(`All artists (${names.length})`, ''), ...names.map((x) => new Option(x, x)));
    artistSel.value = names.includes(keep) ? keep : '';
    artistSel.closest('.pick').hidden = names.length < 2;
  };
  const apply = () => {
    const who = artistSel?.value || '';
    let shown = 0;
    for (const li of rows) {
      const ok =
        inTab(li) &&
        (!who || li.dataset.by === who) &&
        dials.every(
          (d) =>
            d.i < 0 ||
            (d.key === 'year' ? li.dataset.year : li.getAttribute(`data-f-${d.key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)) === d.values[d.i],
        );
      li.hidden = !ok;
      shown += ok;
    }
    list.append(...[...rows].sort(SORTS[sortSel.value] || SORTS.date));
    none.hidden = shown > 0;
    if (count) count.textContent = `${shown} ${shown === 1 ? 'record' : 'records'}`;
  };
  for (const t of $$('[data-tab]', box))
    t.addEventListener('click', () => {
      tab = t.dataset.tab;
      $$('[data-tab]', box).forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      fillArtists();
      apply();
    });
  sortSel.addEventListener('change', apply);
  artistSel?.addEventListener('change', apply);
  for (const d of dials)
    d.el.addEventListener('click', () => {
      d.i = d.i + 1 >= d.values.length ? -1 : d.i + 1;
      const val = d.i < 0 ? 'ALL' : d.values[d.i];
      d.el.querySelector('.dial-val').textContent = val;
      d.el.style.setProperty('--a', `${(d.i + 1) * (270 / (d.values.length + 1)) - 135}deg`);
      d.el.setAttribute('aria-label', `${d.el.querySelector('.dial-label').textContent}: ${val}`);
      apply();
    });
  fillArtists();
  apply();
}

/* ───────────── photo viewer ───────────── */
const viewer = $('[data-viewer]');
const vimg = $('[data-viewer-img]');
let shots = [];
let si = 0;
const showShot = () => {
  vimg.src = shots[si].href;
  vimg.alt = shots[si].querySelector('img').alt;
  $('[data-viewer-count]').textContent = `${si + 1} / ${shots.length}`;
};
function closeViewer() {
  if (viewer.hidden) return;
  viewer.hidden = true;
  vimg.removeAttribute('src');
}
terminal.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-view]');
  if (!a) return;
  e.preventDefault();
  shots = $$('a[data-view]', a.closest('.panel'));
  si = shots.indexOf(a);
  viewer.hidden = false;
  showShot();
});
$('[data-viewer-prev]').addEventListener('click', () => ((si = (si - 1 + shots.length) % shots.length), showShot()));
$('[data-viewer-next]').addEventListener('click', () => ((si = (si + 1) % shots.length), showShot()));
$('[data-viewer-close]').addEventListener('click', closeViewer);
addEventListener('keydown', (e) => {
  if (viewer.hidden) return;
  if (e.key === 'ArrowLeft') $('[data-viewer-prev]').click();
  if (e.key === 'ArrowRight') $('[data-viewer-next]').click();
});

/* ───────────── little things ───────────── */
// "latest" beacon on the zone with the newest entry
const beacon = $('[data-beacon]');
const latestEl = cfg.latest && $(`[data-object="${cfg.latest}"]`);
if (latestEl && beacon) {
  const b = areaOf(latestEl).getBBox();
  latestEl.ownerSVGElement.appendChild(beacon);
  beacon.setAttribute('transform', `translate(${b.x + b.width / 2} ${b.y + (cfg.latest === 'mountains' ? 60 : 6)})`);
  beacon.classList.add('on');
} else beacon?.remove();

// Stamford clock
const clock = $('[data-clock]');
const tick = () => {
  const t = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).format(new Date());
  clock.textContent = `STAMFORD ${t} · ${root.dataset.tod.toUpperCase()}`;
};
tick();
setInterval(tick, 30000);
if (matchMedia('(hover: none)').matches) $('[data-hint]').textContent = 'Tap twice to go in · swipe to look around';

/* ───────────── start ───────────── */
go(route, { push: false, instant: true });
history.replaceState({ r: route }, '');
requestAnimationFrame(frame);

/* ───────────── the unzip ───────────── */
const zipper = $('[data-zipper]');
if (!root.classList.contains('zip')) zipper.remove();
else unzip();

function unzip() {
  const L = $('[data-half-l]', zipper), R = $('[data-half-r]', zipper);
  const SL = $('[data-seam-l]', zipper), SR = $('[data-seam-r]', zipper);
  const pull = $('[data-pull]', zipper);
  const done = () => {
    try {
      sessionStorage.setItem('mbv-unzipped', '1');
    } catch {}
    zipper.remove();
    root.classList.remove('zip');
  };
  if (reduce) {
    zipper.classList.add('fade');
    return setTimeout(done, 450);
  }
  const pts = (arr) => arr.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  // p: how far down the zipper is (0–1); q: how far the halves have fallen away afterwards
  const draw = (p, q = 0, seamLen = 1) => {
    const gTop = 46 * p;
    const edge = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return [gTop * (1 - t) ** 1.7, p * 100 * t];
    });
    const off = q * 60;
    const left = edge.map(([g, y]) => [50 - g - off, y]);
    const right = edge.map(([g, y]) => [50 + g + off, y]);
    L.setAttribute('points', pts([[-off, 0], ...left, [50 - off, 100], [-off, 100]]));
    R.setAttribute('points', pts([[100 + off, 0], ...right, [50 + off, 100], [100 + off, 100]]));
    SL.setAttribute('points', pts([...left, [50 - off, p * 100 + (1 - p) * 100 * seamLen]]));
    SR.setAttribute('points', pts([...right, [50 + off, p * 100 + (1 - p) * 100 * seamLen]]));
    pull.style.top = `${p * 100}%`;
    pull.style.opacity = String(1 - q * 3);
  };
  let p = 0;
  let opening = false;
  const t0 = performance.now();
  // 1) the seam of light draws itself down the middle
  const seam = (now) => {
    const k = clamp((now - t0) / 420, 0, 1);
    if (!opening) draw(0, 0, ease(k));
    if (k < 1 && !opening) requestAnimationFrame(seam);
    else zipper.classList.add('ready');
  };
  requestAnimationFrame(seam);
  // 2) it opens by itself after ~2s, or when you click / drag the pull
  const open = () => {
    if (opening) return;
    opening = true;
    const from = p;
    const dur = 1350 * (1 - from) + 1;
    const s = performance.now();
    const step = (now) => {
      const k = clamp((now - s) / dur, 0, 1);
      p = from + (1 - from) * ease(k);
      draw(p);
      if (k < 1) return requestAnimationFrame(step);
      const s2 = performance.now();
      const fall = (n2) => {
        const k2 = clamp((n2 - s2) / 380, 0, 1);
        draw(1, ease(k2));
        if (k2 < 1) requestAnimationFrame(fall);
        else done();
      };
      requestAnimationFrame(fall);
    };
    requestAnimationFrame(step);
  };
  const auto = setTimeout(open, 2000);
  let pulling = false;
  pull.addEventListener('pointerdown', (e) => {
    clearTimeout(auto);
    pulling = true;
    pull.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  pull.addEventListener('pointermove', (e) => {
    if (!pulling || opening) return;
    p = clamp(e.clientY / vh, p, 1);
    draw(p);
    if (p > 0.6) open();
  });
  pull.addEventListener('pointerup', () => {
    pulling = false;
    open();
  });
  zipper.addEventListener('click', () => {
    clearTimeout(auto);
    open();
  });
  addEventListener('keydown', function k(e) {
    if (['Enter', ' ', 'Escape'].includes(e.key) && document.contains(zipper)) {
      clearTimeout(auto);
      open();
      removeEventListener('keydown', k);
    }
  });
}
