/* global window, document, performance, Image, URL */
// Starts the boot screen (public/boot.css) only once it can be seen whole, and runs its status line.
// The static boot screen in index.html is painted before the app bundle loads. Its CSS
// animations are held (html.boot-wait) until the logo artwork has decoded and the tab is
// visible, so the reveal never plays against an empty frame or in a hidden tab. After the first
// full playthrough on a device, later loads play the short version (html[data-boot="short"]).
// src/components/BrandLoader.tsx reads window.__tedxBoot to decide how long to hold the
// screen and when to crossfade it into the app. Loaded as an external file because the
// Content Security Policy does not allow inline scripts.
(function () {
  var root = document.documentElement
  var short = false, known = false
  try {
    short = window.localStorage.getItem('tedx-boot-intro-seen') === '1'
    // Set by src/features/auth/redirects.ts once someone has signed in on this device.
    known = window.localStorage.getItem('tedx-workspace-had-session') === '1'
  } catch { /* Storage optional. */ }
  var state = { mode: short ? 'short' : 'full', start: -1, released: false, progress: progress }
  window.__tedxBoot = state
  root.setAttribute('data-boot', state.mode)
  root.classList.add('boot-wait')

  // The status line follows the time a load usually takes, not the load itself: it slows down as it
  // nears the end and never says it is finished until the app is. The slow and offline lines are real.
  var steps = known
    ? [[0, 'Opening the workspace'], [0.2, 'Checking your sign-in'], [0.45, 'Getting your tasks'], [0.68, 'Loading the calendar'], [0.86, 'Almost ready']]
    : [[0, 'Opening the workspace'], [0.35, 'Loading the fonts'], [0.6, 'Getting the sign-in page'], [0.86, 'Almost ready']]
  var SLOW_MS = 8000

  /** Runs the dots, the text and the count inside a boot screen. Returns a function that ends them. */
  function progress(screen, pace) {
    var box = screen && screen.querySelector('.boot-progress')
    if (!box) return function () {}
    var text = box.querySelector('.boot-progress__text'), count = box.querySelector('.boot-progress__count')
    var began = performance.now(), timer = 0
    function show(part, words) {
      box.style.setProperty('--boot-p', part.toFixed(3))
      count.textContent = Math.round(part * 100) + '%'
      if (text.textContent !== words) text.textContent = words
    }
    function tick() {
      var time = performance.now() - began
      var part = 0.97 * (1 - Math.exp(-time / pace))
      var words = steps[0][1]
      for (var i = 0; i < steps.length; i++) if (part >= steps[i][0]) words = steps[i][1]
      if (time > SLOW_MS) words = window.navigator.onLine === false ? 'You seem to be offline' : 'Still loading, your connection may be slow'
      show(part, words)
    }
    tick()
    // Uneven steps, the way real loading moves.
    ;(function next() { timer = window.setTimeout(function () { tick(); next() }, 60 + Math.random() * 130) })()
    return function (done) { window.clearTimeout(timer); if (done) show(1, 'Ready') }
  }

  var decoded = false
  function go() {
    if (state.start >= 0 || state.released || !decoded) return
    if (document.visibilityState === 'hidden') return
    state.start = performance.now()
    root.classList.remove('boot-wait')
    state.finish = progress(document.getElementById('boot'), short ? 550 : 1100)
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
