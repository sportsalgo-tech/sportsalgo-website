/* Local preview runtime for SportsAlgo .dc.html pages (renders <x-dc> templates outside the canvas). */
(function () {
  'use strict';
  var COMPONENTS = {};
  var BLOB_EXT = { '45f2a04ef4112f8cbf512ff4c3d7fa3f': 'mp4', 'e68b2956826a8488fa4ee9d11aef07eb': 'jpg' };
  function blobFix(s) { return s.replace(/\/_blob\/([a-f0-9]{32})(\.png)?/g, function (_, id) { return '_blob/' + id + '.' + (BLOB_EXT[id] || 'png'); }); }
  var HELMETS = {};

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, p);
    if (this.__root) { this.__root.rerender(); }
  };
  DCLogic.prototype.forceUpdate = function () { if (this.__root) { this.__root.rerender(); } };
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;
  try { if (window.localStorage.getItem('sa-theme') === 'light') { document.documentElement.setAttribute('data-theme', 'light'); } } catch (e) {}
  var hide = document.createElement('style');
  hide.textContent = 'x-dc{display:none!important}';
  document.head.appendChild(hide);

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function parseSource(src) {
    var x = src.match(/<x-dc>([\s\S]*)<\/x-dc>/);
    var s = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
    var tpl = x ? x[1] : '';
    var helmet = '';
    tpl = tpl.replace(/<helmet>([\s\S]*?)<\/helmet>/, function (_, h) { helmet = h; return ''; });
    tpl = blobFix(tpl);
    helmet = blobFix(helmet);
    var Cls = DCLogic;
    if (s) {
      try { Cls = new Function('DCLogic', s[1] + '\n;return Component;')(DCLogic); }
      catch (e) { console.error('Component compile failed', e); }
    }
    return { tree: parseTree(tpl), helmet: helmet, Cls: Cls };
  }

  var TOKEN = /<(sc-for|sc-if)\b([^>]*)>|<\/(sc-for|sc-if)>|<dc-import\b([^>]*)>\s*<\/dc-import>/g;
  function parseAttrs(str) {
    var out = {}, re = /([\w:-]+)\s*=\s*"([^"]*)"/g, m;
    while ((m = re.exec(str))) { out[m[1]] = m[2]; }
    return out;
  }
  function parseTree(tpl) {
    var root = { children: [] }, stack = [root], last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(tpl))) {
      var top = stack[stack.length - 1];
      if (m.index > last) { top.children.push({ t: 'text', v: tpl.slice(last, m.index) }); }
      if (m[1]) { var n = { t: m[1], a: parseAttrs(m[2]), children: [] }; top.children.push(n); stack.push(n); }
      else if (m[3]) { stack.pop(); }
      else { top.children.push({ t: 'import', a: parseAttrs(m[4]) }); }
      last = TOKEN.lastIndex;
    }
    if (last < tpl.length) { stack[stack.length - 1].children.push({ t: 'text', v: tpl.slice(last) }); }
    return root;
  }

  function lookup(path, scope) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    for (var i = scope.length - 1; i >= 0; i--) {
      if (scope[i] && Object.prototype.hasOwnProperty.call(scope[i], parts[0])) {
        var v = scope[i][parts[0]];
        for (var j = 1; j < parts.length && v != null; j++) { v = v[parts[j]]; }
        return v;
      }
    }
    return undefined;
  }
  function holeVal(str) { var m = str.match(/^\s*\{\{([^}]+)\}\}\s*$/); return m ? m[1] : null; }

  function renderText(text, scope, ctx) {
    // attributes first (whole-value holes keep raw values)
    text = text.replace(/\s([\w-]+)="\{\{([^}]+)\}\}"/g, function (all, name, path) {
      var v = lookup(path, scope);
      if (/^on[A-Z]/.test(name)) {
        if (typeof v !== 'function') return '';
        var id = ctx.handlers.push(v) - 1;
        return ' data-ev-' + name.slice(2).toLowerCase() + '="' + id + '"';
      }
      if (v === false || v == null) return '';
      if (v === true) return ' ' + name;
      return ' ' + name + '="' + esc(v) + '"';
    });
    return text.replace(/\{\{([^}]+)\}\}/g, function (_, path) {
      var v = lookup(path, scope);
      return v == null ? '' : esc(v);
    });
  }

  function renderNodes(nodes, scope, ctx) {
    var out = '';
    nodes.forEach(function (n) {
      if (n.t === 'text') { out += renderText(n.v, scope, ctx); }
      else if (n.t === 'sc-if') {
        var p = holeVal(n.a.value || '');
        if (p ? lookup(p, scope) : n.a.value) { out += renderNodes(n.children, scope, ctx); }
      } else if (n.t === 'sc-for') {
        var list = lookup(holeVal(n.a.list || '') || '', scope) || [];
        var as = n.a.as || 'item';
        list.forEach(function (item, i) {
          var frame = { $index: i }; frame[as] = item;
          out += renderNodes(n.children, scope.concat([frame]), ctx);
        });
      } else if (n.t === 'import') {
        var props = {};
        Object.keys(n.a).forEach(function (k) {
          if (k === 'name' || k.indexOf('hint-') === 0) return;
          var hp = holeVal(n.a[k]);
          var key = k.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
          props[key] = hp ? lookup(hp, scope) : n.a[k];
        });
        var C = COMPONENTS[n.a.name];
        if (!C) { out += '<!-- missing ' + n.a.name + ' -->'; return; }
        var inst = new C.Cls(props); inst.props = props; inst.state = inst.state || {};
        out += renderNodes(C.tree.children, [inst.renderVals() || {}], ctx);
      }
    });
    return out;
  }

  function collectImports(tree, acc) {
    (tree.children || []).forEach(function (n) {
      if (n.t === 'import') acc.push(n.a.name);
      if (n.children) collectImports(n, acc);
    });
    return acc;
  }
  function getSource(name) {
    var bundle = window.__DC_SRC || {};
    if (bundle[name]) {
      var bin = atob(bundle[name]), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return Promise.resolve(new TextDecoder('utf-8').decode(bytes));
    }
    return fetch(name + '.dc.html').then(function (r) { return r.text(); });
  }
  function loadComponent(name) {
    if (COMPONENTS[name]) return Promise.resolve();
    return getSource(name).then(function (src) {
      var c = parseSource(src);
      COMPONENTS[name] = c;
      HELMETS[name] = c.helmet;
      return Promise.all(collectImports(c.tree, []).map(loadComponent));
    });
  }

  function snapshot(el) {
    var vals = [];
    el.querySelectorAll('input, textarea, select').forEach(function (f) {
      vals.push({ key: f.tagName + '|' + (f.type || '') + '|' + (f.placeholder || '') + '|' + (f.name || ''), v: f.value, c: f.checked });
    });
    return vals;
  }
  function restore(el, vals) {
    var used = {};
    el.querySelectorAll('input, textarea, select').forEach(function (f) {
      var key = f.tagName + '|' + (f.type || '') + '|' + (f.placeholder || '') + '|' + (f.name || '');
      used[key] = (used[key] || 0);
      if (f.hasAttribute('value') && f.type !== 'checkbox') { used[key]++; return; }
      var matches = vals.filter(function (x) { return x.key === key; });
      var hit = matches[used[key]++];
      if (hit) { if (f.type === 'checkbox' || f.type === 'radio') { f.checked = hit.c; } else { f.value = hit.v; } }
    });
  }

  function boot() {
    var pageName = window.__DC_PAGE || (location.pathname.split('/').pop() || 'Main.dc.html').replace(/\.dc\.html$|\.html$/, '');
    getSource(pageName).then(function (src) {
      var page = parseSource(src);
      return Promise.all(collectImports(page.tree, []).map(loadComponent)).then(function () { return page; });
    }).then(function (page) {
      var head = '';
      head += page.helmet;
      Object.keys(HELMETS).forEach(function (k) { head += HELMETS[k]; });
      var holder = document.createElement('div');
      holder.innerHTML = head;
      Array.prototype.slice.call(holder.childNodes).forEach(function (n) { document.head.appendChild(n); });
      var mount = document.createElement('div');
      mount.id = 'app';
      document.body.insertBefore(mount, document.body.firstChild);
      var inst = new page.Cls({}); inst.props = inst.props || {}; inst.state = inst.state || {};
      var root = {
        rerender: function () {
          var y = window.scrollY, vals = snapshot(mount);
          var ctx = { handlers: [] };
          mount.innerHTML = blobFix(renderNodes(page.tree.children, [inst.renderVals() || {}], ctx));
          restore(mount, vals);
          mount.querySelectorAll('*').forEach(function (el) {
            Array.prototype.slice.call(el.attributes).forEach(function (a) {
              if (a.name.indexOf('data-ev-') === 0) {
                var fn = ctx.handlers[+a.value];
                el.addEventListener(a.name.slice(8), function (e) { fn(e); });
              }
            });
          });
          window.scrollTo(0, y);
        }
      };
      inst.__root = root;
      root.rerender();
      if (inst.componentDidMount) inst.componentDidMount();
    }).catch(function (e) { console.error(e); document.body.textContent = 'Preview failed: ' + e; });
  }
  // Phone booking bar: hide once the send button is on screen
  function saBar() {
    var bar = document.querySelector('.sa-mbar'); if (!bar) return;
    var stop = document.querySelector('.sa-mbar-stop');
    var off = stop && stop.getBoundingClientRect().top < window.innerHeight - 40;
    if (off) bar.classList.add('sa-mbar-off'); else bar.classList.remove('sa-mbar-off');
  }
  window.addEventListener('scroll', saBar, { passive: true });
  window.addEventListener('resize', saBar);
  document.addEventListener('DOMContentLoaded', function () {
    try { new MutationObserver(saBar).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  });
  // Phone menu: close when tapping outside it or pressing Escape
  document.addEventListener('click', function (e) {
    var open = document.querySelectorAll('details.sa-menu[open]');
    for (var i = 0; i < open.length; i++) { if (!open[i].contains(e.target)) open[i].removeAttribute('open'); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelectorAll('details.sa-menu[open]');
    for (var i = 0; i < open.length; i++) open[i].removeAttribute('open');
  });
  document.addEventListener('DOMContentLoaded', function () {
    var s = document.querySelector('script[type="text/x-dc"]'); if (s) s.remove();
    var x = document.querySelector('x-dc'); if (x) x.innerHTML = '';
    boot();
  });
})();
