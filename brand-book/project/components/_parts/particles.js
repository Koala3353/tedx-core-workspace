/* Red particles, exactly as in the core team dashboard.
   particles(el, { label }): a turning ring of dots inside an element.
   pageLoader({ label, within, icon }): the same ring over a page, shown only when the wait is noticeable.
   sectionLoader(el, { rows, label }): the ring, or a short wave of dots, in the space a list will fill.
   dotShape(el, { picture, motion }): dots that form an icon, a ring or the finished check, and fly between them.
   slide(el, { action, onConfirm, onDone, doneLabel }): slide to confirm, for the few actions that are final.
   finish(el, { label }): the particles that settle into a red circle with a check. slide() plays it for you. */
(function () {
  var S = window.TEDxStage, TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function ramp(a, b, x) { var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function token(el, name, fallback) { return getComputedStyle(el).getPropertyValue(name).trim() || fallback; }
  function rgb(el, name, fallback) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(token(el, name, '')); if (!m) return fallback;
    var h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); });
  }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }

  /* ---------- the ring ---------- */
  /* mood: 'turning' while something opens. 'broken' and 'lost' are for error pages, where the ring came apart or misses a piece. */
  function ring(canvas, mood) {
    mood = mood || 'turning'; var moving = mood === 'turning';
    var ctx = canvas.getContext('2d'), side = canvas.clientWidth, id = 0, began = performance.now(), dots = [], n, off;
    if (!ctx || !side) return function () {};
    var ratio = Math.min(window.devicePixelRatio || 1, 2), mid = side / 2, radius = side * 0.29, unit = Math.max(0.42, side / 132);
    canvas.width = canvas.height = Math.round(side * ratio); ctx.scale(ratio, ratio);
    n = side < 70 ? 42 : 84;
    for (var i = 0; i < n; i++) {
      var angle = i / n * TAU, gap = !moving && angle > TAU * 0.8 && angle < TAU * 0.97;
      if (gap && mood === 'lost') continue;
      dots.push({
        angle: angle, gap: gap, far: radius * (gap ? rand(1.2, 1.5) : i % 6 ? rand(0.94, 1.08) : rand(1.14, 1.44)),
        size: rand(0.9, 2.1) * unit, start: rand(0.5, 1.6), sway: rand(0, TAU), red: i % 7
      });
    }
    function draw(now) {
      var still = S.reduced(), t = still ? 1 : (now - began) / 1000, gather = 1 - Math.pow(1 - Math.min(1, t / 0.5), 3);
      var red = token(canvas, '--accent', '#eb0028'), ink = token(canvas, '--ink', '#f5f5f2');
      ctx.clearRect(0, 0, side, side);
      dots.forEach(function (d) {
        /* A bright arc runs round the ring, so it reads as moving even at a glance. */
        var turn = still || mood === 'broken' ? 0 : t * (moving ? 1.5 : 0.5), lead = still ? 1 : !moving ? 0.6 : (((d.angle - t * 2.6) / TAU) % 1 + 1) % 1;
        var r = d.far * (1 + d.start * (1 - gather)) + (still ? 0 : Math.sin(t * (moving ? 3 : 1.2) + d.sway) * 1.6 * unit);
        ctx.globalAlpha = gather * (moving ? 0.28 + 0.72 * lead * lead : d.gap ? 0.5 : 0.9); ctx.fillStyle = d.red ? red : ink;
        ctx.beginPath(); ctx.arc(mid + Math.cos(d.angle + turn) * r, mid + Math.sin(d.angle + turn) * r, d.size * (0.75 + 0.6 * lead), 0, TAU); ctx.fill();
      });
      id = still ? 0 : requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
    off = S.onReduced(function () { cancelAnimationFrame(id); began = performance.now(); id = requestAnimationFrame(draw); });
    return function () { cancelAnimationFrame(id); off(); };
  }

  function particles(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'particles', true), gone;
    el.classList.add('tx-ptc'); el.setAttribute('role', 'status');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><span class="' + (o.label === false ? 'tx-sr' : 'tx-ptc__label') + '"></span>';
    el.lastChild.textContent = o.label || 'Loading';
    b.add(ring(el.firstChild, o.mood));
    b.add(function () { el.classList.remove('tx-ptc', 'is-leaving'); el.removeAttribute('role'); });
    return {
      destroy: b.destroy,
      /* Fades the ring out and then removes what the helper added. */
      done: function () { return gone || (gone = new Promise(function (ok) { el.classList.add('is-leaving'); setTimeout(function () { b.destroy(); ok(); }, S.reduced() ? 0 : 220); })); }
    };
  }

  /* ---------- the pictures ---------- */
  /* Points along the strokes of an icon, two dots wide, in its own 24 by 24 units. */
  function strokePoints(svg, gap) {
    var out = [];
    svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse').forEach(function (line) {
      var length = line.getTotalLength(), steps = Math.max(1, Math.round(length / gap)), side = gap * 0.42;
      for (var i = 0; i <= steps; i++) {
        var at = i / steps * length, p = line.getPointAtLength(at), a = line.getPointAtLength(Math.max(0, at - 0.1)), c = line.getPointAtLength(Math.min(length, at + 0.1));
        var dx = c.x - a.x, dy = c.y - a.y, long = Math.hypot(dx, dy) || 1;
        out.push([p.x - dy / long * side, p.y + dx / long * side], [p.x + dy / long * side, p.y - dx / long * side]);
      }
    });
    return out;
  }

  /* picture: 'ring', 'done', or a 24 by 24 line icon (an <svg>, a selector or its markup).
     motion: 'breathe', 'swing', 'float' or 'none'. enter: 'gather' or 'rise'. rest: seconds until it stands still. */
  function dotShape(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'dotShape', true), count = o.dots || 340, LOOSE = 22, plan = { kind: 'ring', points: [], since: 0, motion: 'breathe' };
    var added = !el.classList.contains('tx-dotpic');
    el.classList.add('tx-dotpic'); el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<canvas></canvas><span class="tx-dotpic__plan"></span><svg class="tx-dotpic__check" viewBox="0 0 24 24"><path d="M6.5 12.5 10.3 16.2 17.5 8.6"/></svg>';
    var canvas = el.children[0], holder = el.children[1], ctx = canvas.getContext('2d');
    var side = el.clientWidth || 112, size = side * 1.7, mid = size / 2, R = side * 0.4, gap = R * Math.sqrt(Math.PI / count), scale = Math.max(0.75, Math.min(1.5, side / 120));
    var ratio = Math.min(window.devicePixelRatio || 1, 2), id = 0, began = performance.now(), last = began, awake = began, clock = 0, wave = -9, dots = [];
    canvas.width = canvas.height = Math.round(size * ratio);
    for (var i = 0; i < count; i++) {
      var seed = Math.random(), a = i / count * TAU + seed, far = mid * (0.7 + seed * 0.3), rise = o.enter === 'rise';
      dots.push({ seed: seed, vx: 0, vy: 0, r: 1, a: 0, gx: mid, gy: mid, gr: 1, ga: 0,
        x: rise ? mid + (seed - 0.5) * side * 1.3 : mid + Math.cos(a) * far, y: rise ? size + seed * side * 0.4 : mid + Math.sin(a) * far });
    }
    function aim(d, i, t) {
      var age = t - plan.since, wait = i / count * 0.22 + d.seed * 0.08, x = 0, y = 0, tone = 1, r = 1;
      if (plan.since && age < wait) return;
      if (plan.kind === 'ring') {
        var a = i / count * TAU, lead = (((a - t * 2.6) / TAU) % 1 + 1) % 1, far = R * (i % 6 ? 0.94 + d.seed * 0.13 : 1.1 + d.seed * 0.24);
        x = Math.cos(a + t * 1.5) * far; y = Math.sin(a + t * 1.5) * far; tone = 0.28 + 0.72 * lead * lead; r = (0.9 + d.seed * 1.1) * scale * (0.75 + 0.6 * lead);
      } else if (plan.kind === 'done') {
        var ur = Math.sqrt((i + 0.5) / count);
        x = Math.cos(i * GOLDEN) * ur * R; y = Math.sin(i * GOLDEN) * ur * R; r = gap * (ur > 0.66 ? 1.05 - (ur - 0.66) * 2.1 : 1.05);
      } else if (plan.points.length) {
        var p = plan.points[Math.floor(i / (count - LOOSE) * plan.points.length) % plan.points.length];
        x = (p[0] - 12) / 24 * side * 0.84; y = (p[1] - 12) / 24 * side * 0.84; r = (0.95 + d.seed * 0.5) * scale;
        if (i >= count - LOOSE) { var o2 = i * 2.4 + t * (0.25 + d.seed * 0.3), f = side * (0.55 + d.seed * 0.12); x = Math.cos(o2) * f; y = Math.sin(o2) * f; tone = 0.5; r = 0.9 * scale; }
        else if (plan.motion === 'swing') {
          var top = -side * 0.36, g = Math.sin(t * 5.2) * 0.17 * Math.max(0, Math.sin(t * 0.9)), c = Math.cos(g), s = Math.sin(g), yy = y - top, xx = x;
          x = xx * c - yy * s; y = top + xx * s + yy * c;
        } else if (plan.motion === 'float') y += Math.sin(t * 1.5) * side * 0.03;
        else if (plan.motion === 'breathe') { var k = 1 + Math.sin(t * 1.7) * 0.025; x *= k; y *= k; }
      }
      if (t - wave < 1.1) { var push = Math.exp(-Math.pow((Math.hypot(x, y) - (t - wave) * side * 1.5) / (side * 0.1), 2)) * 0.22; x *= 1 + push; y *= 1 + push; r *= 1 + push * 3; }
      d.gx = mid + x; d.gy = mid + y; d.gr = r; d.ga = tone; d.light = plan.kind !== 'done' && i % 7 === 0;
      d.pull = plan.kind === 'ring' ? 130 : 150; d.drag = plan.kind === 'done' ? 22 : 17;
      /* On the way to the next picture the dots lean into a turn. */
      if (plan.since && age < wait + 0.3) { var ex = d.x - mid, ey = d.y - mid; d.vx += -ey * 0.55; d.vy += ex * 0.55; }
    }
    function draw(now) {
      var calm = S.reduced(), dt = Math.min((now - last) / 1000, 1 / 30), t = clock = calm ? 99 : (now - began) / 1000; last = now;
      var red = token(canvas, '--accent', '#eb0028'), ink = token(canvas, '--ink', '#f5f5f2');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, size, size);
      dots.forEach(function (d, i) {
        if (calm) plan.since = 0;
        aim(d, i, t);
        if (calm) { d.x = d.gx; d.y = d.gy; d.r = d.gr; d.a = d.ga; d.vx = d.vy = 0; }
        else {
          d.vx += (-d.pull * (d.x - d.gx) - d.drag * d.vx) * dt || 0; d.vy += (-d.pull * (d.y - d.gy) - d.drag * d.vy) * dt || 0; d.x += d.vx * dt; d.y += d.vy * dt;
          var ease = Math.min(1, dt * 9); d.r += (d.gr - d.r) * ease; d.a += (d.ga - d.a) * ease;
        }
        if (d.a < 0.01) return;
        ctx.globalAlpha = Math.min(1, d.a); ctx.fillStyle = d.light ? ink : red;
        ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(0.1, d.r), 0, TAU); ctx.fill();
      });
      id = calm || (o.rest && now - awake > o.rest * 1000) ? 0 : requestAnimationFrame(draw);
    }
    function wake() { awake = performance.now(); if (!id) { last = awake; id = requestAnimationFrame(draw); } }
    function show(picture, motion) {
      var kind = picture === 'ring' || picture === 'done' ? picture : 'icon', svg;
      if (kind === 'icon') {
        holder.innerHTML = typeof picture === 'string' && picture.trim()[0] === '<' ? picture : $(picture).outerHTML; svg = holder.querySelector('svg');
        plan.points = strokePoints(svg, 24 * Math.max(2.9, side / 38) / side); holder.textContent = '';
      }
      plan.kind = kind; plan.motion = motion || o.motion || 'breathe'; plan.since = clock;
      el.toggleAttribute('data-done', kind === 'done'); wake();
    }
    show(o.picture || 'ring');
    b.add(S.onReduced(function () { cancelAnimationFrame(id); id = 0; began = performance.now(); wake(); }));
    b.add(function () { cancelAnimationFrame(id); el.textContent = ''; el.removeAttribute('data-done'); if (added) el.classList.remove('tx-dotpic'); });
    return { show: show, pulse: function () { wave = clock; wake(); }, destroy: b.destroy };
  }

  /* The ring becomes the icon of the page that is opening, then a ring again, until the page is ready. */
  function turns(el, icon) {
    var shape = dotShape(el, { picture: 'ring', dots: 200 }), on = false, t = setInterval(function () { on = !on; shape.show(on ? icon : 'ring'); }, 1300);
    return function () { clearInterval(t); shape.destroy(); };
  }

  /* For a list or a section. Three rows or more get the ring and hold their space open, and one or two get a short wave. */
  function sectionLoader(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'sectionLoader', true), rows = o.rows == null ? 3 : o.rows, label = o.label || 'Loading', t, old = el.style.minHeight;
    el.classList.add('tx-secload'); el.setAttribute('role', 'status'); el.setAttribute('aria-busy', 'true');
    el.style.minHeight = Math.min(320, rows * 64) + 'px';
    el.innerHTML = '<span class="tx-sr"></span>'; el.firstChild.textContent = label;
    t = setTimeout(function () {
      el.innerHTML = (rows > 2 ? '<canvas aria-hidden="true"></canvas>' : '<span class="tx-dotwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>') + '<span class="tx-ptc__label"></span>';
      el.lastChild.textContent = label; if (rows > 2) b.add(ring(el.firstChild));
    }, o.wait == null ? 300 : o.wait);
    b.add(function () { clearTimeout(t); el.classList.remove('tx-secload'); el.removeAttribute('role'); el.removeAttribute('aria-busy'); el.style.minHeight = old; el.textContent = ''; });
    return { destroy: b.destroy, done: b.destroy };
  }

  /* start() when a page change begins and stop() when the new page is ready. A page that opens within 180ms
     never shows the ring, and once it shows it stays for 360ms, so it never flickers. Taps still pass through. */
  function pageLoader(o) {
    o = o || {};
    var host = o.within ? $(o.within) : document.body, wait = o.wait == null ? 180 : o.wait, stay = o.stay == null ? 360 : o.stay;
    var box, stopRing, shown = 0, t;
    function drop() { clearTimeout(t); if (stopRing) stopRing(); if (box) box.remove(); box = stopRing = null; shown = 0; }
    function show() {
      box = document.createElement('div'); box.className = 'tx-ptc-page' + (o.within ? ' tx-ptc-page--in' : '');
      box.innerHTML = o.icon ? '<span></span>' : '<canvas aria-hidden="true"></canvas>'; host.appendChild(box);
      shown = performance.now(); stopRing = o.icon ? turns(box.firstChild, o.icon) : ring(box.firstChild); say(o.label || 'Opening the page');
    }
    return {
      start: function () { clearTimeout(t); if (box) { box.classList.remove('is-leaving'); return; } t = setTimeout(show, wait); },
      stop: function () {
        clearTimeout(t); if (!box) return;
        t = setTimeout(function () { if (box) box.classList.add('is-leaving'); t = setTimeout(drop, 240); }, Math.max(0, stay - (performance.now() - shown)));
      },
      destroy: drop
    };
  }

  /* ---------- the finish ---------- */
  var DOTS = 620, LANDED = 0.78;
  function finish(host, o) {
    host = $(host); o = o || {};
    var near = o.cover ? $(o.cover) : host.closest('.tx-dlg__panel, [data-finish], .tx-card, .tx-next');
    function surface() {
      if (!near) return { left: 0, top: 0, width: innerWidth, height: innerHeight, radius: '0px' };
      var r = near.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, radius: getComputedStyle(near).borderTopLeftRadius };
    }
    var stage = document.createElement('div'); stage.className = 'tx-finish'; stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = '<canvas></canvas><div class="tx-finish__mark"><svg viewBox="0 0 24 24"><path d="M5.5 12.6l4.3 4.3L18.5 8"/></svg></div><p class="tx-finish__words"></p>';
    var canvas = stage.children[0], mark = stage.children[1], words = stage.children[2]; words.textContent = o.label || 'Done';
    var themed = host.closest('[data-theme]'); if (themed) stage.dataset.theme = themed.dataset.theme;
    document.body.appendChild(stage);
    /* The top layer keeps it above an open dialog. */
    if (stage.showPopover) { stage.setAttribute('popover', 'manual'); try { stage.showPopover(); } catch (e) { /* The z-index covers it. */ } }

    var box = surface(), bar = host.getBoundingClientRect(), w = box.width, h = box.height;
    function place() { if (host.isConnected) box = surface(); stage.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)'; }
    stage.style.width = w + 'px'; stage.style.height = h + 'px'; stage.style.borderRadius = box.radius; place();
    var ratio = Math.min(window.devicePixelRatio || 1, w * h > 700000 ? 1.5 : 2), ctx = canvas.getContext('2d');
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    var R = Math.max(34, Math.min(92, Math.min(w, h) * 0.2)), gap = R * Math.sqrt(Math.PI / DOTS), cx = w / 2, cy = h / 2 - Math.min(30, h * 0.08);
    mark.style.left = words.style.left = cx + 'px'; mark.style.top = cy + 'px'; mark.style.width = mark.style.height = R * 1.16 + 'px';
    words.style.top = cy + R + Math.min(26, h * 0.07) + 'px';

    /* It opens out of the slider itself. */
    var fl = bar.left - box.left, ft = bar.top - box.top;
    var closed = 'inset(' + ft + 'px ' + (w - fl - bar.width) + 'px ' + (h - ft - bar.height) + 'px ' + fl + 'px round 16px)', open = 'inset(0px 0px 0px 0px round ' + box.radius + ')';
    stage.animate([{ clipPath: closed }, { clipPath: open }], { duration: 460, easing: EASE });

    var red = rgb(stage, '--accent', [235, 0, 40]), ink = rgb(stage, '--ink', [245, 245, 242]), dots = [];
    for (var i = 0; i < DOTS; i++) {
      var ur = Math.sqrt((i + 0.5) / DOTS), ua = i * GOLDEN, x = fl + rand(4, bar.width - 4), light = Math.random() < 0.16;
      dots.push({
        x: x, y: ft + rand(4, bar.height - 4), vx: rand(-40, 40), vy: rand(-60, 20), turn: rand(2.4, 2.9),
        /* The bar curls up into the ring: its middle stays at the foot and its two ends meet at the top. */
        angle: Math.PI / 2 - ((x - fl) / bar.width - 0.5) * TAU + rand(-0.08, 0.08),
        orbit: R * (Math.random() < 0.8 ? rand(1.02, 1.2) : rand(1.2, 1.75)), wobble: rand(0, TAU),
        tx: Math.cos(ua) * ur * R, ty: Math.sin(ua) * ur * R, far: ur, size: rand(0.7, light ? 1.7 : 2), end: gap * (1.02 - 0.72 * ramp(0.66, 1, ur)),
        wait: ur * 0.2 + rand(0, 0.05), from: light ? ink : red
      });
    }
    var mode = 'circle', since = 0, all = 0, last = performance.now(), id = 0, over = false, landed = null;
    function land() { if (landed) landed(); landed = null; }
    function remove() {
      if (over) return; over = true; cancelAnimationFrame(id);
      try { if (stage.matches(':popover-open')) stage.hidePopover(); } catch (e) { /* Already hidden. */ }
      stage.remove(); land();
    }
    function draw(now) {
      if (over) return;
      var dt = Math.min((now - last) / 1000, 1 / 30); last = now; since += dt; all += dt;
      if (mode === 'circle' && !host.isConnected) { remove(); return; }
      place();
      if (ctx) {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
        /* One soft ripple runs through the disc as the check lands. */
        var wave = mode === 'gather' ? (since - LANDED + 0.12) / 0.5 : -1;
        dots.forEach(function (d) {
          var gx, gy, k, c, size = d.size, mix = 0;
          if (mode === 'gather' && since > d.wait) {
            var push = wave > 0 && wave < 1.4 ? 1 + 0.13 * Math.exp(-Math.pow((d.far - wave * 1.3) / 0.22, 2)) : 1;
            gx = cx + d.tx * push; gy = cy + d.ty * push; k = 190; c = 24; mix = ramp(0, 0.36, since - d.wait); size += (d.end - size) * mix;
          } else if (mode === 'back') {
            gx = fl + bar.width / 2 + d.tx / R * bar.width * 0.46; gy = ft + bar.height / 2 + d.ty / R * bar.height * 0.4; k = 170; c = 22;
          } else {
            d.angle += d.turn * ramp(0.1, 0.6, all) * dt;
            var r = d.orbit + Math.sin(all * 3 + d.wobble) * R * 0.05;
            gx = cx + Math.cos(d.angle) * r; gy = cy + Math.sin(d.angle) * r; k = 40 + 90 * ramp(0, 0.4, all); c = 10 + 9 * ramp(0, 0.4, all);
          }
          d.vx += (-k * (d.x - gx) - c * d.vx) * dt; d.vy += (-k * (d.y - gy) - c * d.vy) * dt; d.x += d.vx * dt; d.y += d.vy * dt;
          ctx.fillStyle = 'rgb(' + d.from.map(function (v, j) { return Math.round(v + (red[j] - v) * mix); }).join(',') + ')';
          ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(0.1, size), 0, TAU); ctx.fill();
        });
      }
      if (mode === 'gather' && since > LANDED - 0.22) stage.dataset.check = '';
      if (mode === 'gather' && since > LANDED) land();
      id = requestAnimationFrame(mode === 'gather' && since > LANDED + 1 ? follow : draw);
    }
    function follow() { if (over) return; place(); id = requestAnimationFrame(follow); }
    id = requestAnimationFrame(draw);
    function away(frames, ms) { stage.animate(frames, { duration: ms, easing: EASE, fill: 'forwards' }); setTimeout(remove, ms); }
    return {
      /* The work is saved: settle into the circle. Resolves once the check has landed. */
      gather: function () {
        return new Promise(function (ok) {
          if (over) { ok(); return; }
          mode = 'gather'; since = 0; landed = ok;
          /* A tab in the background receives no frames, so never wait on them alone. */
          setTimeout(function () { stage.dataset.check = ''; land(); }, 1500);
        });
      },
      /* The work was not saved: run back into the slider. */
      back: function () { mode = 'back'; since = 0; away([{ clipPath: open, opacity: 1 }, { clipPath: closed, opacity: 1, offset: 0.8 }, { clipPath: closed, opacity: 0 }], 420); },
      leave: function () { away([{ opacity: 1 }, { opacity: 0 }], 260); },
      destroy: remove
    };
  }

  /* ---------- slide to confirm ---------- */
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function slide(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'slide', true), action = o.action || 'confirm', done = o.doneLabel || 'Done', phase = 'idle', x = 0, drag = null, swallow = false, arm = 0, stop = null, stage = null, dead = false;
    el.classList.add('tx-slide'); el.setAttribute('type', 'button');
    el.innerHTML = '<span class="tx-slide__fill" aria-hidden="true"></span><span class="tx-slide__label" aria-hidden="true"></span><span class="tx-slide__knob" aria-hidden="true">' + ARROW + '</span><span class="tx-slide__saving" aria-hidden="true">Saving</span><span class="tx-slide__done" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.75l4.5 4.5L19 7.5"/></svg><span></span></span>';
    el.querySelector('.tx-slide__done > span').textContent = done;
    function put(v) { x = v; el.style.setProperty('--slide', String(clamp(v))); }
    function to(v) { if (stop) stop(); stop = S.spring(x, v, put, { k: 420, c: 34 }); }
    function go(p) {
      phase = p; el.dataset.phase = p;
      el.querySelector('.tx-slide__label').textContent = (p === 'armed' ? 'Tap again to ' : 'Slide to ') + action;
      el.setAttribute('aria-label', p === 'pending' ? 'Saving' : p === 'success' ? done : (p === 'armed' ? 'Tap again to ' : 'Slide to ') + action);
      var busy = p === 'pending' || p === 'success';
      if (busy) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
      if (p === 'pending') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    }
    function busy() { return el.disabled || phase === 'pending' || phase === 'success'; }
    function reset() { clearTimeout(arm); drag = null; go('idle'); to(0); }
    function confirm() {
      if (busy()) return;
      clearTimeout(arm); drag = null; to(1); go('pending');
      var calm = S.reduced(), t0 = performance.now(), work;
      if (!calm && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* Not every phone has it. */ } }
      stage = calm ? null : finish(el, { label: done, cover: o.cover });
      function back() { if (stage) stage.back(); stage = null; if (!dead) reset(); }
      try { work = Promise.resolve(o.onConfirm ? o.onConfirm() : undefined); } catch (e) { work = Promise.reject(e); }
      work.then(function (ok) {
        if (ok === false) { back(); return; }
        /* The particles need a moment to be seen, even when the server answers at once. */
        return new Promise(function (r) { setTimeout(r, calm ? 0 : Math.max(0, 760 - (performance.now() - t0))); })
          .then(function () { return stage && stage.gather(); })
          .then(function () { if (dead) return; go('success'); say(done); return new Promise(function (r) { setTimeout(r, 760); }); })
          .then(function () { if (dead) return; if (o.onDone) o.onDone(); if (stage) stage.leave(); stage = null; });
      }, function (e) { back(); if (o.onError) o.onError(e); });
    }
    b.on(el, 'click', function () {
      if (swallow) { swallow = false; return; }
      if (busy()) return;
      if (phase === 'armed') { confirm(); return; }
      go('armed'); say('Press again to ' + action + '.');
      if (!S.reduced()) { put(0.12); to(0); }
      clearTimeout(arm); arm = setTimeout(function () { if (phase === 'armed') go('idle'); }, 4000);
    });
    b.on(el, 'pointerdown', function (e) { swallow = false; if (busy() || e.button !== 0) return; drag = { id: e.pointerId, start: e.clientX, from: x, moved: false }; });
    b.on(el, 'pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.start;
      if (!drag.moved) { if (Math.abs(dx) < 6) return; drag.moved = true; el.setPointerCapture(e.pointerId); if (stop) stop(); if (phase === 'armed') go('idle'); }
      put(clamp(drag.from + dx / Math.max(1, el.clientWidth - 64)));
    });
    b.on(el, 'pointerup', function (e) {
      if (!drag || drag.id !== e.pointerId) return; var moved = drag.moved; drag = null; if (!moved) return;
      /* The browser sends a click after a drag, and that one is not a tap. */
      swallow = true; setTimeout(function () { swallow = false; }, 60);
      if (x >= 0.82) confirm(); else to(0);
    });
    b.on(el, 'pointercancel', function () { if (drag) { drag = null; to(0); } });
    b.add(function () { dead = true; clearTimeout(arm); if (stop) stop(); if (stage) stage.destroy(); ['tx-slide'].forEach(function (c) { el.classList.remove(c); }); ['aria-label', 'aria-disabled', 'aria-busy', 'data-phase'].forEach(function (a) { el.removeAttribute(a); }); el.style.removeProperty('--slide'); });
    go('idle'); put(0);
    return { reset: reset, confirm: confirm, destroy: b.destroy };
  }

  Object.assign(S, { particles: particles, pageLoader: pageLoader, sectionLoader: sectionLoader, dotShape: dotShape, finish: finish, slide: slide });
})();
