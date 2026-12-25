(() => {
  // Intro (home page only): shown once per visit
  const intro = document.getElementById('intro');
  if (intro && !document.documentElement.classList.contains('skip')) {
    const site = document.getElementById('site');
    const button = document.getElementById('enter');
    document.body.classList.add('locked');
    site.inert = true;
    button.focus({ preventScroll: true });
    button.addEventListener('click', () => {
      intro.classList.add('hidden');
      document.body.classList.remove('locked');
      site.inert = false;
      try { sessionStorage.setItem('entered', '1'); } catch (e) {}
    });
  }

  // Fade cards in as they appear
  if ('IntersectionObserver' in window) {
    document.documentElement.classList.add('js');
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
