// Everything on the page comes from data/network-data.json.
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 800px)');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(child => child !== null));
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const plain = text => text.replaceAll('`', '');

async function readText(path) {
  const reply = await fetch(path);
  if (!reply.ok) throw new Error(path);
  return reply.text();
}

async function openReader(title, note, path, fallback) {
  $('reader-title').textContent = title;
  $('reader-note').textContent = note;
  $('reader-text').textContent = path ? 'Loading.' : fallback;
  $('reader').showModal();
  if (path) $('reader-text').textContent = await readText(path).catch(() => fallback);
}

const openConfig = d => openReader(`${d.name}, ${d.role}`,
  `${d.draft ? 'Draft config.' : 'The lab version of this device passed its checks.'} File: ${d.config}`,
  `data/configs/${d.config}`, `[Could not load ${d.config}]`);

// Shortest path between two devices over the given links.
function shortest(links, start, goals) {
  const queue = [[start]];
  const seen = new Set([start]);
  while (queue.length) {
    const path = queue.shift();
    const last = path.at(-1);
    if (goals.includes(last)) return path;
    for (const ends of links) {
      if (!ends.includes(last)) continue;
      const next = ends.find(n => n !== last);
      if (!seen.has(next)) { seen.add(next); queue.push([...path, next]); }
    }
  }
  return [];
}

/* The miniature network. Each site is a floor, and each device sits by its distance from the site's router. */
const CELL = 2;
const iso = (x, y, z = 0) => [(x - y) * 40, (x + y) * 23 - z];
const points = list => list.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');

function block(w, d, h, top, left, right, z = 0) {
  const a = w / 2, b = d / 2;
  const at = (x, y, up) => iso(x, y, z + up);
  return [
    svg('polygon', { points: points([at(-a, b, 0), at(a, b, 0), at(a, b, h), at(-a, b, h)]), fill: left }),
    svg('polygon', { points: points([at(a, b, 0), at(a, -b, 0), at(a, -b, h), at(a, b, h)]), fill: right }),
    svg('polygon', { points: points([at(-a, -b, h), at(a, -b, h), at(a, b, h), at(-a, b, h)]), fill: top }),
  ];
}

const line = (from, to, attrs = {}) => svg('line', { x1: from[0], y1: from[1], x2: to[0], y2: to[1], ...attrs });
const light = (x, y, z, wait) => { const [cx, cy] = iso(x, y, z); return svg('circle', { cx, cy, r: 3, class: 'led', style: `animation-delay:${wait}s` }); };

// One small drawing for each kind of device.
function drawDevice(d, i) {
  const ink = '#141414', white = '#fff', blue = '#3155e7', grey = '#cfcdc4';
  const wait = (i * 0.37) % 2;
  if (/router/i.test(d.role)) return [...block(1.3, 1.3, 16, blue, white, grey),
    ...[-0.35, 0.35].map(o => line(iso(o, -0.35, 16), iso(o, 0.35, 16), { stroke: '#fff', 'stroke-width': 4 })), light(-0.3, 0.65, 8, wait)];
  if (d.kind === 'firewall') {
    const bricks = [16, 32].map(z => line(iso(-0.75, 0.3, z), iso(0.75, 0.3, z)));
    const joints = [[-0.25, 0], [0.35, 0], [-0.45, 16], [0.1, 16], [0.5, 16], [-0.2, 32], [0.3, 32]].map(([x, z]) => line(iso(x, 0.3, z), iso(x, 0.3, z + 16)));
    return [...block(1.5, 0.6, 48, ink, '#ff7a59', '#c2452a'), ...bricks, ...joints];
  }
  if (/core/i.test(d.role)) return [...block(1.6, 1.6, 14, ink, white, grey), ...block(1.2, 1.2, 14, blue, white, grey, 14), light(-0.4, 0.8, 7, wait), light(0, 0.8, 7, wait + 0.4), light(0.4, 0.8, 7, wait + 0.8)];
  if (/switch/i.test(d.role)) return [...block(1.6, 1, 12, white, ink, '#3a3a3a'), ...[-0.5, -0.17, 0.17, 0.5].map((x, n) => light(x, 0.5, 6, wait + n * 0.3))];
  if (/PC/.test(d.role)) return [...block(1, 0.9, 5, white, grey, ink), ...block(0.95, 0.15, 30, ink, '#a4baff', ink, 9)];
  return [...block(1, 1, 52, blue, white, grey), ...[14, 26, 38].map(z => line(iso(-0.35, 0.5, z), iso(0.15, 0.5, z), { 'stroke-width': 4 })), light(0.32, 0.5, 40, wait)];
}

function world(data) {
  const links = data.links.map(l => l.ends);
  const hub = data.sites.find(site => data.tunnels.every(t => t.ends.some(e => e.site === site)));
  const branches = data.sites.filter(s => s !== hub);
  const siteOf = Object.fromEntries(data.devices.map(d => [d.name, d.site]));
  const crosses = ends => siteOf[ends[0]] !== siteOf[ends[1]];
  const place = {}, nodes = {}, cables = {}, curves = {};
  let picture, camera, wires, traffic, sparks, view, floorOf, flows = [], visible = true, before = 0;

  function build() {
    const tall = narrow.matches;
    const origin = tall ? { [hub]: [375, 75], [branches[0]]: [190, 640], [branches[1]]: [560, 850] } :
      { [hub]: [860, 72], [branches[0]]: [300, 455], [branches[1]]: [1140, 480] };
    picture = svg('svg', { viewBox: tall ? '-75 20 890 1200' : '40 0 1360 785', preserveAspectRatio: tall ? 'xMidYMid' : 'xMaxYMid', role: 'group', 'aria-label': 'The network. Select a device to read its config.' });
    view = picture.getAttribute('viewBox').split(' ').map(Number);
    floorOf = {};
    const floors = svg('g'), ground = svg('g', { class: 'ground' }), items = svg('g');
    wires = svg('g', { class: 'wires' });
    traffic = svg('g');
    sparks = svg('g', { class: 'sparks' });
    for (const site of data.sites) {
      const mine = data.devices.filter(d => d.site === site);
      const inside = links.filter(ends => !crosses(ends) && siteOf[ends[0]] === site);
      const door = mine.find(d => /router/i.test(d.role)).name;
      const rows = [];
      for (const d of mine) (rows[shortest(inside, door, [d.name]).length - 1] ??= []).push(d.name);
      const wide = Math.max(...rows.map(r => r.length));
      const [ox, oy] = origin[site];
      const gap = site === hub ? 2.5 : CELL;
      const w = wide * CELL, h = rows.length * gap;
      const corner = (x, y, z = 0) => { const [px, py] = iso(x, y, z); return [ox + px, oy + py]; };
      const base = floorOf[site] = svg('g');
      floors.append(base);
      const floor = (list, fill) => base.append(svg('polygon', { points: points(list), fill }));
      floor([corner(0, h, -20), corner(w, h, -20), corner(w, h), corner(0, h)], '#141414');
      floor([corner(w, h, -20), corner(w, 0, -20), corner(w, 0), corner(w, h)], '#141414');
      floor([corner(0, 0), corner(w, 0), corner(w, h), corner(0, h)], '#faf8f5');
      // The office name runs along the front edge of its floor.
      const [sx, sy] = corner(0, h);
      base.append(svg('text', { transform: `matrix(.867 .5 0 1 ${sx + 4} ${sy + 52})`, class: 'site' }, site === hub ? 'Headquarters' : site.replace(/^BR/, 'Branch ')));
      rows.forEach((row, depth) => row.forEach((name, n) => {
        // The hub faces the branches, so its router stands at the front.
        const y = (site === hub ? rows.length - 1 - depth : depth) * gap + gap / 2;
        const x = (n + (wide - row.length) / 2) * CELL + CELL / 2;
        place[name] = { at: corner(x, y), order: oy + (x + y) * 23 };
      }));
    }
    for (const ends of links) {
      const [a, b] = ends.map(n => place[n].at);
      if (!crosses(ends)) { ground.append(line(a, b)); continue; }
      const branch = ends.find(n => siteOf[n] !== hub);
      const start = place[ends.find(n => n !== branch)].at, end = place[branch].at;
      const mid = [(start[0] + end[0]) / 2, Math.max(start[1], end[1]) + (tall ? 20 : 70)];
      curves[branch] = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [0, 1].map(k => (1 - t) ** 2 * start[k] + 2 * t * (1 - t) * mid[k] + t * t * end[k]); });
      cables[branch] = svg('g', { class: 'cable' }, svg('polyline', { points: points(curves[branch]), pathLength: 100 }), svg('polyline', { points: points(curves[branch]), class: 'core' }));
    }
    const sorted = [...data.devices].sort((a, b) => place[a.name].order - place[b.name].order);
    sorted.forEach((d, i) => {
      const [x, y] = place[d.name].at;
      const node = svg('g', { class: 'device', transform: `translate(${x} ${y})`, role: 'button', tabindex: 0, 'aria-label': `${d.name}, ${d.role}. Open config.` },
        svg('ellipse', { class: 'ring', rx: 52, ry: 30 }), svg('g', { class: 'body' }, ...drawDevice(d, i)),
        svg('text', { y: 36 }, d.name.replace(`${d.site}-`, '')), svg('text', { y: -62, class: 'mark' }));
      node.addEventListener('click', () => openConfig(d));
      node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openConfig(d); } });
      nodes[d.name] = node;
      items.append(node);
    });
    camera = svg('g', { class: 'camera' }, floors, ground, ...Object.values(cables), wires, items, traffic, sparks);
    picture.append(camera);
    $('world').replaceChildren(picture);
  }

  // Follow the drawn links through every stop.
  function trace(stops) {
    const names = [stops[0]];
    stops.slice(1).forEach((stop, i) => names.push(...shortest(links, stops[i], [stop]).slice(1)));
    const list = [place[names[0]].at];
    names.slice(1).forEach((name, i) => {
      const pair = [names[i], name];
      if (!crosses(pair)) { list.push(place[name].at); return; }
      const curve = curves[pair.find(n => siteOf[n] !== hub)];
      list.push(...(siteOf[pair[0]] === hub ? curve : [...curve].reverse()));
    });
    return list;
  }

  function flow(stops, kind) {
    const path = trace(stops);
    const steps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const length = steps.reduce((a, b) => a + b, 0);
    if (kind !== 'idle') wires.append(svg('polyline', { points: points(path), class: kind }));
    if (calm.matches) return;
    const count = Math.max(1, Math.round(length / (kind === 'bad' ? 60 : 190)));
    const dots = Array.from({ length: count }, (_, i) => {
      const dot = svg('circle', { r: kind === 'idle' ? 6 : 9, class: `dot ${kind}` });
      traffic.append(dot);
      return { dot, gone: (i / count) * length };
    });
    flows.push({ path, steps, length, dots, kind });
  }

  function tick(now) {
    const passed = Math.min(now - before, 60) / 1000;
    before = now;
    if (visible) for (const f of flows) for (const d of f.dots) {
      const moved = d.gone + passed * (f.kind === 'idle' ? 120 : 230);
      if (f.kind === 'bad' && moved >= f.length) ripple(f.path.at(-1), '#ff7a59', 46);
      d.gone = moved % f.length;
      let left = d.gone, i = 0;
      while (i < f.steps.length - 1 && left > f.steps[i]) left -= f.steps[i++];
      const part = f.steps[i] ? left / f.steps[i] : 0;
      const [a, b] = [f.path[i], f.path[i + 1]];
      d.dot.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * part} ${a[1] + (b[1] - a[1]) * part - 6})`);
      // Blocked packets swell and fade where they are stopped.
      const near = f.length - d.gone;
      d.dot.style.opacity = f.kind === 'bad' && near < 40 ? near / 40 : 1;
      d.dot.setAttribute('r', f.kind === 'bad' && near < 40 ? 9 + (40 - near) / 3 : f.kind === 'idle' ? 6 : 9);
    }
    requestAnimationFrame(tick);
  }

  // An oval wave on the floor.
  function ripple([cx, cy], colour, size = 90, delay = 0) {
    if (calm.matches || !visible || document.hidden) return;
    const ring = svg('ellipse', { cx, cy, rx: size, ry: size * 0.575, fill: 'none', stroke: colour, 'stroke-width': 6 });
    sparks.append(ring);
    ring.animate([{ transform: 'scale(.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 750, delay, easing: 'ease-out', fill: 'both' });
    setTimeout(() => ring.remove(), 760 + delay);
  }

  // Broken pieces that fly up and fall.
  function burst([x, y], colours, count = 22, power = 1) {
    if (calm.matches || !visible || document.hidden) return;
    for (let i = 0; i < count; i++) {
      const size = 4 + Math.random() * 9 * power;
      const bit = svg('rect', { x: x - size / 2, y: y - size / 2, width: size, height: size, fill: colours[i % colours.length], stroke: '#141414', 'stroke-width': 1.5 });
      const time = 700 + Math.random() * 600;
      const side = (Math.random() - 0.5) * 260 * power, up = (60 + Math.random() * 130) * power, turn = Math.random() * 720 - 360;
      sparks.append(bit);
      bit.animate([{ transform: 'none', easing: 'cubic-bezier(.1,.7,.5,1)' },
        { transform: `translate(${side * 0.6}px,${-up}px) rotate(${turn * 0.6}deg)`, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.5)' },
        { transform: `translate(${side}px,${60 * power}px) rotate(${turn}deg)`, opacity: 0 }],
      { duration: time, fill: 'both' });
      setTimeout(() => bit.remove(), time);
    }
  }

  function shake() {
    if (calm.matches) return;
    picture.animate([0, -9, 8, -6, 4, 0].map((x, i) => ({ transform: `translate(${x}px,${i % 2 ? 5 : -3}px)` })), { duration: 420 });
  }

  // Move in on the part of the network that the step is about.
  function aim(scene) {
    const { down = [], cut = [], alert = [], good = [], bad = [] } = scene || {};
    const spots = [...[...down, ...cut, ...alert].map(n => place[n].at), ...cut.flatMap(n => curves[n]), ...[...good, ...bad].flatMap(trace)];
    let zoom = 1, x = 0, y = 0;
    if (spots.length) {
      const [xs, ys] = [0, 1].map(k => spots.map(p => p[k]));
      const [left, right, top, bottom] = [Math.min(...xs) - 110, Math.max(...xs) + 110, Math.min(...ys) - 110, Math.max(...ys) + 90];
      zoom = Math.max(1, Math.min(1.75, view[2] / (right - left), view[3] / (bottom - top)));
      if (zoom > 1) {
        const slide = (near, far, start, size) => Math.min(start * (1 - zoom), Math.max((start + size) * (1 - zoom), start + size / 2 - zoom * (near + far) / 2));
        x = slide(left, right, view[0], view[2]);
        y = slide(top, bottom, view[1], view[3]);
      }
    }
    camera.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    document.querySelector('.title').classList.toggle('away', Boolean(scene) && !narrow.matches);
  }

  // Sparks keep jumping from a cut cable.
  setInterval(() => {
    for (const name of current?.cut || []) for (const part of [0.34, 0.66]) {
      const spot = curves[name][Math.round(part * 24)];
      if (Math.random() < 0.6) burst(spot, ['#ffe27a', '#fff'], 5, 0.4);
    }
  }, 700);

  // The network builds itself once when the page opens.
  function assemble() {
    if (calm.matches) return;
    const drop = 'cubic-bezier(.2,1.5,.45,1)';
    data.sites.forEach((site, i) => floorOf[site].animate([{ transform: 'translateY(140px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: i * 140, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
    data.devices.forEach((d, i) => {
      const wait = 480 + data.sites.indexOf(d.site) * 160 + i * 45;
      nodes[d.name].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: wait, fill: 'backwards' });
      nodes[d.name].querySelector('.body').animate([{ transform: 'translateY(-190px)' }, { transform: 'none' }], { duration: 560, delay: wait, easing: drop, fill: 'backwards' });
    });
    for (const cable of Object.values(cables)) {
      cable.firstChild.animate([{ strokeDasharray: '0 100', opacity: 0 }, { opacity: 1, offset: 0.05 }, { strokeDasharray: '100 0', opacity: 1 }], { duration: 800, delay: 1500, easing: 'ease-in-out', fill: 'backwards' });
      cable.lastChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 2200, fill: 'backwards' });
    }
    for (const part of [picture.querySelector('.ground'), traffic]) part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: part === traffic ? 2300 : 1300, fill: 'backwards' });
  }

  let current = null;
  function show(scene) {
    const old = current || {};
    current = scene;
    flows = [];
    wires.replaceChildren();
    traffic.replaceChildren();
    const { down = [], cut = [], alert = [], good = [], bad = [] } = scene || {};
    for (const [name, node] of Object.entries(nodes)) {
      node.classList.toggle('down', down.includes(name));
      node.classList.toggle('alert', alert.includes(name));
      node.querySelector('.mark').textContent = down.includes(name) ? 'OFF' : alert.includes(name) ? '!' : '';
    }
    for (const [name, cable] of Object.entries(cables)) cable.classList.toggle('cut', cut.includes(name));
    aim(scene);
    const fresh = (now, then = []) => now.filter(n => !then.includes(n));
    for (const name of fresh(down, old.down)) { burst(place[name].at, ['#ff7a59', '#c2452a', '#fff'], 34, 1.1); shake(); }
    for (const name of fresh(cut, old.cut)) { burst(curves[name][12], ['#141414', '#ffe27a', '#ff7a59'], 30); shake(); }
    for (const name of fresh(alert, old.alert)) [0, 220, 440].forEach(wait => ripple(place[name].at, '#ff7a59', 150, wait));
    for (const name of [...fresh(old.down || [], down), ...fresh(old.cut || [], cut)]) [0, 200].forEach(wait => ripple(place[name].at, '#3ddc84', 150, wait));
    if (scene) { good.forEach(f => flow(f, 'good')); bad.forEach(f => flow(f, 'bad')); return; }
    // Everyday traffic: the first PC in each branch talks to each server.
    const servers = data.devices.filter(d => d.site === hub && /server/i.test(d.role)).map(d => d.name);
    const wall = data.devices.find(d => d.kind === 'firewall').name;
    const zone = name => data.devices.find(d => d.name === name).vlan;
    const outside = data.vlans.find(v => v.name === 'DMZ');
    servers.forEach((s, i) => {
      const pc = data.devices.filter(d => d.site === branches[i % branches.length] && /PC/.test(d.role))[i % 3].name;
      flow(String(zone(s)) === String(outside.id) ? [pc, wall, s] : [pc, s], 'idle');
    });
  }

  build();
  show(null);
  assemble();
  $('scene').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || calm.matches) return;
    picture.style.translate = `${(0.5 - e.clientX / innerWidth) * 26}px ${(0.5 - e.clientY / innerHeight) * 16}px`;
  });
  narrow.addEventListener('change', () => { build(); show(current); });
  calm.addEventListener('change', () => show(current));
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe($('world'));
  requestAnimationFrame(tick);
  return show;
}

function disasters(data, show) {
  let timer;
  const buttons = data.stories.map((story, i) => {
    const button = el('button', { type: 'button' }, story.button);
    button.addEventListener('click', () => {
      play(story, 0, !calm.matches);
      if (narrow.matches) $('world').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
    });
    return button;
  });
  $('disasters').append(...buttons);

  function rest() {
    clearTimeout(timer);
    buttons.forEach(b => b.setAttribute('aria-pressed', false));
    show(null);
    $('telling').replaceChildren(el('h3', {}, 'All quiet.'), el('p', {}, 'Traffic is moving between the offices. Break something, or select a device to read its config.'));
    $('log').replaceChildren();
  }

  function play(story, index, running) {
    clearTimeout(timer);
    const step = story.steps[index];
    const last = index === story.steps.length - 1;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', data.stories[i] === story));
    show(step.scene);
    const control = (label, action, off = false) => {
      const button = el('button', { type: 'button', disabled: off }, label);
      button.addEventListener('click', () => {
        action();
        const again = [...$('telling').querySelectorAll('button:enabled')];
        (again.find(b => b.textContent === label) || again.at(-1) || buttons[0]).focus({ preventScroll: true });
      });
      return button;
    };
    $('telling').replaceChildren(
      el('div', { className: 'progress' }, ...story.steps.map((_, i) => el('i', { className: i < index ? 'done' : i === index ? (running ? 'now' : 'done') : '' }))),
      el('h3', {}, step.title), el('p', {}, step.text),
      el('div', { className: 'controls' }, control('Back', () => play(story, index - 1, false), !index),
        running && !last ? control('Pause', () => play(story, index, false)) : null,
        control('Next', () => play(story, index + 1, false), last), control('Fix it', rest)));
    $('log').replaceChildren(el('b', {}, `Saved output of ${step.check}`), ...step.lines.map((text, i) => el('code', { style: `animation-delay:${i * 0.12}s` }, text)));
    if (running && !last) timer = setTimeout(() => play(story, index + 1, true), 7000);
  }
  rest();
}

function story(data) {
  const passed = data.live_checks.filter(c => c.result?.startsWith('Pass')).length;
  const total = data.live_checks.length;
  const waiting = data.live_checks.filter(c => !c.result).length;
  $('intro').textContent = `I built ${data.devices.length} devices in ${data.sites.length} offices, then cut cables, stopped a firewall and attacked it. See what really happened.`;
  $('score').textContent = `${passed} of ${total} passed.` + (waiting ? ` ${waiting} still to run.` : '');
  $('numbers').append(...[[data.devices.length, 'devices'], [data.vlans.length, 'separate networks'], [data.tunnels.length, 'encrypted tunnels'], [passed, `of ${total} live checks passed`]]
    .map(([n, label]) => el('div', {}, el('strong', {}, String(n)), label)));
}

function reach(data) {
  const name = v => `${v.site} ${v.name}`;
  const label = v => `${v.site} VLAN ${v.id} ${v.name} (${v.subnet})`;
  const words = { allowed: 'Yes.', partly: 'Partly.', blocked: 'No.', same: 'Same network.' };
  const tunnelOf = (a, b) => data.tunnels.find(t => t.ends.some(e => e.device === a) && t.ends.some(e => e.device === b));
  const routed = new Set(data.devices.filter(d => ['router', 'layer3', 'firewall'].includes(d.kind)).map(d => d.name));
  const links = data.links.map(l => l.ends).filter(ends => ends.every(n => routed.has(n)));
  const owners = v => v.owner.split(' + ');
  const ruleFor = (from, to) => from === to ? { result: 'same', text: 'No access rule applies.' } :
    data.policy.find(r => [name(from), '*'].includes(r.from) && [name(to), '*'].includes(r.to));
  const cells = [];
  $('matrix').style.setProperty('--n', data.vlans.length);
  $('matrix').append(el('span'), ...data.vlans.map(v => el('span', { className: 'column' }, name(v))));
  data.vlans.forEach((from, f) => {
    $('matrix').append(el('span', { className: 'row' }, name(from)));
    data.vlans.forEach((to, t) => {
      // The lists beside the grid do the same job for keyboards and screen readers.
      const cell = el('button', { type: 'button', tabIndex: -1, ariaHidden: 'true', className: ruleFor(from, to).result, title: `${name(from)} to ${name(to)}` });
      cell.addEventListener('click', () => { $('from').value = f; $('to').value = t; draw(); });
      cells.push(cell);
      $('matrix').append(cell);
    });
  });
  for (const id of ['from', 'to']) {
    $(id).append(...data.vlans.map((v, i) => el('option', { value: i }, label(v))));
    $(id).addEventListener('change', draw);
  }
  $('from').value = data.vlans.findIndex(v => v.name === 'Guest');
  $('to').value = data.vlans.findIndex(v => v.name === 'Management');
  let ready = false;
  function draw() {
    const [f, t] = [Number($('from').value), Number($('to').value)];
    const from = data.vlans[f], to = data.vlans[t], rule = ruleFor(from, to);
    cells.forEach((cell, i) => {
      const [row, column] = [Math.floor(i / data.vlans.length), i % data.vlans.length];
      cell.classList.toggle('picked', row === f && column === t);
      cell.classList.toggle('near', (row === f && column < t) || (column === t && row < f));
    });
    const hops = [`Start in ${label(from)}`];
    if (from === to) hops.push('The switch delivers it without a router.');
    else {
      hops.push(`Gateway ${from.gateway} on ${from.owner}`);
      if (rule.result === 'blocked') hops.push(`Stopped by the access rules on ${from.owner}`);
      else {
        const path = shortest(links, owners(from)[0], owners(to));
        path.slice(1).forEach((device, i) => {
          const tunnel = tunnelOf(path[i], device);
          const shown = owners(to).includes(device) ? to.owner : device;
          hops.push(tunnel ? `Across the IPsec tunnel to ${shown} (${tunnel.ends.find(e => e.device === device).address})` : `Routed to ${shown}`);
        });
        hops.push(`Delivered to ${label(to)}`);
      }
    }
    const check = data.live_checks.find(c => c.id === rule.check && c.result);
    $('verdict').className = rule.result;
    $('verdict').replaceChildren(el('strong', {}, words[rule.result]), el('p', {}, rule.text),
      el('p', { className: 'fine' }, rule.result === 'same' ? '' : check ? `Tested in ${check.id}: ${check.check}` : 'From the design. I have no separate test for this one.'));
    $('hops').replaceChildren(...hops.map(h => el('li', {}, h)));
    if (!ready || calm.matches) return;
    const word = $('verdict').firstChild;
    word.animate(rule.result === 'blocked' ? [0, -16, 14, -9, 5, 0].map(x => ({ transform: `translateX(${x}px)` })) :
      [{ transform: 'scale(.4) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: rule.result === 'blocked' ? 'linear' : 'cubic-bezier(.2,1.7,.4,1)' });
    [...$('hops').children].forEach((hop, i) => hop.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: 120 + i * 110, easing: 'ease-out', fill: 'backwards' }));
  }
  draw();
  ready = true;
}

function proof(data) {
  for (const stage of new Set(data.live_checks.map(c => c.stage))) {
    const rows = data.live_checks.filter(c => c.stage === stage);
    $('wall').append(el('h3', {}, stage.replace(/^Stage \d+: /, '')), el('div', { className: 'tiles' }, ...rows.map(c => {
      const good = c.result?.startsWith('Pass');
      const tile = el('button', { type: 'button', className: good ? 'pass' : 'open' }, el('b', {}, c.id), el('span', {}, c.check), el('em', {}, good ? 'Pass' : c.result ? 'Did not pass' : 'Not run'));
      tile.addEventListener('click', () => openReader(`${c.id}: ${c.check}`, `Command: ${plain(c.command)}. Good output: ${plain(c.expect)}.`,
        c.log ? `data/evidence/${c.log}` : null, c.log ? '[Could not load the saved output]' : c.text || '[FILL FROM RUN]'));
      return tile;
    })));
  }
  $('paper').append(...data.design_checks.map(c => el('li', {}, el('b', {}, c.result), ` ${c.check}. ${c.detail}`)));
}

function racks(data) {
  $('racks').append(...data.sites.map(site => el('div', { className: 'rack' }, el('h3', {}, site), ...data.devices.filter(d => d.site === site).map((d, i) => {
    const unit = el('button', { type: 'button' }, el('i', { style: `animation-delay:${(i * 0.37) % 2}s` }), el('b', {}, d.name), el('span', {}, d.role));
    unit.addEventListener('click', () => openConfig(d));
    return unit;
  }))));
  $('tunnels').append(...data.tunnels.map(t => el('div', { className: 'tunnel' },
    ...t.ends.map(e => el('div', {}, el('b', {}, e.device), el('span', {}, `Outside ${e.wan}`), el('span', {}, `Inside ${e.address}`), el('span', {}, `Networks ${e.subnets.join(', ')}`))),
    el('p', {}, t.checks.map(id => data.live_checks.find(c => c.id === id)).map(c => `${c.check}: ${c.result ? c.text.split(/[.,]/)[0] : 'not run'}`).join('. ') + '.'))));
}

// Headings rise word by word. The text itself stays the same.
function splitWords(heading) {
  const words = heading.textContent.trim().split(/\s+/);
  heading.replaceChildren(...words.flatMap((word, i) => [i ? ' ' : '', el('span', { className: 'word' }, el('span', {}, word))]));
  return [...heading.querySelectorAll('.word > span')];
}

function motion() {
  addEventListener('scroll', () => {
    const room = document.documentElement.scrollHeight - innerHeight;
    $('progress').style.setProperty('--p', room > 0 ? Math.min(1, scrollY / room) : 0);
  }, { passive: true });
  if (calm.matches) return;

  const spring = 'cubic-bezier(.2,1.4,.4,1)', smooth = 'cubic-bezier(.2,.8,.2,1)';
  const jobs = new Map();
  // Checks positions directly, so nothing stays hidden after a jump down the page.
  const look = () => {
    for (const [holder, play] of jobs) if (holder.getBoundingClientRect().top < innerHeight * 0.92) {
      jobs.delete(holder);
      play();
    }
    if (!jobs.size) clearInterval(timer);
  };
  const timer = setInterval(look, 200);
  addEventListener('scroll', look, { passive: true });
  // Hide the parts, then play them in when their holder comes into view.
  function enter(holder, parts, from, gap, options = {}) {
    if (!holder || !parts.length) return;
    parts.forEach(p => p.classList.add('waiting'));
    jobs.set(holder, () => {
      parts.forEach((part, i) => {
        part.classList.remove('waiting');
        part.animate([{ ...from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: smooth, delay: typeof gap === 'function' ? gap(i) : i * gap, fill: 'backwards', ...options });
      });
      options.also?.();
    });
  }

  const words = splitWords(document.querySelector('h1'));
  words.forEach((w, i) => w.animate([{ transform: 'translateY(115%) rotate(6deg)' }, { transform: 'none' }], { duration: 800, delay: 150 + i * 110, easing: smooth, fill: 'backwards' }));
  document.querySelectorAll('section > h2').forEach(h => enter(h, splitWords(h), { transform: 'translateY(115%) rotate(6deg)' }, 90, { duration: 750 }));

  const totals = [...$('numbers').querySelectorAll('strong')];
  enter($('numbers'), [...$('numbers').children], { transform: 'translateY(60px)' }, 110, { also: () => totals.forEach(node => {
    const end = Number(node.textContent), start = performance.now();
    let done = false;
    setTimeout(() => { done = true; node.textContent = end; }, 1600);
    const count = now => {
      if (done) return;
      const part = Math.min(1, Math.max(0, (now - start) / 1300));
      node.textContent = Math.round(end * (1 - (1 - part) ** 3));
      if (part < 1) requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  }) });
  document.querySelectorAll('dl dt').forEach(dt => {
    enter(dt, [dt], { transform: 'translateX(-70px)' }, 0);
    enter(dt.nextElementSibling, [dt.nextElementSibling], { transform: 'translateX(70px)' }, 0, { delay: 80 });
  });
  const cells = [...$('matrix').querySelectorAll('button')], size = Math.sqrt(cells.length);
  enter($('matrix'), cells, { transform: 'scale(0) rotate(90deg)' }, i => (Math.floor(i / size) + i % size) * 45, { duration: 450, easing: spring });
  document.querySelectorAll('.tiles').forEach(row => enter(row, [...row.children], { transform: 'perspective(700px) rotateX(-95deg)' }, 45, { duration: 520, easing: spring }));
  document.querySelectorAll('.rack').forEach((rack, i) => {
    enter(rack, [...rack.querySelectorAll('button')], { transform: `translateX(${i % 2 ? 110 : -110}%)` }, 75, { duration: 480 });
  });
  document.querySelectorAll('.tunnel').forEach(t => enter(t, [...t.querySelectorAll('div')], { transform: 'scale(.8)' }, 160, { easing: spring }));
  enter($('decision-list'), [...$('decision-list').children], { transform: 'translateX(320px) rotate(7deg)' }, 100, { duration: 800 });
  [...$('steps').children].forEach(step => enter(step, [step], { transform: 'translateY(50px)' }, 0));
}

readText('data/network-data.json').then(JSON.parse).then(data => {
  story(data);
  disasters(data, world(data));
  for (const view of [reach, proof, racks]) view(data);
  $('decision-list').append(...data.decisions.map(d => el('article', {}, el('h3', {}, d.title), el('p', {}, plain(d.text)))));
  $('steps').append(...data.build_steps.map(step => el('li', {}, plain(step))));
  motion();
}).catch(error => {
  console.error(error);
  $('intro').textContent = 'I could not load the design data. Open this page through a web server, not as a file.';
});
