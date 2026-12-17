(() => {
  'use strict';

  const desktop = document.getElementById('desktop');
  const taskbarApps = document.getElementById('taskbar-apps');
  if (!desktop || !taskbarApps) return;

  const windows = [...desktop.querySelectorAll('.window')];

  /* PIXIEDOT MOBILE STARTUP — CLOSE EXTRA WINDOWS */
  if (window.matchMedia('(max-width: 680px)').matches) {
    windows.forEach(win => {
      if (win.id !== 'welcome-window' && !win.hidden) {
        win.hidden = true;
        win.style.display = 'none';
      }
    });
  }

  let zIndex = 100;
  let activeWindow = null;
  const taskbarHeight = () => document.querySelector('.taskbar')?.offsetHeight || 58;
  const desktopWidth = () => desktop.clientWidth;
  const isOpen = el => !!el && !el.hidden;
  const isVisible = el => isOpen(el) && getComputedStyle(el).display !== 'none';
  const titleOf = el => el.querySelector('.window-titlebar > span')?.textContent.trim() || 'WINDOW';

  function updateTaskbar() {
    taskbarApps.replaceChildren();
    windows.forEach(el => {
      if (!isOpen(el)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'taskbar-app';
      if (el === activeWindow && isVisible(el)) button.classList.add('selected');
      if (!isVisible(el)) button.classList.add('minimized');
      button.textContent = titleOf(el);
      button.title = isVisible(el) ? `Focus ${titleOf(el)}` : `Restore ${titleOf(el)}`;
      button.addEventListener('click', () => {
        if (!isVisible(el)) restoreWindow(el);
        else if (activeWindow === el) minimizeWindow(el);
        else focusWindow(el);
      });
      taskbarApps.append(button);
    });
  }

  function focusWindow(el) {
    if (!isVisible(el)) return;
    windows.forEach(win => win.classList.remove('active'));
    el.classList.add('active');
    el.style.zIndex = String(++zIndex);
    activeWindow = el;
    updateTaskbar();
  }

  function clampWindow(el) {
    if (!isVisible(el) || el.classList.contains('maximized')) return;
    const maxW = Math.max(190, desktop.clientWidth - 16);
    if (el.offsetWidth > maxW) el.style.width = `${maxW}px`;
    const maxLeft = Math.max(4, desktop.clientWidth - el.offsetWidth - 8);
    const maxTop = Math.max(82, desktop.clientHeight - taskbarHeight() - el.offsetHeight - 8);
    const left = Number.parseFloat(el.style.left) || 0;
    const top = Number.parseFloat(el.style.top) || 82;
    el.style.left = `${Math.max(4, Math.min(left, maxLeft))}px`;
    el.style.top = `${Math.max(82, Math.min(top, maxTop))}px`;
  }

  function focusTopVisible(except) {
    const next = windows.filter(w => w !== except && isVisible(w))
      .sort((a, b) => Number(b.style.zIndex || 30) - Number(a.style.zIndex || 30))[0];
    activeWindow = null;
    if (next) focusWindow(next);
    else updateTaskbar();
  }

  function minimizeWindow(el) {
    if (!isOpen(el)) return;
    el.style.display = 'none';
    el.classList.remove('active');
    if (activeWindow === el) focusTopVisible(el);
    else updateTaskbar();
  }

  function closeWindow(el) {
    el.hidden = true;
    el.style.display = 'none';
    el.classList.remove('active', 'maximized');
    if (el.id === 'goonerman-window') {
      const frame = el.querySelector('iframe');
      if (frame) {
        frame.dataset.savedSrc = frame.getAttribute('src') || 'goonerman.html';
        frame.removeAttribute('src');
      }
    }
    if (activeWindow === el) focusTopVisible(el);
    else updateTaskbar();
  }

  function restoreWindow(el) {
    el.hidden = false;
    el.style.display = 'flex';
    if (!el.dataset.positioned) placeOpenedWindow(el);
    clampWindow(el);
    focusWindow(el);
  }

  function maximizeWindow(el) {
    if (!el.classList.contains('maximized')) {
      const d = desktop.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      el.dataset.restoreRect = JSON.stringify({
        left: r.left - d.left, top: r.top - d.top,
        width: r.width, height: r.height
      });
      el.classList.add('maximized');
    } else {
      el.classList.remove('maximized');
      let r = {};
      try { r = JSON.parse(el.dataset.restoreRect || '{}'); } catch (_) { /* use defaults */ }
      Object.assign(el.style, {
        left: `${r.left ?? 24}px`, top: `${r.top ?? 96}px`,
        width: `${r.width ?? 360}px`, height: r.height ? `${r.height}px` : ''
      });
      clampWindow(el);
    }
    focusWindow(el);
  }

  function openWindow(id) {
    const el = document.getElementById(id);
    if (!el) return;
    restoreWindow(el);
  }

  function showSpotify() {
    const player = document.getElementById('spotify-embed-wrap');
    const button = document.getElementById('cassette-play');
    const help = document.querySelector('.cassette-help');
    if (player) player.hidden = false;
    if (button) button.textContent = '♫ MIXTAPE LOADED';
    if (help) help.textContent = 'PRESS PLAY INSIDE THE SPOTIFY PLAYER TO START LISTENING.';
  }

  function placeOpenedWindow(el) {
    const width = Math.min(el.offsetWidth || 360, Math.max(190, desktop.clientWidth - 32));
    const height = el.offsetHeight || 260;
    el.style.width = `${width}px`;
    // Open new windows in the usable center area, not underneath the desktop stack.
    el.style.left = `${Math.max(12, Math.round((desktop.clientWidth - width) / 2))}px`;
    el.style.top = `${Math.max(92, Math.round((Math.min(desktop.clientHeight, window.innerHeight || 780) - height) / 2))}px`;
    el.dataset.positioned = 'true';
    ensureWorkspaceHeight();
  }

  function ensureWorkspaceHeight() {
    const visible = windows.filter(w => isVisible(w) && !w.classList.contains('maximized'));
    const bottom = visible.reduce((max, w) => Math.max(max, (parseFloat(w.style.top) || w.offsetTop || 0) + w.offsetHeight), 0);
    const needed = Math.max(window.innerHeight || 780, bottom + taskbarHeight() + 36, 780);
    desktop.style.height = `${needed}px`;
    desktop.style.minHeight = `${needed}px`;
  }

  // Arrange startup windows in measured rows so their real heights never overlap.
  function layoutDesktop() {
    const w = desktop.clientWidth;
    const margin = w >= 1200 ? 22 : 16;
    const gap = 18;
    const ids = ['welcome-window', 'status-window', 'audit-window', 'math-window', 'privacy-window', 'lab-window'];
    const get = id => document.getElementById(id);
    const set = (id, x, y, width) => {
      const el = get(id);
      if (!el || el.dataset.userMoved === 'true') return;
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.style.width = `${Math.max(190, Math.floor(width))}px`;
      el.dataset.positioned = 'true';
    };
    const height = id => get(id)?.offsetHeight || 220;
    const row = (rowIds, y, widths) => {
      let x = margin;
      rowIds.forEach((id, i) => { set(id, x, y, widths[i]); x += widths[i] + gap; });
      return Math.max(...rowIds.map(height));
    };
    let y = 94;
    if (w >= 1200) {
      const widths = [Math.min(455, Math.floor(w * .36)), 220];
      const total = widths.reduce((a,b)=>a+b,0) + gap;
      const left = Math.max(margin, Math.floor((w-total)/2));
      ['welcome-window','status-window'].forEach((id,i)=>set(id,left+widths.slice(0,i).reduce((a,b)=>a+b,0)+gap*i,y,widths[i]));
      y += Math.max(height('welcome-window'),height('status-window')) + 16;
      const cardGap = 16, cardW = Math.min(260, Math.floor((w - margin*2 - cardGap*3)/4));
      const totalCards = cardW*4+cardGap*3;
      ['audit-window','math-window','privacy-window','lab-window'].forEach((id,i)=>set(id,(w-totalCards)/2+i*(cardW+cardGap),y,cardW));
      y += Math.max(...['audit-window','math-window','privacy-window','lab-window'].map(height)) + 24;
    } else if (w >= 760) {
      const colW = Math.floor((w - margin*2 - gap)/2);
      y += row(['welcome-window','status-window'],y,[colW,colW]) + 20;
      y += row(['audit-window','math-window'],y,[colW,colW]) + 20;
      y += row(['privacy-window','lab-window'],y,[colW,colW]) + 20;
    } else {
      const full = w - margin*2;
      for (const id of ids) { set(id,margin,y,full); y += height(id) + 18; }
    }
    ensureWorkspaceHeight();
    ids.forEach(id => { const el = get(id); if (el) clampWindow(el); });
    ensureWorkspaceHeight();
  }

  windows.forEach(el => {
    el.querySelector('.minimize')?.addEventListener('click', e => { e.stopPropagation(); minimizeWindow(el); });
    el.querySelector('.maximize')?.addEventListener('click', e => { e.stopPropagation(); maximizeWindow(el); });
    el.querySelector('.close')?.addEventListener('click', e => { e.stopPropagation(); closeWindow(el); });
    el.addEventListener('pointerdown', () => focusWindow(el));
  });

  function enablePointerFallback() {
    let action = null;
    windows.forEach(el => {
      const bar = el.querySelector('.window-titlebar');
      bar?.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.window-controls') || el.classList.contains('maximized')) return;
        e.preventDefault();
        focusWindow(el);
        const r = el.getBoundingClientRect();
        const d = desktop.getBoundingClientRect();
        action = { type: 'drag', el, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, baseX: d.left, baseY: d.top };
        bar.setPointerCapture?.(e.pointerId);
      });
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0 || el.classList.contains('maximized') || e.target.closest('.window-titlebar')) return;
        const r = el.getBoundingClientRect();
        const edge = 9;
        const edges = { left: e.clientX - r.left < edge, right: r.right - e.clientX < edge, top: e.clientY - r.top < edge, bottom: r.bottom - e.clientY < edge };
        if (!Object.values(edges).some(Boolean)) return;
        e.preventDefault(); focusWindow(el);
        action = { type: 'resize', el, id: e.pointerId, edges, startX: e.clientX, startY: e.clientY, left: parseFloat(el.style.left) || 0, top: parseFloat(el.style.top) || 0, width: r.width, height: r.height };
      });
    });
    document.addEventListener('pointermove', e => {
      if (!action || e.pointerId !== action.id) return;
      const a = action;
      if (a.type === 'drag') {
        const maxX = desktop.clientWidth - a.el.offsetWidth;
        const maxY = desktop.clientHeight - taskbarHeight() - 48;
        a.el.style.left = `${Math.max(0, Math.min(e.clientX - a.baseX - a.dx, maxX))}px`;
        a.el.style.top = `${Math.max(78, Math.min(e.clientY - a.baseY - a.dy, maxY))}px`;
      } else {
        const dx = e.clientX - a.startX, dy = e.clientY - a.startY, edge = a.edges;
        let left = a.left, top = a.top, width = a.width, height = a.height;
        if (edge.right) width = Math.max(190, a.width + dx);
        if (edge.bottom) height = Math.max(145, a.height + dy);
        if (edge.left) { width = Math.max(190, a.width - dx); left = a.left + a.width - width; }
        if (edge.top) { height = Math.max(145, a.height - dy); top = a.top + a.height - height; }
        Object.assign(a.el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      }
    });
    const finish = e => {
      if (!action || e.pointerId !== action.id) return;
      action.el.dataset.userMoved = 'true';
      action = null;
    };
    document.addEventListener('pointerup', finish);
    document.addEventListener('pointercancel', finish);
  }

  function enableInteract() {
    if (!window.interact) { enablePointerFallback(); return; }
    const api = window.interact;
    api('.window')
      .draggable({
        allowFrom: '.window-titlebar',
        ignoreFrom: '.window-controls, button, a, iframe',
        inertia: false,
        modifiers: [api.modifiers.restrictRect({ restriction: desktop, endOnly: true })],
        listeners: {
          start(e) { focusWindow(e.target); e.target.classList.add('dragging'); },
          move(e) {
            const el = e.target;
            const left = (parseFloat(el.style.left) || 0) + e.dx;
            const top = (parseFloat(el.style.top) || 0) + e.dy;
            el.style.left = `${left}px`;
            el.style.top = `${top}px`;
          },
          end(e) { e.target.dataset.userMoved = 'true'; e.target.classList.remove('dragging'); clampWindow(e.target); }
        }
      })
      .resizable({
        edges: { left: true, right: true, top: true, bottom: true },
        inertia: false,
        modifiers: [
          api.modifiers.restrictSize({ min: { width: 190, height: 145 } }),
          api.modifiers.restrictEdges({ outer: desktop })
        ],
        listeners: {
          start(e) { focusWindow(e.target); e.target.classList.add('resizing'); },
          move(e) {
            const el = e.target;
            el.style.width = `${e.rect.width}px`;
            el.style.height = `${e.rect.height}px`;
            el.style.left = `${(parseFloat(el.style.left) || 0) + e.deltaRect.left}px`;
            el.style.top = `${(parseFloat(el.style.top) || 0) + e.deltaRect.top}px`;
          },
          end(e) { e.target.dataset.userMoved = 'true'; e.target.classList.remove('resizing'); clampWindow(e.target); }
        }
      });
  }

  desktop.addEventListener('click', event => {
    const opener = event.target.closest('[data-open]');
    if (opener) openWindow(opener.dataset.open);
    if (event.target.closest('#music-launch')) { openWindow('music-window'); showSpotify(); }
    if (event.target.closest('#cassette-play')) showSpotify();
    if (event.target.closest('#launch-goonerman')) {
      openWindow('goonerman-window');
      const frame = document.querySelector('#goonerman-window iframe');
      if (frame && !frame.getAttribute('src')) {
        frame.setAttribute('src', frame.dataset.savedSrc || 'goonerman.html');
      }
    }
  });

  document.getElementById('start-button')?.addEventListener('click', () => {
    const welcome = document.getElementById('welcome-window');
    if (isVisible(welcome) && activeWindow === welcome) minimizeWindow(welcome);
    else restoreWindow(welcome);
  });

  layoutDesktop();

  // Recalculate startup window positions after web fonts finish loading.
  const relayoutAfterFonts = () => {
    requestAnimationFrame(() => requestAnimationFrame(layoutDesktop));
  };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(relayoutAfterFonts);
  }
  let resizeTimer;

window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);

  resizeTimer = setTimeout(() => {
    layoutDesktop();

    windows.forEach(el => {
      if (isVisible(el)) clampWindow(el);
    });

    ensureWorkspaceHeight();
  }, 120);
});

  enableInteract();
  window.addEventListener('resize', () => { layoutDesktop(); });
  const welcome = document.getElementById('welcome-window');
  if (welcome) focusWindow(welcome);
  updateTaskbar();
})();
