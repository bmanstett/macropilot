/* MacroPilot — application core: state, router, shared UI, data operations.
   Globals: window.App, window.UI */
(function () {
  'use strict';
  const C = window.CALC;

  // ---------- Tiny DOM helpers ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function debounce(fn, ms) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }
  function fmtN(v, dp) {
    if (v == null || !isFinite(v)) return '–';
    return Number(v).toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp });
  }

  // ---------- Defaults ----------
  const DEFAULT_MEALS = [
    { id: 'breakfast', label: 'Breakfast' },
    { id: 'lunch', label: 'Lunch' },
    { id: 'dinner', label: 'Dinner' },
    { id: 'snack', label: 'Snacks' }
  ];
  const NUTRIENT_DEFS = [
    { key: 'fiber', label: 'Fiber', unit: 'g' },
    { key: 'sugar', label: 'Total sugar', unit: 'g' },
    { key: 'addedsugar', label: 'Added sugar', unit: 'g' },
    { key: 'satfat', label: 'Saturated fat', unit: 'g' },
    { key: 'sodium', label: 'Sodium', unit: 'mg' },
    { key: 'chol', label: 'Cholesterol', unit: 'mg' },
    { key: 'potassium', label: 'Potassium', unit: 'mg' },
    { key: 'alcohol', label: 'Alcohol', unit: 'g' }
  ];
  const DAY_STATUSES = [
    { id: 'normal', label: 'Normal day' },
    { id: 'incomplete', label: 'Incomplete logging' },
    { id: 'travel', label: 'Travel' },
    { id: 'illness', label: 'Illness' },
    { id: 'unusual', label: 'Unusual meal / event' },
    { id: 'untracked', label: 'Intentionally untracked' }
  ];

  function defaultSettings() {
    return {
      units: 'us', theme: 'system',
      mealNames: JSON.parse(JSON.stringify(DEFAULT_MEALS)),
      nutrients: { fiber: true, sugar: false, addedsugar: false, satfat: false, sodium: false, chol: false, potassium: false, alcohol: false },
      trackWater: true, waterTargetMl: 2400, waterContainers: [250, 500, 750],
      weekStart: 1, ewmaAlpha: 0.1, chartYZero: false,
      coachingEnabled: true, coachingSensitivity: 'standard',
      exerciseCals: 'ignore', exercisePercent: 50,
      offEnabled: true,
      reminders: { weigh: false, backup: true, log: false },
      lastBackupAt: null, dashboardMode: 'remaining'
    };
  }

  // ---------- App state ----------
  const App = {
    profile: null,          // kv 'profile'
    settings: defaultSettings(),
    foods: [],              // in-memory cache of foods store
    recipes: [],
    meals: [],              // saved meal templates
    route: 'today',
    diaryDate: C.todayISO(),
    dbReady: false,
    dbError: null,

    async init() {
      try {
        await DB.open();
        this.dbReady = true;
      } catch (e) {
        this.dbError = e;
        renderDbError(e);
        return;
      }
      // Seed starter foods once.
      const seeded = await DB.kvGet('seededStarterFoods');
      if (!seeded) {
        for (const f of window.STARTER_FOODS) {
          const existing = await DB.get('foods', f.id);
          if (!existing) await DB.put('foods', f);
        }
        await DB.kvSet('seededStarterFoods', true);
      }
      const settings = await DB.kvGet('settings');
      if (settings) this.settings = Object.assign(defaultSettings(), settings);
      this.profile = await DB.kvGet('profile') || null;
      await this.reloadCaches();
      DB.purgeTrash(7).catch(() => {});
      applyTheme();
      registerSW();
      initNav();
      // localStorage only for lightweight UI prefs
      const lastRoute = localStorage.getItem('mp_route');
      if (!this.profile || !this.profile.onboarded) {
        UI.go('onboarding');
      } else {
        UI.go(lastRoute && lastRoute !== 'onboarding' ? lastRoute : 'today');
      }
      startReminderLoop();
      // Optional encrypted GitHub backup (runs at most daily, never blocks UI)
      if (window.SYNC) setTimeout(() => SYNC.maybeAutoBackup(), 4000);
    },

    async reloadCaches() {
      this.foods = await DB.all('foods');
      this.recipes = await DB.all('recipes');
      this.meals = await DB.all('meals');
    },

    async saveSettings() { await DB.kvSet('settings', this.settings); },
    async saveProfile() { await DB.kvSet('profile', this.profile); },

    mealSections() { return this.settings.mealNames || DEFAULT_MEALS; },

    // ---------- Foods ----------
    foodById(id) { return this.foods.find((f) => f.id === id) || null; },
    recipeById(id) { return this.recipes.find((r) => r.id === id) || null; },

    async saveFood(food) {
      food.nameLower = (food.name || '').toLowerCase();
      food.updated = new Date().toISOString();
      if (!food.created) food.created = food.updated;
      await DB.put('foods', food);
      const i = this.foods.findIndex((f) => f.id === food.id);
      if (i >= 0) this.foods[i] = food; else this.foods.push(food);
      return food;
    },

    async touchFood(foodId) {
      const f = this.foodById(foodId);
      if (!f) return;
      f.useCount = (f.useCount || 0) + 1;
      f.lastUsed = new Date().toISOString();
      await DB.put('foods', f);
    },

    searchFoods(q, opts) {
      opts = opts || {};
      q = (q || '').toLowerCase().trim();
      let list = this.foods.filter((f) => !f.hidden);
      if (q) {
        list = list.map((f) => {
          const name = f.nameLower || '';
          const brand = (f.brand || '').toLowerCase();
          let score = 0;
          if (name === q) score = 100;
          else if (name.startsWith(q)) score = 80;
          else if (name.includes(q)) score = 60;
          else if (brand.includes(q)) score = 40;
          else {
            const words = q.split(/\s+/).filter((w) => w.length > 1);
            const hits = words.filter((w) => name.includes(w) || brand.includes(w)).length;
            if (words.length && hits === words.length) score = 50;
            else if (hits > 0) score = 20 * hits / words.length;
          }
          if (score > 0) {
            if (f.favorite) score += 8;
            if (f.source === 'verified' || f.trusted) score += 5;
            score += Math.min(10, (f.useCount || 0));
          }
          return { f, score };
        }).filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map((x) => x.f);
      } else {
        list = list.filter((f) => f.useCount > 0 || f.favorite)
          .sort((a, b) => (b.lastUsed || '').localeCompare(a.lastUsed || ''));
      }
      return list.slice(0, opts.limit || 30);
    },

    // ---------- Recipes ----------
    // Compute a recipe's totals and per-gram values from its ingredients.
    recipeNutrition(recipe) {
      const totals = {};
      let rawWeight = 0;
      for (const ing of recipe.ingredients || []) {
        const food = this.foodById(ing.foodId);
        if (!food) continue;
        const grams = C.toGrams(food, ing.qty, ing.unit);
        rawWeight += grams;
        const n = C.nutrientsFor(food, grams);
        for (const k of Object.keys(n)) totals[k] = (totals[k] || 0) + n[k];
      }
      const cooked = recipe.cookedWeight > 0 ? recipe.cookedWeight : rawWeight;
      const servings = recipe.servings > 0 ? recipe.servings : 1;
      const perGram = {};
      for (const k of Object.keys(totals)) perGram[k] = cooked > 0 ? totals[k] / cooked : 0;
      return { totals, rawWeight, cookedWeight: cooked, servings, perGram, perServingG: cooked / servings };
    },

    // ---------- Diary entries ----------
    async entriesFor(date) {
      const rows = await DB.byIndex('entries', 'date', date);
      return rows.sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id));
    },

    entryLabel(e) {
      let s = e.name;
      if (e.qty != null && e.unit) s += '';
      return s;
    },

    dayTotals(entries, includeStatuses) {
      const inc = includeStatuses || ['eaten'];
      const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, satfat: 0, sugar: 0, addedsugar: 0, sodium: 0, chol: 0, potassium: 0, alcohol: 0 };
      for (const e of entries) {
        if (!inc.includes(e.status || 'eaten')) continue;
        const n = e.nutrients || {};
        for (const k of Object.keys(t)) t[k] += n[k] || 0;
      }
      return t;
    },

    async saveEntry(entry) {
      entry.updated = new Date().toISOString();
      if (!entry.created) entry.created = entry.updated;
      await DB.put('entries', entry);
      if (entry.foodId) this.touchFood(entry.foodId);
      // Track recents (kv)
      const recents = (await DB.kvGet('recentFoods')) || [];
      const key = entry.foodId || entry.recipeId;
      if (key) {
        const filtered = recents.filter((r) => r.key !== key);
        filtered.unshift({ key, foodId: entry.foodId || null, recipeId: entry.recipeId || null, meal: entry.meal, qty: entry.qty, unit: entry.unit, at: entry.updated });
        await DB.kvSet('recentFoods', filtered.slice(0, 60));
      }
      return entry;
    },

    async deleteEntry(id) {
      const rec = await DB.softDelete('entries', id);
      if (rec) UI.undoToast('Entry deleted', rec.trashId);
    },

    // Build a diary entry from a food + quantity.
    makeEntry(food, qty, unit, meal, date, status) {
      const grams = C.toGrams(food, qty, unit);
      const n = C.nutrientsFor(food, grams);
      return {
        id: uid('en'), date: date || App.diaryDate, meal: meal || 'snack',
        type: 'food', foodId: food.id, name: food.name + (food.brand ? ' (' + food.brand + ')' : ''),
        qty: Number(qty), unit, grams: Math.round(grams * 10) / 10,
        nutrients: roundN(n), status: status || 'eaten',
        time: new Date().toTimeString().slice(0, 5),
        source: food.source
      };
    },

    makeRecipeEntry(recipe, grams, meal, date, status) {
      const rn = this.recipeNutrition(recipe);
      const n = {};
      for (const k of Object.keys(rn.perGram)) n[k] = rn.perGram[k] * grams;
      return {
        id: uid('en'), date: date || App.diaryDate, meal: meal || 'dinner',
        type: 'recipe', recipeId: recipe.id, name: recipe.name,
        qty: Math.round(grams), unit: 'g', grams: Math.round(grams),
        nutrients: roundN(n), status: status || 'eaten',
        time: new Date().toTimeString().slice(0, 5), source: 'user'
      };
    },

    // ---------- Days (water, status, lock) ----------
    async dayMeta(date) {
      return (await DB.get('days', date)) || { date, waterMl: 0, status: 'normal', note: '', locked: false };
    },
    async saveDayMeta(meta) { await DB.put('days', meta); },

    // ---------- Targets ----------
    // Effective targets for a date, including weekday overrides and
    // exercise-calorie policy.
    async targetsFor(date) {
      const p = this.profile;
      if (!p || !p.plan) return { kcal: 2000, protein: 100, carbs: 225, fat: 65, exerciseAdded: 0 };
      const plan = p.plan;
      let kcal = plan.kcalTarget;
      const dow = new Date(date + 'T12:00').getDay();
      if (plan.weekdayKcal && plan.weekdayKcal[dow] != null && plan.weekdayKcal[dow] !== '') {
        kcal = Number(plan.weekdayKcal[dow]);
      }
      let exerciseAdded = 0;
      const policy = this.settings.exerciseCals;
      if (policy === 'percent' || policy === 'all') {
        const acts = await DB.byIndex('activities', 'date', date);
        const burned = acts.reduce((s, a) => s + (a.kcal || 0), 0);
        exerciseAdded = Math.round(policy === 'all' ? burned : burned * (this.settings.exercisePercent || 50) / 100);
        kcal += exerciseAdded;
      }
      const protein = plan.protein, fat = plan.fat;
      const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
      return { kcal: Math.round(kcal), protein, carbs, fat, exerciseAdded };
    },

    // ---------- Weights ----------
    async weightsAll() {
      const w = await DB.all('weights');
      return w.sort((a, b) => a.date.localeCompare(b.date));
    },
    async latestTrend() {
      const w = await this.weightsAll();
      if (!w.length) return null;
      const t = C.trendSeries(w, this.settings.ewmaAlpha);
      return t[t.length - 1];
    },

    // Days summary used by coaching: intake + reliability per day.
    async coachingDays(windowDays) {
      const out = [];
      const today = C.todayISO();
      for (let i = windowDays; i >= 1; i--) {
        const date = C.addDays(today, -i);
        const entries = await this.entriesFor(date);
        const meta = await this.dayMeta(date);
        const totals = this.dayTotals(entries);
        const logged = entries.some((e) => (e.status || 'eaten') === 'eaten');
        const badStatus = ['incomplete', 'travel', 'illness', 'unusual', 'untracked'].includes(meta.status);
        // Heuristic: a "logged" day under 800 kcal is probably incomplete.
        const suspicious = logged && totals.kcal < 800;
        out.push({ date, kcal: Math.round(totals.kcal), protein: Math.round(totals.protein), logged, reliable: logged && !badStatus && !suspicious, status: meta.status });
      }
      return out;
    }
  };

  function roundN(n) {
    const out = {};
    for (const k of Object.keys(n)) out[k] = Math.round((n[k] || 0) * 10) / 10;
    return out;
  }

  // ---------- Theme ----------
  function applyTheme() {
    const t = App.settings.theme;
    const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  // ---------- Service worker ----------
  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    }
  }

  // ---------- Navigation ----------
  function initNav() {
    const bar = $('#tabbar');
    bar.hidden = false;
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab');
      if (btn) UI.go(btn.dataset.route);
    });
  }

  // ---------- UI helpers ----------
  const UI = {
    $, $$, esc, uid, fmtN, debounce,
    NUTRIENT_DEFS, DAY_STATUSES,

    go(route, params) {
      if (!App.dbReady) return;
      App.route = route;
      App.routeParams = params || {};
      if (route !== 'onboarding') localStorage.setItem('mp_route', route);
      $$('#tabbar .tab').forEach((t) => {
        if (t.dataset.route === route) t.setAttribute('aria-current', 'page');
        else t.removeAttribute('aria-current');
      });
      $('#tabbar').hidden = route === 'onboarding';
      const view = window.VIEWS[route];
      // Replace #main with a fresh node so per-view event listeners from the
      // previous render don't accumulate and double-fire.
      const old = $('#main');
      const main = old.cloneNode(false);
      old.parentNode.replaceChild(main, old);
      main.innerHTML = '<p class="empty">Loading…</p>';
      Promise.resolve(view(main, App.routeParams)).catch((err) => {
        main.innerHTML = `<div class="card notice danger"><strong>Something went wrong rendering this screen.</strong><p class="small">${esc(err.message)}</p><button class="btn mt" onclick="UI.go('today')">Back to Today</button></div>`;
        console.error(err);
      });
      main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    },

    refresh() { UI.go(App.route, App.routeParams); },

    toast(msg, ms) {
      const region = $('#toast-region');
      const t = document.createElement('div');
      t.className = 'toast';
      t.textContent = msg;
      region.appendChild(t);
      setTimeout(() => t.remove(), ms || 2600);
    },

    undoToast(msg, trashId) {
      const region = $('#toast-region');
      const t = document.createElement('div');
      t.className = 'toast';
      t.innerHTML = `<span>${esc(msg)}</span><button type="button">Undo</button>`;
      t.querySelector('button').addEventListener('click', async () => {
        await DB.undoDelete(trashId);
        t.remove();
        UI.refresh();
        UI.toast('Restored');
      });
      region.appendChild(t);
      setTimeout(() => t.remove(), 6000);
    },

    // Bottom sheet. Returns {root, close}. onClose optional.
    // Dismissable four ways: ✕ button, swipe down, tap backdrop, Escape.
    sheet(html, opts) {
      opts = opts || {};
      const backdrop = document.createElement('div');
      backdrop.className = 'sheet-backdrop';
      backdrop.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" ${opts.label ? `aria-label="${esc(opts.label)}"` : ''}>
        <div class="sheet-top"><span class="sheet-handle" aria-hidden="true"></span>
        <button type="button" class="btn-icon sheet-close" aria-label="Close">✕</button></div>${html}</div>`;
      const prevFocus = document.activeElement;
      function close() {
        backdrop.remove();
        document.removeEventListener('keydown', onKey);
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        if (opts.onClose) opts.onClose();
      }
      function onKey(e) { if (e.key === 'Escape') close(); }
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
      document.addEventListener('keydown', onKey);
      $('#sheet-root').appendChild(backdrop);
      const sheetEl = backdrop.firstElementChild;
      sheetEl.querySelector('.sheet-close').addEventListener('click', close);

      // Swipe-down to dismiss: drag when the sheet is scrolled to the top,
      // with live transform feedback; release past 90px closes.
      let startY = null, delta = 0, dragging = false;
      sheetEl.addEventListener('touchstart', (e) => {
        if (sheetEl.scrollTop > 2) return;
        startY = e.touches[0].clientY; delta = 0; dragging = true;
      }, { passive: true });
      sheetEl.addEventListener('touchmove', (e) => {
        if (!dragging || startY == null) return;
        delta = e.touches[0].clientY - startY;
        if (delta > 0 && sheetEl.scrollTop <= 2) {
          sheetEl.style.transition = 'none';
          sheetEl.style.transform = `translateY(${delta}px)`;
        } else if (delta < -8) {
          // user is scrolling content upward — cancel the drag
          dragging = false;
          sheetEl.style.transform = ''; sheetEl.style.transition = '';
        }
      }, { passive: true });
      const endDrag = () => {
        if (!dragging) return;
        dragging = false;
        if (delta > 90) { close(); return; }
        sheetEl.style.transition = 'transform .18s ease';
        sheetEl.style.transform = '';
      };
      sheetEl.addEventListener('touchend', endDrag);
      sheetEl.addEventListener('touchcancel', endDrag);

      const focusable = sheetEl.querySelector('input, select, textarea, button:not(.sheet-close)');
      if (focusable) focusable.focus();
      return { root: sheetEl, close };
    },

    // Confirmation dialog. Returns Promise<boolean>.
    confirm(title, body, confirmLabel, danger) {
      return new Promise((resolve) => {
        const s = UI.sheet(`
          <h2>${esc(title)}</h2>
          <p class="muted">${body}</p>
          <div class="ob-actions">
            <button class="btn" data-x="no">Cancel</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-x="yes">${esc(confirmLabel || 'Confirm')}</button>
          </div>`, { label: title, onClose: () => resolve(false) });
        s.root.querySelector('[data-x="no"]').addEventListener('click', () => { s.close(); });
        s.root.querySelector('[data-x="yes"]').addEventListener('click', () => { resolve(true); s.root.parentElement.remove(); });
      });
    },

    // Formatting helpers respecting units
    weight(kg, dp) {
      const u = App.settings.units;
      return `${fmtN(C.kgToDisplay(kg, u), dp == null ? 1 : dp)} ${C.weightUnitLabel(u)}`;
    },
    waterAmt(ml) {
      return App.settings.units === 'us' ? `${Math.round(ml / 29.5735)} fl oz` : `${ml} ml`;
    },

    sourceBadge(food) {
      const map = {
        verified: ['verified', 'Verified'],
        label: ['info', 'Label'],
        user: ['', 'Custom'],
        off: ['info', 'Open Food Facts'],
        imported: ['', 'Imported'],
        estimated: ['warn', 'Estimated'],
        incomplete: ['warn', 'Incomplete']
      };
      const [cls, label] = map[food.source] || ['', food.source || 'Unknown'];
      return `<span class="badge ${cls}">${esc(label)}</span>`;
    },

    macroLine(n) {
      return `${fmtN(n.kcal)} kcal · P ${fmtN(n.protein)}g · C ${fmtN(n.carbs)}g · F ${fmtN(n.fat)}g`;
    }
  };

  // ---------- Open Food Facts (optional, online) ----------
  UI.offSearch = async function (query) {
    const url = 'https://world.openfoodfacts.org/cgi/search.pl?search_terms=' +
      encodeURIComponent(query) + '&search_simple=1&action=process&json=1&page_size=10&fields=code,product_name,brands,nutriments,serving_size';
    const res = await fetch(url);
    if (!res.ok) throw new Error('Search failed (' + res.status + ')');
    const data = await res.json();
    return (data.products || []).map(offToFood).filter(Boolean);
  };
  UI.offBarcode = async function (code) {
    const res = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=code,product_name,brands,nutriments,serving_size');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.product) return null;
    return offToFood(data.product);
  };
  function offToFood(p) {
    const nu = p.nutriments || {};
    const kcal = nu['energy-kcal_100g'];
    if (!p.product_name || kcal == null) return null;
    const servingG = parseFloat(p.serving_size) || 0;
    const units = [{ name: 'g', g: 1 }, { name: 'oz', g: 28.35 }];
    if (servingG > 0 && /g/.test(p.serving_size || '')) units.push({ name: `serving (${servingG} g)`, g: servingG });
    return {
      id: uid('off'), name: p.product_name, nameLower: p.product_name.toLowerCase(),
      brand: p.brands || '', source: 'off', barcode: p.code || '',
      per100: {
        kcal: kcal || 0, protein: nu.proteins_100g || 0, carbs: nu.carbohydrates_100g || 0,
        fat: nu.fat_100g || 0, fiber: nu.fiber_100g || 0, satfat: nu['saturated-fat_100g'] || 0,
        sugar: nu.sugars_100g || 0, addedsugar: 0, sodium: (nu.sodium_100g || 0) * 1000,
        chol: (nu.cholesterol_100g || 0) * 1000, potassium: (nu.potassium_100g || 0) * 1000, alcohol: nu.alcohol_100g || 0
      },
      units, defaultUnit: units.length > 2 ? units[2].name : 'g', defaultQty: units.length > 2 ? 1 : 100,
      basis: null, favorite: false, trusted: false, hidden: false,
      created: new Date().toISOString(), updated: new Date().toISOString(), lastUsed: null, useCount: 0
    };
  }

  // ---------- Reminders (in-app; web apps cannot schedule true background
  // notifications without a push server — see Help > Limitations) ----------
  let reminderTimer = null;
  function startReminderLoop() {
    if (reminderTimer) clearInterval(reminderTimer);
    reminderTimer = setInterval(checkReminders, 60000);
    checkReminders();
  }
  async function checkReminders() {
    const r = App.settings.reminders || {};
    if (r.backup && App.settings.lastBackupAt) {
      const days = (Date.now() - new Date(App.settings.lastBackupAt).getTime()) / 86400000;
      if (days > 14 && !sessionStorage.getItem('mp_backup_nagged')) {
        sessionStorage.setItem('mp_backup_nagged', '1');
        UI.toast('It has been a while since your last backup. Export one from More → Backup.', 5000);
      }
    }
  }

  function renderDbError(e) {
    $('#main').innerHTML = `
      <div class="card notice danger">
        <h2>Storage unavailable</h2>
        <p>MacroPilot could not open its local database. This can happen in private browsing mode or if storage permission is blocked.</p>
        <p class="small muted">${esc(e && e.message || e)}</p>
        <button class="btn btn-primary mt" onclick="location.reload()">Try again</button>
      </div>`;
  }

  window.App = App;
  window.UI = UI;
  window.VIEWS = window.VIEWS || {};
})();
