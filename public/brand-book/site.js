/* TEDxAteneodeManilaU Stage brand book: router, search, previews and install guide. */
(function () {
  'use strict';
  var BOOK = window.BOOK;
  var S = window.TEDxStage;
  var main = document.getElementById('main');
  var nav = document.getElementById('nav');
  var crumbs = document.getElementById('crumbs');
  var side = document.getElementById('side');
  var scrim = document.querySelector('.scrim');
  var SITE = new URL('.', location.href).href;
  var ZIP = SITE + BOOK.zip;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function code(text, lang) {
    var wrap = /bash|powershell|url|brief/.test(lang || '');
    return '<div class="code' + (wrap ? ' code--wrap' : '') + '"><div class="code__bar"><span>' + esc(lang || 'text') + '</span><button class="copy" type="button" data-copy>Copy</button></div><pre tabindex="0"><code>' + esc(text) + '</code></pre></div>';
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  /* ---------- toast and copy ---------- */
  var toastEl = document.getElementById('toast'), toastTimer;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }
  function copyText(text, btn) {
    var done = function () {
      if (btn) { var was = btn.textContent; btn.textContent = 'Copied'; btn.classList.add('is-done'); setTimeout(function () { btn.textContent = was; btn.classList.remove('is-done'); }, 1600); }
      toast('Copied to your clipboard');
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () { fallback(text); done(); });
    else { fallback(text); done(); }
  }
  function fallback(text) {
    var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch { /* not available here */ } t.remove();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    var src = b.getAttribute('data-copy');
    var text = src ? (src === 'prompt' ? BOOK.prompt : src) : b.closest('.code').querySelector('code').textContent;
    copyText(text, b);
  });

  /* ---------- navigation ---------- */
  var FOUND = BOOK.pages.filter(function (p) { return p.id !== 'start'; });
  function buildNav() {
    var h = '<h2>Overview</h2><a href="#/">Library</a><a href="#/start">Get started</a><a href="#/ai">Use with AI</a><a href="#/downloads">Downloads</a>';
    h += '<h2>Foundations</h2>' + FOUND.map(function (p) { return '<a href="#/f/' + p.id + '">' + esc(p.title) + '</a>'; }).join('');
    BOOK.groups.forEach(function (g) {
      h += '<h2>' + esc(g) + '</h2>';
      BOOK.components.filter(function (c) { return c.group === g; }).forEach(function (c) {
        h += '<a href="#/c/' + c.id + '">' + esc(c.name) + (c.added ? '<span class="new">New</span>' : '') + '</a>';
      });
    });
    nav.innerHTML = h;
  }
  function markNav(hash) {
    nav.querySelectorAll('a').forEach(function (a) {
      if (a.getAttribute('href') === hash) { a.setAttribute('aria-current', 'page'); if (!isVisible(a)) a.scrollIntoView({ block: 'nearest' }); }
      else a.removeAttribute('aria-current');
    });
  }
  function isVisible(a) { var r = a.getBoundingClientRect(), n = nav.getBoundingClientRect(); return r.top >= n.top && r.bottom <= n.bottom; }
  function setCrumbs(parts) {
    crumbs.innerHTML = parts.map(function (p, i) {
      return i === parts.length - 1 ? '<span aria-current="page">' + esc(p[0]) + '</span>' : '<a href="' + p[1] + '">' + esc(p[0]) + '</a><span aria-hidden="true">/</span>';
    }).join('');
  }
  function openNav() { side.classList.add('is-open'); scrim.hidden = false; requestAnimationFrame(function () { scrim.classList.add('is-on'); }); }
  function closeNav() { side.classList.remove('is-open'); scrim.classList.remove('is-on'); setTimeout(function () { scrim.hidden = true; }, 220); }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-open-nav]')) openNav();
    else if (e.target.closest('[data-close-nav]') || e.target.closest('#nav a')) closeNav();
  });

  /* ---------- pages ---------- */
  function home() {
    setCrumbs([['Library', '#/']]);
    var cards = BOOK.components.map(card).join('');
    var filters = ['All'].concat(BOOK.groups).map(function (g, i) {
      var n = i ? BOOK.components.filter(function (c) { return c.group === g; }).length : BOOK.components.length;
      return '<button type="button" class="chip" data-filter="' + (i ? esc(g) : '') + '" aria-pressed="' + (i === 0) + '">' + esc(g) + ' <small>' + n + '</small></button>';
    }).join('');
    var found = FOUND.map(function (p) { return '<a class="tile" href="#/f/' + p.id + '"><b>' + esc(p.title) + '</b><span>' + esc(p.lead) + '</span></a>'; }).join('');
    main.innerHTML =
      '<section class="hero" aria-labelledby="heroTitle">' +
        '<div class="hero__copy"><p class="kicker">Brand book</p><h1 id="heroTitle">TEDxAteneodeManilaU Brand Standards</h1>' +
        '<p>This brand book sets the standard for how TEDxAteneodeManilaU appears in public. It defines the language, colour, typography, motion and components for the event website, and every part may be used directly or through an AI tool.</p>' +
        '<div class="hero__cta"><button class="tx-btn tx-btn--primary" type="button" data-open-install>Use with AI</button><a class="tx-btn tx-btn--secondary" href="#/start">Get started</a></div>' +
        '<p class="hero__meta">' + BOOK.components.length + ' live components and ' + FOUND.length + ' foundations, in dark and light, with no framework needed.</p></div>' +
        '<div class="hero__logo"><div id="heroLogo"></div></div>' +
      '</section>' +
      '<nav class="starts" aria-label="Common starting points">' +
        '<a data-tone="blue" href="#/c/speakercard"><b>Present the speakers</b><span>Cards, a line-up and full profiles, always in colour.</span></a>' +
        '<a data-tone="teal" href="#/c/agenda"><b>Show the programme</b><span>Sessions, new times and what is on stage now.</span></a>' +
        '<a data-tone="plum" href="#/c/registrationstatus"><b>Open registration</b><span>Status, guests, a last check and the ticket.</span></a>' +
      '</nav>' +
      '<section class="sect"><div class="sect__head"><h2>Components</h2><span class="note" id="shown" role="status"></span></div><div class="filters" role="group" aria-label="Filter components">' + filters + '</div><div class="gallery">' + cards + '</div></section>' +
      '<section class="sect"><div class="sect__head"><h2>Foundations</h2></div><div class="grid">' + found + '</div></section>' +
      '<section class="sect"><div class="sect__head"><h2>Build with AI</h2><a href="#/ai">Full guide</a></div><div class="ai3">' +
        '<a class="tile" href="#/ai"><b>One skill for every assistant</b><span>The same download works in Claude, ChatGPT and Gemini, and it then loads automatically for event work.</span></a>' +
        '<a class="tile" href="#/ai/kit"><b>Starter kit for a repository</b><span>One command gives Codex, Gemini CLI, Cursor, Copilot and other coding agents the same rules.</span></a>' +
        '<a class="tile" href="#/ai/claude"><b>Claude design system</b><span>The same standards are available within Claude, and access may be requested here.</span></a>' +
      '</div></section>';
    if (S) S.boot('#heroLogo', { mode: sessionStorage.getItem('tx-book-seen') ? 'short' : 'full' }); sessionStorage.setItem('tx-book-seen', '1');
    main.querySelector('.filters').addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]'); if (!b) return;
      var g = b.getAttribute('data-filter'), n = 0;
      main.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      main.querySelectorAll('.pcard').forEach(function (c) { var on = !g || c.dataset.group === g; c.hidden = !on; if (on) { c.style.setProperty('--i', Math.min(n, 8)); n++; } });
      var grid = main.querySelector('.gallery'); grid.classList.remove('is-filtered'); void grid.offsetWidth; grid.classList.add('is-filtered');
      document.getElementById('shown').textContent = g ? n + (n === 1 ? ' component' : ' components') : '';
    });
    livePreviews(main.querySelector('.gallery'));
  }

  function card(c) {
    return '<a class="pcard" href="#/c/' + c.id + '" data-group="' + esc(c.group) + '" data-dir="' + c.dir + '">' +
      '<span class="pcard__shot"><img src="thumbs/' + c.dir + '.webp" width="800" height="500" loading="lazy" decoding="async" alt=""></span>' +
      '<span class="pcard__txt"><b>' + esc(c.name) + '</b><small>' + esc(c.group) + '</small></span></a>';
  }
  /* Resting the pointer on a card plays the real component in place of its picture. */
  function livePreviews(root) {
    if (!root || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var timer, live;
    function stop() { clearTimeout(timer); if (live) { live.remove(); live = null; } }
    root.addEventListener('mouseover', function (e) {
      var c = e.target.closest('.pcard'); if (!c || c.contains(e.relatedTarget)) return;
      stop();
      timer = setTimeout(function () {
        var shot = c.querySelector('.pcard__shot'), f = document.createElement('iframe');
        f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.title = '';
        f.style.transform = 'scale(' + shot.clientWidth / 640 + ')';
        f.addEventListener('load', function () { f.classList.add('is-on'); });
        f.src = 'previews/' + c.dataset.dir + '.html?theme=dark'; shot.appendChild(f); live = f;
      }, 220);
    });
    root.addEventListener('mouseout', function (e) { var c = e.target.closest('.pcard'); if (c && !c.contains(e.relatedTarget)) stop(); });
  }

  function page(p) {
    setCrumbs([['Library', '#/'], [p.id === 'start' ? 'Overview' : 'Foundations', p.id === 'start' ? '#/' : '#/f/colour'], [p.title, '']]);
    var wide = /colour|type|space|imagery|sample|svg/.test(p.id);
    main.innerHTML = '<header class="ph"><p class="kicker">' + esc(p.kicker) + '</p><h1>' + esc(p.title) + '</h1><p class="lead">' + esc(p.lead) + '</p></header>' +
      '<div class="doc' + (wide ? ' doc--wide' : '') + '"><article class="prose' + (wide ? ' wide' : '') + '">' + p.html + '</article></div>' + pager('#/' + (p.id === 'start' ? 'start' : 'f/' + p.id));
    main.querySelectorAll('.device').forEach(function (d) { /* the page keeps its real width, and the frame scales it to fit */
      var s = d.querySelector('.device__screen'), w = d.classList.contains('device--phone') ? 390 : 1280;
      var fit = function () { d.style.setProperty('--fit', s.clientWidth / w); }; fit();
      if (window.ResizeObserver) new ResizeObserver(fit).observe(s);
    });
    if (p.id === 'svg') svgLibrary();
    var heads = main.querySelectorAll('.prose h2');
    if (!wide && heads.length > 3) {
      var toc = document.createElement('nav'); toc.className = 'toc'; toc.setAttribute('aria-label', 'On this page');
      toc.innerHTML = '<p>On this page</p>' + Array.prototype.map.call(heads, function (h) { return '<button type="button" data-to="' + h.id + '">' + esc(h.textContent) + '</button>'; }).join('');
      main.querySelector('.doc').appendChild(toc);
      toc.addEventListener('click', function (e) {
        var b = e.target.closest('[data-to]'); if (!b) return;
        var h = document.getElementById(b.dataset.to); h.tabIndex = -1; h.focus({ preventScroll: true });
        h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
      if (window.IntersectionObserver) {
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (x) { if (x.isIntersecting) toc.querySelectorAll('button').forEach(function (b) { b.classList.toggle('is-here', b.dataset.to === x.target.id); }); });
        }, { rootMargin: '-80px 0px -65% 0px' });
        heads.forEach(function (h) { io.observe(h); });
      }
    }
  }

  function svgLibrary() {
    var one = document.getElementById('svgone'), q = document.getElementById('svgq'), all = main.querySelectorAll('[data-svg]');
    function show(b) {
      all.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      var n = b.dataset.svg, art = b.querySelector('svg').cloneNode(true); art.removeAttribute('aria-hidden');
      var src = art.outerHTML.replace(/><\/(path|circle|rect|ellipse|line|polyline|polygon)>/g, '/>');
      one.innerHTML = '<div class="svgs__big">' + b.querySelector('svg').outerHTML + '</div><div class="svgs__txt"><b>' + n + '</b><p>' + esc(b.dataset.use) + '.</p></div><div class="svgs__acts">' +
        '<button class="tx-btn tx-btn--inverse tx-btn--sm" type="button" data-one="svg">Copy SVG</button><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-one="use">Sprite code</button>' +
        '<a class="tx-btn tx-btn--secondary tx-btn--sm" href="assets/svg/icons/' + n + '.svg" download>Download</a></div>';
      one.querySelector('[data-one="svg"]').onclick = function (e) { copyText(src.replace('<svg ', '<svg aria-hidden="true" '), e.currentTarget); };
      one.querySelector('[data-one="use"]').onclick = function (e) { copyText('<svg width="18" height="18" aria-hidden="true"><use href="/svg/sprite.svg#' + n + '"/></svg>', e.currentTarget); };
    }
    all.forEach(function (b) { b.addEventListener('click', function () { show(b); }); });
    q.addEventListener('input', function () {
      var v = q.value.trim().toLowerCase(), n = 0;
      all.forEach(function (b) { var on = (b.dataset.svg + ' ' + b.dataset.use).toLowerCase().indexOf(v) >= 0; b.parentNode.hidden = !on; if (on) n++; });
      main.querySelectorAll('[data-svgs]').forEach(function (x) { x.hidden = !x.querySelector('li:not([hidden])'); });
      document.getElementById('svgn').textContent = !v ? '' : n ? n + (n === 1 ? ' icon' : ' icons') : 'No icon matches. Please try another word, or see "When an icon is missing" below.';
    });
    show(all[0]);
  }

  var ORDER = [['#/start', 'Get started']].concat(FOUND.map(function (p) { return ['#/f/' + p.id, p.title]; }), BOOK.components.map(function (c) { return ['#/c/' + c.id, c.name]; }));
  function pager(hash) {
    var i = ORDER.findIndex(function (o) { return o[0] === hash; });
    if (i < 0) return '';
    var prev = ORDER[i - 1], next = ORDER[i + 1];
    return '<nav class="pager" aria-label="Next and previous">' +
      (prev ? '<a href="' + prev[0] + '"><small>Previous</small><b>' + esc(prev[1]) + '</b></a>' : '') +
      (next ? '<a class="next" href="' + next[0] + '"><small>Next</small><b>' + esc(next[1]) + '</b></a>' : '') + '</nav>';
  }

  var theme = localStorage.getItem('tx-book-preview-theme') === 'light' ? 'light' : 'dark';
  function component(c, tab) {
    setCrumbs([['Library', '#/'], [c.group, '#/'], [c.name, '']]);
    var related = BOOK.components.filter(function (x) { return x.group === c.group && x.id !== c.id; });
    main.innerHTML =
      '<header class="ph"><p class="kicker">' + esc(c.group) + '</p><h1>' + esc(c.name) + '</h1><p class="lead">' + esc(c.summary) + '</p>' +
        (c.added ? '<span class="tx-status tx-status--info">Added for the public website</span>' : '') + '</header>' +
      '<div class="cbar"><div class="utabs" role="tablist" aria-label="' + esc(c.name) + '">' +
        ['Preview', 'Code', 'Guidelines'].map(function (t) { var id = t.toLowerCase(); return '<button type="button" role="tab" id="tab-' + id + '" aria-controls="panel-' + id + '" aria-selected="' + (id === tab) + '" tabindex="' + (id === tab ? 0 : -1) + '">' + t + '</button>'; }).join('') +
      '</div><div class="tools">' +
        '<div class="seg" role="group" aria-label="Preview theme"><button type="button" data-theme-set="dark" aria-pressed="' + (theme === 'dark') + '">Dark</button><button type="button" data-theme-set="light" aria-pressed="' + (theme === 'light') + '">Light</button></div>' +
        '<button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>' +
        '<button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-copy-ai>Copy for AI</button>' +
      '</div></div>' +
      '<section class="panel" id="panel-preview" role="tabpanel" aria-labelledby="tab-preview"' + (tab === 'preview' ? '' : ' hidden') + '>' +
        '<div class="stagebox' + (theme === 'light' ? ' stagebox--light' : '') + '"><iframe title="' + esc(c.name) + ' preview" loading="eager" style="height:' + c.height + 'px" src="previews/' + c.dir + '.html?theme=' + theme + '"></iframe></div>' +
        '<p class="note">' + esc(c.subtitle) + '. <a href="previews/' + c.dir + '.html?theme=' + theme + '" target="_blank" rel="noopener">Open it on its own page</a>.</p>' +
      '</section>' +
      '<section class="panel" id="panel-code" role="tabpanel" aria-labelledby="tab-code"' + (tab === 'code' ? '' : ' hidden') + '>' +
        '<p class="note">This is the markup and script exactly as the preview runs them. Load tokens.css, stage.css and stage.js first, as Get started explains.</p>' + code(c.code, 'html') +
      '</section>' +
      '<section class="panel prose guide" id="panel-guidelines" role="tabpanel" aria-labelledby="tab-guidelines"' + (tab === 'guidelines' ? '' : ' hidden') + '>' + c.guide + '</section>' +
      (related.length ? '<section class="related"><h2>More in ' + esc(c.group) + '</h2><div class="gallery gallery--sm">' + related.slice(0, 4).map(card).join('') + '</div></section>' : '') +
      pager('#/c/' + c.id);

    var frame = main.querySelector('iframe');
    function fit() {
      try {
        var d = frame.contentDocument; if (!d || !d.body) return;
        var h = Math.max(c.height, Math.ceil(d.documentElement.scrollHeight));
        frame.style.height = Math.min(h, 1400) + 'px';
      } catch { /* not available here */ }
    }
    frame.addEventListener('load', function () {
      fit();
      try { var ro = new ResizeObserver(fit); ro.observe(frame.contentDocument.body); } catch { /* not available here */ }
    });
    livePreviews(main.querySelector('.related .gallery'));
    main.querySelector('[data-copy-ai]').addEventListener('click', function (e) {
      var b = e.currentTarget;
      fetch('skill/references/components/' + c.dir + '.md').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (md) {
        copyText('Use this component from the TEDxAteneodeManilaU Stage brand system, and keep its markup and classes. It is the minimum standard, so the page around it may be original. The rules that always apply are at ' + SITE + 'llms.txt\n\n' + md, b);
      }).catch(function () { toast('This could not be copied. Please open the Code tab instead.'); });
    });
    main.querySelector('[data-replay]').addEventListener('click', function () { frame.contentWindow.location.reload(); });
    main.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.addEventListener('click', function () {
        theme = b.getAttribute('data-theme-set'); localStorage.setItem('tx-book-preview-theme', theme);
        main.querySelectorAll('[data-theme-set]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        main.querySelector('.stagebox').classList.toggle('stagebox--light', theme === 'light');
        frame.src = 'previews/' + c.dir + '.html?theme=' + theme;
        main.querySelector('.note a').href = frame.src;
      });
    });
    var tabs = main.querySelectorAll('[role="tab"]');
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!n) return;
        var next = tabs[(i + n + tabs.length) % tabs.length]; next.focus(); select(next);
      });
    });
    function select(t) {
      tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
      var id = t.id.replace('tab-', '');
      history.replaceState(null, '', '#/c/' + c.id + (id === 'preview' ? '' : '/' + id));
      if (id === 'preview') fit();
    }
  }

  /* ---------- AI install guide ---------- */
  function guides() {
    var agentsUnix = 'curl -fsSL ' + ZIP + ' -o tedx-stage-skill.zip && mkdir -p ~/.agents/skills && unzip -o tedx-stage-skill.zip -d ~/.agents/skills && rm tedx-stage-skill.zip';
    var agentsWin = 'iwr ' + ZIP + ' -OutFile tedx-stage-skill.zip; Expand-Archive tedx-stage-skill.zip "$HOME\\.agents\\skills" -Force; Remove-Item tedx-stage-skill.zip';
    var ask = ask0();
    var unix = 'curl -fsSL ' + ZIP + ' -o tedx-stage-skill.zip && mkdir -p ~/.claude/skills && unzip -o tedx-stage-skill.zip -d ~/.claude/skills && rm tedx-stage-skill.zip';
    var win = 'iwr ' + ZIP + ' -OutFile tedx-stage-skill.zip; Expand-Archive tedx-stage-skill.zip "$HOME\\.claude\\skills" -Force; Remove-Item tedx-stage-skill.zip';
    var KIT = SITE + BOOK.starter;
    var kitUnix = 'curl -fsSL ' + KIT + ' -o tedx-stage-starter.zip && unzip -n tedx-stage-starter.zip && rm tedx-stage-starter.zip';
    var kitWin = 'iwr ' + KIT + ' -OutFile tedx-stage-starter.zip; Expand-Archive tedx-stage-starter.zip .; Remove-Item tedx-stage-starter.zip';
    var links = '<link rel="stylesheet" href="' + SITE + 'assets/tokens.css">\n<link rel="stylesheet" href="' + SITE + 'assets/stage.css">\n<script src="' + SITE + 'assets/stage.js"></script>';
    var download = '<div class="dl"><a class="tx-btn tx-btn--primary" href="' + BOOK.zip + '" download>Download the skill (.zip)</a>' +
      (BOOK.drive ? '<a class="tx-btn tx-btn--secondary" href="' + esc(BOOK.drive) + '" target="_blank" rel="noopener">Get it from Google Drive</a>' : '') + '</div>';
    var fullDl = '<div class="dl"><a class="tx-btn tx-btn--secondary" href="llms-full.txt" download="tedx-stage-brand-book.txt">Download the book as one file</a></div>';
    var brief = code(BOOK.prompt, 'brief');
    function kitStep(title, why) {
      return '<li><h3>' + title + '</h3><p>' + why + ' Run this from the root of the event site repository, then commit what it adds. It never overwrites a file that is already there, so if you already have one of these files, copy our section into it by hand.</p>' +
        code(kitUnix, 'bash') + '<p>On Windows, run this in PowerShell instead.</p>' + code(kitWin, 'powershell') + '</li>';
    }
    function step(title, text, extra) { return '<li><h3>' + title + '</h3><p>' + text + '</p>' + (extra || '') + '</li>'; }
    var bookStep = step('Give it the whole book', 'Download the book as one plain-text file, which holds every rule, token and component with working code. Attach it wherever your tool accepts files.', fullDl);
    var assetStep = step('Copy the files into the site', 'The kit places tokens.css, stage.css, stage.js, the logos and the fonts in <code>.agents/skills/tedx-stage/assets</code>. Move them wherever your site serves files from, and load them in that order.');
    return {
      code: { label: 'Claude', html:
        '<h3 class="gh">Claude Code</h3><ol class="steps">' +
        step('Install it for yourself', 'Run this once in a terminal on Mac or Linux, and it puts the skill where Claude Code looks for it in every project.', code(unix, 'bash') + '<p>On Windows, run this in PowerShell instead.</p>' + code(win, 'powershell')) +
        kitStep('Or set up the whole repository', 'The starter kit adds the skill and a CLAUDE.md, so everyone who clones the repository gets them too.') +
        step('Make a request', 'Start Claude Code in the project and ask in plain words, for example "Build the speakers page for the TEDx site." Claude loads the rules by itself, so the brief does not need to be pasted again.') +
        '</ol><h3 class="gh">Claude app</h3><ol class="steps">' +
        step('Download the skill', 'Keep the file zipped, because the app reads it as it is.', download) +
        step('Upload it in Settings', 'On claude.ai or the desktop app, open Settings, go to Capabilities, find Skills, choose Upload skill and pick the zip. The exact wording can shift a little between versions, but Skills always sits in Settings.') +
        step('Use it in any chat', 'State the request plainly, for example "Write the sign-up page copy and markup for TEDxAteneodeManilaU." Claude then picks up the skill on its own.') +
        '</ol>' },
      chatgpt: { label: 'ChatGPT', title: 'ChatGPT and Codex', html:
        '<h3 class="gh">ChatGPT skill</h3><ol class="steps">' +
        step('Download the skill', 'ChatGPT uses the same skill format as Claude, so this is the same file. Keep it zipped.', download) +
        step('Upload it', 'In the sidebar, open Plugins, then the Plugin Directory, then the Skills tab. Choose Add, then Upload from your computer, and select the file. ChatGPT scans it first, and then it is ready to use.') +
        step('Make a request', 'State the request plainly, for example "Build the speakers page for TEDxAteneodeManilaU." ChatGPT then loads the skill when the task matches.') +
        '</ol><p class="note">OpenAI lists skills for Business, Enterprise, Healthcare and Edu workspaces, and an administrator may need to allow uploads. If the Skills tab is not shown, use a project instead, as described next.</p>' +
        '<h3 class="gh">ChatGPT without skills</h3><ol class="steps">' +
        step('Create a project and add the brief', 'Create a project named "TEDx event site", open its settings, and paste this under Instructions.', brief) +
        bookStep +
        '</ol><h3 class="gh">Codex</h3><ol class="steps">' +
        step('Install the skill for yourself', 'Codex reads skills from the <code>.agents/skills</code> folder. Run this once, and the skill is available in every project.', code(agentsUnix, 'bash') + '<p>On Windows, run this in PowerShell instead.</p>' + code(agentsWin, 'powershell')) +
        kitStep('Or set up the whole repository', 'The starter kit adds the same skill to the repository, together with an AGENTS.md that Codex reads before it starts.') +
        '</ol>' },
      gemini: { label: 'Gemini', html:
        '<h3 class="gh">Gemini app skill</h3><ol class="steps">' +
        step('Download the skill', 'Gemini accepts the same file. Keep it zipped.', download) +
        step('Upload it', 'On gemini.google.com, open Customize in the sidebar (it may appear under More), then Skills. Choose Create, then Upload, select the file, and confirm with Create.') +
        step('Share it with the team', 'On the Skills page, open the menu beside the skill and choose Share skill. Each person may be added as a viewer or an editor.') +
        '</ol><p class="note">Google requires you to be signed in and at least 18 years old. If Skills is not shown for your account, create a Gem instead: paste the brief from the Other tools tab into its instructions, and add the book file as knowledge.</p>' +
        '<h3 class="gh">Gemini CLI and Antigravity</h3><ol class="steps">' +
        step('Install the skill for yourself', 'Gemini CLI reads skills from <code>~/.agents/skills</code>, so the command is the same as for Codex.', code(agentsUnix, 'bash') + '<p>On Windows, run this in PowerShell instead.</p>' + code(agentsWin, 'powershell')) +
        kitStep('Or set up the whole repository', 'The starter kit adds the skill and a GEMINI.md, which Gemini CLI loads from the project folder.') +
        '</ol><p class="note">Since June 2026, Google has replaced Gemini CLI with Antigravity CLI for free and Google One accounts. In Antigravity, open the repository with the starter kit in place.</p>' },
      deepseek: { label: 'DeepSeek', html:
        '<h3 class="gh">DeepSeek chat</h3><ol class="steps">' +
        step('Attach the book to a new chat', 'DeepSeek chat has no saved instructions yet, so start each new chat by attaching the book file.', fullDl) +
        step('Send the brief as your first message', 'Paste this before your request, and then keep working on one page per chat, since a long chat drifts away from the rules.', brief) +
        '</ol><h3 class="gh">DeepSeek inside a coding tool</h3><ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'If you use DeepSeek through Cline, Roo Code, Continue, Cursor or another editor, the rules travel with the repository instead of the model. Most of these read AGENTS.md, and the kit also includes Cline\'s rules folder.') +
        '</ol>' },
      editors: { label: 'Cursor', title: 'Cursor, Copilot and Windsurf', html:
        '<ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'The kit holds the skill in <code>.agents/skills</code>, which Copilot also reads, together with rules files for Cursor, Copilot, Windsurf and Cline and an AGENTS.md for every other agent.') +
        assetStep +
        step('Make a request', 'Open the chat or agent panel and ask, for example "Build the FAQ section." The tool reads its rules file on its own, so there is nothing to paste.') +
        '</ol>' },
      other: { label: 'Other tools', title: 'v0, Lovable, Bolt and other tools', html:
        '<ol class="steps">' +
        step('Give it the brief', 'Paste this into the project instructions or knowledge of v0, Lovable, Bolt or Replit, or into the first message of a chat in any other assistant.', brief) +
        step('Load the three files', 'For a quick prototype, link them straight from this site. For the real event site, download the starter kit and use the files in its <code>.agents/skills/tedx-stage/assets</code> folder, so the site never depends on this page.', code(links, 'html')) +
        step('If it can read a link, send this instead', 'The address below opens a short page with every rule and a map. The tool then reads only the components it needs, so it stays fast and accurate.', code(ask, 'brief')) +
        '</ol>' },
      claude: { label: 'Design system', html:
        '<div class="cards2">' +
        '<div class="card"><h3>Ask for access</h3><p>The design system is held in Claude and is available only to people with whom it has been shared. Please provide your email address, and the web development head will review your request.</p>' + accessForm() + '</div>' +
        '<div class="card"><h3>If you already have access</h3><p>Open it in Claude, then tell Claude to use the TEDxAteneodeManilaU Stage design system whenever you build something for the event.</p><a class="tx-btn tx-btn--secondary" href="' + esc(BOOK.claude) + '" target="_blank" rel="noopener">Open the design system</a>' +
          '<p class="card__fine">A skill was chosen over an MCP server because everything here is fixed reference material, so no server is required. A skill also works offline, and Claude, ChatGPT and Gemini all accept it.</p></div>' +
        '</div>' },
    };
  }
  var TOOL_KEYS = ['code', 'chatgpt', 'gemini', 'deepseek', 'editors', 'other', 'claude'];

  /* ---------- access request (stored in the portal, notifies the developer) ---------- */
  var formSeq = 0;
  function accessForm() {
    var n = ++formSeq;
    return '<form class="req" data-access novalidate>' +
      '<div class="tx-field"><label for="rq-name-' + n + '">Full name</label><input class="tx-input" id="rq-name-' + n + '" name="name" autocomplete="name" maxlength="120" required></div>' +
      '<div class="tx-field"><label for="rq-email-' + n + '">Email address used for Claude</label><input class="tx-input" id="rq-email-' + n + '" name="email" type="email" autocomplete="email" maxlength="254" required></div>' +
      '<div class="tx-field"><label for="rq-note-' + n + '">Purpose of the request <span class="opt">(optional)</span></label><input class="tx-input" id="rq-note-' + n + '" name="note" maxlength="500"></div>' +
      '<p class="req__msg" role="status" aria-live="polite"></p>' +
      '<button class="tx-btn tx-btn--inverse tx-btn--block" type="submit"><span class="tx-btn__label">Request access</span></button></form>';
  }
  function deviceId() {
    var k = 'tx-book-device', v = localStorage.getItem(k);
    if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)); localStorage.setItem(k, v); }
    return v;
  }
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-access]'); if (!f) return;
    e.preventDefault();
    var msg = f.querySelector('.req__msg'), btn = f.querySelector('button[type="submit"]');
    var name = f.name.value.trim(), email = f.email.value.trim(), note = f.note.value.trim();
    msg.className = 'req__msg'; f.name.removeAttribute('aria-invalid'); f.email.removeAttribute('aria-invalid');
    if (!name) { msg.textContent = 'Please enter your full name.'; msg.classList.add('is-warn'); f.name.setAttribute('aria-invalid', 'true'); f.name.focus(); if (S) S.nudge(f.name); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Please enter a complete email address, because access will be granted to it.'; msg.classList.add('is-warn'); f.email.setAttribute('aria-invalid', 'true'); f.email.focus(); if (S) S.nudge(f.email); return; }
    var cfg = window.NOMINATE_CONFIG || {};
    if (!cfg.url || !cfg.key) { msg.textContent = 'Requests are not available on this copy of the site. Please contact the web development head instead.'; msg.classList.add('is-warn'); return; }
    btn.disabled = true; btn.querySelector('.tx-btn__label').textContent = 'Sending';
    fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/request_brand_book_access', {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify({ p_email: email, p_name: name, p_note: note || null, p_device: deviceId() })
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (res) {
      if (res && res.ok) {
        f.innerHTML = '<div class="req__done"><span class="tx-status tx-status--ok">Request sent</span><p>Thank you. Once access is granted, Claude will send an invitation to ' + esc(email) + '. In the meantime, the skill on this page provides the same standards.</p></div>';
        return;
      }
      var why = { limit: 'Several requests have already been received from you today. Please allow time for a reply.', busy: 'Many requests are being received at present. Please try again in a few minutes.', closed: 'Requests are currently paused. Please contact the web development head instead.' }[res && res.reason] || 'Please check your name and email address, and then try again.';
      throw new Error(why);
    }).catch(function (err) {
      msg.textContent = /^\d+$|fetch|network/i.test(err.message) ? 'The request could not be sent. Please check your connection and try again.' : err.message;
      msg.classList.add('is-warn'); btn.disabled = false; btn.querySelector('.tx-btn__label').textContent = 'Request access';
    });
  });

  /* ---------- downloads ---------- */
  function downloads() {
    setCrumbs([['Library', '#/'], ['Overview', '#/'], ['Downloads', '']]);
    var files = [
      ['assets/tokens.css', 'tokens.css', 'Every colour, size, radius, shadow and timing as CSS variables, for both dark and light.'],
      ['assets/stage.css', 'stage.css', 'All the component and motion styles, which load after tokens.css.'],
      ['assets/stage.js', 'stage.js', 'The motion helpers, available as window.TEDxStage, with no dependencies.'],
      ['assets/core.min.css', 'core.min.css', 'A smaller file with the shared styles only, for pages without forms. Add forms.min.css or scenes.min.css when a page needs them.'],
      ['assets/core.min.js', 'core.min.js', 'The matching script, which always loads before forms.min.js and scenes.min.js.'],
      ['assets/forms.min.css', 'forms.min.css', 'Fields, choices, pickers and their error states.'],
      ['assets/forms.min.js', 'forms.min.js', 'The helpers for those form components, including the checks.'],
      ['assets/scenes.min.css', 'scenes.min.css', 'The larger scroll effects, the line-up, the programme board and the ticket.'],
      ['assets/scenes.min.js', 'scenes.min.js', 'The helpers for those scenes.'],
      ['assets/stage.d.ts', 'stage.d.ts', 'Types for every helper and its options, for TypeScript projects.'],
      ['assets/tokens.json', 'tokens.json', 'The same tokens as data, with a note on where each is used.'],
      ['tedx-svg-library.zip', 'SVG library', 'Every icon and line graphic, together with the sprite, with a guide to their meanings.'],
      ['assets/fonts/inter-latin-opsz-normal.woff2', 'Inter Variable', 'The typeface TED names as its standard, used for all text under the Open Font License.'],
      ['llms.txt', 'llms.txt', 'The rules and a map of the book, for AI tools that open links.'],
      ['llms-full.txt', 'llms-full.txt', 'The complete brand book as plain text, for tools that search an uploaded file.'],
    ];
    main.innerHTML = '<header class="ph"><p class="kicker">Overview</p><h1>Downloads</h1><p class="lead">The logo, the typeface and every file required by the components are available below. These files are public and may be downloaded without an account.</p></header>' +
      '<section class="sect"><div class="sect__head"><h2>Logo</h2></div>' +
        '<div class="logos"><figure class="logos__dark"><img src="assets/tedx-logo-on-dark.png" alt="TEDxAteneodeManilaU logo with a white name"><figcaption><span>For dark grounds and every stage</span><a class="tx-btn tx-btn--inverse tx-btn--sm" href="assets/tedx-logo-on-dark.png" download>Download PNG</a></figcaption></figure>' +
        '<figure class="logos__light"><img src="assets/tedx-logo-on-light.png" alt="TEDxAteneodeManilaU logo with a near-black name"><figcaption><span>For light grounds</span><a class="tx-btn tx-btn--secondary tx-btn--sm" href="assets/tedx-logo-on-light.png" download>Download PNG</a></figcaption></figure></div>' +
        '<p class="note">Both are 2087 by 322 pixels with a transparent background. Use them as they are: never redraw, retype or recolour the logo, and keep the licence line on every page that shows it.</p></section>' +
      '<section class="sect"><div class="sect__head"><h2>Skill for Claude, ChatGPT and Gemini</h2></div><div class="dl"><a class="tx-btn tx-btn--primary" href="' + BOOK.zip + '" download>Download the skill (.zip)</a>' +
        (BOOK.drive ? '<a class="tx-btn tx-btn--secondary" href="' + esc(BOOK.drive) + '" target="_blank" rel="noopener">Open it in Google Drive</a>' : '') +
        '</div><p class="note">It contains every file listed below, together with the standards and all components. To install it, follow the steps in <a href="#/ai">Use with AI</a>.</p></section>' +
      '<section class="sect"><div class="sect__head"><h2>Files</h2></div><ul class="files">' +
        files.map(function (f) { return '<li><div><b>' + esc(f[1]) + '</b><span>' + esc(f[2]) + '</span></div><a class="tx-btn tx-btn--secondary tx-btn--sm" href="' + f[0] + '" download>Download</a></li>'; }).join('') +
      '</ul></section>';
  }

  function ask0() { return 'Read ' + SITE + 'llms.txt and follow every rule in it. Then open only the files that this task needs. The components are the minimum standard, so you may also design something new, as innovating.md explains.\n\nTask: '; }
  function aiPage(sub) {
    setCrumbs([['Library', '#/'], ['Overview', '#/'], ['Use with AI', '']]);
    var g = guides();
    main.innerHTML = '<header class="ph"><p class="kicker">Overview</p><h1>Use with AI</h1><p class="lead">Provide your AI tool with these standards once, and the pages it builds will follow them. Instructions for each tool are set out below, and no sign-in is required.</p></header>' +
      '<section class="sect" id="how"><div class="sect__head"><h2>How an assistant reads this book</h2></div><div class="prose"><p>The book is too long to load at once, and an assistant that reads all of it becomes slower and less accurate. Therefore, it is divided into a short set of rules that always applies and small files that are opened only when needed.</p></div>' +
        '<div class="table"><table><thead><tr><th>Your situation</th><th>Best route</th><th>What the assistant reads</th></tr></thead><tbody>' +
        '<tr><td>Claude, ChatGPT or Gemini</td><td>Install the skill</td><td>The rules, then one file for each component used</td></tr>' +
        '<tr><td>A repository with a coding agent</td><td>Add the starter kit</td><td>The same skill, shared with everyone who clones the repository</td></tr>' +
        '<tr><td>Any assistant that opens links</td><td>Send it the address below</td><td>The rules and a map, then only the pages it needs</td></tr>' +
        '<tr><td>One component only</td><td>Press Copy for AI on its page</td><td>The guidelines and markup of that component</td></tr>' +
        '</tbody></table></div>' + code(ask0(), 'brief') + '</section>' +
      '<section class="sect" id="kit"><div class="sect__head"><h2>One kit for every coding agent</h2></div><div class="prose"><p>If the event website is kept in a repository, begin here. The starter kit adds the skill to <code>.agents/skills</code> and places each tool\'s own instruction file where that tool looks for it, so each member of the team may use a preferred tool.</p></div><div class="dl"><a class="tx-btn tx-btn--secondary" href="' + BOOK.starter + '" download>Download the starter kit (.zip)</a></div></section>' +
      TOOL_KEYS.map(function (k) { return '<section class="sect" id="' + k + '"><div class="sect__head"><h2>' + (k === 'claude' ? 'Claude design system' : (g[k].title || g[k].label)) + '</h2></div>' + g[k].html + '</section>'; }).join('') +
      '<section class="sect"><div class="sect__head"><h2>Review the result</h2></div><div class="prose"><p>The skill includes a small checker, which finds a shortened event name, a missing licence line, missing homepage items and a sponsor on the homepage. The assistant runs it before finishing, and you may also run it yourself. The checker cannot see images, so please go through the <a href="#/f/tedx">TEDx rules</a> before publishing.</p></div>' + code('node .agents/skills/tedx-stage/scripts/check-tedx.mjs src --home index.html', 'bash') + '</section>';
    if (sub) { var t = document.getElementById(sub); if (t) t.scrollIntoView(); }
  }

  /* ---------- install dialog ---------- */
  var dlg = document.getElementById('install'), installTabs = document.getElementById('installTabs'), installBody = document.getElementById('installBody');
  function openInstall(which) {
    var g = guides(), keys = TOOL_KEYS;
    which = which || localStorage.getItem('tx-book-tool') || 'code'; if (!g[which]) which = 'code';
    installTabs.innerHTML = keys.map(function (k) { return '<button type="button" role="tab" aria-selected="' + (k === which) + '" data-k="' + k + '">' + g[k].label + '</button>'; }).join('');
    installBody.innerHTML = g[which].html;
    installTabs.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      localStorage.setItem('tx-book-tool', b.dataset.k);
      installTabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      installBody.innerHTML = g[b.dataset.k].html;
    };
    if (!dlg.open) dlg.showModal();
  }
  document.addEventListener('click', function (e) {
    var oi = e.target.closest('[data-open-install]'); if (oi) openInstall(oi.getAttribute('data-open-install') || null);
    if (e.target.closest('[data-close-dialog]')) { var d = e.target.closest('dialog'); if (d) d.close(); }
  });
  [dlg, document.getElementById('search')].forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
  });

  /* ---------- search ---------- */
  var sd = document.getElementById('search'), q = document.getElementById('q'), results = document.getElementById('results'), active = 0, items = [];
  var INDEX = [{ t: 'Get started', h: '#/start', k: 'Overview', s: 'load install setup quick start recipe' }, { t: 'Use with AI', h: '#/ai', k: 'Overview', s: 'skill claude chatgpt openai codex gemini deepseek copilot cursor windsurf cline agents.md v0 lovable mcp prompt install starter kit access request' }, { t: 'Downloads', h: '#/downloads', k: 'Overview', s: 'logo png fonts inter tokens css js zip download assets files' }]
    .concat(FOUND.map(function (p) { return { t: p.title, h: '#/f/' + p.id, k: 'Foundations', s: p.lead + ' ' + p.html.replace(/<[^>]+>/g, ' ') }; }))
    .concat(BOOK.components.map(function (c) { return { t: c.name, h: '#/c/' + c.id, k: c.group, s: c.summary + ' ' + c.subtitle + ' ' + c.guide.replace(/<[^>]+>/g, ' ') }; }));
  function runSearch() {
    var v = q.value.trim().toLowerCase();
    items = INDEX.map(function (x) {
      var t = x.t.toLowerCase(), score = !v ? 1 : t.indexOf(v) === 0 ? 4 : t.indexOf(v) > -1 ? 3 : x.s.toLowerCase().indexOf(v) > -1 ? 1 : 0;
      return { x: x, score: score };
    }).filter(function (r) { return r.score; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 12).map(function (r) { return r.x; });
    active = 0;
    results.innerHTML = items.length ? items.map(function (x, i) { return '<li><a href="' + x.h + '" role="option" aria-selected="' + (i === 0) + '"><b>' + esc(x.t) + '</b><span>' + esc(x.k) + '</span></a></li>'; }).join('')
      : '<li class="empty">Nothing matches "' + esc(q.value) + '", so please try a component name, such as countdown.</li>';
  }
  function openSearch() { q.value = ''; runSearch(); if (!sd.open) sd.showModal(); q.focus(); }
  q.addEventListener('input', runSearch);
  q.addEventListener('keydown', function (e) {
    var links = results.querySelectorAll('a');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!links.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
      links.forEach(function (a, i) { a.setAttribute('aria-selected', String(i === active)); });
      links[active].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && links[active]) { e.preventDefault(); location.hash = links[active].getAttribute('href'); sd.close(); }
  });
  results.addEventListener('click', function (e) { if (e.target.closest('a')) sd.close(); });
  document.addEventListener('click', function (e) { if (e.target.closest('[data-open-search]')) { closeNav(); openSearch(); } });
  document.addEventListener('keydown', function (e) {
    var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); openSearch(); }
    if (e.key === 'Escape' && side.classList.contains('is-open')) closeNav();
  });

  /* ---------- router ---------- */
  function route() {
    var h = location.hash || '#/';
    var m, parts = h.replace(/^#\/?/, '').split('/');
    if (parts[0] === 'c' && (m = byId(BOOK.components, parts[1]))) { component(m, parts[2] || 'preview'); markNav('#/c/' + m.id); }
    else if (parts[0] === 'f' && parts[1] === 'voice') { location.replace('#/f/language'); return; }
    else if (parts[0] === 'c' && parts[1] === 'toast') { location.replace('#/c/toaster'); return; }
    else if (parts[0] === 'f' && (m = byId(FOUND, parts[1]))) { page(m); markNav('#/f/' + m.id); }
    else if (parts[0] === 'start') { page(byId(BOOK.pages, 'start')); markNav('#/start'); }
    else if (parts[0] === 'ai') { aiPage(parts[1]); markNav('#/ai'); }
    else if (parts[0] === 'downloads') { downloads(); markNav('#/downloads'); }
    else { home(); markNav('#/'); }
    var title = (main.querySelector('h1') || {}).textContent || 'Brand book';
    document.title = (h === '#/' || h === '' ? 'Home' : title) + ': TEDxAteneodeManilaU Brand Standards';
    main.classList.remove('is-entering'); void main.offsetWidth; main.classList.add('is-entering');
    if (!(parts[0] === 'ai' && parts[1])) window.scrollTo(0, 0);
    if (document.activeElement && document.activeElement !== document.body && !main.contains(document.activeElement) && !dlg.open) main.focus({ preventScroll: true });
  }

  buildNav();
  window.addEventListener('hashchange', route);
  route();
})();
