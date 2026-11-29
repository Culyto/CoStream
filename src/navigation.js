// Decorative navigation only. Never run for OBS, preview, chat, or embedded frames.
(() => {
  const path = location.pathname;
  if (window.top !== window.self || !['/', '/editor'].includes(path) || new URLSearchParams(location.search).has('preview')) return;
  const root = document.documentElement;
  root.classList.add('cs-navigation');
  // Cross-document View Transitions are progressive enhancement. No click
  // interception, timers, or changes to the normal navigation/history.
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const style = document.createElement('style');
    style.textContent = '@view-transition { navigation: auto; }';
    document.head.append(style);
    window.addEventListener('pagereveal', event => {
      if (event.viewTransition) root.classList.add('cs-native-navigation');
    });
  }
})();
