(() => {
  const root = document.documentElement;
  const save = (area, key, value) => { try { window[area].setItem(key, value); } catch (e) {} };

  // Java / Bedrock choice, remembered on this device
  const picks = document.querySelectorAll('[data-pick]');
  const show = edition => {
    root.dataset.edition = edition;
    picks.forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === edition));
  };
  const choose = edition => { show(edition); save('localStorage', 'jbl-edition', edition); };
  show(root.dataset.edition || 'both');
  picks.forEach(b => b.addEventListener('click', () => choose(b.dataset.pick)));
  addEventListener('hashchange', () => {
    const edition = location.hash.slice(1);
    if (edition === 'java' || edition === 'bedrock') show(edition);
  });

  // Intro (home page only): LET'S GO, then ask the edition
  const intro = document.getElementById('intro');
  if (intro && !root.classList.contains('skip')) {
    const site = document.getElementById('site');
    const enter = document.getElementById('enter');
    document.body.classList.add('locked');
    site.inert = true;
    enter.focus({ preventScroll: true });
    enter.addEventListener('click', () => {
      document.getElementById('introStart').hidden = true;
      const step = document.getElementById('introEdition');
      step.hidden = false;
      step.tabIndex = -1;
      step.focus({ preventScroll: true });   // so neither edition looks pre-selected
    });
    intro.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      intro.classList.add('hidden');
      document.body.classList.remove('locked');
      site.inert = false;
      save('sessionStorage', 'entered', '1');
    }));
  }

  // Fade cards in as they appear
  if ('IntersectionObserver' in window) {
    root.classList.add('js');
    const seen = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('show');
        seen.unobserve(entry.target);
      }
    });
    document.querySelectorAll('.card').forEach(card => seen.observe(card));
  }
})();
