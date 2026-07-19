/* MacroPilot — views: Onboarding, Progress, More, planner, exercise, demo data. */
(function () {
  'use strict';
  const C = window.CALC, esc = UI.esc, fmtN = UI.fmtN;

  // =====================================================================
  // ONBOARDING
  // =====================================================================
  window.VIEWS.onboarding = async function (main) {
    const existing = App.profile || {};
    const d = Object.assign({
      name: '', age: 30, sex: 'female', heightCm: 168, weightKg: 80, goalWeightKg: 70,
      units: 'us', activity: 'light', steps: '', workouts: 2, workoutType: 'mixed',
      objective: 'lose', rateKgPerWeek: -0.45, dietPrefs: 'none', allergies: '',
      mealsCount: 4, exerciseCals: 'ignore',
      planningMode: 'guided', proteinStrategy: 'current', proteinPerKg: 1.8,
      fatPercent: 27, proteinManual: '', fatManual: '',
      bodyFatPct: '', waistCm: '', neckCm: '', hipCm: '',
      manualKcal: '', manualProtein: '', manualCarbs: '', manualFat: '',
      nutrients: { fiber: true, sugar: false, addedsugar: false, satfat: false, sodium: false, chol: false, potassium: false, alcohol: false },
      trackWater: true
    }, existing);
    let step = 0;

    const usW = (kg) => Math.round(C.kgToDisplay(kg, 'us'));
    const steps = [welcome, basics, body, activity, goal, prefs, targets, review];

    function render() {
      main.innerHTML = `<div style="max-width:520px;margin:0 auto">
        <div class="ob-progress" aria-label="Step ${step + 1} of ${steps.length}">${steps.map((_, i) => `<i class="${i <= step ? 'done' : ''}"></i>`).join('')}</div>
        <div data-step></div>
        <div class="ob-actions">
          ${step > 0 ? '<button class="btn" data-x="back">Back</button>' : ''}
          <button class="btn btn-primary" data-x="next">${step === steps.length - 1 ? 'Save & start' : 'Continue'}</button>
        </div>
      </div>`;
      steps[step](main.querySelector('[data-step]'));
      main.querySelector('[data-x="next"]').addEventListener('click', next);
      const back = main.querySelector('[data-x="back"]');
      if (back) back.addEventListener('click', () => { collect(); step--; render(); });
    }

    function collect() {
      for (const inp of main.querySelectorAll('[data-d]')) {
        const k = inp.dataset.d;
        if (inp.type === 'checkbox') d[k] = inp.checked;
        else d[k] = inp.value;
      }
      for (const inp of main.querySelectorAll('[data-nut]')) d.nutrients[inp.dataset.nut] = inp.checked;
      // Height / weight conversions
      const ft = main.querySelector('[data-hft]'), inch = main.querySelector('[data-hin]');
      if (ft && inch) d.heightCm = Math.round((Number(ft.value || 0) * 12 + Number(inch.value || 0)) * 2.54 * 10) / 10;
      const hcm = main.querySelector('[data-hcm]');
      if (hcm && hcm.value) d.heightCm = Number(hcm.value);
      const w = main.querySelector('[data-w]'), gw = main.querySelector('[data-gw]');
      if (w && w.value) d.weightKg = C.displayToKg(Number(w.value), d.units);
      if (gw && gw.value) d.goalWeightKg = C.displayToKg(Number(gw.value), d.units);
      const rate = main.querySelector('[data-rate]');
      if (rate) {
        const sign = d.objective === 'gain' ? 1 : d.objective === 'lose' ? -1 : 0;
        const v = Math.abs(Number(rate.value || 0));
        d.rateKgPerWeek = sign * (d.units === 'us' ? v * C.KG_PER_LB : v);
      }
    }

    function validStep() {
      if (step === 1) {
        const age = Number(d.age);
        if (!isFinite(age) || age < 13 || age > 110) { UI.toast('Enter an age between 13 and 110'); return false; }
        if (age < 18) UI.toast('Note: calorie targets are designed for adults. Under 18, please involve a parent and a healthcare provider.', 6000);
        if (!(d.heightCm > 90 && d.heightCm < 260)) { UI.toast('Check your height'); return false; }
      }
      if (step === 2) {
        if (!(d.weightKg > 25 && d.weightKg < 650)) { UI.toast('Check your current weight'); return false; }
        if (!(d.goalWeightKg > 25 && d.goalWeightKg < 650)) { UI.toast('Check your goal weight'); return false; }
      }
      return true;
    }

    function next() {
      collect();
      if (!validStep()) return;
      if (step === steps.length - 1) return save();
      step++; render();
    }

    function welcome(el) {
      el.innerHTML = `
        <h1>Welcome to MacroPilot</h1>
        <p class="muted">A private nutrition coach and food diary. A few questions set up your plan — everything can be changed later.</p>
        <div class="card"><ul style="margin:0;padding-left:20px" class="small">
          <li><strong>Private by design</strong> — all data lives on this device. No account, no cloud, no tracking.</li>
          <li><strong>Transparent</strong> — every target and recommendation shows its math.</li>
          <li><strong>Sustainable</strong> — trends over perfection. No streaks, no shame.</li>
        </ul></div>
        <p class="tiny mt">MacroPilot is an educational self-management tool, not medical advice. If you are pregnant or breastfeeding, under 18, have a history of disordered eating, diabetes, kidney disease, or a medically prescribed diet, please involve a qualified healthcare professional.</p>`;
    }
    function basics(el) {
      el.innerHTML = `
        <h1>About you</h1>
        <label class="field"><span>Display name (optional)</span><input data-d="name" value="${esc(d.name)}"></label>
        <label class="field"><span>Units</span><select data-d="units"><option value="us" ${d.units === 'us' ? 'selected' : ''}>US (lb, ft/in, fl oz)</option><option value="metric" ${d.units === 'metric' ? 'selected' : ''}>Metric (kg, cm, ml)</option></select></label>
        <label class="field"><span>Age</span><input inputmode="numeric" data-d="age" value="${d.age}"></label>
        <label class="field"><span>Sex used for metabolic calculation</span>
          <select data-d="sex"><option value="female" ${d.sex === 'female' ? 'selected' : ''}>Female</option><option value="male" ${d.sex === 'male' ? 'selected' : ''}>Male</option></select>
          <p class="hint">Resting-energy formulas were developed from male/female physiology data. Pick whichever best matches your hormonal physiology — it only affects the calorie estimate (~5%), and you can override everything manually.</p></label>
        <div data-height></div>`;
      const h = el.querySelector('[data-height]');
      function renderHeight() {
        if (el.querySelector('[data-d="units"]').value === 'us') {
          const totalIn = d.heightCm / 2.54;
          h.innerHTML = `<div class="field-pair">
            <label class="field"><span>Height (ft)</span><input inputmode="numeric" data-hft value="${Math.floor(totalIn / 12)}"></label>
            <label class="field"><span>(in)</span><input inputmode="decimal" data-hin value="${Math.round(totalIn % 12)}"></label></div>`;
        } else {
          h.innerHTML = `<label class="field"><span>Height (cm)</span><input inputmode="decimal" data-hcm value="${Math.round(d.heightCm)}"></label>`;
        }
      }
      el.querySelector('[data-d="units"]').addEventListener('change', (e) => { d.units = e.target.value; renderHeight(); });
      renderHeight();
    }
    function body(el) {
      const u = d.units, wu = C.weightUnitLabel(u);
      el.innerHTML = `
        <h1>Weight</h1>
        <div class="field-pair">
          <label class="field"><span>Current weight (${wu})</span><input inputmode="decimal" data-w value="${fmtN(C.kgToDisplay(d.weightKg, u), 1).replace(',', '')}"></label>
          <label class="field"><span>Goal weight (${wu})</span><input inputmode="decimal" data-gw value="${fmtN(C.kgToDisplay(d.goalWeightKg, u), 1).replace(',', '')}"></label>
        </div>
        <details><summary>Optional body measurements</summary>
          <label class="field"><span>Body fat % (if known)</span><input inputmode="decimal" data-d="bodyFatPct" value="${d.bodyFatPct}"></label>
          ${[['waistCm', 'Waist'], ['neckCm', 'Neck'], ['hipCm', 'Hips']].map(([k, l]) => `<label class="field"><span>${l} (${u === 'us' ? 'in' : 'cm'})</span><input inputmode="decimal" data-d="${k}" value="${d[k]}"></label>`).join('')}
          <p class="hint">These are optional and only used to enrich your progress tracking.</p>
        </details>`;
    }
    function activity(el) {
      el.innerHTML = `
        <h1>Activity</h1>
        <label class="field"><span>Typical daily activity (outside workouts)</span>
        <select data-d="activity">${Object.entries(C.ACTIVITY).map(([k, v]) => `<option value="${k}" ${d.activity === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
        <label class="field"><span>Average daily steps (optional)</span><input inputmode="numeric" data-d="steps" value="${d.steps}"></label>
        <div class="field-pair">
          <label class="field"><span>Workouts per week</span><input inputmode="numeric" data-d="workouts" value="${d.workouts}"></label>
          <label class="field"><span>Mostly</span><select data-d="workoutType">${[['strength', 'Strength'], ['cardio', 'Cardio'], ['mixed', 'Mixed'], ['none', 'None']].map(([k, l]) => `<option value="${k}" ${d.workoutType === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>Exercise calories</span>
          <select data-d="exerciseCals">
            <option value="ignore" ${d.exerciseCals === 'ignore' ? 'selected' : ''}>Don't add exercise calories back (recommended)</option>
            <option value="percent" ${d.exerciseCals === 'percent' ? 'selected' : ''}>Add back 50% of logged exercise</option>
            <option value="all" ${d.exerciseCals === 'all' ? 'selected' : ''}>Add back all logged exercise</option>
            <option value="adaptive" ${d.exerciseCals === 'adaptive' ? 'selected' : ''}>Let adaptive coaching absorb activity over time</option>
          </select>
          <p class="hint">Your activity level above already includes regular exercise, so also eating back workout calories risks double counting. Estimates from any tracker are rough.</p></label>`;
    }
    function goal(el) {
      const u = d.units;
      const rateDisp = Math.abs(u === 'us' ? d.rateKgPerWeek / C.KG_PER_LB : d.rateKgPerWeek) || (u === 'us' ? 1 : 0.45);
      el.innerHTML = `
        <h1>Your goal</h1>
        <label class="field"><span>Primary objective</span>
        <select data-d="objective">${[['lose', 'Lose fat'], ['maintain', 'Maintain weight'], ['gain', 'Gain weight'], ['recomp', 'Recomposition (maintain weight, build muscle)'], ['track', 'Track nutrition only']].map(([k, l]) => `<option value="${k}" ${d.objective === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div data-rate-wrap class="${['lose', 'gain'].includes(d.objective) ? '' : 'hidden'}">
          <label class="field"><span>Desired rate (${u === 'us' ? 'lb' : 'kg'} per week)</span>
          <input inputmode="decimal" data-rate value="${fmtN(rateDisp, 2).replace(',', '')}">
          <p class="hint">Sustainable fat loss is usually 0.5–1% of body weight per week (${fmtN(C.kgToDisplay(d.weightKg * 0.005, u), 1)}–${fmtN(C.kgToDisplay(d.weightKg * 0.01, u), 1)} ${C.weightUnitLabel(u)}/wk for you). Faster is harder to sustain and costs more muscle.</p></label>
        </div>
        <label class="field"><span>Planning mode</span>
          <select data-d="planningMode">
            <option value="guided" ${d.planningMode === 'guided' ? 'selected' : ''}>Guided — MacroPilot calculates targets for me</option>
            <option value="collab" ${d.planningMode === 'collab' ? 'selected' : ''}>Collaborative — recommend, but I can tweak</option>
            <option value="manual" ${d.planningMode === 'manual' ? 'selected' : ''}>Manual — I'll enter my own targets</option>
          </select></label>`;
      el.querySelector('[data-d="objective"]').addEventListener('change', (e) => {
        d.objective = e.target.value;
        el.querySelector('[data-rate-wrap]').classList.toggle('hidden', !['lose', 'gain'].includes(d.objective));
      });
    }
    function prefs(el) {
      el.innerHTML = `
        <h1>Preferences</h1>
        <label class="field"><span>Dietary preference</span>
        <select data-d="dietPrefs">${[['none', 'No specific preference'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['pescatarian', 'Pescatarian'], ['lowcarb', 'Lower carb'], ['mediterranean', 'Mediterranean']].map(([k, l]) => `<option value="${k}" ${d.dietPrefs === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Allergies / foods to avoid (comma separated)</span><input data-d="allergies" value="${esc(d.allergies)}" placeholder="e.g. peanuts, shellfish"></label>
        <label class="field"><span>Meals & snacks per day</span>
        <select data-d="mealsCount">${[3, 4, 5, 6].map((n) => `<option value="${n}" ${Number(d.mealsCount) === n ? 'selected' : ''}>${n} sections</option>`).join('')}</select>
        <p class="hint">You can rename, add, and reorder diary sections anytime in Settings.</p></label>
        <fieldset><legend>Track beyond calories & macros</legend>
          ${UI.NUTRIENT_DEFS.map((n) => `<label class="check"><input type="checkbox" data-nut="${n.key}" ${d.nutrients[n.key] ? 'checked' : ''}><span>${n.label}</span></label>`).join('')}
          <label class="check"><input type="checkbox" data-d="trackWater" ${d.trackWater ? 'checked' : ''}><span>Water</span></label>
        </fieldset>`;
    }
    function targets(el) {
      const plan = C.buildPlan(d);
      const manual = d.planningMode === 'manual';
      el.innerHTML = `
        <h1>${manual ? 'Your targets' : 'Recommended targets'}</h1>
        ${!manual ? `<div class="card">
          <table class="data"><tbody>
            <tr><td>Resting energy (Mifflin-St Jeor)</td><td class="num">${fmtN(plan.bmr)} kcal</td></tr>
            <tr><td>Activity multiplier</td><td class="num">× ${plan.activityMult}</td></tr>
            <tr><td>Estimated daily expenditure</td><td class="num">${fmtN(plan.tdee)} kcal</td></tr>
            <tr><td>Planned ${plan.dailyDelta <= 0 ? 'deficit' : 'surplus'}</td><td class="num">${plan.dailyDelta >= 0 ? '+' : ''}${fmtN(plan.dailyDelta)} kcal/day</td></tr>
            <tr><td><strong>Daily calorie target</strong></td><td class="num"><strong>${fmtN(plan.kcalTarget)} kcal</strong></td></tr>
            <tr><td>Expected rate</td><td class="num">${plan.weeklyRateKg === 0 ? 'maintain' : `${fmtN(Math.abs(d.units === 'us' ? plan.weeklyRateLb : plan.weeklyRateKg), 2)} ${d.units === 'us' ? 'lb' : 'kg'}/wk ${plan.weeklyRateKg < 0 ? 'loss' : 'gain'}`}</td></tr>
          </tbody></table>
          <p class="tiny">This is an estimate with real uncertainty (±10% or more is common). After 2–3 weeks of logging, the weekly check-in measures your actual maintenance from your own data and suggests adjustments.</p>
        </div>` : ''}
        ${plan.warnings.map((w) => `<p class="notice mt">${esc(w)}</p>`).join('')}
        ${!manual ? `<h3>Protein strategy</h3>
        <label class="field"><span>Base protein on</span>
        <select data-d="proteinStrategy">
          <option value="current" ${d.proteinStrategy === 'current' ? 'selected' : ''}>Current body weight (${fmtN(C.proteinGrams(Object.assign({}, d, { proteinStrategy: 'current' })))} g)</option>
          <option value="goal" ${d.proteinStrategy === 'goal' ? 'selected' : ''}>Goal body weight (${fmtN(C.proteinGrams(Object.assign({}, d, { proteinStrategy: 'goal' })))} g)</option>
          ${d.bodyFatPct ? `<option value="lbm" ${d.proteinStrategy === 'lbm' ? 'selected' : ''}>Lean body mass (${fmtN(C.proteinGrams(Object.assign({}, d, { proteinStrategy: 'lbm' })))} g)</option>` : ''}
          <option value="manual" ${d.proteinStrategy === 'manual' ? 'selected' : ''}>Manual grams</option>
        </select>
        <p class="hint">Protein supports satiety and lean-mass retention. 1.6–2.2 g/kg (0.7–1 g/lb) of body weight is a well-supported range.</p></label>
        <div data-pm class="${d.proteinStrategy === 'manual' ? '' : 'hidden'}"><label class="field"><span>Protein (g/day)</span><input inputmode="numeric" data-d="proteinManual" value="${d.proteinManual || plan.protein}"></label></div>
        <label class="field"><span>Fat (% of calories)</span><input inputmode="numeric" data-d="fatPercent" value="${d.fatPercent}">
        <p class="hint">20–35% works for most people; a minimum is enforced for hormonal health. Carbs get the remaining calories.</p></label>
        <div class="card card-tint"><strong>Resulting macros:</strong> <span data-macro-preview>P ${plan.protein} g · C ${plan.carbs} g · F ${plan.fat} g</span></div>`
        : `<div class="field-pair">
            <label class="field"><span>Calories/day</span><input inputmode="numeric" data-d="manualKcal" value="${d.manualKcal || plan.kcalTarget}"></label>
            <label class="field"><span>Protein (g)</span><input inputmode="numeric" data-d="manualProtein" value="${d.manualProtein || plan.protein}"></label>
          </div>
          <div class="field-pair">
            <label class="field"><span>Carbs (g)</span><input inputmode="numeric" data-d="manualCarbs" value="${d.manualCarbs || plan.carbs}"></label>
            <label class="field"><span>Fat (g)</span><input inputmode="numeric" data-d="manualFat" value="${d.manualFat || plan.fat}"></label>
          </div>
          <p class="tiny" data-macro-check></p>`}`;
      el.addEventListener('input', () => {
        collect();
        if (manual) {
          const mk = C.kcalFromMacros(Number(d.manualProtein), Number(d.manualCarbs), Number(d.manualFat));
          const ck = el.querySelector('[data-macro-check]');
          if (ck) ck.textContent = `Macros compute to ${fmtN(mk)} kcal${d.manualKcal ? ` vs your ${fmtN(Number(d.manualKcal))} kcal target` : ''}. Small gaps are fine.`;
        } else {
          const p2 = C.buildPlan(d);
          const pv = el.querySelector('[data-macro-preview]');
          if (pv) pv.textContent = `P ${p2.protein} g · C ${p2.carbs} g · F ${p2.fat} g`;
          const pm = el.querySelector('[data-pm]');
          if (pm) pm.classList.toggle('hidden', d.proteinStrategy !== 'manual');
        }
      });
    }
    function review(el) {
      const plan = finalPlan();
      const u = d.units;
      el.innerHTML = `
        <h1>Review</h1>
        <div class="card"><table class="data"><tbody>
          <tr><td>Profile</td><td class="num">${d.sex === 'male' ? 'M' : 'F'} · ${d.age} · ${fmtN(C.cmToDisplay(d.heightCm, u), 0)} ${u === 'us' ? 'in' : 'cm'} · ${UI.weight(d.weightKg, 0)}</td></tr>
          <tr><td>Goal</td><td class="num">${{ lose: 'Lose fat', maintain: 'Maintain', gain: 'Gain', recomp: 'Recomposition', track: 'Track only' }[d.objective]} → ${UI.weight(d.goalWeightKg, 0)}</td></tr>
          <tr><td>Calories</td><td class="num"><strong>${fmtN(plan.kcalTarget)} kcal/day</strong></td></tr>
          <tr><td>Protein / Carbs / Fat</td><td class="num">${plan.protein} / ${plan.carbs} / ${plan.fat} g</td></tr>
          <tr><td>Mode</td><td class="num">${{ guided: 'Guided', collab: 'Collaborative', manual: 'Manual' }[d.planningMode]}</td></tr>
        </tbody></table></div>
        <p class="muted small mt">Every one of these settings can be changed later under More → Profile & plan. Nothing here is a commitment — it's a starting point the app refines with your real data.</p>`;
    }

    function finalPlan() {
      if (d.planningMode === 'manual' && d.manualKcal) {
        return {
          bmr: C.tdee(d).bmr, activityMult: C.tdee(d).mult, tdee: C.tdee(d).tdee,
          dailyDelta: Number(d.manualKcal) - C.tdee(d).tdee,
          kcalTarget: Number(d.manualKcal),
          protein: Number(d.manualProtein) || 0, carbs: Number(d.manualCarbs) || 0, fat: Number(d.manualFat) || 0,
          weeklyRateKg: d.rateKgPerWeek, warnings: []
        };
      }
      return C.buildPlan(d);
    }

    async function save() {
      const plan = finalPlan();
      const profile = {
        name: d.name.trim(), age: Number(d.age), sex: d.sex,
        heightCm: d.heightCm, weightKg: d.weightKg, goalWeightKg: d.goalWeightKg,
        activity: d.activity, steps: d.steps ? Number(d.steps) : null,
        workouts: Number(d.workouts) || 0, workoutType: d.workoutType,
        objective: d.objective, rateKgPerWeek: ['lose', 'gain'].includes(d.objective) ? d.rateKgPerWeek : 0,
        dietPrefs: d.dietPrefs, allergies: d.allergies.split(',').map((s) => s.trim()).filter(Boolean),
        planningMode: d.planningMode, proteinStrategy: d.proteinStrategy,
        proteinPerKg: d.proteinPerKg, proteinManual: d.proteinManual ? Number(d.proteinManual) : null,
        fatPercent: Number(d.fatPercent) || 27,
        bodyFatPct: d.bodyFatPct ? Number(d.bodyFatPct) : null,
        plan: {
          bmr: plan.bmr, activityMult: plan.activityMult, tdee: plan.tdee,
          kcalTarget: plan.kcalTarget, protein: plan.protein, carbs: plan.carbs, fat: plan.fat,
          weekdayKcal: (existing.plan && existing.plan.weekdayKcal) || {}
        },
        onboarded: true,
        createdAt: existing.createdAt || new Date().toISOString(),
        updated: new Date().toISOString()
      };
      App.profile = profile;
      await App.saveProfile();
      App.settings.units = d.units;
      App.settings.exerciseCals = d.exerciseCals;
      App.settings.nutrients = d.nutrients;
      App.settings.trackWater = !!d.trackWater;
      const count = Number(d.mealsCount);
      const base = [
        { id: 'breakfast', label: 'Breakfast' }, { id: 'lunch', label: 'Lunch' },
        { id: 'dinner', label: 'Dinner' }, { id: 'snack', label: 'Snacks' },
        { id: 'snack2', label: 'Morning snack' }, { id: 'snack3', label: 'Evening snack' }
      ];
      App.settings.mealNames = count === 3 ? base.slice(0, 3) : base.slice(0, Math.min(count, 6));
      await App.saveSettings();
      const hist = (await DB.kvGet('targetHistory')) || [];
      hist.push({ at: new Date().toISOString(), kcal: plan.kcalTarget, protein: plan.protein, carbs: plan.carbs, fat: plan.fat, reason: existing.onboarded ? 'Plan revised via onboarding' : 'Initial plan from onboarding' });
      await DB.kvSet('targetHistory', hist);
      // Initial measurements
      const today = C.todayISO();
      const mAdd = async (type, cm) => {
        if (!cm) return;
        const v = d.units === 'us' ? Number(cm) * 2.54 : Number(cm);
        if (isFinite(v) && v > 0) await DB.put('measurements', { id: UI.uid('ms'), date: today, type, valueCm: v, created: new Date().toISOString() });
      };
      await mAdd('waist', d.waistCm); await mAdd('neck', d.neckCm); await mAdd('hips', d.hipCm);
      if (!(await DB.byIndex('weights', 'date', today)).length) {
        await DB.put('weights', { id: UI.uid('wt'), date: today, weightKg: d.weightKg, note: 'Starting weight', created: new Date().toISOString() });
      }
      UI.toast('Plan saved — welcome aboard!');
      UI.go('today');
    }

    render();
  };

  // =====================================================================
  // PROGRESS
  // =====================================================================
  window.VIEWS.progress = async function (main, params) {
    let tab = params.tab || 'trends';
    main.innerHTML = `
      <h1>Progress</h1>
      <div class="seg" role="group" aria-label="Progress sections" style="margin-bottom:12px">
        ${[['trends', 'Trends'], ['body', 'Body'], ['insights', 'Insights'], ['coach', 'Coach']].map(([id, l]) => `<button data-tab="${id}" aria-pressed="${tab === id}">${l}</button>`).join('')}
      </div>
      <div data-body></div>`;
    let bodyEl = main.querySelector('[data-body]');
    main.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; main.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b === t)); renderTab(); }
    });
    async function renderTab() {
      // Fresh node each time so per-tab listeners don't stack across switches.
      const fresh = bodyEl.cloneNode(false);
      bodyEl.parentNode.replaceChild(fresh, bodyEl);
      bodyEl = fresh;
      bodyEl.innerHTML = '<p class="empty">Loading…</p>';
      if (tab === 'trends') await renderTrends(bodyEl);
      if (tab === 'body') await renderBody(bodyEl);
      if (tab === 'insights') await renderInsights(bodyEl);
      if (tab === 'coach') await renderCoach(bodyEl);
    }
    await renderTab();
  };

  const RANGES = [['7', '7d'], ['30', '30d'], ['90', '90d'], ['180', '6m'], ['365', '1y'], ['all', 'All']];

  async function renderTrends(el) {
    let range = localStorage.getItem('mp_chart_range') || '90';
    const u = App.settings.units;
    el.innerHTML = `
      <div class="chiprow" role="group" aria-label="Date range">${RANGES.map(([v, l]) => `<button class="chip" data-range="${v}" aria-pressed="${range === v}">${l}</button>`).join('')}
        <button class="chip" data-yzero aria-pressed="${App.settings.chartYZero}">y=0</button></div>
      <div class="card chart-card"><h3 style="margin-top:0">Weight & trend</h3><div data-c="weight"></div></div>
      <div class="card chart-card"><h3 style="margin-top:0">Weekly rate of change</h3><div data-c="rate"></div></div>
      <div class="card chart-card"><h3 style="margin-top:0">Daily calories</h3><div data-c="kcal"></div></div>
      <div class="card chart-card"><h3 style="margin-top:0">Protein consistency (last 14 days)</h3><div data-c="protein"></div></div>`;
    async function draw() {
      const weights = await App.weightsAll();
      const cutoff = range === 'all' ? '0000' : C.addDays(C.todayISO(), -Number(range));
      const w = weights.filter((x) => x.date >= cutoff);
      const trend = C.trendSeries(weights, App.settings.ewmaAlpha).filter((x) => x.date >= cutoff);
      const wFmt = (v) => fmtN(C.kgToDisplay(v, u), 1);
      const goal = App.profile ? App.profile.goalWeightKg : null;
      const series = [
        { name: 'Scale', color: 'var(--text-3)', points: w.map((x) => ({ x: x.date, y: x.weightKg })), width: 1.2, dots: true },
        { name: 'Trend', color: 'var(--accent)', points: trend.map((x) => ({ x: x.date, y: x.trendKg })), area: true }
      ];
      if (goal && w.length) series.push({ name: 'Goal', color: 'var(--good)', dashed: true, points: [{ x: w[0].date, y: goal }, { x: w[w.length - 1].date, y: goal }] });
      CHARTS.lineChart(el.querySelector('[data-c="weight"]'), series, {
        yZero: App.settings.chartYZero, yFmt: wFmt,
        summary: trend.length >= 2 ? `Trend moved from ${wFmt(trend[0].trendKg)} to ${wFmt(trend[trend.length - 1].trendKg)} ${C.weightUnitLabel(u)} over this period.` : 'Log weigh-ins to see your trend.'
      });
      // Weekly rate
      if (trend.length >= 8) {
        const ratePts = [];
        for (let i = 7; i < trend.length; i++) {
          const dtDays = (new Date(trend[i].date) - new Date(trend[i - 7].date)) / 86400000;
          if (dtDays > 0) ratePts.push({ x: trend[i].date, y: C.kgToDisplay((trend[i].trendKg - trend[i - 7].trendKg) / dtDays * 7, u) });
        }
        const target = C.kgToDisplay((App.profile && App.profile.rateKgPerWeek) || 0, u);
        CHARTS.lineChart(el.querySelector('[data-c="rate"]'), [
          { name: 'Observed', color: 'var(--protein)', points: ratePts },
          { name: 'Target', color: 'var(--good)', dashed: true, points: ratePts.length ? [{ x: ratePts[0].x, y: target }, { x: ratePts[ratePts.length - 1].x, y: target }] : [] }
        ], { yFmt: (v) => fmtN(v, 1), summary: `Rate of change per week in ${C.weightUnitLabel(u)}. Negative = losing.` });
      } else el.querySelector('[data-c="rate"]').innerHTML = '<p class="empty">Needs about 2 weeks of weigh-ins.</p>';
      // Calories
      const kcalPts = [];
      const days = Math.min(range === 'all' ? 365 : Number(range), 365);
      for (let i = days - 1; i >= 0; i--) {
        const date = C.addDays(C.todayISO(), -i);
        const t = App.dayTotals(await App.entriesFor(date));
        if (t.kcal > 0) kcalPts.push({ x: date, y: Math.round(t.kcal) });
      }
      const target = App.profile ? App.profile.plan.kcalTarget : 0;
      CHARTS.lineChart(el.querySelector('[data-c="kcal"]'), [
        { name: 'Intake', color: 'var(--fat)', points: kcalPts, dots: kcalPts.length < 60 },
        { name: 'Target', color: 'var(--good)', dashed: true, points: kcalPts.length ? [{ x: kcalPts[0].x, y: target }, { x: kcalPts[kcalPts.length - 1].x, y: target }] : [] }
      ], { yZero: true, summary: kcalPts.length ? `Logged intake vs your ${fmtN(target)} kcal target.` : 'Log food to see intake here.' });
      // Protein bars
      const pPts = [];
      for (let i = 13; i >= 0; i--) {
        const date = C.addDays(C.todayISO(), -i);
        const t = App.dayTotals(await App.entriesFor(date));
        pPts.push({ label: C.fmtDate(date, 'short').split(' ')[1], value: Math.round(t.protein), faded: t.kcal === 0 });
      }
      CHARTS.weekBars(el.querySelector('[data-c="protein"]'), pPts, {
        refLine: App.profile ? App.profile.plan.protein : 0, refLabel: 'target',
        summary: 'Daily protein grams vs target.'
      });
    }
    el.addEventListener('click', async (e) => {
      const r = e.target.closest('[data-range]');
      if (r) {
        range = r.dataset.range; localStorage.setItem('mp_chart_range', range);
        el.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', b === r));
        await draw(); return;
      }
      if (e.target.closest('[data-yzero]')) {
        App.settings.chartYZero = !App.settings.chartYZero;
        await App.saveSettings();
        e.target.closest('[data-yzero]').setAttribute('aria-pressed', App.settings.chartYZero);
        await draw();
      }
    });
    await draw();
  }

  const MEAS_TYPES = [['waist', 'Waist'], ['neck', 'Neck'], ['hips', 'Hips'], ['chest', 'Chest'], ['arms', 'Arms'], ['thighs', 'Thighs'], ['bodyfat', 'Body fat %']];

  async function renderBody(el) {
    const weights = (await App.weightsAll()).slice().reverse();
    const meas = (await DB.all('measurements')).sort((a, b) => b.date.localeCompare(a.date));
    const acts = (await DB.all('activities')).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
    const u = App.settings.units;
    el.innerHTML = `
      <div class="card">
        <div class="spread"><h3 style="margin:0">Weigh-ins</h3><button class="btn btn-sm btn-primary" data-x="addw">Log weight</button></div>
        <ul class="list">${weights.slice(0, 10).map((w) => `<li><button class="item-row" data-w="${w.id}">
          <span class="grow">${C.fmtDate(w.date, 'dow')}${w.note ? `<span class="sub">${esc(w.note)}</span>` : ''}</span>
          <span class="kcal">${UI.weight(w.weightKg)}</span></button></li>`).join('') || '<li><p class="tiny" style="padding:8px 0">No weigh-ins yet.</p></li>'}
        </ul>
        ${weights.length > 10 ? `<p class="tiny">Showing latest 10 of ${weights.length}. Export all via More → CSV.</p>` : ''}
      </div>
      <div class="card">
        <div class="spread"><h3 style="margin:0">Measurements</h3><button class="btn btn-sm" data-x="addm">Add</button></div>
        <ul class="list">${meas.slice(0, 12).map((mm) => `<li><button class="item-row" data-m="${mm.id}">
          <span class="grow">${(MEAS_TYPES.find(([k]) => k === mm.type) || [0, mm.type])[1]}<span class="sub">${C.fmtDate(mm.date, 'short')}</span></span>
          <span class="kcal">${mm.type === 'bodyfat' ? fmtN(mm.valueCm, 1) + '%' : fmtN(C.cmToDisplay(mm.valueCm, u), 1) + (u === 'us' ? ' in' : ' cm')}</span></button></li>`).join('') || '<li><p class="tiny" style="padding:8px 0">Waist, hips, and other tape measurements often show progress the scale hides.</p></li>'}
        </ul>
      </div>
      <div class="card">
        <div class="spread"><h3 style="margin:0">Exercise & activity</h3><button class="btn btn-sm" data-x="addact">Log activity</button></div>
        <ul class="list">${acts.map((a) => `<li><button class="item-row" data-a="${a.id}">
          <span class="grow">${esc(a.type === 'steps' ? fmtN(a.steps) + ' steps' : (a.name || a.type))}<span class="sub">${C.fmtDate(a.date, 'short')}${a.minutes ? ' · ' + a.minutes + ' min' : ''}</span></span>
          <span class="kcal">${a.kcal ? '~' + fmtN(a.kcal) + ' kcal' : ''}</span></button></li>`).join('') || '<li><p class="tiny" style="padding:8px 0">No activity logged. Exercise-calorie estimates are rough — see Settings for how they are used.</p></li>'}
        </ul>
      </div>
      <div class="card chart-card"><h3 style="margin-top:0">Measurement change</h3><div data-mchart></div></div>`;
    // measurement chart: waist over time if present
    const byType = {};
    for (const mm of meas) { (byType[mm.type] = byType[mm.type] || []).push(mm); }
    const chartType = Object.keys(byType).sort((a, b) => byType[b].length - byType[a].length)[0];
    if (chartType && byType[chartType].length >= 2) {
      const pts = byType[chartType].slice().sort((a, b) => a.date.localeCompare(b.date))
        .map((mm) => ({ x: mm.date, y: chartType === 'bodyfat' ? mm.valueCm : C.cmToDisplay(mm.valueCm, u) }));
      CHARTS.lineChart(el.querySelector('[data-mchart]'), [{ name: (MEAS_TYPES.find(([k]) => k === chartType) || [])[1], color: 'var(--carbs)', points: pts, dots: true }],
        { yFmt: (v) => fmtN(v, 1), summary: `${(MEAS_TYPES.find(([k]) => k === chartType) || [])[1]} over time.` });
    } else el.querySelector('[data-mchart]').innerHTML = '<p class="empty">Add the same measurement on a few different dates to see a chart.</p>';

    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-x="addw"]')) return UI.weighSheet();
      if (e.target.closest('[data-x="addm"]')) return measSheet();
      if (e.target.closest('[data-x="addact"]')) return UI.exerciseSheet();
      const wBtn = e.target.closest('[data-w]');
      if (wBtn) return UI.weighSheet(await DB.get('weights', wBtn.dataset.w));
      const mBtn = e.target.closest('[data-m]');
      if (mBtn) return measSheet(await DB.get('measurements', mBtn.dataset.m));
      const aBtn = e.target.closest('[data-a]');
      if (aBtn) return UI.exerciseSheet(await DB.get('activities', aBtn.dataset.a));
    });
  }

  function measSheet(existing) {
    const u = App.settings.units;
    const s = UI.sheet(`
      <h2>${existing ? 'Edit measurement' : 'Add measurement'}</h2>
      <div class="field-pair">
        <label class="field"><span>Type</span><select data-k="type">${MEAS_TYPES.map(([k, l]) => `<option value="${k}" ${existing && existing.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Value <span data-unitlbl>(${u === 'us' ? 'in' : 'cm'})</span></span><input inputmode="decimal" data-k="v" value="${existing ? (existing.type === 'bodyfat' ? existing.valueCm : fmtN(C.cmToDisplay(existing.valueCm, u), 1).replace(',', '')) : ''}"></label>
      </div>
      <label class="field"><span>Date</span><input type="date" data-k="d" value="${existing ? existing.date : C.todayISO()}"></label>
      <div class="ob-actions">${existing ? '<button class="btn btn-danger" data-x="del">Delete</button>' : ''}<button class="btn btn-primary" data-x="save">Save</button></div>`,
      { label: 'Measurement' });
    const typeSel = s.root.querySelector('[data-k="type"]');
    typeSel.addEventListener('change', () => {
      s.root.querySelector('[data-unitlbl]').textContent = typeSel.value === 'bodyfat' ? '(%)' : (u === 'us' ? '(in)' : '(cm)');
    });
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'del') {
        const rec = await DB.softDelete('measurements', existing.id);
        s.close(); UI.refresh(); if (rec) UI.undoToast('Measurement deleted', rec.trashId);
        return;
      }
      const v = Number(s.root.querySelector('[data-k="v"]').value);
      const type = typeSel.value;
      if (!isFinite(v) || v <= 0 || v > (type === 'bodyfat' ? 75 : 500)) return UI.toast('Check the value');
      const rec = existing || { id: UI.uid('ms'), created: new Date().toISOString() };
      rec.type = type;
      rec.valueCm = type === 'bodyfat' ? v : (u === 'us' ? v * 2.54 : v);
      rec.date = s.root.querySelector('[data-k="d"]').value;
      rec.updated = new Date().toISOString();
      await DB.put('measurements', rec);
      s.close(); UI.refresh(); UI.toast('Saved');
    });
  }

  UI.exerciseSheet = function (existing) {
    const types = [['strength', 'Strength training'], ['walking', 'Walking'], ['running', 'Running'], ['cycling', 'Cycling'], ['swimming', 'Swimming'], ['class', 'Class'], ['sports', 'Sports'], ['custom', 'Other'], ['steps', 'Steps (daily total)']];
    const s = UI.sheet(`
      <h2>${existing ? 'Edit activity' : 'Log activity'}</h2>
      <label class="field"><span>Type</span><select data-k="type">${types.map(([k, l]) => `<option value="${k}" ${existing && existing.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div data-dur>
        <div class="field-pair">
          <label class="field"><span>Minutes</span><input inputmode="numeric" data-k="min" value="${existing ? existing.minutes || '' : ''}"></label>
          <label class="field"><span>Calories (optional override)</span><input inputmode="numeric" data-k="kcal" value="${existing ? existing.kcal || '' : ''}"></label>
        </div>
        <p class="tiny" data-est></p>
      </div>
      <div data-steps class="hidden"><label class="field"><span>Step count</span><input inputmode="numeric" data-k="steps" value="${existing ? existing.steps || '' : ''}"></label></div>
      <label class="field"><span>Name / note</span><input data-k="name" value="${esc(existing ? existing.name || '' : '')}" placeholder="Optional"></label>
      <label class="field"><span>Date</span><input type="date" data-k="d" value="${existing ? existing.date : C.todayISO()}"></label>
      <div class="ob-actions">${existing ? '<button class="btn btn-danger" data-x="del">Delete</button>' : ''}<button class="btn btn-primary" data-x="save">Save</button></div>`,
      { label: 'Activity' });
    function upd() {
      const type = s.root.querySelector('[data-k="type"]').value;
      s.root.querySelector('[data-dur]').classList.toggle('hidden', type === 'steps');
      s.root.querySelector('[data-steps]').classList.toggle('hidden', type !== 'steps');
      const min = Number(s.root.querySelector('[data-k="min"]').value);
      if (type !== 'steps' && isFinite(min) && min > 0 && App.profile) {
        s.root.querySelector('[data-est]').textContent = `Estimated ~${C.exerciseKcal(type, min, App.profile.weightKg)} kcal (MET-based estimate — real burn varies a lot).`;
      } else s.root.querySelector('[data-est]').textContent = '';
    }
    s.root.addEventListener('input', upd); upd();
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'del') {
        const rec = await DB.softDelete('activities', existing.id);
        s.close(); UI.refresh(); if (rec) UI.undoToast('Activity deleted', rec.trashId);
        return;
      }
      const type = s.root.querySelector('[data-k="type"]').value;
      const rec = existing || { id: UI.uid('ac'), created: new Date().toISOString() };
      rec.type = type;
      rec.date = s.root.querySelector('[data-k="d"]').value;
      rec.name = s.root.querySelector('[data-k="name"]').value;
      if (type === 'steps') {
        const st = Number(s.root.querySelector('[data-k="steps"]').value);
        if (!isFinite(st) || st < 0 || st > 200000) return UI.toast('Check the step count');
        rec.steps = st; rec.minutes = 0; rec.kcal = 0;
      } else {
        const min = Number(s.root.querySelector('[data-k="min"]').value);
        if (!isFinite(min) || min <= 0 || min > 1440) return UI.toast('Enter minutes (1–1440)');
        rec.minutes = min;
        const ovr = Number(s.root.querySelector('[data-k="kcal"]').value);
        rec.kcal = isFinite(ovr) && ovr > 0 ? Math.round(ovr) : (App.profile ? C.exerciseKcal(type, min, App.profile.weightKg) : 0);
        rec.kcalEstimated = !(isFinite(ovr) && ovr > 0);
      }
      rec.updated = new Date().toISOString();
      await DB.put('activities', rec);
      s.close(); UI.refresh(); UI.toast('Activity saved');
    });
  };

  // ---------- Insights ----------
  async function renderInsights(el) {
    const today = C.todayISO();
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const date = C.addDays(today, -i);
      const entries = await App.entriesFor(date);
      const t = App.dayTotals(entries);
      days.push({ date, t, entries, logged: t.kcal > 0 });
    }
    const logged = days.filter((x) => x.logged);
    const plan = App.profile ? App.profile.plan : { kcalTarget: 2000, protein: 100 };

    if (logged.length < 5) {
      el.innerHTML = `<p class="empty">Insights need at least 5 logged days in the last 30.<br>You have ${logged.length} — keep logging and this fills in.</p>`;
      return;
    }
    const avg = (f) => logged.reduce((s, x) => s + f(x), 0) / logged.length;
    const avgKcal = avg((x) => x.t.kcal), avgP = avg((x) => x.t.protein), avgC = avg((x) => x.t.carbs), avgF = avg((x) => x.t.fat), avgFib = avg((x) => x.t.fiber);
    const protHit = logged.filter((x) => x.t.protein >= plan.protein * 0.9).length;
    const inRange = logged.filter((x) => Math.abs(x.t.kcal - plan.kcalTarget) <= plan.kcalTarget * 0.1).length;

    // Frequency + protein-per-calorie
    const freq = {};
    for (const dRow of logged) for (const e of dRow.entries) {
      if ((e.status || 'eaten') !== 'eaten') continue;
      const key = e.name;
      freq[key] = freq[key] || { name: e.name, count: 0, kcal: 0, protein: 0 };
      freq[key].count++; freq[key].kcal += e.nutrients.kcal; freq[key].protein += e.nutrients.protein;
    }
    const topFoods = Object.values(freq).sort((a, b) => b.count - a.count).slice(0, 6);
    const protEff = Object.values(freq).filter((x) => x.kcal > 100 * x.count / 2)
      .map((x) => ({ ...x, eff: x.protein / Math.max(1, x.kcal) * 100 }))
      .sort((a, b) => b.eff - a.eff).slice(0, 5);
    const bigItems = Object.values(freq).filter((x) => x.count >= 2).sort((a, b) => b.kcal / b.count - a.kcal / a.count).slice(0, 5);

    // Weekday vs weekend
    const wd = logged.filter((x) => ![0, 6].includes(new Date(x.date + 'T12:00').getDay()));
    const we = logged.filter((x) => [0, 6].includes(new Date(x.date + 'T12:00').getDay()));
    const wdAvg = wd.length ? wd.reduce((s, x) => s + x.t.kcal, 0) / wd.length : 0;
    const weAvg = we.length ? we.reduce((s, x) => s + x.t.kcal, 0) / we.length : 0;

    // Meal averages
    const mealAvg = App.mealSections().map((sec) => {
      const tot = logged.reduce((s, x) => s + App.dayTotals(x.entries.filter((e) => e.meal === sec.id)).kcal, 0);
      return { label: sec.label, value: tot / logged.length };
    });

    // Time to goal
    const weights = await App.weightsAll();
    let ttg = '';
    if (App.profile && weights.length >= 8) {
      const trend = C.trendSeries(weights, App.settings.ewmaAlpha);
      const recent = trend.slice(-21);
      const t0 = new Date(recent[0].date).getTime();
      const kgPerDay = C.slope(recent.map((x) => ({ x: (new Date(x.date).getTime() - t0) / 86400000, y: x.trendKg })));
      const nowKg = trend[trend.length - 1].trendKg;
      const toGo = App.profile.goalWeightKg - nowKg;
      if (Math.abs(toGo) < 1) ttg = 'You are within about a kilogram of your goal weight — consider shifting to maintenance.';
      else if (kgPerDay === 0 || Math.sign(kgPerDay) !== Math.sign(toGo)) ttg = `Your current trend isn't moving toward your goal of ${UI.weight(App.profile.goalWeightKg, 0)} yet. The weekly check-in can help calibrate.`;
      else {
        const daysTo = toGo / kgPerDay;
        const lo = Math.round(daysTo * 0.8 / 7), hi = Math.round(daysTo * 1.4 / 7);
        ttg = `At the current trend, reaching ${UI.weight(App.profile.goalWeightKg, 0)} would take roughly ${lo}–${hi} weeks. This is a range, not a promise — rates naturally slow over time.`;
      }
    }

    // What changed: last 14 vs prior 14
    const half2 = logged.filter((x) => x.date >= C.addDays(today, -14));
    const half1 = logged.filter((x) => x.date < C.addDays(today, -14));
    let changed = '';
    if (half1.length >= 4 && half2.length >= 4) {
      const a1 = half1.reduce((s, x) => s + x.t.kcal, 0) / half1.length;
      const a2 = half2.reduce((s, x) => s + x.t.kcal, 0) / half2.length;
      const p1 = half1.reduce((s, x) => s + x.t.protein, 0) / half1.length;
      const p2 = half2.reduce((s, x) => s + x.t.protein, 0) / half2.length;
      changed = `Compared with the prior two weeks, average intake ${a2 > a1 + 50 ? 'rose' : a2 < a1 - 50 ? 'fell' : 'held steady'} (${fmtN(a1)} → ${fmtN(a2)} kcal) and protein ${p2 > p1 + 5 ? 'rose' : p2 < p1 - 5 ? 'fell' : 'held steady'} (${fmtN(p1)} → ${fmtN(p2)} g).`;
    }

    el.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0">Last 30 days</h3>
        <table class="data"><tbody>
          <tr><td>Days logged</td><td class="num">${logged.length} / 30</td></tr>
          <tr><td>Average intake</td><td class="num">${fmtN(avgKcal)} kcal</td></tr>
          <tr><td>Average macros</td><td class="num">P ${fmtN(avgP)} · C ${fmtN(avgC)} · F ${fmtN(avgF)} g</td></tr>
          <tr><td>Average fiber</td><td class="num">${fmtN(avgFib)} g</td></tr>
          <tr><td>Days ≥90% of protein target</td><td class="num">${protHit} / ${logged.length}</td></tr>
          <tr><td>Days within ±10% of calorie target</td><td class="num">${inRange} / ${logged.length}</td></tr>
          ${wd.length >= 3 && we.length >= 2 ? `<tr><td>Weekday vs weekend average</td><td class="num">${fmtN(wdAvg)} vs ${fmtN(weAvg)} kcal</td></tr>` : ''}
        </tbody></table>
        ${changed ? `<p class="small muted">${changed}</p>` : ''}
        ${ttg ? `<p class="small muted">${ttg}</p>` : ''}
      </div>
      <div class="card"><h3 style="margin-top:0">Average calories by meal</h3><div data-mealavg></div></div>
      <div class="card">
        <h3 style="margin-top:0">Most logged foods</h3>
        <ul class="list">${topFoods.map((x) => `<li><div class="item-row" style="cursor:default"><span class="grow ellip">${esc(x.name)}<span class="sub">${x.count}× · avg ${fmtN(x.kcal / x.count)} kcal</span></span></div></li>`).join('')}</ul>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Best protein per calorie</h3>
        <ul class="list">${protEff.map((x) => `<li><div class="item-row" style="cursor:default"><span class="grow ellip">${esc(x.name)}<span class="sub">${fmtN(x.eff, 1)} g protein per 100 kcal</span></span></div></li>`).join('')}</ul>
        <h3>Highest-calorie recurring items</h3>
        <ul class="list">${bigItems.map((x) => `<li><div class="item-row" style="cursor:default"><span class="grow ellip">${esc(x.name)}<span class="sub">${x.count}× · avg ${fmtN(x.kcal / x.count)} kcal each</span></span></div></li>`).join('')}</ul>
        <p class="tiny">These are frequency observations, not judgments — no food is “good” or “bad.” If something here surprises you, that awareness alone is often enough.</p>
      </div>`;
    CHARTS.barList(el.querySelector('[data-mealavg]'), mealAvg.map((x) => ({ label: x.label, value: x.value, display: fmtN(x.value) + ' kcal' })));
  }

  // ---------- Coach ----------
  async function renderCoach(el) {
    const checkins = (await DB.all('checkins')).sort((a, b) => b.date.localeCompare(a.date));
    if (!App.settings.coachingEnabled) {
      el.innerHTML = `<div class="card"><h3 style="margin-top:0">Adaptive coaching is off</h3>
        <p class="muted small">Turn it on in More → Settings → Coaching to get weekly, data-driven target recommendations.</p></div>
        ${historyHtml(checkins)}`;
      return;
    }
    const days = await App.coachingDays(21);
    const weights = await App.weightsAll();
    const planWithRate = Object.assign({ weeklyRateKg: App.profile.rateKgPerWeek || 0 }, App.profile.plan);
    const result = C.weeklyCheckin(days, weights, planWithRate, {
      units: App.settings.units, alpha: App.settings.ewmaAlpha,
      sensitivity: App.settings.coachingSensitivity,
      floor: C.calorieFloor(App.profile.sex)
    });
    const u = App.settings.units;
    if (!result.ready) {
      el.innerHTML = `<div class="card">
        <h3 style="margin-top:0">Building your baseline</h3>
        <p class="muted small">The coach waits for enough reliable data before recommending anything — reacting to noise would just churn your targets.</p>
        <ul class="small" style="padding-left:20px">${result.blockers.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
        <p class="small muted">In the last ${result.windowDays} days: ${result.daysLogged} logged days (${result.daysReliable} marked reliable), ${result.weighIns} weigh-ins.</p>
      </div>${historyHtml(checkins)}`;
      return;
    }
    const rateFmt = (kg) => u === 'us' ? `${fmtN(Math.abs(kg / C.KG_PER_LB), 2)} lb/wk` : `${fmtN(Math.abs(kg), 2)} kg/wk`;
    el.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0">Weekly check-in</h3>
        <table class="data"><tbody>
          <tr><td>Average intake (reliable days)</td><td class="num">${fmtN(result.avgKcal)} kcal</td></tr>
          <tr><td>Logging completeness</td><td class="num">${result.daysReliable}/${result.windowDays} days</td></tr>
          <tr><td>Smoothed trend change</td><td class="num">${result.kgPerWeek <= 0 ? '−' : '+'}${rateFmt(result.kgPerWeek)}</td></tr>
          <tr><td>Your target rate</td><td class="num">${result.targetRate === 0 ? 'maintain' : (result.targetRate < 0 ? '−' : '+') + rateFmt(result.targetRate)}</td></tr>
          <tr><td>Estimated maintenance</td><td class="num">~${fmtN(result.estTdee)} kcal/day</td></tr>
          <tr><td>Current target</td><td class="num">${fmtN(App.profile.plan.kcalTarget)} kcal</td></tr>
          <tr><td>Confidence</td><td class="num">${result.confidence}</td></tr>
        </tbody></table>
      </div>
      <div class="card ${result.recommendedDelta !== 0 ? 'card-tint' : ''}">
        <h3 style="margin-top:0">${result.recommendedDelta === 0 ? 'No change recommended' : `Recommendation: ${result.recommendedDelta > 0 ? '+' : ''}${result.recommendedDelta} kcal/day → ${fmtN(result.newTarget)} kcal`}</h3>
        ${result.reasons.map((r) => `<p class="small muted">${esc(r)}</p>`).join('')}
        <div class="ob-actions" style="flex-wrap:wrap">
          <button class="btn btn-primary" data-dec="accepted">${result.recommendedDelta === 0 ? 'Acknowledge' : 'Accept'}</button>
          ${result.recommendedDelta !== 0 ? '<button class="btn" data-dec="modified">Modify…</button>' : ''}
          <button class="btn" data-dec="postponed">Postpone</button>
          <button class="btn" data-dec="declined">Decline</button>
        </div>
      </div>
      ${historyHtml(checkins)}`;
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-dec]'); if (!b) return;
      const decision = b.dataset.dec;
      let applied = result.recommendedDelta;
      if (decision === 'modified') {
        const v = prompt('Adjust daily calories by how much? (e.g. -100 or 150)', String(result.recommendedDelta));
        const n = Number(v);
        if (!isFinite(n) || Math.abs(n) > 500) return UI.toast('Enter a value between −500 and 500');
        applied = Math.round(n);
      }
      const rec = {
        id: UI.uid('ck'), date: C.todayISO(),
        stats: {
          avgKcal: result.avgKcal, kgPerWeek: result.kgPerWeek, estTdee: result.estTdee,
          daysReliable: result.daysReliable, weighIns: result.weighIns, confidence: result.confidence
        },
        recommendedDelta: result.recommendedDelta, reasons: result.reasons,
        decision, appliedDelta: (decision === 'accepted' || decision === 'modified') ? applied : 0,
        prevTarget: App.profile.plan.kcalTarget,
        created: new Date().toISOString()
      };
      if ((decision === 'accepted' || decision === 'modified') && applied !== 0) {
        App.profile.plan.kcalTarget = Math.max(C.calorieFloor(App.profile.sex), App.profile.plan.kcalTarget + applied);
        App.profile.plan.carbs = Math.max(0, Math.round((App.profile.plan.kcalTarget - App.profile.plan.protein * 4 - App.profile.plan.fat * 9) / 4));
        await App.saveProfile();
        const hist = (await DB.kvGet('targetHistory')) || [];
        hist.push({ at: new Date().toISOString(), kcal: App.profile.plan.kcalTarget, protein: App.profile.plan.protein, carbs: App.profile.plan.carbs, fat: App.profile.plan.fat, reason: `Weekly check-in (${decision}): ${applied > 0 ? '+' : ''}${applied} kcal` });
        await DB.kvSet('targetHistory', hist);
      }
      await DB.put('checkins', rec);
      UI.toast(decision === 'postponed' ? 'Postponed — the check-in will return next week' : decision === 'declined' ? 'Declined — targets unchanged' : `Saved. New target: ${fmtN(App.profile.plan.kcalTarget)} kcal`);
      UI.go('progress', { tab: 'coach' });
    });
  }

  function historyHtml(checkins) {
    if (!checkins.length) return '';
    return `<div class="card"><h3 style="margin-top:0">Check-in history</h3>
      <ul class="list">${checkins.slice(0, 8).map((c) => `<li><div class="item-row" style="cursor:default">
        <span class="grow">${C.fmtDate(c.date, 'short')}<span class="sub">${c.decision || '—'}${c.appliedDelta ? ` · ${c.appliedDelta > 0 ? '+' : ''}${c.appliedDelta} kcal → ${fmtN((c.prevTarget || 0) + c.appliedDelta)}` : c.recommendedDelta === 0 ? ' · no change recommended' : ` · recommended ${c.recommendedDelta > 0 ? '+' : ''}${c.recommendedDelta}, not applied`}</span></span>
        <span class="tiny">${c.stats ? '~' + fmtN(c.stats.estTdee) + ' TDEE' : ''}</span>
      </div></li>`).join('')}</ul></div>`;
  }

  // =====================================================================
  // MEAL PLANNER (rules-based, local)
  // =====================================================================
  UI.plannerSheet = async function (ctx) {
    const targets = await App.targetsFor(ctx.date || C.todayISO());
    const entries = await App.entriesFor(ctx.date || C.todayISO());
    const totals = App.dayTotals(entries);
    const remKcal = Math.max(0, Math.round(targets.kcal - totals.kcal));
    const remP = Math.max(0, Math.round(targets.protein - totals.protein));
    const s = UI.sheet(`
      <h2>Suggest a meal</h2>
      <p class="muted small">A local, rules-based helper — it searches your own foods and recipes for combinations near your remaining targets. Nothing is added without your confirmation.</p>
      <div class="field-pair">
        <label class="field"><span>Calorie budget</span><input inputmode="numeric" data-k="kcal" value="${Math.min(remKcal, 800) || 500}"></label>
        <label class="field"><span>Protein minimum (g)</span><input inputmode="numeric" data-k="prot" value="${Math.min(remP, 50)}"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Max ingredients</span><select data-k="n"><option>2</option><option selected>3</option><option>4</option></select></label>
        <label class="field"><span>Prefer</span><select data-k="pref"><option value="frequent">Foods I eat often</option><option value="all">Any of my foods</option></select></label>
      </div>
      <label class="field"><span>Must include (optional)</span><input data-k="include" placeholder="e.g. chicken"></label>
      <label class="field"><span>Exclude (optional)</span><input data-k="exclude" placeholder="e.g. dairy, beans"></label>
      <button class="btn btn-primary btn-block" data-x="go">Find combinations</button>
      <div data-out class="mt"></div>`, { label: 'Meal planner' });
    s.root.querySelector('[data-x="go"]').addEventListener('click', () => {
      const kcalBudget = Number(s.root.querySelector('[data-k="kcal"]').value) || 500;
      const protMin = Number(s.root.querySelector('[data-k="prot"]').value) || 0;
      const maxN = Number(s.root.querySelector('[data-k="n"]').value) || 3;
      const pref = s.root.querySelector('[data-k="pref"]').value;
      const inc = s.root.querySelector('[data-k="include"]').value.toLowerCase().trim();
      const excl = s.root.querySelector('[data-k="exclude"]').value.toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
      const allergens = (App.profile && App.profile.allergies || []).map((a) => a.toLowerCase());
      let pool = App.foods.filter((f) => !f.hidden &&
        !excl.some((x) => f.nameLower.includes(x)) &&
        !allergens.some((x) => x && f.nameLower.includes(x)));
      if (pref === 'frequent') {
        const freq = pool.filter((f) => f.useCount > 0 || f.favorite);
        if (freq.length >= 8) pool = freq;
      }
      // Score foods by protein density and pick candidates.
      const cands = pool.map((f) => {
        const g = C.toGrams(f, f.defaultQty, f.defaultUnit) || 100;
        const n = C.nutrientsFor(f, g);
        return { f, g, n };
      }).filter((x) => x.n.kcal > 10 && x.n.kcal < kcalBudget * 1.2);
      const incMatches = inc ? cands.filter((x) => x.f.nameLower.includes(inc)) : [];
      const results = [];
      const seed = incMatches.length ? incMatches : cands;
      for (const first of seed.slice(0, 40)) {
        build([first], first.n.kcal, first.n.protein);
      }
      function build(items, kcal, prot) {
        const within = kcal <= kcalBudget * 1.05;
        if (within && prot >= protMin && items.length <= maxN) {
          results.push({ items: [...items], kcal, prot, score: Math.abs(kcalBudget - kcal) + Math.max(0, protMin - prot) * 8 + items.length * 5 });
        }
        if (items.length >= maxN || kcal >= kcalBudget) return;
        for (const next of cands.slice(0, 60)) {
          if (items.some((i) => i.f.id === next.f.id)) continue;
          if (kcal + next.n.kcal > kcalBudget * 1.05) continue;
          if (items.length + 1 <= maxN) {
            const newItems = [...items, next];
            const nk = kcal + next.n.kcal, np = prot + next.n.protein;
            if (nk <= kcalBudget * 1.05) {
              if (np >= protMin) results.push({ items: newItems, kcal: nk, prot: np, score: Math.abs(kcalBudget - nk) + Math.max(0, protMin - np) * 8 + newItems.length * 5 });
              if (newItems.length < maxN && results.length < 4000) build(newItems, nk, np);
            }
          }
        }
      }
      const seen = new Set();
      const top = results.sort((a, b) => a.score - b.score).filter((r) => {
        const key = r.items.map((i) => i.f.id).sort().join('|');
        if (seen.has(key)) return false;
        seen.add(key); return true;
      }).slice(0, 5);
      const out = s.root.querySelector('[data-out]');
      if (!top.length) {
        out.innerHTML = '<p class="empty">No combinations found within those constraints. Try widening the calorie budget or lowering the protein minimum.</p>';
        return;
      }
      out.innerHTML = `<h3>Options (closest fit first)</h3>` + top.map((r, i) => `
        <div class="card" style="padding:12px">
          <p class="small" style="margin:0">${r.items.map((x) => `${fmtN(x.f.defaultQty, 2)} ${esc(x.f.defaultUnit)} ${esc(x.f.name)}`).join(' + ')}</p>
          <p class="tiny">${fmtN(r.kcal)} kcal · ${fmtN(r.prot)} g protein${r.kcal < kcalBudget - 120 ? ' · leaves room to spare' : ''}${r.prot < protMin + 5 ? ' · just meets protein' : ''}</p>
          <button class="btn btn-sm btn-primary" data-plan-add="${i}">Add all to ${esc((App.mealSections().find((m) => m.id === ctx.meal) || { label: 'diary' }).label)}</button>
        </div>`).join('');
      out.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-plan-add]'); if (!b) return;
        const r = top[Number(b.dataset.planAdd)];
        for (const it of r.items) {
          await App.saveEntry(App.makeEntry(it.f, it.f.defaultQty, it.f.defaultUnit, ctx.meal, ctx.date || App.diaryDate));
        }
        s.close(); UI.toast('Added — adjust portions from the diary');
        App.diaryDate = ctx.date || App.diaryDate;
        UI.go('diary');
      }, { once: true });
    });
  };

  // =====================================================================
  // MORE (settings, data, help)
  // =====================================================================
  window.VIEWS.more = async function (main) {
    const st = App.settings;
    const hasDemo = (await DB.all('entries')).some((e) => e.demo);
    main.innerHTML = `
      <h1>More</h1>
      <div class="card">
        <h3 style="margin-top:0">Plan</h3>
        <button class="setting-row" data-r="profile"><span>Profile & targets<br><span class="tiny">${App.profile ? `${fmtN(App.profile.plan.kcalTarget)} kcal · P ${App.profile.plan.protein} C ${App.profile.plan.carbs} F ${App.profile.plan.fat} g` : 'Not set up'}</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="weekday"><span>Day-specific calorie targets<br><span class="tiny">Training days, rest days, social days</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="targethist"><span>Target history</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="reonboard"><span>Re-run onboarding</span><span class="chev">›</span></button>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Coaching</h3>
        <label class="setting-row"><span>Adaptive coaching</span><span class="switch"><input type="checkbox" data-s="coachingEnabled" ${st.coachingEnabled ? 'checked' : ''}><span class="knob"></span></span></label>
        <label class="setting-row"><span>Sensitivity</span><select style="width:auto" data-s="coachingSensitivity">${[['gentle', 'Gentle (max ±100 kcal)'], ['standard', 'Standard (±150)'], ['responsive', 'Responsive (±250)']].map(([k, l]) => `<option value="${k}" ${st.coachingSensitivity === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="setting-row"><span>Trend smoothing<br><span class="tiny">Lower = smoother, slower to react</span></span><select style="width:auto" data-s="ewmaAlpha">${[[0.05, 'Very smooth'], [0.1, 'Standard'], [0.2, 'Responsive']].map(([k, l]) => `<option value="${k}" ${Number(st.ewmaAlpha) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="setting-row"><span>Exercise calories</span><select style="width:auto" data-s="exerciseCals">${[['ignore', 'Ignore (recommended)'], ['percent', 'Add back 50%'], ['all', 'Add back all'], ['adaptive', 'Via adaptive coaching']].map(([k, l]) => `<option value="${k}" ${st.exerciseCals === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Display</h3>
        <label class="setting-row"><span>Units</span><select style="width:auto" data-s="units"><option value="us" ${st.units === 'us' ? 'selected' : ''}>US</option><option value="metric" ${st.units === 'metric' ? 'selected' : ''}>Metric</option></select></label>
        <label class="setting-row"><span>Theme</span><select style="width:auto" data-s="theme">${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<option value="${k}" ${st.theme === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="setting-row"><span>Week starts on</span><select style="width:auto" data-s="weekStart"><option value="0" ${st.weekStart === 0 ? 'selected' : ''}>Sunday</option><option value="1" ${st.weekStart === 1 ? 'selected' : ''}>Monday</option></select></label>
        <button class="setting-row" data-r="meals"><span>Diary sections<br><span class="tiny">${App.mealSections().map((m) => m.label).join(', ')}</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="nutrients"><span>Nutrients shown</span><span class="chev">›</span></button>
        <label class="setting-row"><span>Track water</span><span class="switch"><input type="checkbox" data-s="trackWater" ${st.trackWater ? 'checked' : ''}><span class="knob"></span></span></label>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Data</h3>
        <button class="setting-row" data-r="backup"><span>Backup & restore (file)<br><span class="tiny">${st.lastBackupAt ? 'Last backup ' + new Date(st.lastBackupAt).toLocaleDateString() : 'No backup yet — recommended!'}</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="cloud"><span>Cloud backup (GitHub)<br><span class="tiny">Encrypted on-device, stored in a private repo you own</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="aiphoto"><span>AI photo analysis<br><span class="tiny">Estimate calories from meal photos — your own Anthropic API key</span></span><span class="chev">›</span></button>
        <button class="setting-row" data-r="csv"><span>CSV export & import</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="print"><span>Printable weekly summary</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="trash"><span>Trash (recently deleted)</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="diag"><span>Diagnostics</span><span class="chev">›</span></button>
        <label class="setting-row"><span>Online food search (Open Food Facts)<br><span class="tiny">Only your search text is sent, only when you tap “Search online”</span></span><span class="switch"><input type="checkbox" data-s="offEnabled" ${st.offEnabled ? 'checked' : ''}><span class="knob"></span></span></label>
        <button class="setting-row" data-r="demo"><span>${hasDemo ? 'Remove demo data' : 'Load demo data'}<br><span class="tiny">Four weeks of realistic sample data, clearly tagged</span></span><span class="chev">›</span></button>
      </div>
      <div class="card">
        <h3 style="margin-top:0">About</h3>
        <button class="setting-row" data-r="help"><span>Help & methodology</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="privacy"><span>Privacy & health notes</span><span class="chev">›</span></button>
        <button class="setting-row" data-r="wipe"><span style="color:var(--danger)">Delete all data</span><span class="chev">›</span></button>
        <p class="tiny">MacroPilot v1.0 · database v${DB.version} · all data stays on this device.</p>
      </div>`;

    main.addEventListener('change', async (e) => {
      const sEl = e.target.closest('[data-s]');
      if (!sEl) return;
      const k = sEl.dataset.s;
      if (sEl.type === 'checkbox') st[k] = sEl.checked;
      else if (k === 'ewmaAlpha' || k === 'weekStart') st[k] = Number(sEl.value);
      else st[k] = sEl.value;
      await App.saveSettings();
      if (k === 'theme') document.documentElement.setAttribute('data-theme',
        st.theme === 'dark' || (st.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');
      if (['units', 'trackWater'].includes(k)) UI.refresh();
    });

    main.addEventListener('click', async (e) => {
      const r = e.target.closest('[data-r]');
      if (!r) return;
      const k = r.dataset.r;
      if (k === 'profile') profileSheet();
      if (k === 'weekday') weekdaySheet();
      if (k === 'targethist') targetHistSheet();
      if (k === 'reonboard') {
        if (await UI.confirm('Re-run onboarding?', 'Your data stays — this just walks through the setup questions again to rebuild your plan.', 'Continue')) UI.go('onboarding');
      }
      if (k === 'meals') mealsSheet();
      if (k === 'nutrients') nutrientsSheet();
      if (k === 'backup') backupSheet();
      if (k === 'cloud') SYNC.openSheet();
      if (k === 'aiphoto') AI.settingsSheet();
      if (k === 'csv') csvSheet();
      if (k === 'print') printWeek();
      if (k === 'trash') trashSheet();
      if (k === 'diag') diagnosticsSheet();
      if (k === 'demo') hasDemo ? removeDemo() : loadDemo();
      if (k === 'help') helpSheet();
      if (k === 'privacy') privacySheet();
      if (k === 'wipe') wipeSheet();
    });
  };

  function profileSheet() {
    const p = App.profile;
    if (!p) return UI.go('onboarding');
    const u = App.settings.units;
    const s = UI.sheet(`
      <h2>Profile & targets</h2>
      <div class="field-pair">
        <label class="field"><span>Weight (${C.weightUnitLabel(u)})</span><input inputmode="decimal" data-k="w" value="${fmtN(C.kgToDisplay(p.weightKg, u), 1).replace(',', '')}"></label>
        <label class="field"><span>Goal (${C.weightUnitLabel(u)})</span><input inputmode="decimal" data-k="gw" value="${fmtN(C.kgToDisplay(p.goalWeightKg, u), 1).replace(',', '')}"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Age</span><input inputmode="numeric" data-k="age" value="${p.age}"></label>
        <label class="field"><span>Activity</span><select data-k="act">${Object.entries(C.ACTIVITY).map(([k, v]) => `<option value="${k}" ${p.activity === k ? 'selected' : ''}>${v.label.split(' (')[0]}</option>`).join('')}</select></label>
      </div>
      <h3>Daily targets</h3>
      <div class="field-pair">
        <label class="field"><span>Calories</span><input inputmode="numeric" data-k="kcal" value="${p.plan.kcalTarget}"></label>
        <label class="field"><span>Protein (g)</span><input inputmode="numeric" data-k="prot" value="${p.plan.protein}"></label>
      </div>
      <div class="field-pair">
        <label class="field"><span>Carbs (g)</span><input inputmode="numeric" data-k="carbs" value="${p.plan.carbs}"></label>
        <label class="field"><span>Fat (g)</span><input inputmode="numeric" data-k="fat" value="${p.plan.fat}"></label>
      </div>
      <p class="tiny" data-mk></p>
      <button class="btn btn-block" data-x="recalc">Recalculate from formula (${fmtN(C.buildPlan(p).kcalTarget)} kcal suggested)</button>
      <button class="btn btn-primary btn-block mt" data-x="save">Save</button>`, { label: 'Profile' });
    function mk() {
      const g = (k) => Number(s.root.querySelector(`[data-k="${k}"]`).value) || 0;
      const m = C.kcalFromMacros(g('prot'), g('carbs'), g('fat'));
      const floor = C.calorieFloor(p.sex);
      s.root.querySelector('[data-mk]').textContent =
        `Macros compute to ${fmtN(m)} kcal vs ${fmtN(g('kcal'))} target.` +
        (g('kcal') < floor && g('kcal') > 0 ? ` ⚠ Below ${floor} kcal/day is generally too low without medical supervision — please talk to a professional.` : '');
    }
    s.root.addEventListener('input', mk); mk();
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      const g = (k) => Number(s.root.querySelector(`[data-k="${k}"]`).value);
      if (x.dataset.x === 'recalc') {
        p.weightKg = C.displayToKg(g('w'), u); p.age = g('age');
        p.activity = s.root.querySelector('[data-k="act"]').value;
        const plan = C.buildPlan(p);
        s.root.querySelector('[data-k="kcal"]').value = plan.kcalTarget;
        s.root.querySelector('[data-k="prot"]').value = plan.protein;
        s.root.querySelector('[data-k="carbs"]').value = plan.carbs;
        s.root.querySelector('[data-k="fat"]').value = plan.fat;
        mk(); return;
      }
      if (x.dataset.x !== 'save') return;
      if (!(g('kcal') >= 800 && g('kcal') <= 10000)) return UI.toast('Calories must be 800–10000');
      if ([g('prot'), g('carbs'), g('fat')].some((v) => !isFinite(v) || v < 0 || v > 2000)) return UI.toast('Check macro values');
      p.weightKg = C.displayToKg(g('w'), u); p.goalWeightKg = C.displayToKg(g('gw'), u);
      p.age = g('age'); p.activity = s.root.querySelector('[data-k="act"]').value;
      p.plan.kcalTarget = Math.round(g('kcal'));
      p.plan.protein = Math.round(g('prot')); p.plan.carbs = Math.round(g('carbs')); p.plan.fat = Math.round(g('fat'));
      p.updated = new Date().toISOString();
      await App.saveProfile();
      const hist = (await DB.kvGet('targetHistory')) || [];
      hist.push({ at: new Date().toISOString(), kcal: p.plan.kcalTarget, protein: p.plan.protein, carbs: p.plan.carbs, fat: p.plan.fat, reason: 'Manual edit in Profile & targets' });
      await DB.kvSet('targetHistory', hist);
      s.close(); UI.refresh(); UI.toast('Targets updated');
    });
  }

  function weekdaySheet() {
    const p = App.profile;
    const wk = p.plan.weekdayKcal || {};
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const s = UI.sheet(`
      <h2>Day-specific targets</h2>
      <p class="muted small">Set a different calorie target for specific weekdays — e.g. more on training days, or a higher-calorie social day. Blank uses your base ${fmtN(p.plan.kcalTarget)} kcal. Protein and fat stay constant; carbs absorb the difference.</p>
      ${days.map((dName, i) => `<label class="field"><span>${dName}</span><input inputmode="numeric" data-day="${i}" value="${wk[i] != null ? wk[i] : ''}" placeholder="${fmtN(p.plan.kcalTarget)}"></label>`).join('')}
      <button class="btn btn-primary btn-block" data-x="save">Save</button>`, { label: 'Day-specific targets' });
    s.root.querySelector('[data-x="save"]').addEventListener('click', async () => {
      const out = {};
      for (const inp of s.root.querySelectorAll('[data-day]')) {
        if (inp.value.trim() === '') continue;
        const v = Number(inp.value);
        if (!isFinite(v) || v < 800 || v > 10000) return UI.toast('Targets must be 800–10000 kcal');
        out[inp.dataset.day] = Math.round(v);
      }
      p.plan.weekdayKcal = out;
      await App.saveProfile();
      s.close(); UI.toast('Saved');
    });
  }

  async function targetHistSheet() {
    const hist = ((await DB.kvGet('targetHistory')) || []).slice().reverse();
    UI.sheet(`<h2>Target history</h2>
      ${hist.length ? `<ul class="list">${hist.map((h) => `<li><div class="item-row" style="cursor:default">
        <span class="grow">${new Date(h.at).toLocaleDateString()}<span class="sub">${esc(h.reason || '')}</span></span>
        <span class="tiny">${fmtN(h.kcal)} kcal · P${h.protein} C${h.carbs} F${h.fat}</span></div></li>`).join('')}</ul>` : '<p class="empty">No target changes recorded yet.</p>'}`,
      { label: 'Target history' });
  }

  function mealsSheet() {
    const s = UI.sheet(`
      <h2>Diary sections</h2>
      <p class="muted small">Rename, reorder, add, or remove sections. Entries in a removed section move to the first section.</p>
      <div data-list></div>
      <button class="btn btn-sm" data-x="add">+ Add section</button>
      <button class="btn btn-primary btn-block mt" data-x="save">Save</button>`, { label: 'Diary sections' });
    let list = JSON.parse(JSON.stringify(App.mealSections()));
    function render() {
      s.root.querySelector('[data-list]').innerHTML = list.map((m, i) => `
        <div class="row" style="margin:6px 0">
          <button class="btn-icon" data-up="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn-icon" data-dn="${i}" aria-label="Move down" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
          <input class="grow" value="${esc(m.label)}" data-lbl="${i}" aria-label="Section name">
          <button class="btn-icon" data-rm="${i}" aria-label="Remove" ${list.length <= 1 ? 'disabled' : ''}>✕</button>
        </div>`).join('');
    }
    render();
    s.root.addEventListener('click', async (e) => {
      const up = e.target.closest('[data-up]'), dn = e.target.closest('[data-dn]'), rm = e.target.closest('[data-rm]');
      if (up) { const i = +up.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; render(); return; }
      if (dn) { const i = +dn.dataset.dn; [list[i + 1], list[i]] = [list[i], list[i + 1]]; render(); return; }
      if (rm) { list.splice(+rm.dataset.rm, 1); render(); return; }
      if (e.target.closest('[data-x="add"]')) { list.push({ id: 'custom_' + Date.now().toString(36), label: 'New section' }); render(); return; }
      if (!e.target.closest('[data-x="save"]')) return;
      s.root.querySelectorAll('[data-lbl]').forEach((inp) => { list[+inp.dataset.lbl].label = inp.value.trim() || 'Section'; });
      const validIds = list.map((m) => m.id);
      const all = await DB.all('entries');
      for (const en of all) {
        if (!validIds.includes(en.meal)) { en.meal = validIds[0]; await DB.put('entries', en); }
      }
      App.settings.mealNames = list;
      await App.saveSettings();
      s.close(); UI.refresh(); UI.toast('Sections saved');
    });
  }

  function nutrientsSheet() {
    const s = UI.sheet(`
      <h2>Nutrients shown</h2>
      <p class="muted small">Choose what appears on the dashboard and in daily math. Calories, protein, carbs, and fat are always tracked.</p>
      ${UI.NUTRIENT_DEFS.map((n) => `<label class="check"><input type="checkbox" data-n="${n.key}" ${App.settings.nutrients[n.key] ? 'checked' : ''}><span>${n.label}</span></label>`).join('')}
      <button class="btn btn-primary btn-block mt" data-x="save">Save</button>`, { label: 'Nutrients' });
    s.root.querySelector('[data-x="save"]').addEventListener('click', async () => {
      s.root.querySelectorAll('[data-n]').forEach((c) => { App.settings.nutrients[c.dataset.n] = c.checked; });
      await App.saveSettings();
      s.close(); UI.refresh();
    });
  }

  // ---------- Backup & restore ----------
  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function backupSheet() {
    const s = UI.sheet(`
      <h2>Backup & restore</h2>
      <p class="muted small">Your data lives only on this device — a browser reset or clearing website data would erase it. Regular JSON backups are your safety net and your data ownership: the format is human-readable and complete.</p>
      <button class="btn btn-primary btn-block" data-x="export">⬇ Export full backup (JSON)</button>
      <h3>Restore</h3>
      <label class="field"><span>Choose a MacroPilot backup file</span><input type="file" accept=".json,application/json"></label>
      <div data-preview></div>`, { label: 'Backup' });
    s.root.querySelector('[data-x="export"]').addEventListener('click', async () => {
      const data = await DB.exportAll(false);
      download(`macropilot-backup-${C.todayISO()}-v${DB.version}.json`, JSON.stringify(data, null, 1));
      App.settings.lastBackupAt = new Date().toISOString();
      await App.saveSettings();
      UI.toast('Backup exported');
    });
    s.root.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      let data;
      try { data = JSON.parse(await file.text()); }
      catch (_) { s.root.querySelector('[data-preview]').innerHTML = '<p class="notice danger">That file is not valid JSON.</p>'; return; }
      const v = DB.validateBackup(data);
      if (!v.ok) {
        s.root.querySelector('[data-preview]').innerHTML = `<p class="notice danger">Invalid backup:<br>${v.errors.map(esc).join('<br>')}</p>`;
        return;
      }
      s.root.querySelector('[data-preview]').innerHTML = `
        <div class="card card-tint">
          <h3 style="margin-top:0">Preview</h3>
          <p class="small">Exported ${new Date(data.exportedAt).toLocaleString()} · db v${data.dbVersion}</p>
          <table class="data"><tbody>${Object.entries(v.summary).map(([k, n]) => `<tr><td>${k}</td><td class="num">${n} records</td></tr>`).join('')}</tbody></table>
          <p class="tiny">A safety backup of your current data is exported automatically before any restore.</p>
          <div class="ob-actions">
            <button class="btn" data-mode="merge">Merge (keep both)</button>
            <button class="btn btn-danger" data-mode="replace">Replace everything</button>
          </div>
        </div>`;
      s.root.querySelector('[data-preview]').addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-mode]');
        if (!b) return;
        const mode = b.dataset.mode;
        if (mode === 'replace' && !(await UI.confirm('Replace all data?', 'Every current record will be replaced by the backup. A safety export of the current data downloads first.', 'Replace', true))) return;
        const safety = await DB.exportAll(false);
        download(`macropilot-prerestore-${Date.now()}.json`, JSON.stringify(safety));
        try {
          const res = await DB.importAll(data, mode);
          App.profile = await DB.kvGet('profile');
          const setts = await DB.kvGet('settings');
          if (setts) App.settings = Object.assign(App.settings, setts);
          await App.reloadCaches();
          s.close();
          UI.toast(`Restore complete: ${res.imported} imported, ${res.skipped} skipped`);
          UI.refresh();
        } catch (err) {
          UI.toast('Restore failed: ' + err.message, 6000);
        }
      }, { once: true });
    });
  }

  // ---------- CSV ----------
  function toCsv(rows, cols) {
    const escCell = (v) => {
      v = v == null ? '' : String(v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    return cols.map((c) => escCell(c.label)).join(',') + '\n' +
      rows.map((r) => cols.map((c) => escCell(c.get(r))).join(',')).join('\n');
  }

  function csvSheet() {
    const s = UI.sheet(`
      <h2>CSV export & import</h2>
      <h3>Export</h3>
      <div class="stack">
        <button class="btn btn-block" data-x="food">Food log</button>
        <button class="btn btn-block" data-x="weight">Weight</button>
        <button class="btn btn-block" data-x="meas">Measurements</button>
        <button class="btn btn-block" data-x="act">Exercise & steps</button>
      </div>
      <h3>Import</h3>
      <p class="muted small">Import weights or steps from a CSV with header <code>date,value</code> (date as YYYY-MM-DD; weight in ${C.weightUnitLabel(App.settings.units)}).</p>
      <div class="field-pair">
        <label class="field"><span>Type</span><select data-k="imptype"><option value="weight">Weight</option><option value="steps">Steps</option></select></label>
        <label class="field"><span>File</span><input type="file" accept=".csv,text/csv"></label>
      </div>
      <p class="tiny" data-st></p>`, { label: 'CSV' });
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      const k = x.dataset.x;
      if (k === 'food') {
        const rows = (await DB.all('entries')).sort((a, b) => a.date.localeCompare(b.date));
        download(`macropilot-foodlog-${C.todayISO()}.csv`, toCsv(rows, [
          { label: 'date', get: (r) => r.date }, { label: 'meal', get: (r) => r.meal },
          { label: 'name', get: (r) => r.name }, { label: 'qty', get: (r) => r.qty },
          { label: 'unit', get: (r) => r.unit }, { label: 'grams', get: (r) => r.grams },
          { label: 'kcal', get: (r) => r.nutrients.kcal }, { label: 'protein_g', get: (r) => r.nutrients.protein },
          { label: 'carbs_g', get: (r) => r.nutrients.carbs }, { label: 'fat_g', get: (r) => r.nutrients.fat },
          { label: 'fiber_g', get: (r) => r.nutrients.fiber }, { label: 'status', get: (r) => r.status }
        ]), 'text/csv');
      }
      if (k === 'weight') {
        const u = App.settings.units;
        const rows = await App.weightsAll();
        const trend = C.trendSeries(rows, App.settings.ewmaAlpha);
        download(`macropilot-weight-${C.todayISO()}.csv`, toCsv(trend, [
          { label: 'date', get: (r) => r.date },
          { label: `weight_${C.weightUnitLabel(u)}`, get: (r) => fmtN(C.kgToDisplay(r.weightKg, u), 2).replace(',', '') },
          { label: `trend_${C.weightUnitLabel(u)}`, get: (r) => fmtN(C.kgToDisplay(r.trendKg, u), 2).replace(',', '') }
        ]), 'text/csv');
      }
      if (k === 'meas') {
        const rows = (await DB.all('measurements')).sort((a, b) => a.date.localeCompare(b.date));
        download(`macropilot-measurements-${C.todayISO()}.csv`, toCsv(rows, [
          { label: 'date', get: (r) => r.date }, { label: 'type', get: (r) => r.type },
          { label: 'value_cm_or_pct', get: (r) => r.valueCm }
        ]), 'text/csv');
      }
      if (k === 'act') {
        const rows = (await DB.all('activities')).sort((a, b) => a.date.localeCompare(b.date));
        download(`macropilot-activity-${C.todayISO()}.csv`, toCsv(rows, [
          { label: 'date', get: (r) => r.date }, { label: 'type', get: (r) => r.type },
          { label: 'minutes', get: (r) => r.minutes || '' }, { label: 'kcal_est', get: (r) => r.kcal || '' },
          { label: 'steps', get: (r) => r.steps || '' }, { label: 'name', get: (r) => r.name || '' }
        ]), 'text/csv');
      }
      UI.toast('CSV downloaded');
    });
    s.root.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const type = s.root.querySelector('[data-k="imptype"]').value;
      const lines = (await file.text()).split(/\r?\n/).filter((l) => l.trim());
      const stEl = s.root.querySelector('[data-st]');
      let ok = 0, bad = 0;
      for (const line of lines.slice(1)) {
        const [date, valueRaw] = line.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
        const value = Number(valueRaw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isFinite(value) || value <= 0) { bad++; continue; }
        if (type === 'weight') {
          const kg = C.displayToKg(value, App.settings.units);
          if (kg < 25 || kg > 650) { bad++; continue; }
          const dupe = (await DB.byIndex('weights', 'date', date))[0];
          if (dupe) { dupe.weightKg = kg; dupe.updated = new Date().toISOString(); await DB.put('weights', dupe); }
          else await DB.put('weights', { id: UI.uid('wt'), date, weightKg: kg, note: 'CSV import', created: new Date().toISOString() });
        } else {
          if (value > 200000) { bad++; continue; }
          await DB.put('activities', { id: UI.uid('ac'), date, type: 'steps', steps: Math.round(value), minutes: 0, kcal: 0, name: 'CSV import', created: new Date().toISOString() });
        }
        ok++;
      }
      stEl.textContent = `Imported ${ok} rows${bad ? `, skipped ${bad} invalid rows` : ''}.`;
    });
  }

  async function printWeek() {
    const end = C.todayISO();
    const rows = [];
    for (let i = 6; i >= 0; i--) {
      const date = C.addDays(end, -i);
      const t = App.dayTotals(await App.entriesFor(date));
      const w = (await DB.byIndex('weights', 'date', date))[0];
      rows.push({ date, t, w });
    }
    const logged = rows.filter((r) => r.t.kcal > 0);
    const avg = logged.length ? Math.round(logged.reduce((s, r) => s + r.t.kcal, 0) / logged.length) : 0;
    const win = window.open('', '_blank');
    if (!win) return UI.toast('Popup blocked — allow popups to print');
    win.document.write(`<!DOCTYPE html><html><head><title>MacroPilot weekly summary</title>
      <style>body{font-family:sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 10px;text-align:right}th:first-child,td:first-child{text-align:left}h1{font-size:20px}</style></head><body>
      <h1>MacroPilot — week ending ${C.fmtDate(end, 'short')}</h1>
      <p>${App.profile && App.profile.name ? esc(App.profile.name) + ' · ' : ''}Target: ${App.profile ? fmtN(App.profile.plan.kcalTarget) : '—'} kcal · ${logged.length}/7 days logged · avg ${fmtN(avg)} kcal</p>
      <table><tr><th>Date</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Fiber</th><th>Weight</th></tr>
      ${rows.map((r) => `<tr><td>${C.fmtDate(r.date, 'dow')}</td><td>${r.t.kcal ? fmtN(r.t.kcal) : '—'}</td><td>${r.t.kcal ? fmtN(r.t.protein) + ' g' : '—'}</td><td>${r.t.kcal ? fmtN(r.t.carbs) + ' g' : '—'}</td><td>${r.t.kcal ? fmtN(r.t.fat) + ' g' : '—'}</td><td>${r.t.kcal ? fmtN(r.t.fiber, 1) + ' g' : '—'}</td><td>${r.w ? UI.weight(r.w.weightKg) : '—'}</td></tr>`).join('')}
      </table><p style="font-size:12px;color:#666">Generated ${new Date().toLocaleString()} by MacroPilot (local data, no cloud).</p>
      <script>window.print()<\/script></body></html>`);
    win.document.close();
  }

  async function trashSheet() {
    const items = (await DB.all('trash')).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    const s = UI.sheet(`
      <h2>Trash</h2>
      <p class="muted small">Deleted items are kept for 7 days, then removed automatically.</p>
      ${items.length ? `<ul class="list">${items.map((t) => `<li><div class="item-row" style="cursor:default">
        <span class="grow ellip">${esc(t.item.name || t.item.date || t.key)}<span class="sub">${t.store} · deleted ${new Date(t.deletedAt).toLocaleString()}</span></span>
        <button class="btn btn-sm" data-restore="${t.trashId}">Restore</button>
      </div></li>`).join('')}</ul>` : '<p class="empty">Trash is empty.</p>'}`, { label: 'Trash' });
    s.root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-restore]'); if (!b) return;
      await DB.undoDelete(b.dataset.restore);
      await App.reloadCaches();
      s.close(); UI.refresh(); UI.toast('Restored');
    });
  }

  // ---------- Diagnostics ----------
  async function diagnosticsSheet() {
    const s = UI.sheet(`<h2>Diagnostics</h2><div data-out><p class="empty">Running checks…</p></div>
      <div class="stack mt">
        <button class="btn btn-block" data-x="recalc">Recalculate diary snapshots from food records</button>
        <button class="btn btn-block" data-x="testbackup">Test backup round-trip</button>
        <button class="btn btn-block" data-x="caches">Clear app caches (keeps all data)</button>
      </div>`, { label: 'Diagnostics' });
    const out = s.root.querySelector('[data-out]');
    async function run() {
      const stores = ['foods', 'recipes', 'meals', 'entries', 'days', 'weights', 'measurements', 'activities', 'checkins', 'trash', 'photos'];
      const counts = {};
      for (const st of stores) counts[st] = await DB.count(st);
      const entries = await DB.all('entries');
      const orphans = entries.filter((e) => e.foodId && !App.foodById(e.foodId));
      const suspicious = App.foods.filter((f) => {
        const mk = C.kcalFromMacros(f.per100.protein, f.per100.carbs, f.per100.fat, f.per100.alcohol);
        return f.per100.kcal > 20 && mk > 20 && Math.abs(f.per100.kcal - mk) / Math.max(f.per100.kcal, mk) > 0.3;
      });
      const badEntries = entries.filter((e) => !e.nutrients || !isFinite(e.nutrients.kcal) || e.nutrients.kcal < 0);
      out.innerHTML = `
        <table class="data"><tbody>
          <tr><td>App / database version</td><td class="num">1.0 / v${DB.version}</td></tr>
          ${Object.entries(counts).map(([k, n]) => `<tr><td>${k}</td><td class="num">${n}</td></tr>`).join('')}
          <tr><td>Entries referencing missing foods</td><td class="num">${orphans.length} ${orphans.length ? '(snapshots intact — totals unaffected)' : '✓'}</td></tr>
          <tr><td>Entries with invalid totals</td><td class="num">${badEntries.length || '0 ✓'}</td></tr>
          <tr><td>Foods with calorie/macro mismatch &gt;30%</td><td class="num">${suspicious.length || '0 ✓'}</td></tr>
          <tr><td>Storage persistent</td><td class="num" data-persist>checking…</td></tr>
        </tbody></table>
        ${suspicious.length ? `<details><summary>Suspicious foods</summary><ul class="small">${suspicious.slice(0, 10).map((f) => `<li>${esc(f.name)} — label ${fmtN(f.per100.kcal)} kcal vs macros ~${C.kcalFromMacros(f.per100.protein, f.per100.carbs, f.per100.fat)} kcal per 100 g</li>`).join('')}</ul></details>` : ''}`;
      if (navigator.storage && navigator.storage.persisted) {
        const persisted = await navigator.storage.persisted();
        const cell = out.querySelector('[data-persist]');
        if (persisted) cell.textContent = 'yes ✓';
        else {
          cell.innerHTML = 'no — <button class="btn btn-sm" data-x="persist">request</button>';
        }
      }
    }
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'persist') {
        const ok = await navigator.storage.persist();
        UI.toast(ok ? 'Persistent storage granted' : 'Browser declined — install the app to your home screen for stronger persistence');
        run();
      }
      if (x.dataset.x === 'recalc') {
        const entries = await DB.all('entries');
        let fixed = 0;
        for (const en of entries) {
          if (!en.foodId) continue;
          const f = App.foodById(en.foodId);
          if (!f) continue;
          const grams = C.toGrams(f, en.qty, en.unit);
          const n = C.nutrientsFor(f, grams);
          if (Math.abs((n.kcal || 0) - (en.nutrients.kcal || 0)) > 0.5) {
            en.nutrients = {}; for (const k of Object.keys(n)) en.nutrients[k] = Math.round(n[k] * 10) / 10;
            en.grams = Math.round(grams * 10) / 10;
            await DB.put('entries', en);
            fixed++;
          }
        }
        UI.toast(`Recalculated — ${fixed} entr${fixed === 1 ? 'y' : 'ies'} updated to match current food records`);
        run();
      }
      if (x.dataset.x === 'testbackup') {
        try {
          const data = await DB.exportAll(false);
          const v = DB.validateBackup(JSON.parse(JSON.stringify(data)));
          UI.toast(v.ok ? `Backup OK — ${Object.values(v.summary).reduce((a, b) => a + b, 0)} records serialize and validate cleanly` : 'Backup validation failed: ' + v.errors.join(' '), 5000);
        } catch (err) { UI.toast('Backup test failed: ' + err.message, 5000); }
      }
      if (x.dataset.x === 'caches') {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage('clear-caches');
        }
        if (window.caches) { const keys = await caches.keys(); for (const k of keys) await caches.delete(k); }
        UI.toast('Caches cleared. The next online load re-downloads the app shell. Your data is untouched.');
      }
    });
    run();
  }

  // ---------- Help / privacy / wipe ----------
  function helpSheet() {
    UI.sheet(`
      <h2>Help & methodology</h2>
      <details open><summary>How your calorie target is calculated</summary>
        <p class="small muted">MacroPilot estimates resting energy with the Mifflin-St Jeor equation (10×kg + 6.25×cm − 5×age, +5 male / −161 female), multiplies by an activity factor (1.2–1.9), then adds your chosen weekly-rate adjustment (≈7,700 kcal per kg, 3,500 per lb of body mass). Initial estimates commonly miss by ±10% — that's expected, and it's why the weekly check-in exists.</p></details>
      <details><summary>How the weight trend works</summary>
        <p class="small muted">Scale weight jumps around daily with water, sodium, carbohydrate stores, digestion, travel, and cycle phase. MacroPilot runs an exponentially weighted moving average (you pick the smoothing) over your weigh-ins and fits the slope over ~3 weeks. Decisions are made from that trend, never from a single reading.</p></details>
      <details><summary>How weekly recommendations are made</summary>
        <p class="small muted">Estimated maintenance = average intake on reliable days − (trend slope × energy density of body mass). Days marked incomplete/travel/illness/untracked, and days under 800 kcal, are excluded. The gap between your observed and target rate is converted to kcal/day, dampened, capped by your sensitivity setting (±100–250 kcal), and floored at a safe minimum. It needs 10+ reliable days and 8+ weigh-ins in 21 days before it will say anything. Every recommendation shows its numbers and requires your approval. This is an original, transparent energy-balance model — not a clinical instrument.</p></details>
      <details><summary>Why calories ≠ macro math sometimes</summary>
        <p class="small muted">Labels round, fiber contributes less energy than other carbs, sugar alcohols vary, and alcohol adds 7 kcal/g. MacroPilot shows both numbers rather than pretending they always match.</p></details>
      <details><summary>Raw vs cooked weights</summary>
        <p class="small muted">Cooking changes water content, so 100 g raw chicken ≈ 75 g cooked with the same calories. Each food record states its basis and MacroPilot never converts silently. For recipes, use the cooked-yield feature: enter raw ingredients plus the finished cooked weight, then log plated grams.</p></details>
      <details><summary>Exercise calories</summary>
        <p class="small muted">Estimates use MET values and are rough. Your activity multiplier already includes routine exercise, so adding workout calories back on top can double count — the default is not to. The most reliable path is letting the weekly check-in absorb activity through your actual weight trend.</p></details>
      <details><summary>Browser limitations (honest list)</summary>
        <p class="small muted">• Reminders only fire while the app is open — web apps can't schedule true background notifications without a push server.<br>• Camera barcode scanning needs the Barcode Detection API (Chrome/Edge/Android; iOS Safari doesn't support it yet — manual entry always works).<br>• Voice input needs the Web Speech API (unavailable in some browsers).<br>• iOS may evict website data after long disuse — install to Home Screen and export backups regularly.<br>• Direct Apple Health / Google Fit / Fitbit sync isn't possible from a static web app; use CSV import/export instead.</p></details>`,
      { label: 'Help' });
  }

  function privacySheet() {
    UI.sheet(`
      <h2>Privacy & health notes</h2>
      <p class="small"><strong>Privacy.</strong> MacroPilot stores everything in your browser's local database on this device. There is no account, no server, no analytics, no ads, and no telemetry of any kind. The only optional network call is Open Food Facts search, which sends just your search text or barcode, only when you tap it, and can be disabled in Settings. Protect the device itself with a passcode — anyone who can unlock the device can open the app. Exported backups are unencrypted files; store them somewhere you trust.</p>
      <p class="small"><strong>Not medical advice.</strong> MacroPilot is an educational self-management tool. It does not diagnose, treat, or prescribe. Talk with a qualified healthcare professional or registered dietitian before changing your diet if any of these apply: pregnancy or breastfeeding · under 18 · history of an eating disorder · diabetes or glucose-lowering medication · kidney disease · significant cardiovascular or metabolic conditions · a medically prescribed diet · rapid unexplained weight change.</p>
      <p class="small"><strong>A note on pace.</strong> MacroPilot will warn rather than help when targets get too low. Slow progress that you can sustain beats fast progress that you can't. If food tracking ever starts to feel compulsive or distressing, that's a real signal worth taking to a professional — the app has no streaks or shame mechanics by design.</p>`,
      { label: 'Privacy' });
  }

  async function wipeSheet() {
    if (!(await UI.confirm('Delete ALL data?', 'This permanently erases every food log, weight, recipe, and setting on this device. <strong>Export a backup first.</strong> This cannot be undone.', 'I understand — continue', true))) return;
    const phrase = prompt('Type DELETE to confirm permanent erasure:');
    if (phrase !== 'DELETE') return UI.toast('Cancelled — nothing was deleted');
    try {
      await DB.deleteEverything();
      localStorage.removeItem('mp_route');
      localStorage.removeItem('mp_chart_range');
      location.reload();
    } catch (err) { UI.toast(err.message, 6000); }
  }

  // ---------- Demo data ----------
  async function loadDemo() {
    const realEntries = (await DB.all('entries')).filter((e) => !e.demo);
    if (realEntries.length > 0) {
      if (!(await UI.confirm('Add demo data?', `You already have ${realEntries.length} real diary entries. Demo data is tagged and removable, but it will mix into your charts until removed. Continue?`, 'Add demo data'))) return;
    }
    UI.toast('Generating four weeks of demo data…');
    const today = C.todayISO();
    const pick = (names) => {
      const f = App.foods.find((x) => x.nameLower.includes(names));
      return f;
    };
    const mealsPlan = [
      { meal: 'breakfast', items: [['oats, dry', 0.5, 'cup (81 g)'], ['blueberries', 0.75, 'cup (148 g)'], ['greek yogurt, nonfat', 1, 'container (170 g)']] },
      { meal: 'lunch', items: [['chicken breast, grilled', 1, 'breast (120 g)'], ['white rice, cooked', 1, 'cup (158 g)'], ['broccoli', 1, 'cup (156 g)'] ] },
      { meal: 'dinner', items: [['salmon', 1, 'fillet (150 g)'], ['sweet potato', 1, 'medium (114 g)'], ['mixed salad greens', 2, 'cup (36 g)'], ['olive oil', 0.5, 'tbsp (13.5 g)']] },
      { meal: 'snack', items: [['apple', 1, 'medium (182 g)'], ['almonds', 1, 'handful (28 g)']] }
    ];
    const startKg = (App.profile ? App.profile.weightKg : 82) + 1.8;
    for (let i = 28; i >= 1; i--) {
      const date = C.addDays(today, -i);
      const skipDay = i % 9 === 0; // occasional unlogged day, realistically
      if (!skipDay) {
        for (const mp of mealsPlan) {
          for (const [name, qty, unit] of mp.items) {
            const f = pick(name);
            if (!f) continue;
            const jitter = 0.85 + ((i * 7 + name.length) % 7) * 0.05;
            const en = App.makeEntry(f, Math.round(qty * jitter * 100) / 100, unit, mp.meal, date);
            en.demo = true;
            await DB.put('entries', en);
          }
        }
        if (i % 3 === 0) {
          const treat = pick(i % 6 === 0 ? 'ice cream' : 'dark chocolate');
          if (treat) { const en = App.makeEntry(treat, 1, treat.defaultUnit, 'snack', date); en.demo = true; await DB.put('entries', en); }
        }
      } else {
        await DB.put('days', { date, waterMl: 0, status: 'untracked', note: 'Demo: busy day, chose not to track', locked: false, demo: true });
      }
      // weight: downward trend + realistic noise + weekend bumps
      if (i % 1 === 0 && (i % 5 !== 2)) {
        const dow = new Date(date + 'T12:00').getDay();
        const noise = Math.sin(i * 2.7) * 0.5 + ((i * 13) % 7 - 3) * 0.12 + (dow === 1 ? 0.4 : 0);
        await DB.put('weights', { id: UI.uid('wt'), date, weightKg: Math.round((startKg - (28 - i) * 0.065 + noise) * 100) / 100, note: '', created: new Date().toISOString(), demo: true });
      }
      if (!skipDay) await DB.put('days', { date, waterMl: 1500 + (i % 4) * 400, status: 'normal', note: '', locked: false, demo: true });
    }
    // Measurements weekly
    for (const wk of [28, 21, 14, 7]) {
      await DB.put('measurements', { id: UI.uid('ms'), date: C.addDays(today, -wk), type: 'waist', valueCm: 92 - (28 - wk) * 0.1, created: new Date().toISOString(), demo: true });
    }
    // A custom food + recipes
    const cf = {
      id: UI.uid('fd'), name: 'Demo Protein Bar', brand: 'SampleBrand', nameLower: 'demo protein bar',
      source: 'label', barcode: '0000000000000',
      per100: { kcal: 360, protein: 33, carbs: 40, fat: 10, fiber: 12, satfat: 3, sugar: 8, addedsugar: 6, sodium: 300, chol: 10, potassium: 200, alcohol: 0 },
      units: [{ name: 'g', g: 1 }, { name: 'bar (60 g)', g: 60 }], defaultUnit: 'bar (60 g)', defaultQty: 1,
      basis: null, favorite: true, trusted: true, hidden: false, demo: true,
      created: new Date().toISOString(), updated: new Date().toISOString(), useCount: 5, lastUsed: new Date().toISOString()
    };
    await DB.put('foods', cf);
    const chicken = pick('chicken breast, boneless'), rice = pick('white rice, dry'), oil = pick('olive oil'), pepper = pick('bell pepper'), onion = pick('onion');
    if (chicken && rice && oil) {
      await DB.put('recipes', {
        id: UI.uid('rc'), name: 'Demo Chicken & Rice Bake', demo: true,
        ingredients: [
          { foodId: chicken.id, qty: 900, unit: 'g' },
          { foodId: rice.id, qty: 2, unit: 'cup (185 g)' },
          { foodId: oil.id, qty: 2, unit: 'tbsp (13.5 g)' },
          ...(pepper ? [{ foodId: pepper.id, qty: 2, unit: 'medium (119 g)' }] : []),
          ...(onion ? [{ foodId: onion.id, qty: 1, unit: 'medium (110 g)' }] : [])
        ],
        cookedWeight: 1900, servings: 5, notes: 'Demo recipe showing the cooked-yield feature: raw ingredients ≈2.1 kg cook down to 1.9 kg.',
        tags: ['demo', 'meal prep'], created: new Date().toISOString(), updated: new Date().toISOString()
      });
      const yog = pick('greek yogurt, nonfat'), berry = pick('strawberries'), honey = pick('honey');
      if (yog && berry) await DB.put('recipes', {
        id: UI.uid('rc'), name: 'Demo Berry Yogurt Bowl', demo: true,
        ingredients: [{ foodId: yog.id, qty: 1, unit: 'cup (227 g)' }, { foodId: berry.id, qty: 1, unit: 'cup (152 g)' }, ...(honey ? [{ foodId: honey.id, qty: 1, unit: 'tbsp (21 g)' }] : [])],
        cookedWeight: 0, servings: 1, notes: '', tags: ['demo'], created: new Date().toISOString(), updated: new Date().toISOString()
      });
    }
    // Check-ins: one no-change, one applied adjustment
    await DB.put('checkins', {
      id: UI.uid('ck'), date: C.addDays(today, -14), demo: true,
      stats: { avgKcal: 2130, kgPerWeek: -0.31, estTdee: 2470, daysReliable: 12, weighIns: 11, confidence: 'medium' },
      recommendedDelta: 0, reasons: ['Demo: trend within 15% of target — no change.'], decision: 'accepted', appliedDelta: 0, prevTarget: 2100, created: new Date().toISOString()
    });
    await DB.put('checkins', {
      id: UI.uid('ck'), date: C.addDays(today, -7), demo: true,
      stats: { avgKcal: 2150, kgPerWeek: -0.18, estTdee: 2350, daysReliable: 13, weighIns: 12, confidence: 'high' },
      recommendedDelta: -120, reasons: ['Demo: trend slower than target; modest reduction recommended.'], decision: 'accepted', appliedDelta: -120, prevTarget: 2100, created: new Date().toISOString()
    });
    // Planned meals tomorrow
    for (const [name, qty, unit] of mealsPlan[0].items) {
      const f = pick(name); if (!f) continue;
      const en = App.makeEntry(f, qty, unit, 'breakfast', C.addDays(today, 1), 'planned');
      en.demo = true; await DB.put('entries', en);
    }
    await App.reloadCaches();
    UI.toast('Demo data loaded — explore, then remove it from this same menu', 5000);
    UI.refresh();
  }

  async function removeDemo() {
    if (!(await UI.confirm('Remove demo data?', 'All records tagged as demo will be permanently removed. Your real data is untouched.', 'Remove demo data', true))) return;
    const stores = ['entries', 'weights', 'measurements', 'activities', 'checkins', 'recipes', 'foods', 'meals'];
    let n = 0;
    for (const st of stores) {
      const all = await DB.all(st);
      for (const rec of all) if (rec.demo) { await DB.del(st, rec.id); n++; }
    }
    const days = await DB.all('days');
    for (const dRec of days) if (dRec.demo) { await DB.del('days', dRec.date); n++; }
    await App.reloadCaches();
    UI.toast(`Removed ${n} demo records`);
    UI.refresh();
  }
})();
