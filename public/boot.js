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
  var state = { mode: short ? 'short' : 'full', start: -1, released: false, step: 0, since: 0, progress: progress, reach: reach }
  window.__tedxBoot = state
  root.setAttribute('data-boot', state.mode)
  root.classList.add('boot-wait')

  // The bar follows three real steps: the app's code is loading, the sign-in is being checked, and the
  // page is being filled. main.tsx and router.tsx report each one with reach(). Inside a step it only
  // creeps towards that step's limit, so it can never race ahead and then stand still near the end.
  var LIMITS = [0.42, 0.74, 0.95], CREEP_MS = 2600, SLOW_MS = 7000, STUCK_MS = 13000
  var words = ['Opening the workspace', known ? 'Checking your sign-in' : 'Getting the sign-in page', known ? 'Getting your tasks' : 'Almost ready']
  var failed = false
  // Reload from the site itself: forget the page kept on this device first (workspace-sw.js).
  function reloadFresh() {
    var gone = false
    function go() { if (!gone) { gone = true; window.location.reload() } }
    window.setTimeout(go, 800)
    try {
      window.caches.keys().then(function (names) {
        return Promise.all(names.filter(function (name) { return name.indexOf('tedx-app-shell-') === 0 }).map(function (name) { return window.caches.delete(name) }))
      }).then(go, go)
    } catch { go() }
  }
  function reach(step) { if (step > state.step) { state.step = step; state.since = performance.now() } }

  /** Runs the dots, the text and the count inside a boot screen. Returns a function that ends them. */
  function progress(screen) {
    var box = screen && screen.querySelector('.boot-progress')
    if (!box) return function () {}
    var text = box.querySelector('.boot-progress__text'), count = box.querySelector('.boot-progress__count')
    var began = performance.now(), timer = 0, shown = 0, last = began, again = null
    function show(part, line) {
      box.style.setProperty('--boot-p', part.toFixed(3))
      count.textContent = Math.round(part * 100) + '%'
      if (text.textContent !== line) text.textContent = line
    }
    // A way out, in case something really has stalled.
    function offerRetry() {
      if (again) return
      again = document.createElement('button')
      again.type = 'button'
      again.className = 'boot-retry'
      again.textContent = 'Try again'
      again.addEventListener('click', reloadFresh)
      box.parentNode.appendChild(again)
    }
    function tick() {
      var now = performance.now(), time = now - began, step = state.step
      var from = step ? LIMITS[step - 1] : 0, inStep = now - Math.max(state.since, began)
      var goal = from + (LIMITS[step] - from) * (1 - Math.exp(-inStep / CREEP_MS))
      // Catch up smoothly when a step finishes early.
      shown = Math.max(shown, shown + (goal - shown) * Math.min(1, (now - last) / 260))
      last = now
      var line = words[step]
      if (failed) line = 'Part of the workspace could not load'
      else if (window.navigator.onLine === false) line = 'You seem to be offline'
      else if (time > STUCK_MS) line = 'This is taking too long'
      else if (time > SLOW_MS) line = 'This is taking a little longer than usual'
      if (failed || time > STUCK_MS) offerRetry()
      show(shown, line)
    }
    tick()
    // Uneven steps, the way real loading moves.
    ;(function next() { timer = window.setTimeout(function () { tick(); next() }, 60 + Math.random() * 110) })()
    return function (done) { window.clearTimeout(timer); if (again) again.remove(); if (done) show(1, 'Ready') }
  }

  // An old copy of the page asks for app files that a new version has replaced. Without this, the
  // screen would stay up for good. Fetch the page fresh once, and then say so and offer the button.
  window.addEventListener('error', function (event) {
    var tag = event.target && event.target.tagName
    if (state.released || state.step > 0 || tag !== 'SCRIPT') return
    var tried = true
    try { tried = window.sessionStorage.getItem('tedx-boot-retry') === '1'; window.sessionStorage.setItem('tedx-boot-retry', '1') } catch { /* Storage optional: offer the button instead. */ }
    if (tried || window.navigator.onLine === false) { failed = true; return }
    reloadFresh()
  }, true)

  var decoded = false
  function go() {
    if (state.start >= 0 || state.released || !decoded) return
    if (document.visibilityState === 'hidden') return
    state.start = performance.now()
    root.classList.remove('boot-wait')
    state.finish = progress(document.getElementById('boot'))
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
