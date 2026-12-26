// Projects (CurseForge + Modrinth), YouTube videos and the notification bell
(() => {
  const SITE = window.SITE;
  if (!SITE || !window.fetch) return;

  const CACHE = 'jbl-feed-2';
  const MAX_AGE = 15 * 60 * 1000;
  const CF = 'https://api.cfwidget.com/';
  const $ = id => document.getElementById(id);
  const get = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const set = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };

  const data = { curseforge: {}, modrinth: [], videos: [] };
  let time = 0;
  try {
    const saved = JSON.parse(get(CACHE));
    if (saved) { Object.assign(data, saved.data); time = saved.time; }
  } catch (e) {}

  const safe = url => typeof url === 'string' && url.startsWith('https://') ? url : '';
  const key = title => String(title).toLowerCase().replace(/[^a-z0-9]/g, '');
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;           // text only, never HTML from outside
    return node;
  };
  const link = (url, cls, text) => {
    const a = el('a', cls, text);
    a.href = safe(url) || '#'; a.target = '_blank'; a.rel = 'noopener';
    return a;
  };
  const month = date => date ? new Date(date).toLocaleDateString('en', { month: 'short', year: 'numeric' }) : '';

  /* ---------- one list of projects from every source ---------- */
  function projects() {
    const list = new Map();
    for (const entry of SITE.projects ?? []) {
      if (typeof entry === 'string') continue;   // new links show once fetched
      const links = { CurseForge: entry.url };
      if (entry.mcpedl) links.MCPEDL = entry.mcpedl;
      list.set(String(entry.id), { ...entry, downloads: 0, updated: '', loaders: [], links });
    }
    for (const [id, live] of Object.entries(data.curseforge)) {
      const base = list.get(id) ?? { links: {} };
      list.set(id, {
        ...live, ...base,                         // your config wins for page, text and image
        title: live.title, summary: base.summary || live.summary,
        downloads: live.downloads, updated: live.updated, version: live.version, loaders: live.loaders,
        links: { ...base.links, CurseForge: live.url }
      });
    }
    const merged = new Map();
    for (const p of [...list.values(), ...data.modrinth]) {
      const k = `${p.page}|${p.edition}|${key(p.title)}`;
      const other = merged.get(k);
      if (!other) { merged.set(k, { ...p }); continue; }
      other.links = { ...other.links, ...p.links };
      other.downloads += p.downloads;
      if (p.updated > other.updated) other.updated = p.updated;
    }
    return [...merged.values()].filter(p => p.page);
  }

  const TYPE = { mods: 'MOD', shaders: 'SHADER', textures: 'TEXTURE PACK' };

  function card(p, tagged) {
    const article = el('article', 'card show');
    if (p.image) {
      const banner = el('img');
      banner.src = p.image; banner.alt = ''; banner.loading = 'lazy';
      banner.onerror = () => banner.remove();
      article.append(banner);
    }
    const info = el('div', 'info');
    if (!p.image && safe(p.icon)) {
      const icon = el('img', 'icon');
      icon.src = p.icon; icon.alt = ''; icon.loading = 'lazy';
      info.append(icon);
    }
    const chips = el('div', 'chips');
    for (const text of [
      tagged ? TYPE[p.page] : '',
      p.downloads ? `${p.downloads.toLocaleString('en')} downloads` : '',
      p.version ? `MC ${p.version}` : '',
      (p.loaders ?? []).slice(0, 3).join(' · '),
      p.updated ? `Updated ${month(p.updated)}` : ''
    ]) if (text) chips.append(el('span', 'chip', text));
    info.append(chips, el('h3', '', p.title), el('p', '', p.summary ?? ''));

    const row = el('div', 'links');
    for (const [store, url] of Object.entries(p.links)) if (safe(url)) row.append(link(url, 'go', `${store.toUpperCase()} →`));
    const share = el('button', 'link', 'Share');
    share.type = 'button';
    share.onclick = async () => {
      const url = Object.values(p.links)[0];
      try {
        if (navigator.share) await navigator.share({ title: p.title, url });
        else { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; }
      } catch (e) {}
    };
    row.append(share);
    info.append(row);
    article.append(info);
    return article;
  }

  function renderProjects() {
    const all = projects();
    const words = ($('search')?.value ?? '').trim().toLowerCase();
    const sort = $('sort')?.value ?? 'new';
    const type = $('type')?.value ?? '';
    const order = {
      new: (a, b) => b.updated.localeCompare(a.updated),
      top: (a, b) => b.downloads - a.downloads,
      az: (a, b) => a.title.localeCompare(b.title)
    }[sort];
    for (const grid of document.querySelectorAll('[data-feed], #latest')) {
      grid.dataset.empty = words || type ? 'No matches.' : 'Nothing published here yet.';
      if (!grid.dataset.feed) continue;
      const mixed = grid.dataset.feed === 'all';
      grid.replaceChildren(...all
        .filter(p => (mixed ? !type || p.page === type : p.page === grid.dataset.feed) && p.edition === grid.dataset.edition)
        .filter(p => `${p.title} ${p.summary ?? ''}`.toLowerCase().includes(words))
        .sort(order).map(p => card(p, mixed)));
    }
    $('latest')?.replaceChildren(...[...all].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 3).map(p => card(p, true)));
    const total = all.reduce((sum, p) => sum + p.downloads, 0);
    if ($('stats')) $('stats').textContent = total ? `${all.length} projects · ${total.toLocaleString('en')} total downloads` : '';
  }

  /* ---------- videos ---------- */
  function renderVideos() {
    const grid = $('videoGrid');
    if (!grid) return;
    grid.replaceChildren(...data.videos.map(v => {
      const article = el('article', 'card show video');
      const img = el('img');
      img.src = safe(v.thumb); img.alt = ''; img.loading = 'lazy';
      const info = el('div', 'info');
      info.append(el('div', 'chips'), el('h3', '', v.title), link(v.url, 'go cover', 'WATCH →'));
      info.firstChild.append(el('span', 'chip', new Date(v.date).toLocaleDateString('en', { dateStyle: 'medium' })));
      article.append(img, info);
      return article;
    }));
    // Without a video list, show YouTube's own uploads player (it also updates by itself)
    const player = $('playlist');
    player.hidden = data.videos.length > 0;
    if (!player.hidden && !player.src) {
      player.src = `https://www.youtube-nocookie.com/embed/videoseries?list=UU${SITE.youtube.channelId.slice(2)}`;
    }
  }

  /* ---------- notifications ---------- */
  const MONTH = 30 * 24 * 3600 * 1000;
  let seen = Number(get('jbl-seen')) || Date.now() - MONTH;

  const notices = () => [
    ...data.videos.map(v => ({ kind: 'New video', title: v.title, date: v.date, url: v.url, image: v.thumb })),
    ...projects().filter(p => p.updated).map(p => ({ kind: 'Project update', title: p.title, date: p.updated, url: Object.values(p.links)[0], image: p.icon }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 15);

  function renderInbox() {
    const list = notices();
    const unread = list.filter(n => new Date(n.date) > seen).length;
    $('badge').textContent = unread > 9 ? '9+' : unread;
    $('badge').hidden = !unread;
    $('inboxList').replaceChildren(...list.map(n => {
      const item = el('li', new Date(n.date) > seen ? 'unread' : '');
      const a = link(n.url, '', '');
      if (safe(n.image)) { const img = el('img'); img.src = n.image; img.alt = ''; a.append(img); }
      const text = el('span');
      text.append(el('small', '', `${n.kind} · ${new Date(n.date).toLocaleDateString('en', { dateStyle: 'medium' })}`), el('b', '', n.title));
      a.append(text);
      item.append(a);
      return item;
    }));
    if (!list.length) $('inboxList').append(el('li', 'empty', 'Nothing new yet.'));
  }

  const inbox = $('inbox');
  const toggle = open => {
    if (open === !inbox.hidden) return;
    inbox.hidden = !open;
    $('bell').setAttribute('aria-expanded', open);
    if (open) { renderInbox(); $('badge').hidden = true; }
    else { seen = Date.now(); set('jbl-seen', seen); renderInbox(); }
  };
  $('bell').addEventListener('click', () => toggle(inbox.hidden));
  document.addEventListener('click', e => { if (!inbox.contains(e.target) && !$('bell').contains(e.target)) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });

  /* ---------- fetching ---------- */
  const getJSON = async url => {
    const res = await fetch(url, { signal: AbortSignal.timeout?.(12000) });
    if (res.status === 404) return null;
    if (res.status !== 200) throw new Error(`${res.status} from ${new URL(url).hostname}`);
    return res.json();
  };

  const PAGES = { 'mc-mods': 'mods', modpacks: 'mods', 'data-packs': 'mods', 'bukkit-plugins': 'mods',
    addons: 'mods', scripts: 'mods', 'texture-packs': 'textures', shaders: 'shaders' };

  async function curseforge() {
    const refs = new Set((SITE.projects ?? []).map(e =>
      typeof e === 'string' ? e.replace(/^https:\/\/(www\.)?curseforge\.com\//, '') : String(e.id)));
    try {
      const author = await getJSON(`${CF}author/search/${encodeURIComponent(SITE.curseforgeUser)}`);
      for (const p of author?.projects ?? []) refs.add(String(p.id));
    } catch (e) { console.warn(e); }

    const queue = [...refs];
    for (let i = 0; i < queue.length; i += 3) {        // three at a time, to be polite
      await Promise.all(queue.slice(i, i + 3).map(async ref => {
        try {
          const p = await getJSON(CF + ref);
          if (!p?.urls) return;
          const [, game, section] = new URL(p.urls.curseforge).pathname.split('/');
          const files = Object.values(p.versions ?? {}).flat();
          const shader = /shader/i.test(`${(p.categories ?? []).join(' ')} ${p.title} ${p.summary}`);
          data.curseforge[p.id] = {
            page: PAGES[section] === 'textures' && shader ? 'shaders' : PAGES[section],
            edition: game === 'minecraft-bedrock' ? 'bedrock' : 'java',
            title: p.title.trim(), summary: (p.summary ?? '').trim(), icon: p.thumbnail, url: p.urls.curseforge,
            downloads: p.downloads?.total ?? 0,
            updated: files.map(f => f.uploaded_at).sort().pop() ?? p.created_at ?? '',
            version: Object.keys(p.versions ?? {}).filter(v => /^\d/.test(v))
              .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() ?? '',
            loaders: [...new Set(files.flatMap(f => f.versions ?? []))].filter(v => /^(Fabric|Forge|NeoForge|Quilt)$/.test(v))
          };
        } catch (e) { console.warn(e); }               // keeps the last good copy
      }));
    }
  }

  async function modrinth() {
    if (!SITE.modrinth) { data.modrinth = []; return; }
    const list = await getJSON(`https://api.modrinth.com/v2/user/${encodeURIComponent(SITE.modrinth)}/projects`);
    if (!list) return console.warn('Modrinth user not found:', SITE.modrinth);
    data.modrinth = list.map(p => ({
      page: { shader: 'shaders', resourcepack: 'textures' }[p.project_type] ?? 'mods', edition: 'java',
      title: p.title, summary: p.description, icon: p.icon_url, downloads: p.downloads ?? 0,
      updated: p.updated ?? '', version: p.game_versions?.at(-1) ?? '', loaders: p.loaders ?? [],
      links: { Modrinth: `https://modrinth.com/project/${p.slug}` }
    }));
  }

  async function youtube() {
    const { apiKey, channelId } = SITE.youtube;
    if (!apiKey) { data.videos = []; return; }
    const res = await getJSON('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=12'
      + `&playlistId=UU${channelId.slice(2)}&key=${encodeURIComponent(apiKey)}`);
    data.videos = (res?.items ?? []).filter(i => i.snippet.thumbnails?.medium).map(i => ({
      title: i.snippet.title, date: i.snippet.publishedAt, thumb: i.snippet.thumbnails.medium.url,
      url: `https://www.youtube.com/watch?v=${i.snippet.resourceId.videoId}`
    }));
  }

  const render = () => { renderProjects(); renderVideos(); renderInbox(); };
  $('search')?.addEventListener('input', renderProjects);
  $('sort')?.addEventListener('change', renderProjects);
  $('type')?.addEventListener('change', renderProjects);

  // Changing config.js should show at once, so the saved copy is tied to it
  const stamp = JSON.stringify([SITE.projects, SITE.modrinth, SITE.youtube]);
  const changed = get(`${CACHE}-stamp`) !== stamp;
  render();
  if (changed || Date.now() - time > MAX_AGE) {
    Promise.allSettled([curseforge(), modrinth(), youtube()]).then(results => {
      for (const r of results) if (r.status === 'rejected') console.warn(r.reason);
      set(CACHE, JSON.stringify({ time: Date.now(), data }));
      set(`${CACHE}-stamp`, stamp);
      render();
    });
  }
})();
