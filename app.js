// app.js — Uma Affinity Race Victory Tracker

const YEAR_LABELS = { '1': 'Junior', '2': 'Classic', '3': 'Senior' };
const MONTH_FULL = { Jan:'January', Feb:'February', Mar:'March', Apr:'April', May:'May', Jun:'June', Jul:'July', Aug:'August', Sep:'September', Oct:'October', Nov:'November', Dec:'December' };

function timingOrder(t) {
  const m = t.match(/Year (\d), (Early|Late) (\w+)/);
  if (!m) return 999;
  const months = { Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12 };
  return parseInt(m[1]) * 100 + (months[m[3]] || 0) * 2 + (m[2] === 'Late' ? 1 : 0);
}

function formatTimingShort(timing) {
  const m = timing.match(/Year (\d), (Early|Late) (\w+)/);
  if (!m) return timing;
  return `${m[2]} ${MONTH_FULL[m[3]] || m[3]} (${YEAR_LABELS[m[1]]})`;
}

// Sort all race instances chronologically
const sortedRaces = [...RACES].sort((a, b) => timingOrder(a.timing) - timingOrder(b.timing));

// ── State ──
let mode = 'current';
// wins[slot] = Set of race names (not instances — linked across years)
const wins = { A: new Set(), B: new Set(), P: new Set() };
const searchQ = { A: '', B: '', P: '' };
// done = Set of race names the user has checked off in the output
const done = new Set();

const $ = id => document.getElementById(id);

// ── Build input race lists ──
function buildInputList(slot) {
  const el = $('rl' + slot);
  el.innerHTML = '';
  let lastYr = '';
  sortedRaces.forEach((r, i) => {
    const yr = r.timing.split(',')[0];
    if (yr !== lastYr) {
      lastYr = yr;
      const sep = document.createElement('div');
      sep.className = 'rl-yr';
      sep.textContent = `${YEAR_LABELS[yr.replace('Year ','')] || yr} Year`;
      sep.dataset.yrsep = '1';
      el.appendChild(sep);
    }
    const div = document.createElement('div');
    div.className = 'ri';
    div.dataset.name = r.name;
    div.dataset.nameLc = r.name.toLowerCase();
    div.dataset.grade = r.grade;
    div.dataset.surface = r.surface;
    div.dataset.distance = r.distance;

    const checked = wins[slot].has(r.name);
    div.innerHTML =
      `<input type="checkbox" ${checked ? 'checked' : ''}>` +
      `<span class="badge b${r.grade}">${r.grade}</span>` +
      `<span class="rn">${r.name}</span>` +
      `<span class="rm">${formatTimingShort(r.timing)}</span>`;

    if (checked) div.classList.add('chk');

    const cb = div.querySelector('input');
    cb.addEventListener('change', () => {
      if (cb.checked) wins[slot].add(r.name);
      else wins[slot].delete(r.name);
      // Sync all instances of this race name in this slot
      syncRaceInSlot(slot, r.name, cb.checked);
      recalc();
    });
    div.addEventListener('click', e => { if (e.target.tagName !== 'INPUT') cb.click(); });

    el.appendChild(div);
  });
  applyInputFilters(slot);
}

// When a race checkbox changes, update all other instances of the same race in that slot
function syncRaceInSlot(slot, raceName, checked) {
  const el = $('rl' + slot);
  el.querySelectorAll('.ri').forEach(div => {
    if (div.dataset.name === raceName) {
      const cb = div.querySelector('input');
      cb.checked = checked;
      div.classList.toggle('chk', checked);
    }
  });
}

function applyInputFilters(slot) {
  const el = $('rl' + slot);
  const lc = searchQ[slot].toLowerCase();
  el.querySelectorAll('.ri').forEach(div => {
    const textOk = !lc || div.dataset.nameLc.includes(lc);
    const modeOk = !(mode === 'future' && div.dataset.grade !== 'G1');
    div.classList.toggle('hide', !textOk || !modeOk);
  });
  // Year separators
  el.querySelectorAll('.rl-yr').forEach(sep => {
    let next = sep.nextElementSibling;
    let has = false;
    while (next && !next.dataset.yrsep) {
      if (!next.classList.contains('hide')) { has = true; break; }
      next = next.nextElementSibling;
    }
    sep.style.display = has ? '' : 'none';
  });
}

// ── Mode ──
function setMode(m) {
  mode = m;
  document.querySelectorAll('.mode-tog button').forEach(b => {
    b.classList.toggle('on', b.dataset.m === m);
  });
  $('modeInfo').textContent = m === 'current'
    ? 'G1/G2/G3 shared wins = +1 each'
    : 'G1 only = +3 each, G2/G3 ignored';
  ['A', 'B', 'P'].forEach(s => applyInputFilters(s));
  recalc();
}

// ── Aptitude filter state ──
function getAptFilter() {
  const surfaces = new Set();
  const distances = new Set();
  document.querySelectorAll('#aptRow .apt input').forEach(cb => {
    if (!cb.checked) return;
    const k = cb.dataset.k;
    if (k === 'turf' || k === 'dirt') surfaces.add(k);
    else distances.add(k);
  });
  return { surfaces, distances };
}

// ── Calculate & render output ──
function recalc() {
  const cl = $('checklist');
  const allParent = new Set([...wins.A, ...wins.B, ...wins.P]);
  if (allParent.size === 0) {
    cl.innerHTML = '<div class="empty">Mark race victories for parents/partner above to see your target race list.</div>';
    $('vTotal').textContent = '0/0';
    return;
  }

  const apt = getAptFilter();

  // Build a deduplicated list by race name (pick earliest timing for sort)
  // but we want to show each timing instance in the output too
  // Actually per requirement: list each instance, linked checkboxes
  // So we show every instance from sortedRaces that any parent has

  const items = [];
  sortedRaces.forEach(r => {
    const inA = wins.A.has(r.name);
    const inB = wins.B.has(r.name);
    const inP = wins.P.has(r.name);
    if (!inA && !inB && !inP) return;
    if (mode === 'future' && r.grade !== 'G1') return;

    // Points: +1 per matching parent/partner in current, +3 per matching parent/partner for G1 in future
    const perMatch = mode === 'future' ? (r.grade === 'G1' ? 3 : 0) : 1;
    const matches = (inA ? 1 : 0) + (inB ? 1 : 0) + (inP ? 1 : 0);
    const pts = perMatch * matches;

    // Aptitude match?
    const aptOk = apt.surfaces.has(r.surface) && apt.distances.has(r.distance);

    items.push({ race: r, pts, aptOk, isDone: done.has(r.name) });
  });

  if (items.length === 0) {
    cl.innerHTML = '<div class="empty">No matching races. Check parent victories and mode.</div>';
    $('vTotal').textContent = '0/0';
    return;
  }

  // Total = sum of pts for unique race names (since winning once counts for all instances)
  const uniquePts = {};
  items.forEach(it => {
    if (!(it.race.name in uniquePts) || it.pts > uniquePts[it.race.name]) {
      uniquePts[it.race.name] = it.pts;
    }
  });
  const total = Object.values(uniquePts).reduce((a, b) => a + b, 0);
  const earned = Object.entries(uniquePts)
    .filter(([name]) => done.has(name))
    .reduce((a, [, p]) => a + p, 0);
  $('vTotal').textContent = earned + '/' + total;

  let html = '';
  let lastYr = '';
  items.forEach(it => {
    const yr = it.race.timing.split(',')[0];
    if (yr !== lastYr) {
      const n = yr.replace('Year ', '');
      html += `<div class="yr-label">${YEAR_LABELS[n] || yr} Year</div>`;
      lastYr = yr;
    }

    const dim = !it.aptOk ? ' dim' : '';
    const doneC = it.isDone ? ' done' : '';
    const ptsCls = it.pts >= 6 ? 'pts-high' : it.pts >= 3 ? 'pts-3' : it.pts >= 2 ? 'pts-2' : 'pts-1';

    html += `<div class="cl-item${dim}${doneC}" data-rname="${it.race.name}">` +
      `<input type="checkbox" ${it.isDone ? 'checked' : ''} class="done-cb">` +
      `<span class="badge b${it.race.grade}">${it.race.grade}</span>` +
      `<span class="rn">${it.race.name}</span>` +
      `<span class="rm">${formatTimingShort(it.race.timing)}</span>` +
      `<span class="cl-pts ${ptsCls}">+${it.pts}</span>` +
      `</div>`;
  });

  cl.innerHTML = html;

  // Attach done checkbox handlers
  cl.querySelectorAll('.done-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      const rname = cb.closest('.cl-item').dataset.rname;
      if (cb.checked) done.add(rname); else done.delete(rname);
      // Sync all instances
      cl.querySelectorAll(`.cl-item[data-rname="${CSS.escape(rname)}"]`).forEach(div => {
        div.querySelector('.done-cb').checked = cb.checked;
        div.classList.toggle('done', cb.checked);
      });
      // Update earned tally
      updateEarned(uniquePts);
    });
  });
}

// Update just the earned portion of the bonus display
function updateEarned(uniquePts) {
  const total = Object.values(uniquePts).reduce((a, b) => a + b, 0);
  const earned = Object.entries(uniquePts)
    .filter(([name]) => done.has(name))
    .reduce((a, [, p]) => a + p, 0);
  $('vTotal').textContent = earned + '/' + total;
}

// ── Save/Load (localStorage) ──
// Storage key prefix
const STORE_KEY = 'uma-affinity-saves';

function getSaves() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch { return {}; }
}

function putSaves(obj) {
  localStorage.setItem(STORE_KEY, JSON.stringify(obj));
}

function saveSlot(slot) {
  const nameEl = $('name' + slot);
  const name = nameEl.value.trim();
  if (!name) {
    nameEl.focus();
    nameEl.style.borderColor = 'var(--red)';
    setTimeout(() => nameEl.style.borderColor = '', 1500);
    return;
  }
  const saves = getSaves();
  saves[name] = { races: [...wins[slot]], savedAt: Date.now() };
  putSaves(saves);
  showToast(`Saved "${name}" (${wins[slot].size} races)`);
}

function loadSlot(slot, name) {
  const saves = getSaves();
  const data = saves[name];
  if (!data) return;
  wins[slot].clear();
  (data.races || []).forEach(r => wins[slot].add(r));
  $('name' + slot).value = name;
  buildInputList(slot);
  recalc();
  closeAllDrops();
}

function clearSlot(slot) {
  wins[slot].clear();
  $('name' + slot).value = '';
  buildInputList(slot);
  recalc();
}

function deleteSave(name) {
  const saves = getSaves();
  delete saves[name];
  putSaves(saves);
  // Refresh any open dropdowns, preserving their search filter
  ['A','B','P'].forEach(s => {
    const el = $('ld' + s);
    if (el.classList.contains('open')) {
      const si = el.querySelector('.ld-search');
      renderLoadDrop(s, si ? si.value : '');
    }
  });
}

function renderLoadDrop(slot, filter) {
  const el = $('ld' + slot);
  const saves = getSaves();
  const allKeys = Object.keys(saves).sort((a,b) => a.localeCompare(b));

  const lc = (filter || '').toLowerCase();
  const keys = lc ? allKeys.filter(k => k.toLowerCase().includes(lc)) : allKeys;

  // Build: search bar + count header + scrollable list
  let html = `<input class="ld-search" placeholder="Search saves…" value="${(filter||'').replace(/"/g,'&quot;')}">`;
  html += `<div class="ld-count-hdr">${keys.length} of ${allKeys.length} saved</div>`;
  html += '<div class="ld-list">';

  if (keys.length === 0 && allKeys.length === 0) {
    html += '<div class="ld-empty">No saved umas yet.<br>Name one above and press Save.</div>';
  } else if (keys.length === 0) {
    html += '<div class="ld-empty">No matches.</div>';
  } else {
    keys.forEach(name => {
      const count = (saves[name].races || []).length;
      html += `<div class="ld-item" data-name="${name.replace(/"/g,'&quot;')}">` +
        `<span class="ld-name">${name}</span>` +
        `<span class="ld-count">${count} races</span>` +
        `<span class="ld-del" title="Delete save">✕</span>` +
        `</div>`;
    });
  }
  html += '</div>';
  el.innerHTML = html;

  // Wire search
  const searchInput = el.querySelector('.ld-search');
  searchInput.addEventListener('input', () => {
    renderLoadDrop(slot, searchInput.value);
    // Re-focus and restore cursor
    const si = el.querySelector('.ld-search');
    si.focus();
    si.setSelectionRange(si.value.length, si.value.length);
  });
  // Prevent dropdown close on search click
  searchInput.addEventListener('click', e => e.stopPropagation());
  searchInput.addEventListener('mousedown', e => e.stopPropagation());

  // Wire items
  el.querySelectorAll('.ld-item').forEach(item => {
    const saveName = item.dataset.name;
    item.addEventListener('click', e => {
      if (e.target.classList.contains('ld-del')) {
        e.stopPropagation();
        deleteSave(saveName);
        return;
      }
      loadSlot(slot, saveName);
    });
  });
}

function closeAllDrops() {
  document.querySelectorAll('.load-drop').forEach(d => d.classList.remove('open'));
}

function toggleLoadDrop(slot) {
  const el = $('ld' + slot);
  const isOpen = el.classList.contains('open');
  closeAllDrops();
  if (!isOpen) {
    renderLoadDrop(slot);
    el.classList.add('open');
  }
}

// ── File Export/Import ──
function exportSaves() {
  const saves = getSaves();
  const count = Object.keys(saves).length;
  if (count === 0) {
    showToast('Nothing to export — save some umas first.');
    return;
  }
  const blob = new Blob([JSON.stringify(saves, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `uma-affinity-saves-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${count} saved uma(s)`);
}

function importSaves(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (typeof data !== 'object' || Array.isArray(data)) throw new Error('bad format');
      // Validate structure: each value should have a "races" array
      const valid = {};
      let imported = 0;
      for (const [name, val] of Object.entries(data)) {
        if (val && Array.isArray(val.races)) {
          valid[name] = { races: val.races, savedAt: val.savedAt || Date.now() };
          imported++;
        }
      }
      if (imported === 0) {
        showToast('No valid uma data found in file.');
        return;
      }
      // Merge with existing (imported entries overwrite on name collision)
      const saves = getSaves();
      Object.assign(saves, valid);
      putSaves(saves);
      showToast(`Imported ${imported} uma(s) (${Object.keys(saves).length} total saved)`);
    } catch (e) {
      showToast('Import failed — invalid file format.');
    }
  };
  reader.readAsText(file);
}

// Toast notification
function showToast(msg) {
  let toast = document.querySelector('.save-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'save-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 1800);
}

// ── Veteran Data Import (in-memory only) ──
let veterans = []; // Array of { label, name, subtitle, rating, races: [raceName, ...] }

function importVeteranData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(reader.result);
      if (!Array.isArray(raw)) throw new Error('Expected array');
      const parsed = [];
      const raceNames = new Set(RACES.map(r => r.name));

      raw.forEach(uma => {
        const card = (typeof CARD_LOOKUP !== 'undefined') ? CARD_LOOKUP[String(uma.card_id)] : null;
        const charName = card ? card.name : `Card#${uma.card_id}`;
        const subtitle = card ? card.subtitle : '';
        const rating = uma.rank_score || 0;

        // Extract G1/G2/G3 victories (turn <= 72, result_rank == 1)
        const raceWins = new Set();
        (uma.race_result_list || []).forEach(rr => {
          if (rr.result_rank === 1 && rr.turn <= 72) {
            const rn = (typeof RACE_LOOKUP !== 'undefined') ? RACE_LOOKUP[String(rr.program_id)] : null;
            if (rn && raceNames.has(rn)) raceWins.add(rn);
          }
        });

        const cleanSub = subtitle.replace(/^\[|\]$/g, '');
        const label = `${charName} [${cleanSub}] (${rating})`;
        parsed.push({ label, name: charName, subtitle: cleanSub, rating, races: [...raceWins] });
      });

      // Sort by character name, then rating descending
      parsed.sort((a, b) => a.name.localeCompare(b.name) || b.rating - a.rating);
      veterans = parsed;
      showToast(`Loaded ${veterans.length} veteran(s) from data file`);
      // Enable/show the vet-load buttons
      document.querySelectorAll('.vet-load-btn').forEach(b => b.classList.add('has-data'));
    } catch (e) {
      showToast('Veteran import failed — check file format.');
      console.error(e);
    }
  };
  reader.readAsText(file);
}

function loadVeteranSlot(slot, idx) {
  const vet = veterans[idx];
  if (!vet) return;
  wins[slot].clear();
  vet.races.forEach(r => wins[slot].add(r));
  $('name' + slot).value = vet.name + ' (' + vet.rating + ')';
  buildInputList(slot);
  recalc();
  closeAllDrops();
  showToast(`Loaded ${vet.name} — ${vet.races.length} race wins`);
}

function renderVetDrop(slot, filter) {
  const el = $('vd' + slot);
  if (veterans.length === 0) {
    el.innerHTML = '<div class="ld-empty">No veteran data loaded.<br>Use "📊 Import veteran data" above.</div>';
    return;
  }
  const lc = (filter || '').toLowerCase();
  const matched = veterans.map((v, i) => ({ ...v, _i: i }))
    .filter(v => !lc || v.label.toLowerCase().includes(lc));

  let html = `<input class="ld-search" placeholder="Search veterans…" value="${(filter || '').replace(/"/g, '&quot;')}">`;
  html += `<div class="ld-count-hdr">${matched.length} of ${veterans.length} veterans</div>`;
  html += '<div class="ld-list">';

  if (matched.length === 0) {
    html += '<div class="ld-empty">No matches.</div>';
  } else {
    matched.forEach(v => {
      html += `<div class="ld-item vet-item" data-vi="${v._i}">` +
        `<span class="ld-name">${v.name} <span class="vet-sub">${v.subtitle}</span></span>` +
        `<span class="ld-count">${v.rating} ★ · ${v.races.length}w</span>` +
        `</div>`;
    });
  }
  html += '</div>';
  el.innerHTML = html;

  // Wire search
  const si = el.querySelector('.ld-search');
  si.addEventListener('input', () => {
    renderVetDrop(slot, si.value);
    const si2 = el.querySelector('.ld-search');
    si2.focus();
    si2.setSelectionRange(si2.value.length, si2.value.length);
  });
  si.addEventListener('click', e => e.stopPropagation());
  si.addEventListener('mousedown', e => e.stopPropagation());

  // Wire items
  el.querySelectorAll('.vet-item').forEach(item => {
    item.addEventListener('click', () => loadVeteranSlot(slot, parseInt(item.dataset.vi)));
  });
}

function toggleVetDrop(slot) {
  const el = $('vd' + slot);
  const isOpen = el.classList.contains('open');
  closeAllDrops();
  if (!isOpen) {
    renderVetDrop(slot);
    el.classList.add('open');
  }
}

// ── Event wiring ──
function init() {
  ['A', 'B', 'P'].forEach(slot => buildInputList(slot));

  // Mode toggle
  document.querySelectorAll('.mode-tog button').forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.m));
  });

  // Filter inputs
  document.querySelectorAll('.sinput[data-slot]').forEach(input => {
    input.addEventListener('input', () => {
      searchQ[input.dataset.slot] = input.value;
      applyInputFilters(input.dataset.slot);
    });
  });

  // Bulk select/clear
  document.querySelectorAll('.btn[data-action]').forEach(btn => {
    if (btn.dataset.action === 'save') return; // handled below
    btn.addEventListener('click', () => {
      const slot = btn.dataset.slot;
      const check = btn.dataset.action === 'sel';
      const el = $('rl' + slot);
      el.querySelectorAll('.ri:not(.hide)').forEach(div => {
        const cb = div.querySelector('input');
        if (cb.checked !== check) cb.click();
      });
    });
  });

  // Save buttons
  document.querySelectorAll('.save-btn').forEach(btn => {
    btn.addEventListener('click', () => saveSlot(btn.dataset.slot));
  });

  // Load buttons
  document.querySelectorAll('.load-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      toggleLoadDrop(btn.dataset.slot);
    });
  });

  // Clear slot buttons
  document.querySelectorAll('.clear-slot-btn').forEach(btn => {
    btn.addEventListener('click', () => clearSlot(btn.dataset.slot));
  });

  // Close dropdowns on outside click
  document.addEventListener('click', e => {
    if (!e.target.closest('.load-wrap')) closeAllDrops();
  });

  // Export/Import
  $('exportBtn').addEventListener('click', exportSaves);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', e => {
    if (e.target.files[0]) importSaves(e.target.files[0]);
    e.target.value = ''; // reset so same file can be re-imported
  });

  // Veteran data import
  $('vetImportBtn').addEventListener('click', () => $('vetFile').click());
  $('vetFile').addEventListener('change', e => {
    if (e.target.files[0]) importVeteranData(e.target.files[0]);
    e.target.value = '';
  });

  // Veteran load buttons
  document.querySelectorAll('.vet-load-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      toggleVetDrop(btn.dataset.slot);
    });
  });

  // Aptitude filter
  document.querySelectorAll('#aptRow .apt input').forEach(cb => {
    cb.addEventListener('change', () => {
      cb.closest('.apt').classList.toggle('on', cb.checked);
      recalc();
    });
  });

  // Reset button
  $('resetBtn').addEventListener('click', () => {
    done.clear();
    recalc();
  });

  recalc();
}

init();
