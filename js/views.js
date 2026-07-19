/* MacroPilot — views: Today, Diary, Add (logging flows, food & recipe editors). */
(function () {
  'use strict';
  const C = window.CALC, esc = UI.esc, fmtN = UI.fmtN;

  // =====================================================================
  // TODAY
  // =====================================================================
  window.VIEWS.today = async function (main) {
    const date = C.todayISO();
    const p = App.profile;
    const targets = await App.targetsFor(date);
    const entries = await App.entriesFor(date);
    const totals = App.dayTotals(entries);
    const planned = entries.filter((e) => e.status === 'planned');
    const meta = await App.dayMeta(date);
    const trend = await App.latestTrend();
    const mode = App.settings.dashboardMode || 'remaining';

    // Weekly average for the toggle
    let weekAvg = null;
    if (mode === 'week') {
      let sum = { kcal: 0, protein: 0, carbs: 0, fat: 0 }, n = 0;
      for (let i = 0; i < 7; i++) {
        const d = C.addDays(date, -i);
        const es = await App.entriesFor(d);
        const t = App.dayTotals(es);
        if (t.kcal > 0) { for (const k of Object.keys(sum)) sum[k] += t[k]; n++; }
      }
      weekAvg = n ? { kcal: sum.kcal / n, protein: sum.protein / n, carbs: sum.carbs / n, fat: sum.fat / n } : null;
    }

    function shown(key) {
      if (mode === 'consumed') return totals[key];
      if (mode === 'target') return targets[key];
      if (mode === 'week') return weekAvg ? weekAvg[key] : 0;
      return Math.max(0, targets[key] - totals[key]);
    }
    const modeLabel = { remaining: 'left', consumed: 'eaten', target: 'target', week: '7-day avg' }[mode];

    const kcalPct = targets.kcal ? totals.kcal / targets.kcal : 0;
    const greeting = p && p.name ? `Hi, ${esc(p.name)}` : 'Today';

    // Contextual insight
    let insight = '';
    const protLeft = targets.protein - totals.protein;
    const kcalLeft = targets.kcal - totals.kcal;
    const hour = new Date().getHours();
    if (entries.filter((e) => e.status !== 'planned').length === 0) {
      insight = 'Nothing logged yet today. A quick entry now makes the day easier to close out later.';
    } else if (kcalLeft < 0) {
      insight = `You're about ${fmtN(-kcalLeft)} kcal over today's target. One day doesn't define a week — the weekly average is what moves the trend.`;
    } else if (protLeft > 20 && hour >= 15) {
      insight = `About ${fmtN(protLeft)} g of protein left. A protein-forward dinner or snack would close most of that gap.`;
    } else if (kcalLeft > 0 && hour >= 18) {
      insight = `${fmtN(kcalLeft)} kcal remaining — comfortable room for the rest of the evening.`;
    } else {
      insight = `You're ${Math.round(kcalPct * 100)}% through today's calorie budget.`;
    }

    // Weekly budget progress
    const weekStart = App.settings.weekStart;
    let weekSpent = 0, weekBudget = 0, daysSoFar = 0;
    {
      const d0 = new Date(date + 'T12:00');
      const back = (d0.getDay() - weekStart + 7) % 7;
      for (let i = 0; i <= back; i++) {
        const d = C.addDays(date, -(back - i));
        const es = await App.entriesFor(d);
        weekSpent += App.dayTotals(es).kcal;
        weekBudget += (await App.targetsFor(d)).kcal;
        daysSoFar++;
      }
    }

    const checkinDue = App.settings.coachingEnabled && await isCheckinDue();

    const secs = App.mealSections();
    const mealCards = secs.map((s) => {
      const items = entries.filter((e) => e.meal === s.id);
      if (!items.length) return '';
      const mt = App.dayTotals(items, ['eaten', 'planned']);
      return `<div class="spread" style="margin-top:8px">
          <span class="small"><strong>${esc(s.label)}</strong></span>
          <span class="tiny">${fmtN(mt.kcal)} kcal</span>
        </div>
        <ul class="list">${items.map((e) => `
          <li><button class="item-row" data-edit-entry="${e.id}">
            <span class="grow"><span class="ellip">${esc(e.name)}</span>
              <span class="sub">${fmtN(e.qty, 2)} ${esc(e.unit)}${e.status === 'planned' ? ' · <span class="badge info">planned</span>' : e.status === 'skipped' ? ' · <span class="badge">skipped</span>' : ''}</span></span>
            <span class="kcal">${fmtN(e.nutrients.kcal)}</span>
          </button></li>`).join('')}
        </ul>`;
    }).join('');

    main.innerHTML = `
      <header class="spread">
        <div><h1>${greeting}</h1><p class="muted small">${C.fmtDate(date)}</p></div>
        <button class="btn-icon" data-act="settings" aria-label="Settings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.01a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
        </button>
      </header>

      ${checkinDue ? `<button class="card card-tint btn-block" style="text-align:left;border:none;cursor:pointer" data-act="checkin">
        <strong>📋 Weekly check-in is ready</strong>
        <p class="small muted" style="margin:4px 0 0">Review your trend and get a transparent recommendation.</p>
      </button>` : ''}

      <section class="card" aria-label="Daily nutrition summary">
        <div class="spread">
          <h3 style="margin:0">Nutrition</h3>
          <div class="seg" role="group" aria-label="Display mode">
            ${['remaining', 'consumed', 'target', 'week'].map((m) => `<button data-mode="${m}" aria-pressed="${mode === m}">${{ remaining: 'Left', consumed: 'Eaten', target: 'Target', week: 'Avg' }[m]}</button>`).join('')}
          </div>
        </div>
        <div class="row" style="justify-content:space-around;margin-top:12px;flex-wrap:wrap;gap:8px">
          <div class="ring-wrap">
            ${CHARTS.ring(kcalPct, 130, 'var(--accent)', `<div style="font-size:1.5rem;font-weight:800">${fmtN(shown('kcal'))}</div><div style="font-size:.7rem;color:var(--text-3)">kcal ${modeLabel}</div>`, `Calories: ${fmtN(totals.kcal)} of ${fmtN(targets.kcal)} target`)}
          </div>
          <div class="grow" style="min-width:200px;max-width:320px">
            ${[['protein', 'Protein', 'var(--protein)'], ['carbs', 'Carbs', 'var(--carbs)'], ['fat', 'Fat', 'var(--fat)']].map(([k, label, col]) => {
              const pct = targets[k] ? totals[k] / targets[k] : 0;
              return `<div class="macro-row">
                <div class="spread"><span>${label}</span><span class="muted">${fmtN(shown(k))} g ${modeLabel} <span class="tiny">(${Math.round(pct * 100)}%)</span></span></div>
                <div class="bar ${pct > 1.05 ? 'over' : ''}"><i style="width:${Math.min(100, pct * 100)}%;background:${col}"></i></div>
              </div>`;
            }).join('')}
            ${App.settings.nutrients.fiber ? (() => {
              const fT = 14 * targets.kcal / 1000;
              return `<div class="macro-row"><div class="spread"><span>Fiber</span><span class="muted">${fmtN(totals.fiber)} / ${fmtN(fT)} g</span></div>
              <div class="bar"><i style="width:${Math.min(100, totals.fiber / fT * 100)}%;background:var(--good)"></i></div></div>`;
            })() : ''}
          </div>
        </div>
        ${targets.exerciseAdded ? `<p class="tiny">Includes +${targets.exerciseAdded} kcal added back from logged exercise (see Settings → Exercise calories).</p>` : ''}
        <p class="small muted" style="margin-bottom:0">${insight}</p>
      </section>

      ${App.settings.trackWater ? `<section class="card" aria-label="Water">
        <div class="spread"><h3 style="margin:0">💧 Water</h3><span class="muted small">${UI.waterAmt(meta.waterMl)} / ${UI.waterAmt(App.settings.waterTargetMl)}</span></div>
        <div class="bar" style="margin:10px 0"><i style="width:${Math.min(100, meta.waterMl / App.settings.waterTargetMl * 100)}%;background:var(--water)"></i></div>
        <div class="water-btns">
          ${App.settings.waterContainers.map((ml) => `<button class="chip" data-water="${ml}">+${UI.waterAmt(ml)}</button>`).join('')}
          <button class="chip" data-water="custom">Custom</button>
          ${meta.waterMl > 0 ? `<button class="chip" data-water="reset">Reset</button>` : ''}
        </div>
      </section>` : ''}

      <section class="card" aria-label="Weight trend">
        <div class="spread">
          <h3 style="margin:0">⚖️ Weight</h3>
          <button class="btn btn-sm" data-act="logweight">Log weigh-in</button>
        </div>
        ${trend ? `<p style="margin:8px 0 0"><strong style="font-size:1.3rem">${UI.weight(trend.trendKg)}</strong> <span class="muted small">trend</span>
          <span class="tiny" style="display:block">Last scale reading: ${UI.weight(trend.weightKg)} on ${C.fmtDate(trend.date, 'short')}. The trend smooths daily fluctuation — day-to-day jumps are mostly water, not fat.</span></p>`
        : '<p class="muted small">No weigh-ins yet. Logging a few mornings a week builds your trend line.</p>'}
      </section>

      <section class="card" aria-label="Today's meals">
        <div class="spread"><h3 style="margin:0">🍽️ Today's log</h3>
        <button class="btn btn-sm btn-primary" data-act="add">Log food</button></div>
        ${mealCards || '<p class="empty" style="padding:16px">No entries yet — tap Log food or the + button below.</p>'}
        ${planned.length ? `<p class="tiny">${planned.length} planned item${planned.length > 1 ? 's' : ''} not yet marked eaten — tap to update.</p>` : ''}
      </section>

      <section class="card" aria-label="Weekly budget">
        <h3 style="margin-top:0">📅 Week so far</h3>
        <div class="spread small"><span>${fmtN(weekSpent)} kcal of ${fmtN(weekBudget)} budgeted</span><span class="muted">${daysSoFar} day${daysSoFar > 1 ? 's' : ''}</span></div>
        <div class="bar" style="margin-top:8px"><i style="width:${weekBudget ? Math.min(100, weekSpent / weekBudget * 100) : 0}%"></i></div>
        <p class="tiny">A weekly view absorbs normal day-to-day variation. Being near budget for the week matters more than any single day.</p>
      </section>`;

    main.addEventListener('click', async (e) => {
      const seg = e.target.closest('[data-mode]');
      if (seg) { App.settings.dashboardMode = seg.dataset.mode; await App.saveSettings(); UI.refresh(); return; }
      const w = e.target.closest('[data-water]');
      if (w) {
        const v = w.dataset.water;
        if (v === 'reset') { meta.waterMl = 0; }
        else if (v === 'custom') {
          const amt = prompt(App.settings.units === 'us' ? 'Fluid ounces to add:' : 'Milliliters to add:');
          const n = C.parseQty(amt);
          if (!isFinite(n) || n <= 0) return;
          meta.waterMl += Math.round(App.settings.units === 'us' ? n * 29.5735 : n);
        } else meta.waterMl += Number(v);
        await App.saveDayMeta(meta); UI.refresh(); return;
      }
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a === 'settings') UI.go('more');
        if (a === 'add') UI.go('add');
        if (a === 'logweight') UI.weighSheet();
        if (a === 'checkin') UI.go('progress', { tab: 'coach' });
        return;
      }
      const ed = e.target.closest('[data-edit-entry]');
      if (ed) {
        const entry = await DB.get('entries', ed.dataset.editEntry);
        if (entry) UI.entryEditSheet(entry);
      }
    });
  };

  async function isCheckinDue() {
    const checkins = await DB.all('checkins');
    if (!App.profile || !App.profile.onboarded) return false;
    const last = checkins.filter((c) => !c.demo).sort((a, b) => b.date.localeCompare(a.date))[0];
    const startedDays = (Date.now() - new Date(App.profile.createdAt || Date.now()).getTime()) / 86400000;
    if (!last) return startedDays >= 7;
    return (Date.now() - new Date(last.date + 'T12:00').getTime()) / 86400000 >= 7;
  }

  // =====================================================================
  // DIARY
  // =====================================================================
  window.VIEWS.diary = async function (main) {
    const date = App.diaryDate;
    const entries = await App.entriesFor(date);
    const meta = await App.dayMeta(date);
    const targets = await App.targetsFor(date);
    const totals = App.dayTotals(entries);
    const isToday = date === C.todayISO();
    const secs = App.mealSections();
    const locked = !!meta.locked;

    const nutrientRows = UI.NUTRIENT_DEFS.filter((d) => App.settings.nutrients[d.key])
      .map((d) => `<tr><td>${d.label}</td><td class="num">${fmtN(totals[d.key], 1)} ${d.unit}</td></tr>`).join('');

    main.innerHTML = `
      <header class="spread">
        <button class="btn-icon" data-nav="-1" aria-label="Previous day"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 6l-6 6 6 6"/></svg></button>
        <button class="btn-ghost btn" data-act="cal" style="font-weight:700">${isToday ? 'Today' : C.fmtDate(date, 'dow')} ▾</button>
        <button class="btn-icon" data-nav="1" aria-label="Next day"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 6l6 6-6 6"/></svg></button>
      </header>

      <div class="card">
        <div class="spread small">
          <span><strong>${fmtN(totals.kcal)}</strong> / ${fmtN(targets.kcal)} kcal</span>
          <span class="muted">P ${fmtN(totals.protein)}/${targets.protein} · C ${fmtN(totals.carbs)}/${targets.carbs} · F ${fmtN(totals.fat)}/${targets.fat} g</span>
        </div>
        <div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, targets.kcal ? totals.kcal / targets.kcal * 100 : 0)}%"></i></div>
      </div>

      ${secs.map((s) => {
        const items = entries.filter((e) => e.meal === s.id);
        const mt = App.dayTotals(items, ['eaten', 'planned']);
        return `<section class="card" aria-label="${esc(s.label)}">
          <div class="spread">
            <h3 style="margin:0">${esc(s.label)} <span class="tiny">${items.length ? fmtN(mt.kcal) + ' kcal · P ' + fmtN(mt.protein) + 'g' : ''}</span></h3>
            <div class="row" style="gap:4px">
              ${items.length && !locked ? `<button class="btn-icon" data-mealmenu="${s.id}" aria-label="${esc(s.label)} options"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg></button>` : ''}
              ${!locked ? `<button class="btn-icon" data-addto="${s.id}" aria-label="Add food to ${esc(s.label)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg></button>` : ''}
            </div>
          </div>
          <ul class="list">${items.map((e) => `
            <li><button class="item-row" data-entry="${e.id}" ${locked ? 'disabled' : ''}>
              <span class="grow"><span class="ellip">${esc(e.name)}</span>
                <span class="sub">${fmtN(e.qty, 2)} ${esc(e.unit)} · P ${fmtN(e.nutrients.protein)}g${e.status === 'planned' ? ' · <span class="badge info">planned</span>' : e.status === 'skipped' ? ' · <span class="badge">skipped</span>' : ''}</span></span>
              <span class="kcal">${fmtN(e.nutrients.kcal)}</span>
            </button></li>`).join('') || '<li><p class="tiny" style="padding:8px 0">Empty</p></li>'}
          </ul>
        </section>`;
      }).join('')}

      <section class="card">
        <h3 style="margin-top:0">Day details</h3>
        <label class="field"><span>Day status <span class="tiny">(unreliable days count less in coaching)</span></span>
          <select data-set="status" ${locked ? 'disabled' : ''}>${UI.DAY_STATUSES.map((s) => `<option value="${s.id}" ${meta.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
        </label>
        <label class="field"><span>Notes</span>
          <textarea data-set="note" ${locked ? 'disabled' : ''} placeholder="How did today go?">${esc(meta.note || '')}</textarea>
        </label>
        <details>
          <summary>Daily math</summary>
          <table class="data"><tbody>
            <tr><td>Calories from macros (P×4 + C×4 + F×9${totals.alcohol ? ' + Alc×7' : ''})</td><td class="num">${fmtN(C.kcalFromMacros(totals.protein, totals.carbs, totals.fat, totals.alcohol))} kcal</td></tr>
            <tr><td>Calories as logged</td><td class="num">${fmtN(totals.kcal)} kcal</td></tr>
            ${nutrientRows}
          </tbody></table>
          <p class="tiny">Logged calories rarely equal macro math exactly — fiber, sugar alcohols, alcohol, rounding, and label variances all contribute. Small gaps are normal.</p>
        </details>
        <label class="check" style="margin-top:8px"><input type="checkbox" data-set="locked" ${locked ? 'checked' : ''} ${isToday ? 'disabled' : ''}>
          <span>Lock this day <span class="tiny">(prevents accidental edits to history)</span></span></label>
        <div class="row mt wrap">
          <button class="btn btn-sm" data-act="copyday">Copy day…</button>
          <button class="btn btn-sm" data-act="note-photo">Attach photo…</button>
        </div>
      </section>`;

    main.addEventListener('click', async (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { App.diaryDate = C.addDays(date, Number(nav.dataset.nav)); UI.refresh(); return; }
      const addto = e.target.closest('[data-addto]');
      if (addto) { UI.go('add', { meal: addto.dataset.addto, date }); return; }
      const ent = e.target.closest('[data-entry]');
      if (ent) { const entry = await DB.get('entries', ent.dataset.entry); if (entry) UI.entryEditSheet(entry); return; }
      const mm = e.target.closest('[data-mealmenu]');
      if (mm) { mealMenuSheet(mm.dataset.mealmenu, date); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'cal') calendarSheet();
        if (act.dataset.act === 'copyday') copySheet({ scope: 'day', fromDate: date });
        if (act.dataset.act === 'note-photo') photoSheet(date);
      }
    });
    main.addEventListener('change', async (e) => {
      const s = e.target.closest('[data-set]');
      if (!s) return;
      const k = s.dataset.set;
      if (k === 'locked') meta.locked = s.checked;
      else meta[k] = s.value;
      await App.saveDayMeta(meta);
      if (k === 'locked' || k === 'status') UI.refresh();
    });
  };

  async function photoSheet(date) {
    const existing = (await DB.all('photos')).filter((p) => p.date === date && p.kind === 'meal');
    const s = UI.sheet(`
      <h2>Day photos</h2>
      <p class="muted small">Attach meal photos to remember what you ate. Photos stay on this device.</p>
      <div class="row wrap" data-ph>${existing.map((p) => `<figure style="margin:0"><img data-photo-id="${p.id}" style="width:96px;height:96px;object-fit:cover;border-radius:10px" alt="Meal photo"><button class="btn btn-sm" data-delph="${p.id}">Remove</button></figure>`).join('')}</div>
      <label class="field"><span>Add photo</span><input type="file" accept="image/*" capture="environment"></label>
      <button class="btn btn-block" data-x="close">Done</button>`, { label: 'Day photos' });
    for (const p of existing) {
      const img = s.root.querySelector(`[data-photo-id="${p.id}"]`);
      if (img && p.blob) img.src = URL.createObjectURL(p.blob);
    }
    s.root.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await DB.put('photos', { id: UI.uid('ph'), date, kind: 'meal', blob: file, created: new Date().toISOString() });
      UI.toast('Photo attached'); s.close(); photoSheet(date);
    });
    s.root.addEventListener('click', async (e) => {
      const d = e.target.closest('[data-delph]');
      if (d) {
        if (await UI.confirm('Remove photo?', 'This photo will be moved to trash and can be restored for 7 days.', 'Remove', true)) {
          await DB.softDelete('photos', d.dataset.delph); s.close(); photoSheet(date);
        }
      }
      if (e.target.closest('[data-x="close"]')) s.close();
    });
  }

  function mealMenuSheet(mealId, date) {
    const label = (App.mealSections().find((m) => m.id === mealId) || {}).label || mealId;
    const s = UI.sheet(`
      <h2>${esc(label)}</h2>
      <div class="stack">
        <button class="btn btn-block" data-x="copy">Copy this meal to…</button>
        <button class="btn btn-block" data-x="save">Save as reusable meal</button>
        <button class="btn btn-block" data-x="move">Move items to another meal…</button>
        <button class="btn btn-block btn-danger" data-x="clear">Delete all items in this meal</button>
      </div>`, { label: label + ' options' });
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      const items = (await App.entriesFor(date)).filter((en) => en.meal === mealId);
      if (x.dataset.x === 'copy') { s.close(); copySheet({ scope: 'meal', fromDate: date, meal: mealId }); }
      if (x.dataset.x === 'save') {
        s.close();
        const name = prompt('Name for this meal:', label + ' ' + C.fmtDate(date, 'short'));
        if (!name) return;
        await DB.put('meals', {
          id: UI.uid('ml'), name,
          items: items.map((en) => ({ foodId: en.foodId, recipeId: en.recipeId, name: en.name, qty: en.qty, unit: en.unit, nutrients: en.nutrients, type: en.type })),
          created: new Date().toISOString(), updated: new Date().toISOString()
        });
        await App.reloadCaches();
        UI.toast('Saved — find it under Add → Meals');
      }
      if (x.dataset.x === 'move') {
        s.close();
        const s2 = UI.sheet(`<h2>Move to…</h2><div class="stack">${App.mealSections().filter((m) => m.id !== mealId).map((m) => `<button class="btn btn-block" data-m="${m.id}">${esc(m.label)}</button>`).join('')}</div>`);
        s2.root.addEventListener('click', async (ev) => {
          const b = ev.target.closest('[data-m]'); if (!b) return;
          for (const en of items) { en.meal = b.dataset.m; await DB.put('entries', en); }
          s2.close(); UI.refresh(); UI.toast('Moved');
        });
      }
      if (x.dataset.x === 'clear') {
        s.close();
        if (await UI.confirm('Delete all items?', `This removes ${items.length} item(s) from ${esc(label)}. You can undo for a few seconds, and items stay in trash for 7 days.`, 'Delete', true)) {
          for (const en of items) await DB.softDelete('entries', en.id);
          UI.refresh(); UI.toast('Meal cleared — restore from More → Trash if needed', 4000);
        }
      }
    });
  }

  // Copy a meal / day to another date.
  async function copySheet(opts) {
    const s = UI.sheet(`
      <h2>Copy ${opts.scope}</h2>
      <label class="field"><span>Copy to date</span><input type="date" value="${C.addDays(opts.fromDate, 1)}"></label>
      ${opts.scope === 'day' ? `<label class="check"><input type="checkbox" checked data-k="asplanned"><span>Mark copies as planned (not eaten yet)</span></label>` : ''}
      <div class="ob-actions"><button class="btn" data-x="cancel">Cancel</button><button class="btn btn-primary" data-x="go">Copy</button></div>`, { label: 'Copy' });
    s.root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-x="cancel"]')) return s.close();
      if (!e.target.closest('[data-x="go"]')) return;
      const to = s.root.querySelector('input[type=date]').value;
      if (!to) return UI.toast('Pick a date');
      const asPlanned = s.root.querySelector('[data-k="asplanned"]');
      let items = await App.entriesFor(opts.fromDate);
      if (opts.scope === 'meal') items = items.filter((en) => en.meal === opts.meal);
      const meta = await App.dayMeta(to);
      if (meta.locked) { UI.toast('That day is locked'); return; }
      for (const en of items) {
        const copy = Object.assign({}, en, { id: UI.uid('en'), date: to, status: (asPlanned && asPlanned.checked) ? 'planned' : en.status, created: undefined });
        await App.saveEntry(copy);
      }
      s.close(); UI.toast(`Copied ${items.length} item(s) to ${C.fmtDate(to, 'short')}`);
      if (to === App.diaryDate) UI.refresh();
    });
  }

  // Month calendar with status dots.
  async function calendarSheet() {
    const [y, m] = App.diaryDate.split('-').map(Number);
    let cur = new Date(y, m - 1, 1);
    const s = UI.sheet(`<div data-cal></div>`, { label: 'Calendar' });
    async function render() {
      const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
      const start = new Date(first);
      start.setDate(1 - ((first.getDay() - App.settings.weekStart + 7) % 7));
      const monthEntries = await DB.byIndexRange('entries', 'date',
        C.isoDate(new Date(cur.getFullYear(), cur.getMonth(), 1)),
        C.isoDate(new Date(cur.getFullYear(), cur.getMonth() + 1, 0)));
      const monthWeights = await DB.all('weights');
      const dows = [];
      for (let i = 0; i < 7; i++) dows.push(new Date(2026, 1, 1 + ((App.settings.weekStart + i) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' }));
      let cells = '';
      const d = new Date(start);
      for (let i = 0; i < 42; i++) {
        const iso = C.isoDate(d);
        const inMonth = d.getMonth() === cur.getMonth();
        const dayEntries = monthEntries.filter((en) => en.date === iso);
        const hasEaten = dayEntries.some((en) => (en.status || 'eaten') === 'eaten');
        const hasPlanned = dayEntries.some((en) => en.status === 'planned');
        const hasWeight = monthWeights.some((w) => w.date === iso);
        const dots = [
          hasEaten ? '<i style="background:var(--accent)"></i>' : '',
          hasPlanned ? '<i style="background:var(--carbs)"></i>' : '',
          hasWeight ? '<i style="background:var(--fat)"></i>' : ''
        ].join('');
        cells += `<button class="cal-day ${inMonth ? '' : 'other'} ${iso === App.diaryDate ? 'sel' : ''}" data-date="${iso}" aria-label="${C.fmtDate(iso, 'dow')}${hasEaten ? ', logged' : ''}${hasWeight ? ', weigh-in' : ''}">${d.getDate()}<span class="dots" aria-hidden="true">${dots}</span></button>`;
        d.setDate(d.getDate() + 1);
      }
      s.root.querySelector('[data-cal]').innerHTML = `
        <div class="spread">
          <button class="btn-icon" data-mo="-1" aria-label="Previous month">‹</button>
          <strong>${cur.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <button class="btn-icon" data-mo="1" aria-label="Next month">›</button>
        </div>
        <div class="cal-grid">${dows.map((x) => `<span class="dow">${x}</span>`).join('')}${cells}</div>
        <div class="legend"><span><i style="background:var(--accent)"></i>Logged</span><span><i style="background:var(--carbs)"></i>Planned</span><span><i style="background:var(--fat)"></i>Weigh-in</span></div>`;
    }
    s.root.addEventListener('click', (e) => {
      const mo = e.target.closest('[data-mo]');
      if (mo) { cur = new Date(cur.getFullYear(), cur.getMonth() + Number(mo.dataset.mo), 1); render(); return; }
      const day = e.target.closest('[data-date]');
      if (day) { App.diaryDate = day.dataset.date; s.close(); UI.refresh(); }
    });
    await render();
  }

  // =====================================================================
  // ENTRY EDIT SHEET
  // =====================================================================
  UI.entryEditSheet = function (entry) {
    const food = entry.foodId ? App.foodById(entry.foodId) : null;
    const units = food ? food.units.map((u) => u.name) : [entry.unit];
    const s = UI.sheet(`
      <h2 class="ellip">${esc(entry.name)}</h2>
      <p class="tiny" data-preview></p>
      <div class="field-pair">
        <label class="field"><span>Amount</span><input inputmode="decimal" data-k="qty" value="${entry.qty}"></label>
        <label class="field"><span>Unit</span><select data-k="unit">${units.map((u) => `<option ${u === entry.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      </div>
      <div class="chiprow">
        <button class="chip" data-q="0.5">½×</button><button class="chip" data-q="2">2×</button>
      </div>
      <div class="field-pair">
        <label class="field"><span>Meal</span><select data-k="meal">${App.mealSections().map((mm) => `<option value="${mm.id}" ${mm.id === entry.meal ? 'selected' : ''}>${esc(mm.label)}</option>`).join('')}</select></label>
        <label class="field"><span>Status</span><select data-k="status">${['eaten', 'planned', 'skipped'].map((st) => `<option ${st === (entry.status || 'eaten') ? 'selected' : ''}>${st}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Date</span><input type="date" data-k="date" value="${entry.date}"></label>
      <label class="field"><span>Note</span><input data-k="note" value="${esc(entry.note || '')}" placeholder="Optional"></label>
      <div class="ob-actions">
        <button class="btn btn-danger" data-x="del">Delete</button>
        <button class="btn btn-primary" data-x="save">Save</button>
      </div>
      ${food ? `<button class="btn btn-ghost btn-block" data-x="viewfood">View / edit food record</button>` : ''}`,
      { label: 'Edit entry' });

    function recompute() {
      const qty = C.parseQty(s.root.querySelector('[data-k="qty"]').value);
      const unit = s.root.querySelector('[data-k="unit"]').value;
      if (!isFinite(qty) || qty <= 0) { s.root.querySelector('[data-preview]').textContent = 'Enter a positive amount'; return null; }
      let n;
      if (food) {
        const grams = C.toGrams(food, qty, unit);
        n = C.nutrientsFor(food, grams);
        s.root.querySelector('[data-preview]').textContent = `${Math.round(grams)} g — ` + UI.macroLine(n);
        return { qty, unit, grams, n };
      }
      // quick-add or recipe snapshot: scale linearly from stored values
      const scale = qty / (entry.qty || 1);
      n = {};
      for (const k of Object.keys(entry.nutrients)) n[k] = entry.nutrients[k] * scale;
      s.root.querySelector('[data-preview]').textContent = UI.macroLine(n);
      return { qty, unit, grams: (entry.grams || 0) * scale, n };
    }
    recompute();
    s.root.addEventListener('input', recompute);
    s.root.addEventListener('click', async (e) => {
      const q = e.target.closest('[data-q]');
      if (q) { const inp = s.root.querySelector('[data-k="qty"]'); inp.value = String((C.parseQty(inp.value) || 1) * Number(q.dataset.q)); recompute(); return; }
      const x = e.target.closest('[data-x]');
      if (!x) return;
      if (x.dataset.x === 'del') {
        s.close(); await App.deleteEntry(entry.id); UI.refresh();
      }
      if (x.dataset.x === 'save') {
        const r = recompute();
        if (!r) return;
        const meta = await App.dayMeta(s.root.querySelector('[data-k="date"]').value);
        if (meta.locked) { UI.toast('That day is locked — unlock it in Diary first'); return; }
        entry.qty = r.qty; entry.unit = r.unit; entry.grams = Math.round(r.grams * 10) / 10;
        entry.nutrients = {}; for (const k of Object.keys(r.n)) entry.nutrients[k] = Math.round(r.n[k] * 10) / 10;
        entry.meal = s.root.querySelector('[data-k="meal"]').value;
        entry.status = s.root.querySelector('[data-k="status"]').value;
        entry.date = s.root.querySelector('[data-k="date"]').value;
        entry.note = s.root.querySelector('[data-k="note"]').value;
        await App.saveEntry(entry);
        s.close(); UI.refresh(); UI.toast('Saved');
      }
      if (x.dataset.x === 'viewfood') { s.close(); UI.foodEditorSheet(food); }
    });
  };

  // =====================================================================
  // ADD — search & logging hub
  // =====================================================================
  window.VIEWS.add = async function (main, params) {
    const meal = params.meal || guessMeal();
    const date = params.date || App.diaryDate;
    let tab = params.tab || 'all';
    let query = '';
    let multiSel = [];

    main.innerHTML = `
      <h1>Log food</h1>
      <p class="muted small" style="margin-top:-4px">Adding to <strong>${esc(mealLabel(meal))}</strong> · ${date === C.todayISO() ? 'today' : C.fmtDate(date, 'short')}</p>
      <div class="search-bar"><div class="search-wrap">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input type="search" placeholder="Search foods, recipes, meals…" aria-label="Search foods" autocomplete="off">
      </div></div>
      <div class="chiprow" role="group" aria-label="Quick actions">
        <button class="chip" data-quick="quickadd">⚡ Quick add</button>
        <button class="chip" data-quick="nl">✏️ Describe</button>
        <button class="chip" data-quick="voice">🎤 Voice</button>
        <button class="chip" data-quick="scan">📷 Scan</button>
        <button class="chip" data-quick="photo">📸 Photo</button>
        <button class="chip" data-quick="label">🏷️ Label</button>
        <button class="chip" data-quick="newrecipe">📖 Recipe</button>
        <button class="chip" data-quick="plan">🧩 Suggest a meal</button>
      </div>
      <div class="seg" role="group" aria-label="Food lists" style="margin:8px 0">
        ${[['all', 'All'], ['recent', 'Recent'], ['fav', 'Favorites'], ['mine', 'My foods'], ['recipes', 'Recipes'], ['meals', 'Meals']].map(([id, l]) => `<button data-tab="${id}" aria-pressed="${tab === id}">${l}</button>`).join('')}
      </div>
      <div data-results></div>
      <div data-multibar class="hidden" style="position:sticky;bottom:calc(84px + var(--safe-bottom));"><button class="btn btn-primary btn-block" data-quick="multiadd"></button></div>`;

    const resultsEl = main.querySelector('[data-results]');
    const searchInput = main.querySelector('input[type=search]');

    async function renderResults() {
      let html = '';
      if (tab === 'recipes') {
        const list = App.recipes.filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()));
        html = list.length ? listHtml(list.map((r) => {
          const rn = App.recipeNutrition(r);
          const perServ = {}; for (const k of Object.keys(rn.perGram)) perServ[k] = rn.perGram[k] * rn.perServingG;
          return { id: r.id, kind: 'recipe', title: r.name, sub: `${fmtN(rn.perServingG)} g/serving · ${UI.macroLine(perServ)}`, kcal: perServ.kcal };
        })) : `<p class="empty">No recipes yet.<br><button class="btn mt" data-quick="newrecipe">Create a recipe</button></p>`;
      } else if (tab === 'meals') {
        const list = App.meals.filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()));
        html = list.length ? listHtml(list.map((mM) => {
          const t = mM.items.reduce((a, i) => { for (const k of Object.keys(i.nutrients || {})) a[k] = (a[k] || 0) + i.nutrients[k]; return a; }, {});
          return { id: mM.id, kind: 'meal', title: mM.name, sub: `${mM.items.length} items · ${UI.macroLine(t)}`, kcal: t.kcal || 0 };
        })) : '<p class="empty">No saved meals yet. In the Diary, use a meal\'s ⋮ menu → "Save as reusable meal".</p>';
      } else if (tab === 'recent' && !query) {
        const recents = (await DB.kvGet('recentFoods')) || [];
        const rows = recents.map((r) => {
          if (r.foodId) { const f = App.foodById(r.foodId); return f && !f.hidden ? foodRow(f, r) : null; }
          if (r.recipeId) { const rc = App.recipeById(r.recipeId); return rc ? { id: rc.id, kind: 'recipe', title: rc.name, sub: 'Recipe', kcal: '' } : null; }
          return null;
        }).filter(Boolean);
        html = rows.length ? listHtml(rows) : '<p class="empty">Foods you log will appear here for fast re-logging.</p>';
      } else {
        let list = App.searchFoods(query);
        if (tab === 'fav') list = list.filter((f) => f.favorite);
        if (tab === 'mine') list = App.foods.filter((f) => ['user', 'label'].includes(f.source) && !f.hidden && (!query || f.nameLower.includes(query.toLowerCase())));
        if (tab === 'recent') list = App.searchFoods(query);
        html = list.length ? listHtml(list.map((f) => foodRow(f)))
          : `<p class="empty">${query ? 'No local matches for “' + esc(query) + '”.' : tab === 'fav' ? 'Star foods to see them here.' : 'Start typing to search your food database.'}</p>`;
        if (query && App.settings.offEnabled) {
          html += `<div class="center mt"><button class="btn" data-quick="off">🌐 Search Open Food Facts online</button><p class="tiny">Optional — sends only your search text to openfoodfacts.org.</p></div>`;
        }
        if (query) html += `<div class="center"><button class="btn btn-ghost" data-quick="label">Create “${esc(query)}” from a nutrition label</button></div>`;
      }
      resultsEl.innerHTML = html;
      updateMultibar();
    }

    function foodRow(f, recent) {
      const n = C.nutrientsFor(f, C.toGrams(f, f.defaultQty, f.defaultUnit));
      return {
        id: f.id, kind: 'food',
        title: f.name + (f.brand ? ` · ${f.brand}` : ''),
        sub: `${fmtN(f.defaultQty, 2)} ${f.defaultUnit} · ${UI.macroLine(n)} ${UI.sourceBadge(f)}${f.basis ? ` <span class="badge">${f.basis}</span>` : ''}`,
        kcal: n.kcal, fav: f.favorite
      };
    }

    function listHtml(rows) {
      return `<ul class="list card" style="padding:4px 16px">${rows.map((r) => `
        <li><div class="row">
          <button class="btn-icon" data-check="${r.kind}:${r.id}" aria-label="Select for multi-add" style="min-width:36px">${multiSel.includes(r.kind + ':' + r.id) ? '☑️' : '⬜'}</button>
          <button class="item-row grow" data-pick="${r.kind}:${r.id}">
            <span class="grow"><span class="ellip">${r.fav ? '⭐ ' : ''}${esc(r.title)}</span><span class="sub">${r.sub}</span></span>
            <span class="kcal">${r.kcal === '' ? '' : fmtN(r.kcal)}</span>
          </button>
        </div></li>`).join('')}</ul>`;
    }

    function updateMultibar() {
      const bar = main.querySelector('[data-multibar]');
      bar.classList.toggle('hidden', multiSel.length < 1);
      if (multiSel.length) bar.querySelector('button').textContent = `Add ${multiSel.length} selected to ${mealLabel(meal)}`;
    }

    searchInput.addEventListener('input', UI.debounce(() => { query = searchInput.value; renderResults(); }, 200));

    main.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; main.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b === t)); renderResults(); return; }
      const chk = e.target.closest('[data-check]');
      if (chk) {
        const key = chk.dataset.check;
        multiSel = multiSel.includes(key) ? multiSel.filter((k) => k !== key) : [...multiSel, key];
        renderResults(); return;
      }
      const pick = e.target.closest('[data-pick]');
      if (pick) {
        const [kind, id] = pick.dataset.pick.split(':');
        if (kind === 'food') UI.portionSheet(App.foodById(id), { meal, date });
        if (kind === 'recipe') UI.recipePortionSheet(App.recipeById(id), { meal, date });
        if (kind === 'meal') logSavedMeal(App.meals.find((mm) => mm.id === id), meal, date);
        return;
      }
      const qk = e.target.closest('[data-quick]');
      if (!qk) return;
      const a = qk.dataset.quick;
      if (a === 'quickadd') UI.quickAddSheet({ meal, date });
      if (a === 'nl') UI.nlSheet({ meal, date });
      if (a === 'voice') UI.nlSheet({ meal, date, voice: true });
      if (a === 'scan') UI.barcodeSheet({ meal, date });
      if (a === 'photo') AI.openSheet({ meal, date });
      if (a === 'label') UI.labelFormSheet({ meal, date, name: query });
      if (a === 'newrecipe') UI.recipeEditor(null);
      if (a === 'plan') UI.plannerSheet({ meal, date });
      if (a === 'off') offSearchFlow(query, { meal, date });
      if (a === 'multiadd') {
        for (const key of multiSel) {
          const [kind, id] = key.split(':');
          if (kind === 'food') {
            const f = App.foodById(id);
            await App.saveEntry(App.makeEntry(f, f.defaultQty, f.defaultUnit, meal, date));
          } else if (kind === 'recipe') {
            const r = App.recipeById(id); const rn = App.recipeNutrition(r);
            await App.saveEntry(App.makeRecipeEntry(r, rn.perServingG, meal, date));
          } else if (kind === 'meal') {
            await logSavedMeal(App.meals.find((mm) => mm.id === id), meal, date, true);
          }
        }
        UI.toast(`Added ${multiSel.length} items (default portions — tap any entry to adjust)`);
        multiSel = [];
        App.diaryDate = date; UI.go('diary');
      }
    });

    renderResults();
  };

  function mealLabel(id) { return (App.mealSections().find((m) => m.id === id) || { label: id }).label; }
  function guessMeal() {
    const h = new Date().getHours();
    const secs = App.mealSections().map((s) => s.id);
    const want = h < 10 ? 'breakfast' : h < 14 ? 'lunch' : h < 20 ? 'dinner' : 'snack';
    return secs.includes(want) ? want : secs[0];
  }

  async function logSavedMeal(mealTpl, meal, date, silent) {
    if (!mealTpl) return;
    for (const it of mealTpl.items) {
      if (it.foodId && App.foodById(it.foodId)) {
        await App.saveEntry(App.makeEntry(App.foodById(it.foodId), it.qty, it.unit, meal, date));
      } else {
        await App.saveEntry({
          id: UI.uid('en'), date, meal, type: it.type || 'quick', name: it.name,
          qty: it.qty, unit: it.unit, grams: null, nutrients: it.nutrients,
          status: 'eaten', time: new Date().toTimeString().slice(0, 5)
        });
      }
    }
    if (!silent) { UI.toast(`Logged “${mealTpl.name}”`); App.diaryDate = date; UI.go('diary'); }
  }

  async function offSearchFlow(query, ctx) {
    if (!navigator.onLine) return UI.toast('You appear to be offline — online search needs a connection');
    const s = UI.sheet(`<h2>Open Food Facts</h2><p class="muted small" data-st>Searching…</p><div data-r></div>`, { label: 'Online search' });
    try {
      const foods = await UI.offSearch(query);
      if (!foods.length) { s.root.querySelector('[data-st]').textContent = 'No results found.'; return; }
      s.root.querySelector('[data-st]').textContent = 'Community-contributed data — double-check values against the package. Selecting a result saves it to your local database.';
      s.root.querySelector('[data-r]').innerHTML = `<ul class="list">${foods.map((f, i) => `
        <li><button class="item-row" data-i="${i}">
          <span class="grow"><span class="ellip">${esc(f.name)}${f.brand ? ' · ' + esc(f.brand) : ''}</span>
          <span class="sub">${fmtN(f.per100.kcal)} kcal / 100 g · P ${fmtN(f.per100.protein, 1)}g</span></span></button></li>`).join('')}</ul>`;
      s.root.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-i]'); if (!b) return;
        const food = foods[Number(b.dataset.i)];
        await App.saveFood(food);
        s.close();
        UI.portionSheet(food, ctx);
      });
    } catch (err) {
      s.root.querySelector('[data-st]').textContent = 'Online search failed: ' + err.message;
    }
  }

  // ---------- Portion sheet ----------
  UI.portionSheet = function (food, ctx) {
    if (!food) return;
    ctx = ctx || {};
    const editEntry = ctx.entry || null;
    const startQty = editEntry ? editEntry.qty : (food.lastQty != null ? food.lastQty : food.defaultQty);
    const startUnit = editEntry ? editEntry.unit : (food.lastUnit || food.defaultUnit);
    const s = UI.sheet(`
      <div class="spread">
        <h2 class="ellip" style="margin:0">${esc(food.name)}</h2>
        <button class="btn-icon" data-x="fav" aria-label="${food.favorite ? 'Remove favorite' : 'Add to favorites'}">${food.favorite ? '⭐' : '☆'}</button>
      </div>
      <p class="tiny">${food.brand ? esc(food.brand) + ' · ' : ''}${UI.sourceBadge(food)}${food.basis ? ` <span class="badge">${food.basis} weight</span>` : ''} · edited ${new Date(food.updated).toLocaleDateString()}</p>
      <p data-preview style="font-weight:700"></p>
      <div class="field-pair">
        <label class="field"><span>Amount <span class="tiny">(decimals & fractions ok)</span></span><input inputmode="decimal" data-k="qty" value="${startQty}"></label>
        <label class="field"><span>Unit</span><select data-k="unit">
          ${food.units.map((u) => `<option ${u.name === startUnit ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}
          ${['lb', 'ml', 'floz', 'cup', 'tbsp', 'tsp'].filter((u) => !food.units.some((x) => x.name === u)).map((u) => `<option ${u === startUnit ? 'selected' : ''}>${u}</option>`).join('')}
        </select></label>
      </div>
      <div class="chiprow">
        <button class="chip" data-q="0.5">½×</button>
        <button class="chip" data-q="2">2×</button>
        ${food.lastQty != null ? `<button class="chip" data-prev>Previous (${fmtN(food.lastQty, 2)} ${esc(food.lastUnit)})</button>` : ''}
        ${food.packageG ? `<button class="chip" data-pkg>Whole package</button>` : ''}
      </div>
      <label class="field"><span>Meal</span><select data-k="meal">${App.mealSections().map((mm) => `<option value="${mm.id}" ${mm.id === (ctx.meal || 'snack') ? 'selected' : ''}>${esc(mm.label)}</option>`).join('')}</select></label>
      <div class="field-pair">
        <label class="field"><span>Date</span><input type="date" data-k="date" value="${ctx.date || App.diaryDate}"></label>
        <label class="field"><span>Status</span><select data-k="status"><option>eaten</option><option>planned</option></select></label>
      </div>
      <div class="ob-actions"><button class="btn" data-x="edit">Edit food</button><button class="btn btn-primary" data-x="save">Add to diary</button></div>
      <details><summary>Nutrition detail</summary><div data-detail></div></details>`,
      { label: 'Portion' });

    function current() {
      const qty = C.parseQty(s.root.querySelector('[data-k="qty"]').value);
      const unit = s.root.querySelector('[data-k="unit"]').value;
      if (!isFinite(qty) || qty <= 0 || qty > 100000) return null;
      const grams = C.toGrams(food, qty, unit);
      return { qty, unit, grams, n: C.nutrientsFor(food, grams) };
    }
    function preview() {
      const cur = current();
      const pv = s.root.querySelector('[data-preview]');
      if (!cur) { pv.textContent = 'Enter a valid positive amount'; return; }
      pv.textContent = `${Math.round(cur.grams)} g — ${UI.macroLine(cur.n)}`;
      s.root.querySelector('[data-detail]').innerHTML = `<table class="data"><tbody>${UI.NUTRIENT_DEFS.map((d) => `<tr><td>${d.label}</td><td class="num">${fmtN(cur.n[d.key], 1)} ${d.unit}</td></tr>`).join('')}</tbody></table>`;
    }
    preview();
    s.root.addEventListener('input', preview);
    s.root.addEventListener('click', async (e) => {
      const q = e.target.closest('[data-q]');
      if (q) { const i = s.root.querySelector('[data-k="qty"]'); i.value = String((C.parseQty(i.value) || 1) * Number(q.dataset.q)); preview(); return; }
      if (e.target.closest('[data-prev]')) {
        s.root.querySelector('[data-k="qty"]').value = food.lastQty;
        s.root.querySelector('[data-k="unit"]').value = food.lastUnit; preview(); return;
      }
      if (e.target.closest('[data-pkg]')) {
        s.root.querySelector('[data-k="qty"]').value = food.packageG;
        s.root.querySelector('[data-k="unit"]').value = 'g'; preview(); return;
      }
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'fav') {
        food.favorite = !food.favorite; await App.saveFood(food);
        x.textContent = food.favorite ? '⭐' : '☆'; return;
      }
      if (x.dataset.x === 'edit') { s.close(); UI.foodEditorSheet(food); return; }
      if (x.dataset.x === 'save') {
        const cur = current(); if (!cur) return;
        const date = s.root.querySelector('[data-k="date"]').value;
        const meta = await App.dayMeta(date);
        if (meta.locked) return UI.toast('That day is locked');
        const entry = App.makeEntry(food, cur.qty, cur.unit,
          s.root.querySelector('[data-k="meal"]').value, date,
          s.root.querySelector('[data-k="status"]').value);
        await App.saveEntry(entry);
        food.lastQty = cur.qty; food.lastUnit = cur.unit;
        await App.saveFood(food);
        s.close();
        UI.toast(`Added ${esc(food.name)} · ${fmtN(cur.n.kcal)} kcal`);
        App.diaryDate = date;
        if (App.route === 'add') UI.go('diary'); else UI.refresh();
      }
    });
  };

  UI.recipePortionSheet = function (recipe, ctx) {
    if (!recipe) return;
    const rn = App.recipeNutrition(recipe);
    const s = UI.sheet(`
      <h2 class="ellip">${esc(recipe.name)}</h2>
      <p class="tiny">Whole recipe: ${fmtN(rn.cookedWeight)} g cooked, ${recipe.servings} servings (${fmtN(rn.perServingG)} g each)</p>
      <p data-preview style="font-weight:700"></p>
      <div class="field-pair">
        <label class="field"><span>Amount</span><input inputmode="decimal" data-k="qty" value="1"></label>
        <label class="field"><span>Portion by</span><select data-k="unit"><option value="serving">servings</option><option value="g">grams (plated weight)</option></select></label>
      </div>
      <label class="field"><span>Meal</span><select data-k="meal">${App.mealSections().map((mm) => `<option value="${mm.id}" ${mm.id === (ctx.meal || 'dinner') ? 'selected' : ''}>${esc(mm.label)}</option>`).join('')}</select></label>
      <label class="field"><span>Date</span><input type="date" data-k="date" value="${ctx.date || App.diaryDate}"></label>
      <div class="ob-actions"><button class="btn" data-x="edit">Edit recipe</button><button class="btn btn-primary" data-x="save">Add to diary</button></div>`,
      { label: 'Log recipe' });
    function grams() {
      const qty = C.parseQty(s.root.querySelector('[data-k="qty"]').value);
      if (!isFinite(qty) || qty <= 0) return null;
      const unit = s.root.querySelector('[data-k="unit"]').value;
      return unit === 'serving' ? qty * rn.perServingG : qty;
    }
    function preview() {
      const g = grams();
      const pv = s.root.querySelector('[data-preview]');
      if (!g) { pv.textContent = 'Enter a valid amount'; return; }
      const n = {}; for (const k of Object.keys(rn.perGram)) n[k] = rn.perGram[k] * g;
      pv.textContent = `${Math.round(g)} g — ${UI.macroLine(n)}`;
    }
    preview();
    s.root.addEventListener('input', preview);
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'edit') { s.close(); UI.recipeEditor(recipe); return; }
      const g = grams(); if (!g) return;
      const date = s.root.querySelector('[data-k="date"]').value;
      if ((await App.dayMeta(date)).locked) return UI.toast('That day is locked');
      await App.saveEntry(App.makeRecipeEntry(recipe, g, s.root.querySelector('[data-k="meal"]').value, date));
      s.close(); UI.toast('Recipe logged');
      App.diaryDate = date;
      if (App.route === 'add') UI.go('diary'); else UI.refresh();
    });
  };

  // ---------- Quick add ----------
  UI.quickAddSheet = function (ctx) {
    const s = UI.sheet(`
      <h2>Quick add</h2>
      <p class="muted small">Log calories fast without creating a food record. Macros optional.</p>
      <label class="field"><span>Name</span><input data-k="name" placeholder="e.g. Restaurant lunch" value=""></label>
      <div class="field-pair">
        <label class="field"><span>Calories *</span><input inputmode="numeric" data-k="kcal"></label>
        <label class="field"><span>Protein (g)</span><input inputmode="decimal" data-k="protein"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Carbs (g)</span><input inputmode="decimal" data-k="carbs"></label>
        <label class="field"><span>Fat (g)</span><input inputmode="decimal" data-k="fat"></label>
      </div>
      <label class="field"><span>Fiber (g)</span><input inputmode="decimal" data-k="fiber"></label>
      <label class="field"><span>Meal</span><select data-k="meal">${App.mealSections().map((mm) => `<option value="${mm.id}" ${mm.id === ctx.meal ? 'selected' : ''}>${esc(mm.label)}</option>`).join('')}</select></label>
      <button class="btn btn-primary btn-block" data-x="save">Add</button>`, { label: 'Quick add' });
    s.root.querySelector('[data-x="save"]').addEventListener('click', async () => {
      const v = (k) => s.root.querySelector(`[data-k="${k}"]`).value;
      const kcal = Number(v('kcal'));
      if (!isFinite(kcal) || kcal < 0 || kcal > 20000) return UI.toast('Enter calories (0–20000)');
      const num = (k) => { const n = Number(v(k)); return isFinite(n) && n >= 0 ? n : 0; };
      const date = ctx.date || App.diaryDate;
      if ((await App.dayMeta(date)).locked) return UI.toast('That day is locked');
      await App.saveEntry({
        id: UI.uid('en'), date, meal: s.root.querySelector('[data-k="meal"]').value,
        type: 'quick', name: v('name') || 'Quick add', qty: 1, unit: 'serving', grams: null,
        nutrients: { kcal, protein: num('protein'), carbs: num('carbs'), fat: num('fat'), fiber: num('fiber'), satfat: 0, sugar: 0, addedsugar: 0, sodium: 0, chol: 0, potassium: 0, alcohol: 0 },
        status: 'eaten', time: new Date().toTimeString().slice(0, 5)
      });
      s.close(); UI.toast('Added'); App.diaryDate = date;
      if (App.route === 'add') UI.go('diary'); else UI.refresh();
    });
  };

  // ---------- Natural language + voice ----------
  UI.nlSheet = function (ctx) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const s = UI.sheet(`
      <h2>Describe your meal</h2>
      <p class="muted small">Type it like you'd say it: <em>“6 oz grilled chicken, 1 cup rice, 2 tbsp salsa”</em>. You'll confirm every item before it's saved.</p>
      <div class="row"><textarea data-k="text" class="grow" placeholder="What did you eat?"></textarea>
      <button class="btn-icon" data-x="mic" aria-label="Voice input" title="${SR ? 'Voice input' : 'Voice input is not supported in this browser'}" ${SR ? '' : 'disabled'}>🎤</button></div>
      <p class="tiny" data-mic-status>${SR ? '' : 'Voice input is not available in this browser — typing works everywhere.'}</p>
      <button class="btn btn-primary btn-block" data-x="parse">Parse</button>
      <div data-out class="mt"></div>`, { label: 'Describe meal' });
    if (ctx.voice && SR) setTimeout(() => startVoice(), 300);
    let recog = null;
    function startVoice() {
      recog = new SR();
      recog.lang = 'en-US'; recog.interimResults = false;
      s.root.querySelector('[data-mic-status]').textContent = 'Listening… speak now.';
      recog.onresult = (ev) => {
        const t = Array.from(ev.results).map((r) => r[0].transcript).join(' ');
        const ta = s.root.querySelector('[data-k="text"]');
        ta.value = (ta.value ? ta.value + ', ' : '') + t;
        s.root.querySelector('[data-mic-status]').textContent = 'Heard: “' + t + '”';
      };
      recog.onerror = (ev) => { s.root.querySelector('[data-mic-status]').textContent = 'Voice input error: ' + ev.error; };
      recog.onend = () => { if (s.root.isConnected && s.root.querySelector('[data-mic-status]').textContent.startsWith('Listening')) s.root.querySelector('[data-mic-status]').textContent = ''; };
      recog.start();
    }
    s.root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-x="mic"]') && SR) { startVoice(); return; }
      if (!e.target.closest('[data-x="parse"]') && !e.target.closest('[data-x="saveall"]')) return;
      if (e.target.closest('[data-x="parse"]')) {
        const text = s.root.querySelector('[data-k="text"]').value;
        if (!text.trim()) return;
        const items = PARSER.parse(text, App.foods);
        const out = s.root.querySelector('[data-out]');
        out.innerHTML = `
          <h3>Confirm items</h3>
          ${items.map((it, i) => `
            <div class="card" data-item="${i}" style="padding:12px">
              <p class="tiny" style="margin:0 0 6px">“${esc(it.phrase)}” ${it.match ? (it.confidence >= 0.75 ? '<span class="badge verified">good match</span>' : '<span class="badge warn">check match</span>') : '<span class="badge warn">no match</span>'}</p>
              <div class="field-pair">
                <select data-f="food">
                  ${it.match ? `<option value="${it.match.id}">${esc(it.match.name)}</option>` : '<option value="">— no match —</option>'}
                  ${it.alternatives.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}
                  <option value="__skip">Skip this item</option>
                </select>
                <div class="input-unit">
                  <input inputmode="decimal" data-f="qty" value="${it.resolvedQty}" aria-label="Amount">
                  <select data-f="unit" aria-label="Unit">${(it.match ? it.match.units.map((u) => u.name) : ['g']).map((u) => `<option ${u === it.resolvedUnit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
                </div>
              </div>
            </div>`).join('')}
          <button class="btn btn-primary btn-block" data-x="saveall">Add confirmed items</button>`;
        out.querySelectorAll('[data-f="food"]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const f = App.foodById(sel.value);
            const unitSel = sel.closest('[data-item]').querySelector('[data-f="unit"]');
            unitSel.innerHTML = (f ? f.units.map((u) => u.name) : ['g']).map((u) => `<option>${esc(u)}</option>`).join('');
          });
        });
        return;
      }
      // saveall
      const date = ctx.date || App.diaryDate;
      if ((await App.dayMeta(date)).locked) return UI.toast('That day is locked');
      let added = 0;
      for (const card of s.root.querySelectorAll('[data-item]')) {
        const foodId = card.querySelector('[data-f="food"]').value;
        if (!foodId || foodId === '__skip') continue;
        const food = App.foodById(foodId); if (!food) continue;
        const qty = C.parseQty(card.querySelector('[data-f="qty"]').value);
        if (!isFinite(qty) || qty <= 0) continue;
        const unit = card.querySelector('[data-f="unit"]').value;
        await App.saveEntry(App.makeEntry(food, qty, unit, ctx.meal, date));
        added++;
      }
      s.close();
      UI.toast(added ? `Added ${added} item(s)` : 'Nothing added');
      if (added) { App.diaryDate = date; if (App.route === 'add') UI.go('diary'); else UI.refresh(); }
    });
  };

  // ---------- Barcode ----------
  // Lazy-load the vendored ZXing library (used where the native Barcode
  // Detection API is missing, e.g. iOS Safari). Local file — nothing uploaded.
  let zxingLoading = null;
  UI.loadZXing = function () {
    if (window.ZXing) return Promise.resolve();
    if (zxingLoading) return zxingLoading;
    zxingLoading = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'js/vendor/zxing.min.js';
      sc.onload = () => resolve();
      sc.onerror = () => { zxingLoading = null; reject(new Error('Could not load the barcode scanner module')); };
      document.head.appendChild(sc);
    });
    return zxingLoading;
  };

  UI.barcodeSheet = function (ctx) {
    const hasDetector = 'BarcodeDetector' in window;
    const s = UI.sheet(`
      <h2>Scan barcode</h2>
      <div data-cam class="center"><button class="btn btn-primary" data-x="cam">📷 Start camera</button>
      <p class="tiny">Scanning runs entirely on your device (${hasDetector ? 'built-in browser detector' : 'bundled open-source ZXing scanner'}). Nothing is uploaded.</p></div>
      <video class="hidden" playsinline muted style="width:100%;border-radius:12px" aria-label="Camera preview"></video>
      <label class="field"><span>Barcode number</span><input inputmode="numeric" data-k="code" placeholder="e.g. 038000138416"></label>
      <button class="btn btn-block" data-x="lookup">Look up</button>
      <p class="tiny" data-st></p>`, { label: 'Barcode', onClose: stopCam });
    let stream = null, scanning = false, zxReader = null;
    function stopCam() {
      scanning = false;
      if (zxReader) { try { zxReader.reset(); } catch (_) {} zxReader = null; }
      if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    }
    async function lookup(code) {
      code = String(code || '').trim();
      if (!code) return;
      const st = s.root.querySelector('[data-st]');
      const local = App.foods.filter((f) => f.barcode === code && !f.hidden);
      if (local.length) { stopCam(); s.close(); UI.portionSheet(local[0], ctx); return; }
      if (!App.settings.offEnabled || !navigator.onLine) {
        st.textContent = 'No local food has this barcode' + (App.settings.offEnabled ? ' and you appear offline.' : ' (online lookup is disabled in Settings).') + ' You can create it from the nutrition label.';
        st.insertAdjacentHTML('afterend', `<button class="btn btn-block" data-mklabel>Create food from label</button>`);
        s.root.querySelector('[data-mklabel]').addEventListener('click', () => { stopCam(); s.close(); UI.labelFormSheet(Object.assign({}, ctx, { barcode: code })); });
        return;
      }
      st.textContent = 'Looking up on Open Food Facts…';
      try {
        const food = await UI.offBarcode(code);
        if (food) {
          await App.saveFood(food);
          stopCam(); s.close(); UI.portionSheet(food, ctx);
        } else {
          st.textContent = 'Not found online. You can create it from the nutrition label.';
          st.insertAdjacentHTML('afterend', `<button class="btn btn-block" data-mklabel>Create food from label</button>`);
          s.root.querySelector('[data-mklabel]').addEventListener('click', () => { stopCam(); s.close(); UI.labelFormSheet(Object.assign({}, ctx, { barcode: code })); });
        }
      } catch (err) { st.textContent = 'Lookup failed: ' + err.message; }
    }
    s.root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-x="lookup"]')) { lookup(s.root.querySelector('[data-k="code"]').value); return; }
      if (!e.target.closest('[data-x="cam"]')) return;
      const video = s.root.querySelector('video');
      const st = s.root.querySelector('[data-st]');
      try {
        if (hasDetector) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          video.srcObject = stream; video.classList.remove('hidden'); await video.play();
          s.root.querySelector('[data-cam]').classList.add('hidden');
          const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
          scanning = true;
          (async function loop() {
            while (scanning && video.readyState >= 2) {
              try {
                const codes = await detector.detect(video);
                if (codes.length) { lookup(codes[0].rawValue); return; }
              } catch (_) {}
              await new Promise((r) => setTimeout(r, 300));
            }
          })();
        } else {
          st.textContent = 'Starting scanner…';
          await UI.loadZXing();
          video.classList.remove('hidden');
          s.root.querySelector('[data-cam]').classList.add('hidden');
          zxReader = new ZXing.BrowserMultiFormatReader();
          st.textContent = 'Point the camera at the barcode.';
          // undefined deviceId = let ZXing pick; it prefers the back camera.
          zxReader.decodeFromVideoDevice(undefined, video, (result) => {
            if (result) {
              const code = result.getText();
              stopCam();
              lookup(code);
            }
          });
        }
      } catch (err) {
        st.textContent = 'Camera unavailable: ' + err.message + '. You can type the barcode instead.';
      }
    });
  };

  // ---------- Nutrition label form ----------
  UI.labelFormSheet = function (ctx) {
    ctx = ctx || {};
    const s = UI.sheet(`
      <h2>New food from label</h2>
      <p class="muted small">Copy the Nutrition Facts panel. Enter values <strong>per serving</strong> — MacroPilot converts to per-100 g internally so any portion stays accurate.</p>
      <div class="field-pair">
        <label class="field"><span>Product name *</span><input data-k="name" value="${esc(ctx.name || '')}"></label>
        <label class="field"><span>Brand</span><input data-k="brand"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Serving size (g) *</span><input inputmode="decimal" data-k="servg" placeholder="e.g. 55"></label>
        <label class="field"><span>Servings per container</span><input inputmode="decimal" data-k="servn"></label>
      </div>
      <label class="field"><span>Serving description</span><input data-k="servname" placeholder="e.g. 1 cup, 2 cookies"></label>
      <div class="field-pair">
        <label class="field"><span>Calories *</span><input inputmode="decimal" data-k="kcal"></label>
        <label class="field"><span>Protein (g)</span><input inputmode="decimal" data-k="protein"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Total carbs (g)</span><input inputmode="decimal" data-k="carbs"></label>
        <label class="field"><span>Total fat (g)</span><input inputmode="decimal" data-k="fat"></label>
      </div>
      <details><summary>More label fields</summary>
        <div class="field-pair">
          <label class="field"><span>Fiber (g)</span><input inputmode="decimal" data-k="fiber"></label>
          <label class="field"><span>Total sugar (g)</span><input inputmode="decimal" data-k="sugar"></label>
        </div>
        <div class="field-pair">
          <label class="field"><span>Added sugar (g)</span><input inputmode="decimal" data-k="addedsugar"></label>
          <label class="field"><span>Saturated fat (g)</span><input inputmode="decimal" data-k="satfat"></label>
        </div>
        <div class="field-pair">
          <label class="field"><span>Sodium (mg)</span><input inputmode="decimal" data-k="sodium"></label>
          <label class="field"><span>Cholesterol (mg)</span><input inputmode="decimal" data-k="chol"></label>
        </div>
        <div class="field-pair">
          <label class="field"><span>Potassium (mg)</span><input inputmode="decimal" data-k="potassium"></label>
          <label class="field"><span>Package weight (g)</span><input inputmode="decimal" data-k="pkg"></label>
        </div>
        <label class="field"><span>Barcode</span><input inputmode="numeric" data-k="barcode" value="${esc(ctx.barcode || '')}"></label>
      </details>
      <p class="tiny" data-check></p>
      <button class="btn btn-primary btn-block" data-x="save">Save food</button>`, { label: 'Nutrition label' });
    const val = (k) => { const n = Number(s.root.querySelector(`[data-k="${k}"]`).value); return isFinite(n) && n >= 0 ? n : 0; };
    function sanity() {
      const kcal = val('kcal'), macroKcal = C.kcalFromMacros(val('protein'), val('carbs'), val('fat'));
      const el = s.root.querySelector('[data-check]');
      if (kcal > 0 && macroKcal > 0 && Math.abs(kcal - macroKcal) / Math.max(kcal, macroKcal) > 0.25) {
        el.textContent = `Heads up: macros compute to ~${macroKcal} kcal but the label says ${kcal}. Double-check the numbers (fiber and rounding cause small gaps; big gaps usually mean a typo).`;
      } else el.textContent = '';
    }
    s.root.addEventListener('input', UI.debounce(sanity, 400));
    s.root.querySelector('[data-x="save"]').addEventListener('click', async () => {
      const name = s.root.querySelector('[data-k="name"]').value.trim();
      const servG = val('servg'), kcal = val('kcal');
      if (!name) return UI.toast('Enter a product name');
      if (!(servG > 0)) return UI.toast('Enter the serving size in grams');
      if (!(kcal >= 0) || kcal > 3000) return UI.toast('Check the calories value');
      const scale = 100 / servG;
      const per100 = {
        kcal: kcal * scale, protein: val('protein') * scale, carbs: val('carbs') * scale,
        fat: val('fat') * scale, fiber: val('fiber') * scale, satfat: val('satfat') * scale,
        sugar: val('sugar') * scale, addedsugar: val('addedsugar') * scale,
        sodium: val('sodium') * scale, chol: val('chol') * scale, potassium: val('potassium') * scale, alcohol: 0
      };
      for (const k of Object.keys(per100)) per100[k] = Math.round(per100[k] * 100) / 100;
      const servName = s.root.querySelector('[data-k="servname"]').value.trim() || `serving (${servG} g)`;
      const units = [{ name: 'g', g: 1 }, { name: 'oz', g: 28.35 }, { name: servName.includes('(') ? servName : `${servName} (${servG} g)`, g: servG }];
      const food = {
        id: UI.uid('fd'), name, brand: s.root.querySelector('[data-k="brand"]').value.trim(),
        nameLower: name.toLowerCase(), source: 'label',
        barcode: s.root.querySelector('[data-k="barcode"]').value.trim(),
        per100, units, defaultUnit: units[2].name, defaultQty: 1,
        packageG: val('pkg') || (val('servn') > 0 ? Math.round(val('servn') * servG) : 0) || null,
        servingsPerContainer: val('servn') || null,
        basis: null, favorite: false, trusted: true, hidden: false,
        created: new Date().toISOString(), updated: new Date().toISOString(), useCount: 0, lastUsed: null
      };
      await App.saveFood(food);
      s.close(); UI.toast('Food saved');
      UI.portionSheet(food, ctx);
    });
  };

  // ---------- Food editor ----------
  UI.foodEditorSheet = function (food) {
    const isNew = !food;
    if (isNew) {
      food = {
        id: UI.uid('fd'), name: '', brand: '', nameLower: '', source: 'user', barcode: '',
        per100: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, satfat: 0, sugar: 0, addedsugar: 0, sodium: 0, chol: 0, potassium: 0, alcohol: 0 },
        units: [{ name: 'g', g: 1 }, { name: 'oz', g: 28.35 }], defaultUnit: 'g', defaultQty: 100,
        basis: null, favorite: false, trusted: false, hidden: false,
        created: new Date().toISOString(), updated: new Date().toISOString(), useCount: 0, lastUsed: null
      };
    }
    const macroKcal = C.kcalFromMacros(food.per100.protein, food.per100.carbs, food.per100.fat, food.per100.alcohol);
    const mismatch = food.per100.kcal > 0 && macroKcal > 0 && Math.abs(food.per100.kcal - macroKcal) / Math.max(food.per100.kcal, macroKcal) > 0.25;
    const s = UI.sheet(`
      <h2>${isNew ? 'New food' : 'Edit food'}</h2>
      ${!isNew ? `<p class="tiny">${UI.sourceBadge(food)} · created ${new Date(food.created).toLocaleDateString()} · last edited ${new Date(food.updated).toLocaleDateString()}</p>` : ''}
      ${mismatch ? `<p class="notice">Calories (${fmtN(food.per100.kcal)}) don't match macro math (~${macroKcal}) per 100 g. One of the values may be wrong.</p>` : ''}
      <div class="field-pair">
        <label class="field"><span>Name *</span><input data-k="name" value="${esc(food.name)}"></label>
        <label class="field"><span>Brand</span><input data-k="brand" value="${esc(food.brand)}"></label>
      </div>
      <p class="small muted" style="margin-bottom:0">Nutrients per 100 g:</p>
      <div class="field-pair">
        <label class="field"><span>Calories</span><input inputmode="decimal" data-n="kcal" value="${food.per100.kcal}"></label>
        <label class="field"><span>Protein (g)</span><input inputmode="decimal" data-n="protein" value="${food.per100.protein}"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Carbs (g)</span><input inputmode="decimal" data-n="carbs" value="${food.per100.carbs}"></label>
        <label class="field"><span>Fat (g)</span><input inputmode="decimal" data-n="fat" value="${food.per100.fat}"></label>
      </div>
      <details ${mismatch ? 'open' : ''}><summary>More nutrients (per 100 g)</summary>
        ${[['fiber', 'Fiber (g)'], ['satfat', 'Saturated fat (g)'], ['sugar', 'Sugar (g)'], ['addedsugar', 'Added sugar (g)'], ['sodium', 'Sodium (mg)'], ['chol', 'Cholesterol (mg)'], ['potassium', 'Potassium (mg)'], ['alcohol', 'Alcohol (g)']].map(([k, l]) => `<label class="field"><span>${l}</span><input inputmode="decimal" data-n="${k}" value="${food.per100[k] || 0}"></label>`).join('')}
      </details>
      <details><summary>Serving units</summary>
        <div data-units>${food.units.map((u, i) => unitRow(u, i)).join('')}</div>
        <button class="btn btn-sm" data-x="addunit">+ Add unit</button>
      </details>
      <details><summary>Details</summary>
        <label class="field"><span>Barcode</span><input data-k="barcode" value="${esc(food.barcode || '')}"></label>
        <label class="field"><span>Weight basis</span><select data-k="basis"><option value="">unspecified</option><option value="raw" ${food.basis === 'raw' ? 'selected' : ''}>raw weight</option><option value="cooked" ${food.basis === 'cooked' ? 'selected' : ''}>cooked weight</option></select>
        <p class="hint">Raw and cooked weights differ a lot. MacroPilot never converts between them silently — pick the basis this record describes.</p></label>
        <label class="check"><input type="checkbox" data-k="trusted" ${food.trusted ? 'checked' : ''}><span>Mark as trusted (ranks higher in search)</span></label>
        <label class="check"><input type="checkbox" data-k="hidden" ${food.hidden ? 'checked' : ''}><span>Hide from search results</span></label>
      </details>
      <div class="ob-actions">
        ${!isNew ? `<button class="btn" data-x="dup">Duplicate</button>` : ''}
        ${!isNew && !food.id.startsWith('sf_') ? `<button class="btn btn-danger" data-x="del">Delete</button>` : ''}
        <button class="btn btn-primary" data-x="save">Save</button>
      </div>`, { label: 'Food editor' });
    function unitRow(u, i) {
      const lockedU = u.name === 'g';
      return `<div class="row" data-unit="${i}" style="margin:6px 0">
        <input class="grow" value="${esc(u.name)}" aria-label="Unit name" ${lockedU ? 'disabled' : ''}>
        <input style="width:90px" inputmode="decimal" value="${u.g}" aria-label="Grams per unit" ${lockedU ? 'disabled' : ''}>
        <span class="tiny">g</span>
        ${lockedU ? '' : `<button class="btn-icon" data-delunit="${i}" aria-label="Remove unit">✕</button>`}
      </div>`;
    }
    s.root.addEventListener('click', async (e) => {
      const du = e.target.closest('[data-delunit]');
      if (du) { du.closest('[data-unit]').remove(); return; }
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'addunit') {
        s.root.querySelector('[data-units]').insertAdjacentHTML('beforeend', unitRow({ name: '', g: '' }, Date.now()));
        return;
      }
      if (x.dataset.x === 'del') {
        if (await UI.confirm('Delete food?', 'Existing diary entries keep their logged nutrition. The food moves to trash for 7 days.', 'Delete', true)) {
          await DB.softDelete('foods', food.id);
          await App.reloadCaches();
          s.close(); UI.refresh(); UI.toast('Food deleted');
        }
        return;
      }
      if (x.dataset.x === 'dup') {
        const copy = JSON.parse(JSON.stringify(food));
        copy.id = UI.uid('fd'); copy.name = food.name + ' (copy)'; copy.source = 'user';
        copy.created = copy.updated = new Date().toISOString();
        await App.saveFood(copy);
        s.close(); UI.foodEditorSheet(copy);
        return;
      }
      if (x.dataset.x !== 'save') return;
      const name = s.root.querySelector('[data-k="name"]').value.trim();
      if (!name) return UI.toast('Name is required');
      for (const inp of s.root.querySelectorAll('[data-n]')) {
        const n = Number(inp.value);
        if (!isFinite(n) || n < 0 || n > 10000) return UI.toast('Check nutrient values — must be 0 or more');
        food.per100[inp.dataset.n] = n;
      }
      // If editing a starter/OFF food, keep provenance honest.
      if (!isNew && (food.source === 'verified' || food.source === 'off') && !food.id.startsWith('fd_')) {
        food.source = food.source === 'verified' ? 'user' : 'user';
      }
      food.name = name;
      food.brand = s.root.querySelector('[data-k="brand"]').value.trim();
      food.barcode = s.root.querySelector('[data-k="barcode"]').value.trim();
      food.basis = s.root.querySelector('[data-k="basis"]').value || null;
      food.trusted = s.root.querySelector('[data-k="trusted"]').checked;
      food.hidden = s.root.querySelector('[data-k="hidden"]').checked;
      const units = [];
      for (const row of s.root.querySelectorAll('[data-unit]')) {
        const [nameI, gI] = row.querySelectorAll('input');
        const g = Number(gI.value);
        if (nameI.value.trim() && isFinite(g) && g > 0) units.push({ name: nameI.value.trim(), g });
      }
      if (!units.some((u) => u.name === 'g')) units.unshift({ name: 'g', g: 1 });
      food.units = units;
      if (!units.some((u) => u.name === food.defaultUnit)) { food.defaultUnit = 'g'; food.defaultQty = 100; }
      await App.saveFood(food);
      s.close(); UI.toast('Food saved');
      if (App.route === 'add') UI.refresh();
    });
  };

  // ---------- Recipe editor ----------
  UI.recipeEditor = function (recipe) {
    const isNew = !recipe;
    const r = recipe ? JSON.parse(JSON.stringify(recipe)) : {
      id: UI.uid('rc'), name: '', ingredients: [], cookedWeight: 0, servings: 4,
      notes: '', tags: [], created: new Date().toISOString(), updated: new Date().toISOString()
    };
    const s = UI.sheet(`
      <h2>${isNew ? 'New recipe' : 'Edit recipe'}</h2>
      <label class="field"><span>Recipe name *</span><input data-k="name" value="${esc(r.name)}"></label>
      <h3>Ingredients (raw amounts)</h3>
      <div data-ings></div>
      <div class="row"><input data-k="ingsearch" placeholder="Search a food to add…" aria-label="Search ingredient"></div>
      <div data-ingresults></div>
      <details class="mt"><summary>Paste ingredients from text</summary>
        <textarea data-k="paste" placeholder="e.g. 500 g chicken breast&#10;2 cups rice&#10;1 tbsp olive oil"></textarea>
        <button class="btn btn-sm" data-x="parsepaste">Parse & add</button>
      </details>
      <h3>Cooked yield</h3>
      <p class="tiny">Weigh the finished dish (pot excluded). MacroPilot divides total nutrients by cooked weight so you can log any plated amount in grams accurately. Leave 0 to use the raw total.</p>
      <div class="field-pair">
        <label class="field"><span>Finished cooked weight (g)</span><input inputmode="decimal" data-k="cooked" value="${r.cookedWeight || ''}"></label>
        <label class="field"><span>Servings</span><input inputmode="decimal" data-k="servings" value="${r.servings}"></label>
      </div>
      <label class="field"><span>Preparation notes</span><textarea data-k="notes">${esc(r.notes || '')}</textarea></label>
      <label class="field"><span>Tags (comma separated)</span><input data-k="tags" value="${esc((r.tags || []).join(', '))}"></label>
      <div class="card card-tint" data-totals></div>
      <div class="ob-actions">
        ${!isNew ? `<button class="btn btn-danger" data-x="del">Delete</button>` : ''}
        <button class="btn btn-primary" data-x="save">Save recipe</button>
      </div>`, { label: 'Recipe editor' });

    function renderIngs() {
      s.root.querySelector('[data-ings]').innerHTML = r.ingredients.length ? r.ingredients.map((ing, i) => {
        const f = App.foodById(ing.foodId);
        return `<div class="row" style="margin:6px 0">
          <span class="grow ellip">${esc(f ? f.name : '(missing food)')}</span>
          <input style="width:70px" inputmode="decimal" value="${ing.qty}" data-ingqty="${i}" aria-label="Amount">
          <select data-ingunit="${i}" aria-label="Unit" style="width:110px">${(f ? f.units.map((u) => u.name) : ['g']).map((u) => `<option ${u === ing.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
          <button class="btn-icon" data-deling="${i}" aria-label="Remove ingredient">✕</button>
        </div>`;
      }).join('') : '<p class="tiny">No ingredients yet — search below.</p>';
      renderTotals();
    }
    function renderTotals() {
      r.cookedWeight = Number(s.root.querySelector('[data-k="cooked"]').value) || 0;
      r.servings = Number(s.root.querySelector('[data-k="servings"]').value) || 1;
      const rn = App.recipeNutrition.call(App, r);
      const perServ = {}; for (const k of Object.keys(rn.perGram)) perServ[k] = rn.perGram[k] * rn.perServingG;
      s.root.querySelector('[data-totals]').innerHTML = `
        <p class="small" style="margin:0"><strong>Whole recipe:</strong> ${UI.macroLine(rn.totals)}<br>
        <strong>Raw weight:</strong> ${fmtN(rn.rawWeight)} g · <strong>cooked:</strong> ${fmtN(rn.cookedWeight)} g<br>
        <strong>Per serving (${fmtN(rn.perServingG)} g):</strong> ${UI.macroLine(perServ)} · fiber ${fmtN(perServ.fiber, 1)} g</p>`;
    }
    const doSearch = UI.debounce(() => {
      const q = s.root.querySelector('[data-k="ingsearch"]').value;
      const res = q ? App.searchFoods(q, { limit: 6 }) : [];
      s.root.querySelector('[data-ingresults]').innerHTML = res.map((f) => `<button class="btn btn-sm" style="margin:3px" data-addfood="${f.id}">＋ ${esc(f.name)}</button>`).join('');
    }, 200);
    s.root.addEventListener('input', (e) => {
      if (e.target.matches('[data-k="ingsearch"]')) { doSearch(); return; }
      const qi = e.target.closest('[data-ingqty]');
      if (qi) { const v = C.parseQty(qi.value); if (isFinite(v) && v > 0) { r.ingredients[Number(qi.dataset.ingqty)].qty = v; renderTotals(); } return; }
      if (e.target.matches('[data-k="cooked"], [data-k="servings"]')) renderTotals();
    });
    s.root.addEventListener('change', (e) => {
      const ui = e.target.closest('[data-ingunit]');
      if (ui) { r.ingredients[Number(ui.dataset.ingunit)].unit = ui.value; renderTotals(); }
    });
    s.root.addEventListener('click', async (e) => {
      const add = e.target.closest('[data-addfood]');
      if (add) {
        const f = App.foodById(add.dataset.addfood);
        r.ingredients.push({ foodId: f.id, qty: f.defaultQty, unit: f.defaultUnit });
        s.root.querySelector('[data-k="ingsearch"]').value = '';
        s.root.querySelector('[data-ingresults]').innerHTML = '';
        renderIngs(); return;
      }
      const del = e.target.closest('[data-deling]');
      if (del) { r.ingredients.splice(Number(del.dataset.deling), 1); renderIngs(); return; }
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'parsepaste') {
        const items = PARSER.parse(s.root.querySelector('[data-k="paste"]').value, App.foods);
        let added = 0;
        for (const it of items) {
          if (it.match) { r.ingredients.push({ foodId: it.match.id, qty: it.resolvedQty, unit: it.resolvedUnit }); added++; }
        }
        UI.toast(added ? `Matched ${added} of ${items.length} lines — review amounts` : 'No lines matched local foods');
        renderIngs(); return;
      }
      if (x.dataset.x === 'del') {
        if (await UI.confirm('Delete recipe?', 'The recipe moves to trash for 7 days. Diary entries keep their logged nutrition.', 'Delete', true)) {
          await DB.softDelete('recipes', r.id);
          await App.reloadCaches();
          s.close(); UI.refresh();
        }
        return;
      }
      if (x.dataset.x === 'save') {
        r.name = s.root.querySelector('[data-k="name"]').value.trim();
        if (!r.name) return UI.toast('Give the recipe a name');
        if (!r.ingredients.length) return UI.toast('Add at least one ingredient');
        r.cookedWeight = Number(s.root.querySelector('[data-k="cooked"]').value) || 0;
        r.servings = Math.max(1, Number(s.root.querySelector('[data-k="servings"]').value) || 1);
        r.notes = s.root.querySelector('[data-k="notes"]').value;
        r.tags = s.root.querySelector('[data-k="tags"]').value.split(',').map((t) => t.trim()).filter(Boolean);
        r.updated = new Date().toISOString();
        await DB.put('recipes', r);
        await App.reloadCaches();
        s.close(); UI.toast('Recipe saved');
        if (App.route === 'add') UI.refresh();
      }
    });
    renderIngs();
  };

  // ---------- Weigh-in sheet ----------
  UI.weighSheet = function (existing) {
    const u = App.settings.units;
    const s = UI.sheet(`
      <h2>${existing ? 'Edit weigh-in' : 'Log weight'}</h2>
      <div class="field-pair">
        <label class="field"><span>Weight (${C.weightUnitLabel(u)})</span><input inputmode="decimal" data-k="w" value="${existing ? fmtN(C.kgToDisplay(existing.weightKg, u), 1).replace(',', '') : ''}" autofocus></label>
        <label class="field"><span>Date</span><input type="date" data-k="d" value="${existing ? existing.date : C.todayISO()}"></label>
      </div>
      <label class="field"><span>Note</span><input data-k="note" value="${esc(existing ? existing.note || '' : '')}" placeholder="Optional — e.g. after travel"></label>
      <p class="tiny">Morning, after the bathroom, before eating gives the most consistent readings. Daily fluctuations of ±2 ${C.weightUnitLabel(u)} are normal water shifts, not fat.</p>
      <div class="ob-actions">
        ${existing ? '<button class="btn btn-danger" data-x="del">Delete</button>' : ''}
        <button class="btn btn-primary" data-x="save">Save</button>
      </div>`, { label: 'Log weight' });
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'del') {
        const rec = await DB.softDelete('weights', existing.id);
        s.close(); UI.refresh();
        if (rec) UI.undoToast('Weigh-in deleted', rec.trashId);
        return;
      }
      const w = Number(s.root.querySelector('[data-k="w"]').value);
      const date = s.root.querySelector('[data-k="d"]').value;
      const maxW = u === 'us' ? 1400 : 640;
      if (!isFinite(w) || w <= 0 || w > maxW) return UI.toast('Enter a valid weight');
      if (!date || date > C.todayISO()) return UI.toast('Date can\'t be in the future');
      const all = await DB.all('weights');
      const dupe = all.find((r) => r.date === date && (!existing || r.id !== existing.id));
      if (dupe) {
        if (!(await UI.confirm('Replace weigh-in?', `You already logged ${UI.weight(dupe.weightKg)} on ${C.fmtDate(date, 'short')}. Replace it?`, 'Replace'))) return;
        await DB.del('weights', dupe.id);
      }
      const rec = existing || { id: UI.uid('wt'), created: new Date().toISOString() };
      rec.date = date; rec.weightKg = Math.round(C.displayToKg(w, u) * 100) / 100;
      rec.note = s.root.querySelector('[data-k="note"]').value;
      rec.updated = new Date().toISOString();
      await DB.put('weights', rec);
      s.close(); UI.refresh(); UI.toast('Weight saved');
    });
  };
})();
