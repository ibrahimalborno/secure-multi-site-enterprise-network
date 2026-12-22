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

let typing;
async function openReader(title, note, path, fallback, typed) {
  clearInterval(typing);
  $('reader-title').textContent = title;
  $('reader-note').textContent = note;
  $('reader-text').textContent = path ? 'Loading.' : fallback;
  $('reader').showModal();
  $('reader-text').scrollTop = 0;
  if (!path) return;
  const text = await readText(path).catch(() => fallback);
  if ($('reader-title').textContent !== title) return;
  $('reader-text').textContent = text;
  if (typed && !calm.matches) typeOut(text);
}

// Saved output prints itself like a terminal. A click or key press shows it all.
function typeOut(text) {
  const box = $('reader-text'), dialog = $('reader'), start = performance.now(), time = Math.min(2200, 500 + text.length * 0.7);
  const stop = () => {
    clearInterval(typing);
    box.textContent = text;
    box.classList.remove('typing');
    dialog.removeEventListener('pointerdown', stop);
    dialog.removeEventListener('keydown', stop);
  };
  box.classList.add('typing');
  box.textContent = '';
  dialog.addEventListener('pointerdown', stop);
  dialog.addEventListener('keydown', stop);
  typing = setInterval(() => {
    const part = (performance.now() - start) / time;
    if (part >= 1 || !dialog.open) return stop();
    box.textContent = text.slice(0, Math.ceil(text.length * part));
  }, 30);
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
  let picture, wires, traffic, flows = [], visible = true, before = 0;

  function build() {
    const tall = narrow.matches;
    const origin = tall ? { [hub]: [375, 75], [branches[0]]: [190, 640], [branches[1]]: [560, 850] } :
      { [hub]: [860, 72], [branches[0]]: [300, 455], [branches[1]]: [1140, 480] };
    picture = svg('svg', { viewBox: tall ? '-75 20 890 1200' : '40 0 1360 785', preserveAspectRatio: tall ? 'xMidYMid' : 'xMaxYMid', role: 'group', 'aria-label': 'The network. Select a device to read its config.' });
    const floors = svg('g'), ground = svg('g', { class: 'ground' }), items = svg('g');
    wires = svg('g', { class: 'wires' });
    traffic = svg('g');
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
      const floor = (list, fill) => floors.append(svg('polygon', { points: points(list), fill }));
      floor([corner(0, h, -20), corner(w, h, -20), corner(w, h), corner(0, h)], '#141414');
      floor([corner(w, h, -20), corner(w, 0, -20), corner(w, 0), corner(w, h)], '#141414');
      floor([corner(0, 0), corner(w, 0), corner(w, h), corner(0, h)], '#faf8f5');
      // The office name runs along the front edge of its floor.
      const [sx, sy] = corner(0, h);
      floors.append(svg('text', { transform: `matrix(.867 .5 0 1 ${sx + 4} ${sy + 52})`, class: 'site' }, site === hub ? 'Headquarters' : site.replace(/^BR/, 'Branch ')));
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
    picture.append(floors, ground, ...Object.values(cables), wires, items, traffic);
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
      d.gone = (d.gone + passed * (f.kind === 'idle' ? 120 : 230)) % f.length;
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

  let current = null;
  function show(scene) {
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
    picture.classList.toggle('busy', Boolean(scene));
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
      const cell = el('button', { type: 'button', tabIndex: -1, ariaHidden: 'true', className: ruleFor(from, to).result, });
      cell.dataset.tag = `${name(from)} to ${name(to)}`;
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
        c.log ? `data/evidence/${c.log}` : null, c.log ? '[Could not load the saved output]' : c.text || '[FILL FROM RUN]', true));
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

// Small moving drawings for the decision cards, matched by title.
const mover = (path, time, start = 0, extra = '') => `<g class="mover">${extra || '<circle r="7" class="pop"/>'}<animateMotion dur="${time}s" begin="-${start}s" repeatCount="indefinite" path="${path}"/></g>`;
const box = (x, y, w, h, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" ${more}/>`;
const cycle = (values, time, name = 'opacity') => `<animate attributeName="${name}" values="${values}" dur="${time}s" repeatCount="indefinite" calcMode="discrete"/>`;
const wall = (x, more = '') => `<g>${box(x, 45, 44, 70, 'class="solid"')}<path class="cut" d="M${x} 68h44M${x} 92h44M${x + 22} 45v23M${x + 12} 68v24M${x + 30} 92v23"/>${more}</g>`;
const drawings = [
  ['VLANs', () => [30, 62, 94, 126].map((y, i) => `<path d="M20 ${y}H300"/>${mover(`M20 ${y}H300`, 3 + i * 0.7, i)}${mover(`M20 ${y}H300`, 3 + i * 0.7, i + 1.8)}`).join('')],
  ['Inter-VLAN', () => `<path d="M20 36H130M20 80H130M20 124H130M190 36H300M190 80H300M190 124H300"/>${mover('M20 36H130L190 124H300', 3)}${mover('M20 124H130L190 80H300', 3, 1)}${mover('M20 80H130L190 36H300', 3, 2)}${box(126, 20, 68, 120, 'class="solid"')}`],
  ['access rules', () => `<path d="M20 50H300M20 112H150"/><path class="thick" d="M168 14V34M168 66V146"/>${mover('M20 50H300', 2.6)}${mover('M20 112H150H20', 2.6, 0.6)}`],
  ['DHCP', () => `<path d="M92 80H222"/>${box(24, 48, 66, 46)}<path d="M14 106H100"/>${box(226, 28, 62, 104, 'class="solid"')}<path class="cut" d="M240 52h34M240 72h34M240 92h34"/>${mover('M104 80H212V80H104', 3.4, 0, `<circle r="17" class="pop"/><text class="tag" y="6">?${cycle('1;0', 3.4)}</text><text class="tag" y="6">IP${cycle('0;1', 3.4)}</text>`)}`],
  ['File sharing', () => `<path class="solid" d="M24 44h40l12 14h52v74H24z"/>${box(218, 48, 72, 50)}<path d="M206 112H302"/>${mover('M76 84C130 20 190 20 254 72', 2.8, 0, '<path class="page" d="M-13-17H6L13-9V17H-13zM-6-3H6M-6 5H6"/>')}`],
  ['high availability', () => `<path d="M20 80H70M250 80H300M70 80L110 80M70 80L70 80"/>${wall(98, cycle('1;1;.18;.18;1', 6))}${wall(182, cycle('.45;.45;1;1;.45', 6))}<path class="line" d="M20 80H98M142 80C160 80 160 24 204 24S250 80 300 80">${cycle('1;1;0;0;1', 6)}</path><path class="line" d="M20 80C60 80 70 136 120 136S160 80 182 80M226 80H300">${cycle('0;0;1;1;0', 6)}</path>`],
  ['VPNs', () => `<path class="tube" d="M160 40L62 118M160 40L258 118"/>${mover('M62 118L160 40L62 118', 3.2)}${mover('M258 118L160 40L258 118', 3.2, 1.4)}${[[160, 40], [62, 118], [258, 118]].map(([x, y]) => box(x - 30, y - 20, 60, 40, 'class="solid"')).join('')}`],
  ['IP plan', () => `<text class="ip" x="160" y="94">10.<tspan class="octet">10</tspan>.20.0${cycle('1;0;0', 4.5)}</text><text class="ip" x="160" y="94" opacity="0">10.<tspan class="octet">20</tspan>.20.0${cycle('0;1;0', 4.5)}</text><text class="ip" x="160" y="94" opacity="0">10.<tspan class="octet">30</tspan>.20.0${cycle('0;0;1', 4.5)}</text>`],
  ['Linux build', () => `${box(58, 10, 204, 140)}${Array.from({ length: 21 }, (_, i) => `<rect class="${i % 5 ? 'solid' : 'pop'}" x="${74 + (i % 7) * 25}" y="${32 + Math.floor(i / 7) * 36}" width="19" height="26" rx="3">${`<animate attributeName="opacity" values="1;.25;1" dur="2.4s" begin="-${((i * 0.37) % 2.4).toFixed(2)}s" repeatCount="indefinite"/>`}</rect>`).join('')}`],
  ['Monitoring', () => `<path d="M20 92H90L104 60L122 122L138 92H190L202 22L222 138L236 92H300"/><circle cx="202" cy="22" r="7" class="pop"/><circle cx="202" cy="22" r="9" class="ringing"><animate attributeName="r" values="9;26" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.6s" repeatCount="indefinite"/></circle>${mover('M20 0H300', 3.2, 0, '<path class="scan" d="M0 12V148"/>')}`],
  ['Left out', () => `<g class="ghost">${box(26, 54, 70, 52)}${box(224, 14, 70, 52)}${box(224, 94, 70, 52)}<path d="M96 72L224 40M96 88L224 120"/><animate attributeName="stroke-dashoffset" values="0;-28" dur="1.6s" repeatCount="indefinite"/></g>`],
];
const pictures = [];
function drawing(title) {
  const found = drawings.find(([key]) => title.includes(key));
  if (!found) return '';
  const holder = el('div', { className: 'picture', ariaHidden: 'true', innerHTML: `<svg viewBox="0 0 320 160">${found[1]()}</svg>` });
  if (calm.matches) holder.querySelectorAll('.mover,animate').forEach(part => part.remove());
  pictures.push(holder.firstChild);
  return holder;
}

// A small line of facts above each section, taken from the data.
function captions(data) {
  const done = data.live_checks.filter(c => c.result?.startsWith('Pass')).length;
  const lines = {
    story: ['The story', data.sites.join(' / '), `${data.sites.length} offices`],
    reach: ['Access rules', `${data.vlans.length} networks`, `${data.vlans.length * (data.vlans.length - 1)} routes`],
    proof: ['Live checks', 'Saved output', `${done} / ${data.live_checks.length}`],
    devices: ['Devices', data.sites.join(' / '), `${data.devices.length} configs`],
    decisions: ['Decisions', 'Scroll sideways', `${data.decisions.length} cards`],
    replicate: ['Build guide', 'Free tools', `${data.build_steps.length} steps`],
  };
  for (const [id, parts] of Object.entries(lines)) $(id).prepend(el('div', { className: 'caption' }, ...parts.map(part => el('span', {}, part))));
}

function ticker() {
  const words = $('tools').textContent.replace(/\.$/, '').split(/, | and (?=\S+$)/);
  $('ticker').append(...[0, 1].map(() => el('div', {}, ...words.map(word => el('span', {}, word)))));
}

// The decision cards sit on the rim of a big wheel that turns slowly by itself.
function wheel() {
  if (calm.matches) return;
  const list = $('decision-list'), cards = [...list.children], count = cards.length, STEP = 14, SLOW = 1 / 11;
  const rad = degrees => degrees * Math.PI / 180;
  const rim = el('div', { className: 'rim', ariaHidden: 'true', innerHTML: '<svg><circle class="track"/><circle class="dots"/></svg>' });
  const button = (text, label, action) => { const b = el('button', { type: 'button', ariaLabel: label }, text); b.addEventListener('click', action); return b; };
  let turn = 0, speed = 0, goal = null, held = false, over = false, stopped = false, seen = false, last = 0, radius = 0, width = 0;
  const go = to => { goal = to; speed = 0; };
  const play = button('Pause', 'Pause the wheel', () => {
    stopped = !stopped;
    play.textContent = stopped ? 'Play' : 'Pause';
    play.ariaLabel = `${play.textContent} the wheel`;
  });
  list.classList.add('wheel');
  list.ariaLabel = 'Design decisions on a wheel. Use the left and right arrow keys to turn it.';
  list.append(rim);
  list.after(el('div', { className: 'spin' }, button('Back', 'Previous card', () => go(Math.round(goal ?? turn) - 1)), play, button('Next', 'Next card', () => go(Math.round(goal ?? turn) + 1))));
  $('decisions').querySelector('.caption').children[1].textContent = 'Drag to spin';

  const place = () => {
    cards.forEach((card, i) => {
      const away = ((i - turn + count / 2) % count + count) % count - count / 2, angle = away * STEP;
      card.style.transform = `translate(${radius * Math.sin(rad(angle))}px, ${radius * (1 - Math.cos(rad(angle)))}px) rotate(${angle}deg) ${card.tilt || ''}`;
      card.style.zIndex = 20 - Math.round(Math.abs(away) * 2);
      card.away = away;
    });
    rim.style.transform = `rotate(${-turn * STEP}deg)`;
  };
  const measure = () => {
    cards.forEach(card => { card.style.height = ''; });
    const tall = Math.max(...cards.map(card => card.offsetHeight));
    // Far enough out that the bottom corners of two neighbours never touch.
    radius = (cards[0].offsetWidth + 18) / (2 * Math.tan(rad(STEP / 2))) + tall / 2;
    width = radius * Math.sin(rad(STEP));
    cards.forEach(card => { card.style.height = `${tall}px`; });
    list.style.height = `${tall + 100}px`;
    const inner = radius - tall / 2 - 40;
    Object.assign(rim.style, { width: `${inner * 2 + 40}px`, height: `${inner * 2 + 40}px`, top: `${24 + tall + 20}px`, marginLeft: `${-inner - 20}px` });
    for (const circle of rim.querySelectorAll('circle')) for (const [key, value] of [['cx', inner + 20], ['cy', inner + 20], ['r', inner]]) circle.setAttribute(key, value);
    rim.querySelector('.dots').setAttribute('stroke-dasharray', `0 ${2 * Math.PI * inner / 100}`);
    place();
  };
  const frame = now => {
    const passed = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const { top, bottom } = list.getBoundingClientRect();
    if (bottom > 0 && top < innerHeight) {
      // A push when it first comes into view, then it settles to its slow turn.
      if (!seen) { seen = true; speed = 2.6; }
      if (goal !== null) {
        turn += (goal - turn) * Math.min(1, passed * 7);
        if (Math.abs(goal - turn) < 0.002) { turn = goal; goal = null; }
      } else if (!held) {
        const wanted = stopped || over ? 0 : SLOW;
        speed += (wanted - speed) * Math.min(1, passed * 2.2);
        turn += speed * passed;
      }
      place();
    }
    requestAnimationFrame(frame);
  };

  let startX = 0, startTurn = 0, moved = 0, trail = [];
  list.addEventListener('pointerdown', e => {
    if (e.button) return;
    held = true; goal = null; speed = 0; moved = 0;
    startX = e.clientX; startTurn = turn; trail = [[e.timeStamp, turn]];
  });
  addEventListener('pointermove', e => {
    if (!held) return;
    moved = Math.max(moved, Math.abs(e.clientX - startX));
    turn = startTurn - (e.clientX - startX) / width;
    trail = [...trail.slice(-5), [e.timeStamp, turn]];
  });
  const drop = e => {
    if (!held) return;
    held = false;
    const [[t0, a], [t1, b]] = [trail[0], trail.at(-1)];
    if (moved > 6 && e.timeStamp - t1 < 80 && t1 > t0) speed = Math.max(-5, Math.min(5, (b - a) / (t1 - t0) * 1000));
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  list.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    goal = null;
    turn += e.deltaX / width;
  }, { passive: false });
  list.addEventListener('keydown', e => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!way) return;
    e.preventDefault();
    go(Math.round(goal ?? turn) + way);
  });
  for (const card of cards) {
    card.addEventListener('click', () => { if (moved <= 6) go(turn + card.away); });
    card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') over = true; });
    card.addEventListener('pointerleave', () => { over = false; card.tilt = ''; });
    card.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || held) return;
      const { left, top, width: w, height: h } = card.getBoundingClientRect();
      card.tilt = `perspective(900px) rotateX(${(0.5 - (e.clientY - top) / h) * 7}deg) rotateY(${((e.clientX - left) / w - 0.5) * 9}deg)`;
    });
  }
  measure();
  addEventListener('resize', measure);
  requestAnimationFrame(frame);
}

// A label follows the mouse over anything that opens.
function cursor() {
  if (!matchMedia('(hover: hover)').matches) return;
  const tag = el('div', { className: 'tag-along', ariaHidden: 'true' });
  document.body.append(tag);
  document.addEventListener('pointermove', e => {
    const over = e.pointerType === 'mouse' && e.target.closest?.('.tiles button,.rack button,.matrix button');
    tag.classList.toggle('on', Boolean(over));
    if (!over) return;
    tag.textContent = over.dataset.tag || (over.closest('.rack') ? 'Read the config' : 'Read the output');
    const left = Math.min(e.clientX + 16, innerWidth - tag.offsetWidth - 8);
    tag.style.translate = `${left}px ${e.clientY + 20}px`;
  });
  addEventListener('scroll', () => tag.classList.remove('on'), { passive: true });
}

// Menu links cover the page, jump, then uncover the new section.
function transitions() {
  const cover = el('div', { className: 'cover', ariaHidden: 'true' }, ...Array.from({ length: 6 }, () => el('i')), el('b'));
  document.body.append(cover);
  const panels = [...cover.querySelectorAll('i')], label = cover.lastChild;
  const wait = time => new Promise(done => setTimeout(done, time));
  let busy = false;
  document.addEventListener('click', async e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || calm.matches) return;
    const target = document.querySelector(link.hash || null);
    if (!target) return;
    e.preventDefault();
    if (busy) return;
    busy = true;
    label.textContent = link.textContent;
    cover.classList.add('on');
    const slide = (from, to) => panels.forEach((panel, i) => panel.animate([{ transform: `translateY(${from})` }, { transform: `translateY(${to})` }], { duration: 340, delay: i * 35, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' }));
    slide('101%', '0');
    label.animate([{ transform: 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: 200, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
    await wait(620);
    history.pushState(null, '', link.hash);
    target.scrollIntoView({ behavior: 'instant' });
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    slide('0', '-101%');
    label.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-60px)', opacity: 0 }], { duration: 220, fill: 'both' });
    await wait(540);
    cover.classList.remove('on');
    busy = false;
  });
}

// The menu follows along once the top of the page is out of view.
function dock() {
  const stage = document.querySelector('.stage');
  const bar = el('nav', { className: 'dock', ariaLabel: 'Page sections', inert: true }, el('i'),
    ...[...document.querySelectorAll('header nav a')].map(a => el('a', { href: a.getAttribute('href') }, a.textContent)));
  document.body.append(bar);
  const links = [...bar.querySelectorAll('a')], marker = bar.firstChild;
  let now = null;
  const update = () => {
    const shown = stage.getBoundingClientRect().bottom < 40;
    bar.classList.toggle('shown', shown);
    bar.inert = !shown;
    let active = links[0];
    for (const link of links) if (document.querySelector(link.getAttribute('href')).getBoundingClientRect().top < innerHeight * 0.4) active = link;
    if (active === now) return;
    now = active;
    links.forEach(link => link === active ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));
    marker.style.width = `${active.offsetWidth}px`;
    marker.style.transform = `translateX(${active.offsetLeft}px)`;
    bar.scrollTo({ left: active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { now = null; update(); });
  update();
}

// Headings rise word by word. The text itself stays the same.
function splitWords(heading) {
  const words = heading.textContent.trim().split(/\s+/);
  heading.replaceChildren(...words.flatMap((word, i) => [i ? ' ' : '', el('span', { className: 'word' }, el('span', {}, word))]));
  return [...heading.querySelectorAll('.word > span')];
}

function motion() {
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

  document.querySelectorAll('section h2').forEach(h => enter(h, splitWords(h), { transform: 'translateY(115%) rotate(6deg)' }, 90, { duration: 750 }));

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
  });
  // Each answer lights up word by word as it enters the screen, then stays lit.
  const answers = [...document.querySelectorAll('dl dd')].map(dd => {
    const words = dd.textContent.trim().split(/\s+/).map(word => el('span', { className: 'lit' }, word));
    dd.replaceChildren(...words.flatMap((word, i) => i ? [' ', word] : [word]));
    return { dd, words, lit: 0 };
  });
  const light = () => {
    for (const answer of answers) {
      const { top, height } = answer.dd.getBoundingClientRect();
      answer.lit = Math.max(answer.lit, (innerHeight * 0.98 - top) / (innerHeight * 0.14 + height));
      answer.words.forEach((word, i) => word.classList.toggle('dim', i / answer.words.length >= answer.lit));
    }
  };
  light();
  addEventListener('scroll', light, { passive: true });
  addEventListener('resize', light);
  // Drawings rest while the cards are out of view.
  setInterval(() => {
    const { top, bottom } = $('decision-list').getBoundingClientRect(), seen = top < innerHeight && bottom > 0;
    pictures.forEach(svg => seen ? svg.unpauseAnimations() : svg.pauseAnimations());
  }, 400);
  const cells = [...$('matrix').querySelectorAll('button')], size = Math.sqrt(cells.length);
  enter($('matrix'), cells, { transform: 'scale(0) rotate(90deg)' }, i => (Math.floor(i / size) + i % size) * 45, { duration: 450, easing: spring });
  document.querySelectorAll('.tiles').forEach(row => enter(row, [...row.children], { transform: 'perspective(700px) rotateX(-95deg)' }, 45, { duration: 520, easing: spring }));
  document.querySelectorAll('.rack').forEach((rack, i) => {
    enter(rack, [...rack.querySelectorAll('button')], { transform: `translateX(${i % 2 ? 110 : -110}%)` }, 75, { duration: 480 });
  });
  document.querySelectorAll('.tunnel').forEach(t => enter(t, [...t.querySelectorAll('div')], { transform: 'scale(.8)' }, 160, { easing: spring }));
  [...$('steps').children].forEach(step => enter(step, [step], { transform: 'translateY(50px)' }, 0));
}

readText('data/network-data.json').then(JSON.parse).then(data => {
  story(data);
  disasters(data, world(data));
  for (const view of [reach, proof, racks]) view(data);
  $('decision-list').append(...data.decisions.map(d => el('article', {}, drawing(d.title), el('h3', {}, d.title), el('p', {}, plain(d.text)))));
  $('steps').append(...data.build_steps.map(step => el('li', {}, plain(step))));
  captions(data);
  ticker();
  wheel();
  motion();
  dock();
  transitions();
  cursor();
}).catch(error => {
  console.error(error);
  $('intro').textContent = 'I could not load the design data. Open this page through a web server, not as a file.';
});
