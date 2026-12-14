/*
 * SportsAlgo — match footage in the background of the home page.
 *   #sa-hero-bg      behind the first screen: the clips fade from one to the next, under a dark (or, in
 *                    light mode, pale) wash so the headline stays easy to read.
 *   .sa-win          thin framed "window" clips between sections: one clip each, drifting slightly slower
 *                    than the page as you scroll. Pick the clip with data-clip="<number in REEL, from 0>".
 * Clips are listed in site-config.js (REEL) and cut with tools/make-reel-clip.sh. Every video is silent,
 * plays only while it is on screen, and is marked data-sa-keep so page re-renders leave it alone.
 * Visitors who prefer reduced motion, or have Data Saver on, get the still images instead.
 */
(function () {
  var C = window.SA_CONFIG || {};
  var CLIPS = (C.REEL || []).filter(function (c) { return c && c.src; });
  var still = false;
  try { still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) {}
  var live = [];

  function css() {
    if (document.getElementById('sa-reel-css')) return;
    var st = document.createElement('style'); st.id = 'sa-reel-css';
    st.textContent = [
      '.sa-herobg{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}',
      '.sa-herobg video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.2s ease}',
      '.sa-herobg video.on{opacity:1}',
      '.sa-herobg i{position:absolute;inset:0;background:linear-gradient(180deg,rgba(var(--bg-rgb),.80) 0%,rgba(var(--bg-rgb),.70) 45%,rgba(var(--bg-rgb),.86) 80%,rgb(var(--bg-rgb)) 100%)}',
      '[data-theme="light"] .sa-herobg i{background:linear-gradient(180deg,rgba(var(--bg-rgb),.88) 0%,rgba(var(--bg-rgb),.82) 45%,rgba(var(--bg-rgb),.92) 80%,rgb(var(--bg-rgb)) 100%)}',
      '.sa-win{position:relative;overflow:hidden;box-sizing:border-box;width:calc(100% - 48px);max-width:1192px;margin:0 auto;aspect-ratio:21/9;border-radius:24px;background:#050507;border:1px solid rgba(var(--ink),.10)}',
      '.sa-win-gap{margin-bottom:96px}',
      '.sa-win[hidden]{display:none!important}',
      '.sa-win video{position:absolute;left:0;top:-6%;width:100%;height:112%;object-fit:cover;object-position:50% 55%;will-change:transform}',
      '.sa-win i{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 60px rgba(5,5,7,.35)}',
      '@media (max-width:600px){.sa-win{width:calc(100% - 40px);aspect-ratio:16/10;border-radius:18px}.sa-win-gap{margin-bottom:56px}}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function vid(c, loop) {
    var v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.setAttribute('aria-hidden', 'true'); v.preload = 'none'; v.loop = !!loop;
    if (c && c.poster) v.poster = c.poster;
    return v;
  }
  function setSrc(v, i) { if (v.getAttribute('data-i') !== String(i)) { v.setAttribute('data-i', i); v.src = CLIPS[i].src; } }
  function play(v) { if (still) return; var p = v.play(); if (p && p.catch) p.catch(function () {}); }

  function watch(el, onChange, margin) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { onChange(e.isIntersecting); }); }, { rootMargin: margin || '0px' });
    io.observe(el);
    return io;
  }

  // Behind the first screen
  function hero(el) {
    if (!CLIPS.length) return;
    var a = vid(CLIPS[0]), b = vid(CLIPS[1 % CLIPS.length]), shade = document.createElement('i');
    el.appendChild(a); el.appendChild(b); el.appendChild(shade);
    var vids = [a, b], front = 0, cur = 0, seen = false;
    setSrc(a, 0); a.classList.add('on'); a.preload = 'auto';
    function next() {
      if (CLIPS.length < 2) { try { vids[front].currentTime = 0; } catch (e) {} play(vids[front]); return; }
      cur = (cur + 1) % CLIPS.length;
      var back = 1 - front, v = vids[back], old = vids[front];
      setSrc(v, cur); try { v.currentTime = 0; } catch (e) {}
      if (seen) play(v);
      v.classList.add('on'); old.classList.remove('on'); front = back;
      setTimeout(function () { if (!old.classList.contains('on')) old.pause(); }, 1300);
    }
    vids.forEach(function (v) { v.addEventListener('ended', function () { if (v === vids[front]) next(); }); });
    var io = watch(el, function (on) { seen = on; if (on) play(vids[front]); else vids[front].pause(); });
    live.push({ el: el, stop: function () { io.disconnect(); a.pause(); b.pause(); }, pause: function () { vids[front].pause(); }, resume: function () { if (seen) play(vids[front]); } });
  }

  // Window strips between sections
  function win(el) {
    var i = Math.min(Math.max(parseInt(el.getAttribute('data-clip') || '0', 10) || 0, 0), CLIPS.length - 1);
    var v = vid(CLIPS[i], true), shade = document.createElement('i');
    el.appendChild(v); el.appendChild(shade);
    var on = false;
    var io = watch(el, function (vis) {
      on = vis;
      if (vis) { setSrc(v, i); play(v); drift(); } else v.pause();
    }, '150px 0px');
    function drift() {
      if (still || !on) return;
      var r = el.getBoundingClientRect(), vh = window.innerHeight || 800;
      var t = ((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2);   // -1 … 1 as it crosses the screen
      v.style.transform = 'translate3d(0,' + (t * -4.5).toFixed(2) + '%,0)';
    }
    var ticking = false;
    function onScroll() { if (!ticking && on) { ticking = true; requestAnimationFrame(function () { ticking = false; drift(); }); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    live.push({ el: el, stop: function () { io.disconnect(); v.pause(); window.removeEventListener('scroll', onScroll); }, pause: function () { v.pause(); }, resume: function () { if (on) play(v); } });
  }

  function mount(el, fn) {
    if (!el || el.__saReel) return;
    el.__saReel = true;
    if (!CLIPS.length) { el.hidden = true; return; }
    css(); fn(el);
  }
  function scan() {
    live = live.filter(function (m) { if (m.el.isConnected) return true; m.stop(); return false; });
    mount(document.getElementById('sa-hero-bg'), hero);
    var wins = document.querySelectorAll('.sa-win');
    for (var k = 0; k < wins.length; k++) mount(wins[k], win);
  }
  document.addEventListener('visibilitychange', function () {
    live.forEach(function (m) { if (document.hidden) m.pause(); else m.resume(); });
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  try { new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
})();
