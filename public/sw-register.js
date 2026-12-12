// Installs the service worker (public/sw.js) so the game opens offline after the first visit.
// It waits until the page has loaded (and in the game, until the shop is open) and then a few
// seconds more, so caching the game never competes with the first load.
// Browser tests block service workers unless a test opts in (playwright.config.ts).
(() => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const go = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
  const soon = () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 4000 }) : go()), 3000);
  const whenOpen = () => {
    const loading = document.getElementById('loading');
    if (!loading || loading.hidden) return soon();
    const watch = new MutationObserver(() => { if (loading.hidden) { watch.disconnect(); soon(); } });
    watch.observe(loading, { attributes: true, attributeFilter: ['hidden'] });
  };
  if (document.readyState === 'complete') whenOpen(); else addEventListener('load', whenOpen, { once: true });
})();
