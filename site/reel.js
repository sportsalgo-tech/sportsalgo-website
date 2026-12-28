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
      '[data-theme="light"] .sa-herobg i{background:linear-gradient(180deg,rgba(var(--bg-rgb),.55) 0%,rgba(var(--bg-rgb),.45) 45%,rgba(var(--bg-rgb),.70) 80%,rgb(var(--bg-rgb)) 100%)}',
      '[data-theme="light"] .sa-herobg video{filter:contrast(1.15) saturate(1.1)}',
      '.sa-win{position:relative;overflow:hidden;box-sizing:border-box;width:calc(100% - 48px);max-width:1192px;margin:0 auto;aspect-ratio:21/9;border-radius:24px;background:#050507;border:1px solid rgba(var(--ink),.10)}',
      '.sa-win-gap{margin-bottom:96px}',
      '.sa-win[hidden]{display:none!important}',
      '.sa-win video{position:absolute;left:0;top:-6%;width:100%;height:112%;object-fit:cover;object-position:50% 55%;will-change:transform;pointer-events:none}',
      '.sa-win i{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 60px rgba(5,5,7,.35);pointer-events:none}',
      '.sa-win-link{position:absolute;inset:0;z-index:2;display:flex;align-items:flex-end;justify-content:flex-end;padding:20px;box-sizing:border-box;text-decoration:none;color:#FFFFFF;cursor:pointer;background:linear-gradient(180deg,rgba(10,10,13,0) 50%,rgba(10,10,13,0.4) 100%);transition:background .25s ease}',
      '.sa-win-link:hover,.sa-win-link:focus-visible{background:linear-gradient(180deg,rgba(10,10,13,0.16) 0%,rgba(10,10,13,0.72) 100%)}',
      '.sa-win-link:focus-visible{outline:2px solid #C41E1E;outline-offset:-2px}',
      '.sa-win-pill{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background-color:rgba(10,10,13,0.78);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#FFFFFF;font-family:"JetBrains Mono",monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;box-shadow:0 10px 26px rgba(0,0,0,0.35);transition:transform .2s ease,border-color .2s ease,background-color .2s ease,opacity .2s ease}',
      '.sa-win-link:hover .sa-win-pill,.sa-win-link:focus-visible .sa-win-pill{border-color:#C41E1E;background-color:#C41E1E;transform:translateY(-2px)}',
      '@media (hover:hover){.sa-win-pill{opacity:0;transform:translateY(6px)}.sa-win-link:hover .sa-win-pill,.sa-win-link:focus-visible .sa-win-pill{opacity:1;transform:translateY(0)}}',
      '@media (max-width:600px){.sa-win{width:calc(100% - 40px);aspect-ratio:16/10;border-radius:18px}.sa-win-gap{margin-bottom:56px}.sa-win-link{padding:14px}.sa-win-pill{min-height:44px;padding:0 14px;font-size:10px;letter-spacing:0.1em}}',
      '@media (prefers-reduced-motion:reduce){.sa-win-link,.sa-win-pill{transition:none!important;transform:none!important}}'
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

  function ytVideosUrl() {
    var raw = (C.YOUTUBE_CHANNEL || '').trim();
    if (!raw && window.SA_SOCIAL && window.SA_SOCIAL.getUrlById) {
      raw = window.SA_SOCIAL.getUrlById('youtube') || '';
    }
    raw = (raw || 'https://www.youtube.com/@SportsAlgo').replace(/\/+$/, '');
    return /\/videos$/i.test(raw) ? raw : raw + '/videos';
  }

  // Window strips between sections
  function win(el) {
    el.removeAttribute('aria-hidden');
    var i = Math.min(Math.max(parseInt(el.getAttribute('data-clip') || '0', 10) || 0, 0), CLIPS.length - 1);
    var v = vid(CLIPS[i], true), shade = document.createElement('i');
    var link = document.createElement('a');
    link.className = 'sa-win-link';
    link.href = ytVideosUrl();
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Watch SportsAlgo match videos on YouTube (opens in a new tab)');
    link.innerHTML = '<span class="sa-win-pill">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="4"></rect><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"></path></svg>' +
      '<span>Watch on YouTube ↗</span>' +
      '</span>';
    el.appendChild(v); el.appendChild(shade); el.appendChild(link);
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
