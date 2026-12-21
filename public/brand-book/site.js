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
    return '<div class="code' + (wrap ? ' code--wrap' : '') + '"><div class="code__bar"><span>' + esc(lang || 'text') + '</span><button class="copy" type="button" data-copy>Copy</button></div><pre><code>' + esc(text) + '</code></pre></div>';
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
        h += '<a href="#/c/' + c.id + '">' + esc(c.name) + (c.added ? '<span class="new" title="New for the public site"></span>' : '') + '</a>';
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
    var groups = BOOK.groups.map(function (g) {
      var list = BOOK.components.filter(function (c) { return c.group === g; });
      return '<div class="group"><h3>' + esc(g) + ' <small>' + list.length + '</small></h3><ul>' +
        list.map(function (c) { return '<li><a href="#/c/' + c.id + '">' + esc(c.name) + '</a></li>'; }).join('') + '</ul></div>';
    }).join('');
    var found = FOUND.map(function (p) { return '<a class="tile" href="#/f/' + p.id + '"><b>' + esc(p.title) + '</b><span>' + esc(p.lead) + '</span></a>'; }).join('');
    main.innerHTML =
      '<section class="hero" aria-labelledby="heroTitle">' +
        '<div class="hero__copy"><p class="kicker">Brand book</p><h1 id="heroTitle">TEDxAteneodeManilaU Stage</h1>' +
        '<p>This book holds every colour, typeface and animation from the Core Workspace, so the public event site feels like part of the same production. You can copy any piece by hand, or hand the whole book to your AI.</p>' +
        '<div class="hero__cta"><button class="tx-btn tx-btn--primary" type="button" data-open-install>Add it to your AI</button><a class="tx-btn tx-btn--secondary" href="#/start">Get started</a></div>' +
        '<ul class="hero__meta"><li><b>' + BOOK.components.length + '</b> live components</li><li><b>' + FOUND.length + '</b> foundations</li><li>Dark and light</li><li>No framework needed</li></ul></div>' +
        '<div class="hero__stage tx-stage" aria-hidden="true"><div id="heroBoot"></div></div>' +
      '</section>' +
      '<section class="sect"><div class="sect__head"><h2>Foundations</h2></div><div class="grid">' + found + '</div></section>' +
      '<section class="sect"><div class="sect__head"><h2>Components</h2><a href="#/c/' + BOOK.components[0].id + '">Start with the ' + esc(BOOK.components[0].name) + '</a></div><div class="groups">' + groups + '</div></section>' +
      '<section class="sect"><div class="sect__head"><h2>Build with AI</h2><a href="#/ai">Full guide</a></div><div class="ai3">' +
        '<a class="tile" href="#/ai"><b>Claude Skill</b><span>One download teaches Claude Code and the Claude apps the whole system, and it then loads by itself whenever you build for the event.</span></a>' +
        '<a class="tile" href="#/ai/kit"><b>ChatGPT, Gemini, DeepSeek and more</b><span>Each tool gets its own set-up, and one starter kit covers every coding agent in the repository.</span></a>' +
        '<a class="tile" href="#/ai/claude"><b>Claude design system</b><span>This is the same book inside Claude. Ask for access here, and we will add you.</span></a>' +
      '</div></section>';
    var host = document.getElementById('heroBoot');
    if (host && S) { host.style.position = 'absolute'; host.style.inset = '0'; S.boot(host, { mode: sessionStorage.getItem('tx-book-seen') ? 'short' : 'full' }); sessionStorage.setItem('tx-book-seen', '1'); }
  }

  function page(p) {
    setCrumbs([['Library', '#/'], [p.id === 'start' ? 'Overview' : 'Foundations', p.id === 'start' ? '#/' : '#/f/colour'], [p.title, '']]);
    main.innerHTML = '<header class="ph"><p class="kicker">' + esc(p.kicker) + '</p><h1>' + esc(p.title) + '</h1><p class="lead">' + esc(p.lead) + '</p></header>' +
      '<article class="prose' + (/colour|type|space|imagery/.test(p.id) ? ' wide' : '') + '">' + p.html + '</article>' + pager('#/' + (p.id === 'start' ? 'start' : 'f/' + p.id));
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
        (c.added ? '<span class="tx-status tx-status--info">New for the public site</span>' : '') + '</header>' +
      '<div class="cbar"><div class="utabs" role="tablist" aria-label="' + esc(c.name) + '">' +
        ['Preview', 'Code', 'Guidelines'].map(function (t) { var id = t.toLowerCase(); return '<button type="button" role="tab" id="tab-' + id + '" aria-controls="panel-' + id + '" aria-selected="' + (id === tab) + '" tabindex="' + (id === tab ? 0 : -1) + '">' + t + '</button>'; }).join('') +
      '</div><div class="tools">' +
        '<div class="seg" role="group" aria-label="Preview theme"><button type="button" data-theme-set="dark" aria-pressed="' + (theme === 'dark') + '">Dark</button><button type="button" data-theme-set="light" aria-pressed="' + (theme === 'light') + '">Light</button></div>' +
        '<button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>' +
      '</div></div>' +
      '<section class="panel" id="panel-preview" role="tabpanel" aria-labelledby="tab-preview"' + (tab === 'preview' ? '' : ' hidden') + '>' +
        '<div class="stagebox' + (theme === 'light' ? ' stagebox--light' : '') + '"><iframe title="' + esc(c.name) + ' preview" loading="eager" style="height:' + c.height + 'px" src="previews/' + c.dir + '.html?theme=' + theme + '"></iframe></div>' +
        '<p class="note">' + esc(c.subtitle) + '. <a href="previews/' + c.dir + '.html?theme=' + theme + '" target="_blank" rel="noopener">Open it on its own page</a>.</p>' +
      '</section>' +
      '<section class="panel" id="panel-code" role="tabpanel" aria-labelledby="tab-code"' + (tab === 'code' ? '' : ' hidden') + '>' +
        '<p class="note">This is the markup and script exactly as the preview runs them. Load tokens.css, stage.css and stage.js first, as Get started explains.</p>' + code(c.code, 'html') +
      '</section>' +
      '<section class="panel prose guide" id="panel-guidelines" role="tabpanel" aria-labelledby="tab-guidelines"' + (tab === 'guidelines' ? '' : ' hidden') + '>' + c.guide + '</section>' +
      (related.length ? '<div class="related"><span>Related</span>' + related.map(function (r) { return '<a class="chip" href="#/c/' + r.id + '">' + esc(r.name) + '</a>'; }).join('') + '</div>' : '') +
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
    var assetStep = step('Copy the files into the site', 'The kit puts tokens.css, stage.css, stage.js, the logos and the fonts in <code>tedx-stage/assets</code>. Move them wherever your site serves files from, and load them in that order.');
    return {
      code: { label: 'Claude', html:
        '<h3 class="gh">Claude Code</h3><ol class="steps">' +
        step('Install it for yourself', 'Run this once in a terminal on Mac or Linux, and it puts the skill where Claude Code looks for it in every project.', code(unix, 'bash') + '<p>On Windows, run this in PowerShell instead.</p>' + code(win, 'powershell')) +
        kitStep('Or set up the whole repository', 'The starter kit adds a CLAUDE.md that points Claude Code at the rules, so everyone who clones the repository gets them too.') +
        step('Ask for what you need', 'Start Claude Code in the project and ask in plain words, for example "Build the speakers page for the TEDx site." Claude loads the rules by itself, so you never paste the brand in again.') +
        '</ol><h3 class="gh">Claude app</h3><ol class="steps">' +
        step('Download the skill', 'Keep the file zipped, because the app reads it as it is.', download) +
        step('Upload it in Settings', 'On claude.ai or the desktop app, open Settings, go to Capabilities, find Skills, choose Upload skill and pick the zip. The exact wording can shift a little between versions, but Skills always sits in Settings.') +
        step('Use it in any chat', 'Ask in plain words, for example "Write the sign-up page copy and markup for TEDxAteneodeManilaU." Claude then picks up the skill on its own.') +
        '</ol>' },
      chatgpt: { label: 'ChatGPT', title: 'ChatGPT and Codex', html:
        '<h3 class="gh">ChatGPT</h3><ol class="steps">' +
        step('Make a project for the event site', 'In ChatGPT, create a new project in the sidebar and name it "TEDx event site". Every chat inside it then shares the same instructions and files.') +
        step('Paste the brief into its instructions', 'Open the project settings, find Instructions, and paste this in.', brief) +
        bookStep +
        step('Share it with the team, if you like', 'On a paid plan, you can build a custom GPT instead: paste the brief under Instructions, add the same file under Knowledge, and share its link with the core team.') +
        '</ol><h3 class="gh">Codex</h3><ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'Codex reads AGENTS.md at the root of a repository before it starts, in the terminal, the editor and the cloud alike.') +
        assetStep + '</ol>' },
      gemini: { label: 'Gemini', html:
        '<h3 class="gh">Gemini app</h3><ol class="steps">' +
        step('Make a Gem', 'In Gemini, open Gems and create a new one called "TEDx Stage". A Gem keeps its instructions and files, so you set this up once.') +
        step('Paste the brief into its instructions', 'Put this in the Gem\'s instructions box.', brief) +
        step('Add the book as knowledge', 'Download the book as one file, then add it to the Gem\'s knowledge so it can look up components and tokens.', fullDl) +
        step('Share the Gem', 'Once it is saved, share it with the core team, and everyone gets the same set-up.') +
        '</ol><h3 class="gh">Gemini CLI and Google AI Studio</h3><ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'Gemini CLI loads GEMINI.md from the project folder by itself, and the kit includes one.') +
        step('In AI Studio, use system instructions', 'Paste the brief into System instructions and attach the book file, because AI Studio does not read a repository.') +
        '</ol>' },
      deepseek: { label: 'DeepSeek', html:
        '<h3 class="gh">DeepSeek chat</h3><ol class="steps">' +
        step('Attach the book to a new chat', 'DeepSeek chat has no saved instructions yet, so start each new chat by attaching the book file.', fullDl) +
        step('Send the brief as your first message', 'Paste this before your request, and then keep working on one page per chat, since a long chat drifts away from the rules.', brief) +
        '</ol><h3 class="gh">DeepSeek inside a coding tool</h3><ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'If you use DeepSeek through Cline, Roo Code, Continue, Cursor or another editor, the rules travel with the repository instead of the model. Most of these read AGENTS.md, and the kit also includes Cline\'s rules folder.') +
        '</ol>' },
      editors: { label: 'Cursor', title: 'Cursor, Copilot and Windsurf', html:
        '<ol class="steps">' +
        kitStep('Add the starter kit to the repository', 'The kit holds a Cursor rule that always applies, GitHub Copilot instructions, Windsurf and Cline rules, and an AGENTS.md for every other agent.') +
        assetStep +
        step('Ask in plain words', 'Open the chat or agent panel and ask, for example "Build the FAQ section." The tool reads its rules file on its own, so there is nothing to paste.') +
        '</ol>' },
      other: { label: 'Other tools', title: 'v0, Lovable, Bolt and other tools', html:
        '<ol class="steps">' +
        step('Give it the brief', 'Paste this into the project instructions or knowledge of v0, Lovable, Bolt or Replit, or into the first message of a chat in any other assistant.', brief) +
        step('Load the three files', 'For a quick prototype, link them straight from this site. For the real event site, download the starter kit and use the files in its <code>tedx-stage/assets</code> folder, so the site never depends on this page.', code(links, 'html')) +
        step('Point it at the full book', 'If your tool can read a link, this one plain-text file gives it every rule, token and component.', code(SITE + 'llms-full.txt', 'url')) +
        '</ol>' },
      claude: { label: 'Design system', html:
        '<div class="cards2">' +
        '<div class="card"><h3>Ask for access</h3><p>The design system lives in Claude and opens only for people it is shared with. Leave your email and the web development head will add you, usually within a day.</p>' + accessForm() + '</div>' +
        '<div class="card"><h3>If you already have access</h3><p>Open it in Claude, then tell Claude to use the TEDxAteneodeManilaU Stage design system whenever you build something for the event.</p><a class="tx-btn tx-btn--secondary" href="' + esc(BOOK.claude) + '" target="_blank" rel="noopener">Open the design system</a>' +
          '<p class="card__fine">We chose a skill and plain instruction files over an MCP server because everything here is fixed reference material, so there is nothing for a server to look up. Files also work offline, and nobody has to keep them running.</p></div>' +
        '</div>' },
    };
  }
  var TOOL_KEYS = ['code', 'chatgpt', 'gemini', 'deepseek', 'editors', 'other', 'claude'];

  /* ---------- access request (stored in the portal, notifies the developer) ---------- */
  var formSeq = 0;
  function accessForm() {
    var n = ++formSeq;
    return '<form class="req" data-access novalidate>' +
      '<div class="tx-field"><label for="rq-name-' + n + '">Your name</label><input class="tx-input" id="rq-name-' + n + '" name="name" autocomplete="name" maxlength="120" required></div>' +
      '<div class="tx-field"><label for="rq-email-' + n + '">Email you use for Claude</label><input class="tx-input" id="rq-email-' + n + '" name="email" type="email" autocomplete="email" maxlength="254" required></div>' +
      '<div class="tx-field"><label for="rq-note-' + n + '">What you are working on <span class="opt">(optional)</span></label><input class="tx-input" id="rq-note-' + n + '" name="note" maxlength="500"></div>' +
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
    if (!name) { msg.textContent = 'Please add your name, so we know who is asking.'; msg.classList.add('is-warn'); f.name.setAttribute('aria-invalid', 'true'); f.name.focus(); if (S) S.nudge(f.name); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Please check your email address, because that is where access is sent.'; msg.classList.add('is-warn'); f.email.setAttribute('aria-invalid', 'true'); f.email.focus(); if (S) S.nudge(f.email); return; }
    var cfg = window.NOMINATE_CONFIG || {};
    if (!cfg.url || !cfg.key) { msg.textContent = 'Requests are not open on this copy of the site, so please message the web development head instead.'; msg.classList.add('is-warn'); return; }
    btn.disabled = true; btn.querySelector('.tx-btn__label').textContent = 'Sending';
    fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/request_brand_book_access', {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify({ p_email: email, p_name: name, p_note: note || null, p_device: deviceId() })
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (res) {
      if (res && res.ok) {
        f.innerHTML = '<div class="req__done"><span class="tx-status tx-status--ok">Request sent</span><p>Thanks, ' + esc(name.split(' ')[0]) + '. Once you are added, Claude sends an invite to ' + esc(email) + '. Until then, the skill on this page does the same job.</p></div>';
        return;
      }
      var why = { limit: 'You have sent a few requests already today, so please wait for a reply.', busy: 'A lot of requests came in at once, so please try again in a few minutes.', closed: 'Requests are paused right now, so please message the web development head instead.' }[res && res.reason] || 'Please check your name and email, then try again.';
      throw new Error(why);
    }).catch(function (err) {
      msg.textContent = /^\d+$|fetch|network/i.test(err.message) ? 'That did not go through, so check your connection and then try again.' : err.message;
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
      ['assets/tokens.json', 'tokens.json', 'The same tokens as data, with a note on where each is used.'],
      ['assets/fonts/inter-latin-wght-normal.woff2', 'Inter Variable', 'Used for headings, buttons, labels and numbers, under the Open Font License.'],
      ['assets/fonts/karla-latin-wght-normal.woff2', 'Karla Variable', 'Used for body text, under the Open Font License.'],
      ['llms-full.txt', 'llms-full.txt', 'The whole book as plain text, for AI tools that read a link.'],
    ];
    main.innerHTML = '<header class="ph"><p class="kicker">Overview</p><h1>Downloads</h1><p class="lead">Here are the logo, the fonts and every file the components need. Anyone can download them, because they are public on purpose.</p></header>' +
      '<section class="sect"><div class="sect__head"><h2>Logo</h2></div>' +
        '<div class="logos"><figure class="logos__dark"><img src="assets/tedx-logo-on-dark.png" alt="TEDxAteneodeManilaU logo with a white name"><figcaption><span>For dark grounds and every stage</span><a class="tx-btn tx-btn--inverse tx-btn--sm" href="assets/tedx-logo-on-dark.png" download>Download PNG</a></figcaption></figure>' +
        '<figure class="logos__light"><img src="assets/tedx-logo-on-light.png" alt="TEDxAteneodeManilaU logo with a near-black name"><figcaption><span>For light grounds</span><a class="tx-btn tx-btn--secondary tx-btn--sm" href="assets/tedx-logo-on-light.png" download>Download PNG</a></figcaption></figure></div>' +
        '<p class="note">Both are 2087 by 322 pixels with a transparent background. Use them as they are: never redraw, retype or recolour the logo, and keep the licence line on every page that shows it.</p></section>' +
      '<section class="sect"><div class="sect__head"><h2>Claude Skill</h2></div><div class="dl"><a class="tx-btn tx-btn--primary" href="' + BOOK.zip + '" download>Download the skill (.zip)</a>' +
        (BOOK.drive ? '<a class="tx-btn tx-btn--secondary" href="' + esc(BOOK.drive) + '" target="_blank" rel="noopener">Open it in Google Drive</a>' : '') +
        '</div><p class="note">It holds everything below, along with the rules and every component. To install it, follow the steps in <a href="#/ai">Use with AI</a>.</p></section>' +
      '<section class="sect"><div class="sect__head"><h2>Files</h2></div><ul class="files">' +
        files.map(function (f) { return '<li><div><b>' + esc(f[1]) + '</b><span>' + esc(f[2]) + '</span></div><a class="tx-btn tx-btn--secondary tx-btn--sm" href="' + f[0] + '" download>Download</a></li>'; }).join('') +
      '</ul></section>';
  }

  function aiPage(sub) {
    setCrumbs([['Library', '#/'], ['Overview', '#/'], ['Use with AI', '']]);
    var g = guides();
    main.innerHTML = '<header class="ph"><p class="kicker">Overview</p><h1>Use with AI</h1><p class="lead">Give your AI the rules once, and every page it builds will already look like TEDxAteneodeManilaU. Pick your tool below, and note that nobody needs to sign in.</p></header>' +
      '<section class="sect" id="kit"><div class="sect__head"><h2>One kit for every coding agent</h2></div><div class="prose"><p>If the event site lives in a repository, start here. The starter kit drops each tool\'s own instruction file at the root (AGENTS.md, GEMINI.md, CLAUDE.md, and rules for Cursor, Copilot, Windsurf and Cline), and every one of them points at the same rules and files. That way, it does not matter which AI each person on the team prefers.</p></div><div class="dl"><a class="tx-btn tx-btn--secondary" href="' + BOOK.starter + '" download>Download the starter kit (.zip)</a></div></section>' +
      TOOL_KEYS.map(function (k) { return '<section class="sect" id="' + k + '"><div class="sect__head"><h2>' + (k === 'claude' ? 'Claude design system' : (g[k].title || g[k].label)) + '</h2></div>' + g[k].html + '</section>'; }).join('') +
      '<section class="sect"><div class="sect__head"><h2>Check what it built</h2></div><div class="prose"><p>Before you ship anything an AI made, check three things: there is exactly one red button on each screen, form errors show in amber rather than red, and the licence line is on every page with the logo.</p></div></section>';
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
  var INDEX = [{ t: 'Get started', h: '#/start', k: 'Overview', s: 'load install setup quick start recipe' }, { t: 'Use with AI', h: '#/ai', k: 'Overview', s: 'skill claude chatgpt openai codex gemini deepseek copilot cursor windsurf cline agents.md v0 lovable mcp prompt install starter kit access request' }, { t: 'Downloads', h: '#/downloads', k: 'Overview', s: 'logo png fonts inter karla tokens css js zip download assets files' }]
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
      : '<li class="empty">Nothing matches "' + esc(q.value) + '", so try a component name instead, like countdown.</li>';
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
    else if (parts[0] === 'f' && (m = byId(FOUND, parts[1]))) { page(m); markNav('#/f/' + m.id); }
    else if (parts[0] === 'start') { page(byId(BOOK.pages, 'start')); markNav('#/start'); }
    else if (parts[0] === 'ai') { aiPage(parts[1]); markNav('#/ai'); }
    else if (parts[0] === 'downloads') { downloads(); markNav('#/downloads'); }
    else { home(); markNav('#/'); }
    var title = (main.querySelector('h1') || {}).textContent || 'Brand book';
    document.title = (h === '#/' || h === '' ? 'Brand book' : title) + ': TEDxAteneodeManilaU Stage';
    main.classList.remove('is-entering'); void main.offsetWidth; main.classList.add('is-entering');
    if (!(parts[0] === 'ai' && parts[1])) window.scrollTo(0, 0);
    if (document.activeElement && document.activeElement !== document.body && !main.contains(document.activeElement) && !dlg.open) main.focus({ preventScroll: true });
  }

  buildNav();
  window.addEventListener('hashchange', route);
  route();
})();
