/* DashWorld project site — interactions */
(() => {
  'use strict';

  const doc = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- theme (light by default; toggle persists) ---------- */
  const themeToggle = document.getElementById('theme-toggle');

  const readStoredTheme = () => {
    try { return localStorage.getItem('theme'); } catch (_) { return null; }
  };
  const storeTheme = (mode) => {
    try { localStorage.setItem('theme', mode); } catch (_) { /* ignore */ }
  };

  const applyTheme = (mode) => {
    doc.dataset.theme = mode;
    const video = document.getElementById('overview-video');
    const source = video?.querySelector('source');
    const src = 'assets/dashworld_' + (mode === 'dark' ? 'dark' : 'light') + '.mp4';
    if (source && source.getAttribute('src') !== src) {
      const time = video.currentTime;
      const wasPlaying = !video.paused && !video.ended;
      source.setAttribute('src', src);
      video.load();
      video.addEventListener('loadedmetadata', () => {
        video.currentTime = time;
        if (wasPlaying) video.play().catch(() => {});
      }, { once: true });
    }

    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(mode === 'dark'));
      themeToggle.setAttribute('aria-label', mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'dark' ? '#14171A' : '#F6F7F8';
  };

  applyTheme(readStoredTheme() || 'light');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = doc.dataset.theme === 'dark' ? 'light' : 'dark';
      storeTheme(next);
      applyTheme(next);
    });
  }

  /* ---------- scroll progress ---------- */
  const progress = document.getElementById('progressbar');
  if (progress) {
    const update = () => {
      const max = doc.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      progress.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* ---------- nav scroll-spy ---------- */
  const navLinks = new Map();
  document.querySelectorAll('.mast__nav a[data-nav]').forEach((a) => {
    navLinks.set(a.dataset.nav, a);
  });
  const spySections = Array.from(document.querySelectorAll('main section[id]'))
    .filter((s) => navLinks.has(s.id));
  if (spySections.length) {
    const nav = document.querySelector('.mast__nav');
    let activeId = null;
    const setActive = () => {
      const probe = window.scrollY + window.innerHeight * 0.32;
      let currentId = null;
      for (const s of spySections) {
        const top = s.getBoundingClientRect().top + window.scrollY;
        if (top <= probe) currentId = s.id;
        else break;
      }
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 2) {
        currentId = spySections[spySections.length - 1].id; // page bottom: last section wins
      }
      if (currentId === activeId) return;
      activeId = currentId;
      navLinks.forEach((link, id) => {
        const on = id === currentId;
        link.classList.toggle('active', on);
        if (on) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      const activeLink = navLinks.get(currentId);
      if (activeLink && nav.scrollWidth > nav.clientWidth) {
        const bounds = nav.getBoundingClientRect();
        const linkBounds = activeLink.getBoundingClientRect();
        const fade = parseFloat(getComputedStyle(nav).scrollPaddingInlineEnd) || 0;
        if (linkBounds.left < bounds.left || linkBounds.right > bounds.right - fade) {
          const offset = linkBounds.left < bounds.left
            ? linkBounds.left - bounds.left
            : linkBounds.right - (bounds.right - fade);
          nav.scrollTo({ left: nav.scrollLeft + offset, behavior: reduceMotion ? 'instant' : 'smooth' });
        }
      }
      if (currentId === null && nav.scrollLeft > 0) {
        nav.scrollTo({ left: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
      }
    };
    window.addEventListener('scroll', setActive, { passive: true });
    window.addEventListener('resize', setActive, { passive: true });
    setActive();
  }

  /* ---------- sortable tables ---------- */
  const initSort = (table) => {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = Array.from(tbody.rows);
    const headers = Array.from(table.querySelectorAll('thead th[data-key]'));
    const sortable = headers.filter((th) => th.dataset.key !== 'model');
    if (!sortable.length) return;
    let sortKey = null;
    let sortDir = -1;

    const cellValue = (row, key) => {
      const idx = headers.findIndex((h) => h.dataset.key === key);
      const cell = row.cells[idx];
      return cell?.dataset.v === undefined ? null : parseFloat(cell.dataset.v);
    };

    sortable.forEach((th) => {
      const doSort = () => {
        const key = th.dataset.key;
        sortDir = (sortKey === key) ? -sortDir : -1;
        sortKey = key;
        sortable.forEach((h) => h.setAttribute('aria-sort', 'none'));
        th.setAttribute('aria-sort', sortDir === 1 ? 'ascending' : 'descending');
        const sorted = rows.slice().sort((a, b) => {
          const va = cellValue(a, key);
          const vb = cellValue(b, key);
          const na = typeof va === 'number' && !isNaN(va);
          const nb = typeof vb === 'number' && !isNaN(vb);
          if (na && nb) return sortDir * (va - vb);
          if (na !== nb) return na ? -1 : 1; // ranked values above unranked
          return 0; // keep unranked rows in their original order
        });
        sorted.forEach((r) => tbody.appendChild(r));
      };
      th.addEventListener('click', doSort); // clicks bubble from the inner button
      th.querySelector('.th-sort').addEventListener('focus', (event) => {
        if (!window.matchMedia('(max-width: 620px)').matches) return;
        const button = event.currentTarget;
        requestAnimationFrame(() => {
          if (document.activeElement === button && button.matches(':focus-visible')) {
            button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
          }
        });
      });
    });
  };
  const markBest = (table) => {
    const skipped = new Set(['noop_dtf', 'noop_dta', 'gen']);
    const rows = Array.from(table.tBodies[0].rows).filter(
      (row) => row.cells[0].textContent.trim() !== 'Copy input (baseline)'
    );
    table.querySelectorAll('thead th[data-key]').forEach((header) => {
      if (skipped.has(header.dataset.key)) return;
      const cells = rows.map((row) => row.cells[header.cellIndex])
        .filter((cell) => cell && cell.hasAttribute('data-v'));
      if (!cells.length) return;
      const values = cells.map((cell) => Number(cell.dataset.v));
      const lowerIsBetter = header.querySelector('.unit')?.textContent.trim() === '↓';
      const best = lowerIsBetter ? Math.min(...values) : Math.max(...values);
      cells.forEach((cell, index) => {
        if (values[index] === best) cell.classList.add('is-best');
      });
    });
  };

  document.querySelectorAll('table.rtable').forEach((table) => {
    markBest(table);
    initSort(table);
  });

  /* ---------- anatomy of a transition (recreated visualization) ---------- */
  const anatomy = document.getElementById('anatomy');
  if (anatomy) {
    const shot = anatomy.querySelector('.anatomy__shot');
    const host = document.getElementById('usmap-host');

    const bootAnatomy = () => {
      const anatomyToggle = document.getElementById('anatomy-toggle');
      const valueEl = document.getElementById('anatomy-value');
      const statusEl = document.getElementById('anatomy-status');
      const predict = document.getElementById('predict');
      const predictResult = document.getElementById('predict-result');
      const options = Array.from(predict.querySelectorAll('.predict__opt'));
      const radios = Array.from(shot.querySelectorAll('[data-anatomy-region]'));
      const mapSvg = shot.querySelector('.usmap');
      const mapAll = shot.querySelector('.rg-all');
      const westGroup = shot.querySelector('.rg-west');
      const ring = shot.querySelector('.map-ring');
      const mapwrap = shot.querySelector('.viz__mapwrap');
      const tip = document.getElementById('viz-tip');
      const tipState = document.getElementById('tip-state');
      const tipRegion = document.getElementById('tip-region');
      const tipFilter = document.getElementById('tip-filter');
      const zoomIn = document.getElementById('zoom-in');
      const zoomOut = document.getElementById('zoom-out');
      const zoomHome = document.getElementById('zoom-home');
      const VALUES = { before: 2297201, after: 725458 };
      const STATUS = {
        before: 'Before the interaction: every region is selected; sales total $2,297,201.',
        after: 'After clicking West: the filter changes directly (blue), the map and the sales total follow (orange), and Central, South and East stay unchanged (green). Sales total: $725,458.'
      };
      const NAMES = {
        al: 'Alabama', az: 'Arizona', ar: 'Arkansas', ca: 'California', co: 'Colorado',
        ct: 'Connecticut', de: 'Delaware', fl: 'Florida', ga: 'Georgia', id: 'Idaho',
        il: 'Illinois', in: 'Indiana', ia: 'Iowa', ks: 'Kansas', ky: 'Kentucky',
        la: 'Louisiana', me: 'Maine', md: 'Maryland', ma: 'Massachusetts', mi: 'Michigan',
        mn: 'Minnesota', ms: 'Mississippi', mo: 'Missouri', mt: 'Montana', ne: 'Nebraska',
        nv: 'Nevada', nh: 'New Hampshire', nj: 'New Jersey', nm: 'New Mexico', ny: 'New York',
        nc: 'North Carolina', nd: 'North Dakota', oh: 'Ohio', ok: 'Oklahoma', or: 'Oregon',
        pa: 'Pennsylvania', ri: 'Rhode Island', sc: 'South Carolina', sd: 'South Dakota',
        tn: 'Tennessee', tx: 'Texas', ut: 'Utah', vt: 'Vermont', va: 'Virginia',
        wa: 'Washington', wv: 'West Virginia', wi: 'Wisconsin', wy: 'Wyoming'
      };
      const REGION_OF = {};
      if (mapSvg) {
        shot.querySelectorAll('.usmap path.st').forEach((p) => {
          const cls = Array.from(p.classList).find((c) => c.startsWith('st-'));
          if (!cls) return;
          const code = cls.slice(3);
          p.dataset.code = code;
          const g = p.closest('.rg');
          REGION_OF[code] = g.classList.contains('rg-west') ? 'West'
            : g.classList.contains('rg-central') ? 'Central'
            : g.classList.contains('rg-south') ? 'South' : 'East';
        });
      }

      const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
      let tween = 0;
      let baseVB = null;
      const ZOOMS = [1, 1.5, 2.25, 3];
      let zoomLevel = 0;
      let hoverCode = null;

      const applyZoom = () => {
        if (!baseVB || !mapSvg) return;
        const z = ZOOMS[zoomLevel];
        const cx = baseVB.x + baseVB.w / 2;
        const cy = baseVB.y + baseVB.h / 2;
        const w = baseVB.w / z;
        const h = baseVB.h / z;
        mapSvg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
        if (zoomIn) zoomIn.disabled = zoomLevel === ZOOMS.length - 1;
        if (zoomOut) zoomOut.disabled = zoomLevel === 0;
        if (zoomHome) zoomHome.disabled = zoomLevel === 0;
      };

      const fitMap = () => {
        if (!mapSvg || !mapAll) return;
        try {
          const ab = mapAll.getBBox();
          const vbPad = 12;
          baseVB = { x: ab.x - vbPad, y: ab.y - vbPad, w: ab.width + vbPad * 2, h: ab.height + vbPad * 2 };
          applyZoom();
          if (!westGroup || !ring) return;
          const wb = westGroup.getBBox();
          const pad = 7;
          ring.setAttribute('x', wb.x - pad);
          ring.setAttribute('y', wb.y - pad);
          ring.setAttribute('width', wb.width + pad * 2);
          ring.setAttribute('height', wb.height + pad * 2);
        } catch (_) { /* ignore */ }
      };

      const setValue = (state) => {
        const target = VALUES[state];
        const from = parseInt(valueEl.textContent.replace(/[^0-9]/g, ''), 10) || target;
        cancelAnimationFrame(tween);
        if (reduceMotion || from === target) { valueEl.textContent = fmt(target); return; }
        const start = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - start) / 550);
          const ease = 1 - Math.pow(1 - p, 3);
          valueEl.textContent = fmt(from + (target - from) * ease);
          if (p < 1) tween = requestAnimationFrame(step);
        };
        tween = requestAnimationFrame(step);
      };

      const fillTip = () => {
        if (!hoverCode || !tip) return;
        const region = REGION_OF[hoverCode] || '';
        tipState.textContent = NAMES[hoverCode] || hoverCode;
        tipRegion.textContent = region;
        const selected = shot.dataset.state === 'before' ? true : region === 'West';
        tipFilter.textContent = selected ? 'true' : 'false';
      };

      const revealPrediction = (choice) => {
        options.forEach((option) => {
          const correct = option.dataset.correct === 'true';
          option.setAttribute('aria-pressed', String(option === choice));
          option.classList.toggle('is-correct', correct);
          option.classList.toggle('is-wrong', option === choice && !correct);
          option.disabled = true;
        });
        if (!choice) {
          predictResult.textContent = 'This is the Pick the Future task: predict the next state from the current one and an action.';
        } else if (choice.dataset.correct === 'true') {
          predictResult.textContent = 'Correct: the filter changes directly, and the map and the sales total follow. Central, South and East stay unchanged.';
        } else {
          predictResult.textContent = 'Not quite: the filter changes directly, the map and the sales total follow, and Central, South and East stay unchanged.';
        }
      };

      const resetPrediction = () => {
        options.forEach((option) => {
          option.disabled = false;
          option.setAttribute('aria-pressed', 'false');
          option.classList.remove('is-correct', 'is-wrong');
        });
        predictResult.textContent = '';
      };

      const renderAnatomy = (state) => {
        if (state === 'before') resetPrediction();
        else if (!options[0].disabled) revealPrediction();

        shot.dataset.state = state;
        if (ring) ring.setAttribute('visibility', state === 'after' ? 'visible' : 'hidden');
        radios.forEach((r) => {
          const checked = (state === 'before') === (r.dataset.anatomyRegion === 'all');
          r.classList.toggle('is-checked', checked);
          r.setAttribute('aria-pressed', String(checked));
        });
        if (anatomyToggle) {
          anatomyToggle.setAttribute('aria-pressed', String(state === 'after'));
          anatomyToggle.textContent = state === 'after' ? 'Reset' : 'Click “West”';
        }
        if (statusEl) statusEl.textContent = STATUS[state];
        setValue(state);
        if (hoverCode) fillTip();
      };

      const markInteracted = () => {
        const west = shot.querySelector('[data-anatomy-region="west"]');
        if (west) west.classList.remove('is-suggested');
      };
      options.forEach((option) => {
        option.addEventListener('click', () => {
          const hadFocus = document.activeElement === option;
          markInteracted();
          revealPrediction(option);
          renderAnatomy('after');
          if (hadFocus) anatomyToggle.focus({ preventScroll: true });
        });
      });
      radios.forEach((r) => {
        r.addEventListener('click', () => {
          markInteracted();
          renderAnatomy(r.dataset.anatomyRegion === 'west' ? 'after' : 'before');
        });
      });
      if (anatomyToggle) {
        anatomyToggle.addEventListener('click', () => {
          markInteracted();
          renderAnatomy(shot.dataset.state === 'after' ? 'before' : 'after');
        });
      }

      if (mapSvg) {
        if (zoomIn) zoomIn.addEventListener('click', () => { if (zoomLevel < ZOOMS.length - 1) { zoomLevel += 1; applyZoom(); } });
        if (zoomOut) zoomOut.addEventListener('click', () => { if (zoomLevel > 0) { zoomLevel -= 1; applyZoom(); } });
        if (zoomHome) zoomHome.addEventListener('click', () => { zoomLevel = 0; applyZoom(); });

        mapSvg.addEventListener('pointermove', (e) => {
          const p = e.target.closest ? e.target.closest('path.st') : null;
          const code = p ? p.dataset.code : null;
          if (code !== hoverCode) {
            hoverCode = code;
            if (code && tip) { fillTip(); tip.hidden = false; }
            else if (tip) { tip.hidden = true; }
          }
          if (hoverCode && tip && mapwrap) {
            const r = mapwrap.getBoundingClientRect();
            const x = Math.min(Math.max(e.clientX - r.left + 14, 6), r.width - tip.offsetWidth - 6);
            const y = Math.min(Math.max(e.clientY - r.top + 12, 6), r.height - tip.offsetHeight - 6);
            tip.style.left = `${x}px`;
            tip.style.top = `${y}px`;
          }
        });
        const showTipAt = (e) => {
          const p = e.target.closest ? e.target.closest('path.st') : null;
          if (!p || !tip) return;
          hoverCode = p.dataset.code;
          fillTip();
          tip.hidden = false;
          if (mapwrap) {
            const r = mapwrap.getBoundingClientRect();
            const x = Math.min(Math.max(e.clientX - r.left + 14, 6), r.width - tip.offsetWidth - 6);
            const y = Math.min(Math.max(e.clientY - r.top + 12, 6), r.height - tip.offsetHeight - 6);
            tip.style.left = `${x}px`;
            tip.style.top = `${y}px`;
          }
        };
        mapSvg.addEventListener('pointerdown', showTipAt);

        mapSvg.addEventListener('pointerleave', (e) => {
          if (e.pointerType === 'touch') return; // keep a tapped tooltip visible
          hoverCode = null;
          if (tip) tip.hidden = true;
        });

        document.addEventListener('pointerdown', (e) => {
          if (mapwrap && !mapwrap.contains(e.target)) {
            hoverCode = null;
            if (tip) tip.hidden = true;
          }
        });
      } else {
        [zoomIn, zoomOut, zoomHome].forEach((b) => { if (b) b.disabled = true; });
      }

      fitMap();
      window.addEventListener('resize', fitMap, { passive: true });
      renderAnatomy('before');
    };

    if (shot.querySelector('.usmap') || !host) {
      bootAnatomy();
    } else {
      fetch('assets/usmap.svg')
        .then((res) => {
          if (!res.ok) throw new Error('usmap ' + res.status);
          return res.text();
        })
        .then((markup) => {
          host.innerHTML = markup;
          bootAnatomy();
        })
        .catch(() => {
          host.innerHTML = '<img class="usmap-fallback" src="assets/usmap.svg" alt="Map of the United States." width="959" height="560">';
          bootAnatomy();
        });
    }
  }

  /* ---------- citation copy ---------- */
  const copyBibtex = document.getElementById('copy-bibtex');
  const copyStatus = document.getElementById('copy-status');
  const bibtexCode = document.querySelector('#bibtex code');

  if (copyBibtex && copyStatus && bibtexCode) {
    let resetCopyTimer;
    let copyAttempt = 0;

    copyBibtex.addEventListener('click', async () => {
      const attempt = ++copyAttempt;
      clearTimeout(resetCopyTimer);
      const text = bibtexCode.textContent;
      let copied = false;

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (_) { /* try the selection fallback */ }

      if (attempt !== copyAttempt) return;

      if (!copied) {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(bibtexCode);
          selection.removeAllRanges();
          selection.addRange(range);
          try { copied = document.execCommand('copy'); } catch (_) { /* keep the citation selected */ }
          if (copied) selection.removeAllRanges();
        }
      }

      if (!copied) {
        copyBibtex.textContent = 'Copy';
        copyStatus.textContent = 'Copy failed: the citation is selected; press Ctrl+C or Cmd+C.';
        return;
      }

      copyBibtex.textContent = 'Copied';
      copyStatus.textContent = 'BibTeX copied to clipboard';
      resetCopyTimer = setTimeout(() => {
        copyBibtex.textContent = 'Copy';
        copyStatus.textContent = '';
      }, 2000);
    });
  }

  /* ---------- lightbox ---------- */
  const dialog = document.getElementById('lightbox');
  const dialogImg = document.getElementById('lightbox-img');
  const dialogCap = document.getElementById('lightbox-cap');
  const dialogClose = document.getElementById('lightbox-close');

  if (dialog && dialogImg && typeof dialog.showModal === 'function') {
    document.querySelectorAll('.fig__zoom').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const img = link.querySelector('img');
        dialogImg.src = link.getAttribute('href');
        dialogImg.alt = img ? img.alt : '';
        if (dialogCap) dialogCap.textContent = link.dataset.caption || '';
        dialog.showModal();
      });
    });
    if (dialogClose) dialogClose.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  }
})();
