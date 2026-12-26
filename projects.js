// ===== YOUR ACCOUNTS (the only part you need to edit) =====
const ACCOUNTS = {
  modrinth: '',                             // type your Modrinth username between the quotes
  curseforge: 'AntiiSpiral',
  curseforgeProjects: [1818175, 1839279]    // backup IDs, in case the account search misses one
};
// ===========================================================

(() => {
  const grids = document.querySelectorAll('[data-feed]');
  if (!grids.length || !window.fetch) return;

  const CACHE = `jbl:${ACCOUNTS.modrinth}:${ACCOUNTS.curseforge}`;
  const MAX_AGE = 15 * 60 * 1000;
  const CF = 'https://api.cfwidget.com/';
  const SECTIONS = {
    'mc-mods': 'mods', modpacks: 'mods', 'data-packs': 'mods', 'bukkit-plugins': 'mods',
    addons: 'mods', scripts: 'mods', 'texture-packs': 'textures', shaders: 'shaders'
  };

  // Returns null for "not found"; throws for anything else that is not a normal answer
  const getJSON = async url => {
    const res = await fetch(url, { signal: AbortSignal.timeout?.(12000) });
    if (res.status === 404) return null;
    if (res.status !== 200) throw new Error(`${res.status} from ${url}`);
    return res.json();
  };

  async function curseforge() {
    let ids = ACCOUNTS.curseforgeProjects;
    let complete = true;
    try {
      const author = await getJSON(`${CF}author/search/${encodeURIComponent(ACCOUNTS.curseforge)}`);
      ids = [...new Set([...ids, ...(author?.projects ?? []).map(p => p.id)])];
    } catch (e) { complete = false; console.warn(e); }

    const items = [];
    for (let i = 0; i < ids.length; i += 3) {          // three at a time, to be polite
      await Promise.all(ids.slice(i, i + 3).map(async id => {
        try {
          const p = await getJSON(CF + id);
          if (!p) return;
          const [, game, section] = new URL(p.urls.curseforge).pathname.split('/');
          if (!SECTIONS[section]) return;              // worlds, skins: no page for these
          const dates = Object.values(p.versions ?? {}).flat().map(f => f.uploaded_at);
          items.push({
            store: 'CurseForge', cf: id, feed: SECTIONS[section],
            edition: game === 'minecraft-bedrock' ? 'bedrock' : 'java',
            title: p.title, summary: p.summary, icon: p.thumbnail, url: p.urls.curseforge,
            downloads: p.downloads?.total ?? 0,
            updated: dates.sort().pop() ?? p.created_at ?? ''
          });
        } catch (e) { complete = false; console.warn(e); }
      }));
    }
    return { store: 'CurseForge', items, complete };
  }

  async function modrinth() {
    if (!ACCOUNTS.modrinth) return { store: 'Modrinth', items: [], complete: true };
    try {
      const list = await getJSON(`https://api.modrinth.com/v2/user/${encodeURIComponent(ACCOUNTS.modrinth)}/projects`);
      if (!list) console.warn('Modrinth user not found:', ACCOUNTS.modrinth);
      const items = (list ?? []).map(p => ({
        store: 'Modrinth', feed: { shader: 'shaders', resourcepack: 'textures' }[p.project_type] ?? 'mods',
        edition: 'java', title: p.title, summary: p.description, icon: p.icon_url,
        url: `https://modrinth.com/project/${p.slug}`, downloads: p.downloads ?? 0, updated: p.updated ?? ''
      }));
      return { store: 'Modrinth', items, complete: true };
    } catch (e) { console.warn(e); return { store: 'Modrinth', items: [], complete: false }; }
  }

  const key = title => String(title).toLowerCase().replace(/[^a-z0-9]/g, '');
  const safe = url => typeof url === 'string' && url.startsWith('https://') ? url : '';
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;                 // text only, never HTML from outside
    return node;
  };

  function card(group) {
    const first = group[0];
    const article = el('article', 'card show');
    article.dataset.live = '';
    const info = el('div', 'info');
    if (safe(first.icon)) {
      const img = el('img', 'icon');
      img.src = first.icon; img.alt = ''; img.loading = 'lazy';
      info.append(img);
    }
    const total = group.reduce((sum, p) => sum + p.downloads, 0);
    info.append(
      el('span', 'chip', total ? `${total.toLocaleString('en')} DOWNLOAD${total === 1 ? '' : 'S'}` : 'NEW'),
      el('h3', '', first.title),
      el('p', '', (first.summary ?? '').trim())
    );
    for (const p of group) {
      if (!safe(p.url)) continue;
      const link = el('a', 'go', `VIEW ON ${p.store.toUpperCase()} →`);
      link.href = p.url; link.target = '_blank'; link.rel = 'noopener';
      info.append(link);
    }
    article.append(info);
    return article;
  }

  function render(items) {
    for (const grid of grids) {
      // Same project on both sites becomes one card with two buttons
      const groups = new Map();
      for (const p of items) {
        if (p.feed !== grid.dataset.feed || p.edition !== grid.dataset.edition) continue;
        const k = key(p.title);
        groups.set(k, [...(groups.get(k) ?? []), p]);
      }
      const newest = g => g.map(p => p.updated).sort().pop();
      const sorted = [...groups.values()].sort((a, b) => newest(b).localeCompare(newest(a)));

      grid.querySelectorAll('[data-live]').forEach(node => node.remove());
      for (const node of grid.children) {
        const title = key(node.querySelector('h3')?.textContent);
        node.hidden =
          ('placeholder' in node.dataset && sorted.length > 0) ||
          sorted.some(g => key(g[0].title) === title || g.some(p => String(p.cf) === node.dataset.cf));
      }
      grid.prepend(...sorted.map(card));
    }
  }

  const read = () => { try { return JSON.parse(localStorage.getItem(CACHE)); } catch (e) { return null; } };
  const write = data => { try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch (e) {} };

  const cached = read();
  if (cached) render(cached.items);
  if (cached && Date.now() - cached.time < MAX_AGE) return;

  Promise.all([curseforge(), modrinth()]).then(results => {
    const items = results.flatMap(({ store, items, complete }) => {
      if (complete) return items;
      // Something failed: keep what we already had instead of losing cards
      const fresh = new Set(items.map(p => p.url));
      return [...items, ...(cached?.items ?? []).filter(p => p.store === store && !fresh.has(p.url))];
    });
    if (!items.length) return;
    render(items);
    write({ time: Date.now(), items });
  });
})();
