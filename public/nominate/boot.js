// Hides the page from the first instant while the opening plays (stage.js shows it again).
// The timer is a safety net in case a script fails to load.
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('is-opening');
  setTimeout(function () { document.documentElement.classList.remove('is-opening'); }, 9000);
}
