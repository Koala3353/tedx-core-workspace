/* global window, document, performance, Image, URL */
// Starts the boot title sequence (public/boot.css) only once it can be seen whole.
// The static boot screen in index.html is painted before the app bundle loads. Its CSS
// animations are held (html.boot-wait) until the logo artwork has decoded and the tab is
// visible, so the reveal never plays against an empty frame or in a hidden tab (which is what
// made it look like only the end of the sequence was shown). After the first full playthrough
// on a device, later loads play the short version (html[data-boot="short"]).
// src/components/BrandLoader.tsx reads window.__tedxBoot to decide how long to hold the
// screen and when to crossfade it into the app. Loaded as an external file because the
// Content Security Policy does not allow inline scripts.
(function () {
  var root = document.documentElement
  var short = false
  try { short = window.localStorage.getItem('tedx-boot-intro-seen') === '1' } catch { /* Storage optional. */ }
  var state = { mode: short ? 'short' : 'full', start: -1, released: false }
  window.__tedxBoot = state
  root.setAttribute('data-boot', state.mode)
  root.classList.add('boot-wait')

  var decoded = false
  function go() {
    if (state.start >= 0 || state.released || !decoded) return
    if (document.visibilityState === 'hidden') return
    state.start = performance.now()
    root.classList.remove('boot-wait')
  }
  function ready() { decoded = true; go() }

  var script = document.currentScript
  var img = new Image()
  img.src = new URL('brand/tedx-logo-on-dark.png', script && script.src ? script.src : window.location.href).href
  if (img.decode) img.decode().then(ready, ready)
  else { img.onload = ready; img.onerror = ready }
  // Never hold the screen for a slow image: after 1.2s play with whatever has arrived.
  window.setTimeout(ready, 1200)
  document.addEventListener('visibilitychange', go)
})()
