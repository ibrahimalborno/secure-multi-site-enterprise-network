// Everything on the page comes from data/network-data.json.
const $ = id => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(child => child !== null));
  return node;
}

const plain = text => text.replaceAll('`', '');

async function readText(path) {
  const reply = await fetch(path);
  if (!reply.ok) throw new Error(path);
  return reply.text();
}

// A closed panel that loads its file the first time it opens.
function filePanel(title, note, path, missing) {
  const code = el('pre', { tabIndex: 0 });
  const panel = el('details', {}, el('summary', {}, title), note ? el('p', {}, note) : null, code);
  panel.addEventListener('toggle', async () => {
    if (!panel.open || code.textContent) return;
    code.textContent = await readText(path).catch(() => missing);
  });
  return panel;
}

function dashboard(data) {
  const passed = data.design_checks.filter(c => c.result === 'Pass').length;
  const recorded = data.live_checks.filter(c => c.result);
  const livePassed = recorded.filter(c => c.result.startsWith('Pass')).length;
  const total = data.live_checks.length;
  $('intro').textContent = `A simulated company network with ${data.sites.length} sites (${data.sites.join(', ')}). ` +
    (recorded.length === total ? 'I designed it, checked the design with a script and built it in a Linux lab VM.' :
      'I designed it and checked the design with a script. I am building it in stages in a Linux lab VM.');
  let status = 'Design validated -- live build and verification pending';
  if (recorded.length) status = `Live checks: ${livePassed} of ${total} passed in the lab`;
  if (recorded.length > livePassed) status += `, ${recorded.length - livePassed} did not pass`;
  if (recorded.length && recorded.length < total) status += `, ${total - recorded.length} still pending`;
  $('status').textContent = status;
  const tiles = [
    [data.sites.length, 'Sites'], [data.devices.length, 'Devices'], [data.vlans.length, 'Site VLANs'],
    [data.tunnels.length, 'VPN tunnels'], [`${passed}/${data.design_checks.length}`, 'Design checks passing'],
    [`${livePassed}/${total}`, 'Live checks passing'],
  ];
  $('tiles').append(...tiles.map(([value, label]) => el('div', {}, el('strong', {}, String(value)), el('small', {}, label))));
}

function topology(data) {
  const hub = data.sites.find(site => data.tunnels.every(t => t.ends.some(e => e.site === site)));
  const branches = data.sites.filter(site => site !== hub);
  const order = [branches[0], hub, ...branches.slice(1)];
  const buttons = new Map();
  const lines = [];
  order.forEach((site, i) => {
    if (i) {
      const branch = site === hub ? order[i - 1] : site;
      const tunnel = data.tunnels.find(t => t.ends.some(e => e.site === branch));
      const line = el('div', { className: 'line' }, 'IPsec VPN', el('hr'),
        ...tunnel.ends.map(e => el('div', {}, e.device, el('br'), e.address)));
      lines.push({ branch, line });
      $('map').append(line);
    }
    const devices = data.devices.filter(d => d.site === site);
    const button = el('button', { type: 'button' }, el('strong', {}, site), `${devices.length} devices`);
    button.addEventListener('click', () => select(site));
    buttons.set(site, button);
    $('map').append(button);
  });
  function select(site) {
    buttons.forEach((button, name) => button.setAttribute('aria-pressed', name === site));
    lines.forEach(({ branch, line }) => line.classList.toggle('active', site === hub || branch === site));
    const tunnel = data.tunnels.find(t => t.ends.some(e => e.site === site));
    const path = site === hub ? 'Both tunnels end here' :
      `Path to ${hub}: ` + [...tunnel.ends].sort(e => (e.site === site ? -1 : 1)).map(e => e.device).join(' → ');
    $('selection').replaceChildren(el('div', {}, path), ...data.vlans.filter(v => v.site === site).map(v =>
      el('span', {}, `VLAN ${v.id} ${v.name}`, el('code', {}, v.subnet))));
  }
  // The front page picture uses the same order: branch, hub, branch.
  document.querySelectorAll('[data-slot]').forEach(link => {
    const site = order[link.dataset.slot];
    link.setAttribute('aria-label', `Explore ${site}`);
    link.querySelector('text').textContent = site;
    link.addEventListener('click', () => select(site));
  });
  select(hub);
}

function devices(data) {
  for (const site of data.sites) {
    $('device-list').append(el('h3', {}, site));
    for (const d of data.devices.filter(x => x.site === site)) {
      const state = d.draft ? 'Draft config' : 'Lab version passed its checks';
      $('device-list').append(filePanel(`${d.name} / ${d.role}`, `${state}. File: ${d.config}`,
        `data/configs/${d.config}`, `[Could not load ${d.config}]`));
    }
  }
}

function vpn(data) {
  for (const t of data.tunnels) {
    const checks = t.checks.map(id => data.live_checks.find(c => c.id === id));
    const done = checks.filter(c => c.result);
    const status = done.length ? checks.map(c => `${c.id} ${c.check}: ${c.text || 'pending'}`) :
      ['Defined in configs -- live state pending the live build'];
    $('tunnel-list').append(el('article', {}, el('h3', {}, t.ends.map(e => e.site).join(' to ')),
      ...t.ends.map(e => el('div', {}, el('b', {}, e.device), el('span', {}, `WAN ${e.wan}`),
        el('span', {}, `Tunnel ${e.address}`), el('span', {}, `Networks ${e.subnets.join(', ')}`))),
      el('div', { className: 'result' }, ...status.map(s => el('span', {}, s)))));
  }
}

function packetWalk(data) {
  const label = v => `${v.site} VLAN ${v.id} ${v.name} (${v.subnet})`;
  const tunnelOf = (a, b) => data.tunnels.find(t => t.ends.some(e => e.device === a) && t.ends.some(e => e.device === b));
  const routed = new Set(data.devices.filter(d => ['router', 'layer3', 'firewall'].includes(d.kind)).map(d => d.name));
  const links = data.links.map(l => l.ends).filter(ends => ends.every(n => routed.has(n)));
  const owners = v => v.owner.split(' + ');
  // Shortest path between the devices that own the two gateways.
  function route(start, goals) {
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
  for (const id of ['from', 'to']) {
    $(id).append(...data.vlans.map((v, i) => el('option', { value: i }, label(v))));
    $(id).addEventListener('change', draw);
  }
  $('to').value = data.vlans.findIndex(v => v.site !== data.vlans[0].site);
  function draw() {
    const from = data.vlans[$('from').value];
    const to = data.vlans[$('to').value];
    const hops = [`Start in ${label(from)}`];
    if (from === to) {
      hops.push('Both ends are in the same VLAN, so the switch delivers it without a router.');
    } else {
      hops.push(`Gateway ${from.gateway} on ${from.owner}`);
      const path = route(owners(from)[0], owners(to));
      path.slice(1).forEach((name, i) => {
        const tunnel = tunnelOf(path[i], name);
        const shown = owners(to).includes(name) ? to.owner : name;
        hops.push(tunnel ? `Across the IPsec tunnel to ${shown} (${tunnel.ends.find(e => e.device === name).address})` : `Routed to ${shown}`);
      });
      hops.push(`Delivered to ${label(to)}`);
    }
    const name = v => `${v.site} ${v.name}`;
    const rule = data.policy.find(r => [name(from), '*'].includes(r.from) && [name(to), '*'].includes(r.to));
    const words = { allowed: 'Allowed', partly: 'Partly allowed', blocked: 'Blocked' };
    const check = data.live_checks.find(c => c.id === rule.check && c.result);
    $('verdict').className = from === to ? 'allowed' : rule.result;
    $('verdict').replaceChildren(...(from === to ? [el('b', {}, 'Same network'), 'No access rule applies.'] :
      [el('b', {}, words[rule.result]), rule.text, check ? el('small', {}, `Tested in ${check.id}: ${check.check}`) : el('small', {}, 'From the design. I have no separate test for this one.')]));
    if (from !== to && rule.result === 'blocked') hops.splice(2, hops.length, `Stopped by the access rules on ${from.owner}`);
    $('hops').replaceChildren(...hops.map(h => el('li', {}, h)));
  }
  draw();
}

function checks(data) {
  const group = (title, rows, ...content) => {
    const passed = rows.filter(c => c.result && c.result.startsWith('Pass')).length;
    const panel = el('details', { className: 'group' }, el('summary', {}, `${title}: ${passed} of ${rows.length} passed`), ...content);
    $('check-list').append(panel);
    return panel;
  };
  group('Design checks', data.design_checks, el('p', {}, 'Pass means consistent on paper.'),
    ...data.design_checks.map(c => el('details', {}, el('summary', {}, `${c.result}: ${c.check}`), el('p', {}, c.detail))));
  for (const stage of new Set(data.live_checks.map(c => c.stage))) {
    const rows = data.live_checks.filter(x => x.stage === stage);
    const panel = group(stage, rows);
    for (const c of rows) {
      const title = `${c.id} ${c.check}: ${c.text ? c.text.split(/[.,]/)[0] : 'Pending'}`;
      const note = `Command: ${plain(c.command)}. Good output: ${plain(c.expect)}.`;
      panel.append(c.log ? filePanel(title, note, `data/evidence/${c.log}`, '[Could not load the saved output]') :
        el('details', {}, el('summary', {}, title), el('p', {}, note), el('pre', {}, c.text || '[FILL FROM RUN]')));
    }
  }
}

// Step through the key lines of the saved logs. Nothing moves until the visitor presses a button.
function replay(data) {
  const tabs = data.stories.map(story => {
    const tab = el('button', { type: 'button' }, story.title);
    tab.addEventListener('click', () => show(story, 0));
    return tab;
  });
  $('story-list').append(...tabs);
  function show(story, index) {
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', data.stories[i] === story));
    const step = story.steps[index];
    const move = (label, to) => {
      const button = el('button', { type: 'button', disabled: !story.steps[to] }, label);
      button.addEventListener('click', () => {
        show(story, to);
        const same = [...$('story').querySelectorAll('.move button')].find(b => b.textContent === label);
        (same.disabled ? $('story').querySelector('.move button:enabled') : same).focus();
      });
      return button;
    };
    $('story').replaceChildren(el('p', {}, story.text), el('small', {}, `Step ${index + 1} of ${story.steps.length}`),
      el('h3', {}, step.title), el('p', {}, step.text), el('pre', { tabIndex: 0 }, step.lines.join('\n')),
      el('div', { className: 'move' }, move('Back', index - 1), move('Next', index + 1),
        el('a', { href: '#checks' }, `From the saved output of check ${step.check}`)));
  }
  if (data.stories.length) show(data.stories[0], 0);
}

function fadeIn() {
  if (!('IntersectionObserver' in window)) return;
  const watch = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.remove('waiting'); watch.unobserve(entry.target); }
  }), { rootMargin: '0px 0px -40px' });
  document.querySelectorAll('section').forEach(section => { section.classList.add('waiting'); watch.observe(section); });
}

readText('data/network-data.json').then(JSON.parse).then(data => {
  for (const view of [dashboard, replay, topology, devices, vpn, packetWalk, checks]) view(data);
  $('decision-list').append(...data.decisions.map(d => el('article', {}, el('h3', {}, d.title), plain(d.text))));
  $('steps').append(...data.build_steps.map(step => el('li', {}, plain(step))));
  fadeIn();
}).catch(() => { $('intro').textContent = 'I could not load the design data. Open this page through a web server, not as a file.'; });
