/* MacroPilot — calculation engine.
   Units, energy expenditure, macro targets, weight-trend smoothing,
   adaptive coaching, exercise estimates. Global: window.CALC */
(function () {
  'use strict';

  // ---------- Units ----------
  const KG_PER_LB = 0.45359237;
  const CM_PER_IN = 2.54;
  const KCAL_PER_KG = 7700;   // approximate energy content of body-mass change
  const KCAL_PER_LB = 3500;

  const MASS_UNITS = { g: 1, oz: 28.3495, lb: 453.592 };
  // Volume units resolved via a food's gramsPerMl (default 1.0 like water)
  const VOL_UNITS = { ml: 1, floz: 29.5735, cup: 240, tbsp: 15, tsp: 5 };

  function kgToDisplay(kg, units) { return units === 'us' ? kg / KG_PER_LB : kg; }
  function displayToKg(v, units) { return units === 'us' ? v * KG_PER_LB : v; }
  function weightUnitLabel(units) { return units === 'us' ? 'lb' : 'kg'; }
  function cmToDisplay(cm, units) { return units === 'us' ? cm / CM_PER_IN : cm; }
  function displayToCm(v, units) { return units === 'us' ? v * CM_PER_IN : v; }

  // Convert a quantity+unit on a specific food into grams.
  // Checks the food's own unit list first (covers "slice", "scoop", "cup"
  // with food-specific weights), then generic mass units, then volume via
  // gramsPerMl (default 1).
  function toGrams(food, qty, unitName) {
    qty = Number(qty) || 0;
    if (food && Array.isArray(food.units)) {
      const u = food.units.find((x) => x.name === unitName);
      if (u) return qty * u.g;
    }
    if (MASS_UNITS[unitName] != null) return qty * MASS_UNITS[unitName];
    if (VOL_UNITS[unitName] != null) {
      const density = (food && food.gramsPerMl) || 1;
      return qty * VOL_UNITS[unitName] * density;
    }
    return qty; // fall back: treat as grams
  }

  // Nutrients for a food at `grams`.
  function nutrientsFor(food, grams) {
    const out = {};
    const per = food.per100 || {};
    for (const k of Object.keys(per)) out[k] = (per[k] || 0) * grams / 100;
    return out;
  }

  // Parse "1", "1.5", "1/2", "1 1/2", "½" into a number. Returns NaN if invalid.
  function parseQty(str) {
    if (typeof str === 'number') return str;
    str = String(str || '').trim()
      .replace('½', '1/2').replace('¼', '1/4').replace('¾', '3/4')
      .replace('⅓', '1/3').replace('⅔', '2/3').replace('⅛', '1/8');
    let m = str.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
    m = str.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m) return Number(m[1]) / Number(m[2]);
    const n = Number(str.replace(',', '.'));
    return isFinite(n) ? n : NaN;
  }

  // ---------- Energy expenditure ----------
  const ACTIVITY = {
    sedentary: { mult: 1.2, label: 'Sedentary (desk job, little exercise)' },
    light: { mult: 1.375, label: 'Lightly active (1–3 workouts/week or on feet some of day)' },
    moderate: { mult: 1.55, label: 'Moderately active (3–5 workouts/week)' },
    very: { mult: 1.725, label: 'Very active (6–7 hard workouts/week)' },
    extra: { mult: 1.9, label: 'Extremely active (physical job + training)' }
  };

  // Mifflin-St Jeor resting energy expenditure (kcal/day).
  function bmr(sexForCalc, weightKg, heightCm, age) {
    const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
    return sexForCalc === 'male' ? base + 5 : base - 161;
  }

  function tdee(profile) {
    const b = bmr(profile.sex, profile.weightKg, profile.heightCm, profile.age);
    const mult = (ACTIVITY[profile.activity] || ACTIVITY.light).mult;
    return { bmr: Math.round(b), mult, tdee: Math.round(b * mult) };
  }

  // Daily kcal delta for a weekly rate (kg/week; negative = loss).
  function dailyDeltaForRate(rateKgPerWeek) {
    return Math.round(rateKgPerWeek * KCAL_PER_KG / 7);
  }

  // Safety floors used for cautions (not hard blocks — user stays in control,
  // but we warn clearly).
  function calorieFloor(sex) { return sex === 'male' ? 1500 : 1200; }

  // Build a complete plan from a profile. Returns transparent breakdown.
  function buildPlan(profile) {
    const e = tdee(profile);
    const delta = dailyDeltaForRate(profile.rateKgPerWeek || 0);
    let kcal = e.tdee + delta;
    const floor = calorieFloor(profile.sex);
    const warnings = [];
    if (kcal < floor) {
      warnings.push(`This target is below ${floor} kcal/day, which is generally considered too low without medical supervision. Consider a slower rate, and talk with a healthcare professional or registered dietitian before continuing.`);
    }
    const weeklyRateLb = (profile.rateKgPerWeek || 0) / KG_PER_LB;
    const pctBw = Math.abs(profile.rateKgPerWeek || 0) / profile.weightKg * 100;
    if (pctBw > 1) {
      warnings.push('The selected rate is faster than about 1% of body weight per week, which is aggressive and harder to sustain. A slower rate usually preserves more muscle and energy.');
    }
    kcal = Math.max(kcal, 800); // never render an absurd target
    const macros = macroTargets(profile, kcal);
    return {
      bmr: e.bmr, activityMult: e.mult, tdee: e.tdee,
      dailyDelta: delta, kcalTarget: Math.round(kcal),
      weeklyRateKg: profile.rateKgPerWeek || 0, weeklyRateLb: Math.round(weeklyRateLb * 100) / 100,
      protein: macros.protein, carbs: macros.carbs, fat: macros.fat,
      warnings
    };
  }

  // Protein strategies (grams).
  function proteinGrams(profile) {
    const s = profile.proteinStrategy || 'current';
    const perKg = profile.proteinPerKg || 1.8; // ~0.82 g/lb default
    if (s === 'manual' && profile.proteinManual) return Math.round(profile.proteinManual);
    if (s === 'goal') return Math.round(perKg * (profile.goalWeightKg || profile.weightKg));
    if (s === 'lbm' && profile.bodyFatPct) {
      const lbm = profile.weightKg * (1 - profile.bodyFatPct / 100);
      return Math.round(2.2 * lbm);
    }
    return Math.round(perKg * profile.weightKg);
  }

  function macroTargets(profile, kcal) {
    const protein = proteinGrams(profile);
    let fat;
    if (profile.fatStrategy === 'grams' && profile.fatManual) fat = Math.round(profile.fatManual);
    else {
      const pct = (profile.fatPercent || 27) / 100;
      fat = Math.round(kcal * pct / 9);
    }
    // Fat minimum ~0.6 g/kg for hormonal health
    const fatMin = Math.round(0.6 * profile.weightKg);
    if (fat < fatMin) fat = fatMin;
    let carbs = Math.round((kcal - protein * 4 - fat * 9) / 4);
    if (carbs < 0) carbs = 0;
    return { protein, fat, carbs };
  }

  function kcalFromMacros(p, c, f, alcohol) {
    return Math.round((p || 0) * 4 + (c || 0) * 4 + (f || 0) * 9 + (alcohol || 0) * 7);
  }

  // ---------- Weight trend (EWMA) ----------
  // entries: [{date:'YYYY-MM-DD', weightKg}] sorted ascending, one per date.
  // Returns [{date, weightKg, trendKg}]
  function trendSeries(weights, alpha) {
    alpha = alpha || 0.1;
    const sorted = [...weights].sort((a, b) => a.date < b.date ? -1 : 1);
    let trend = null;
    return sorted.map((w) => {
      trend = trend == null ? w.weightKg : trend + alpha * (w.weightKg - trend);
      return { date: w.date, weightKg: w.weightKg, trendKg: trend };
    });
  }

  // Least-squares slope over {x: day index, y: value}. Returns per-day slope.
  function slope(points) {
    const n = points.length;
    if (n < 2) return 0;
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (const p of points) { sx += p.x; sy += p.y; sxy += p.x * p.y; sxx += p.x * p.x; }
    const denom = n * sxx - sx * sx;
    return denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  }

  // ---------- Adaptive coaching ----------
  // Inputs:
  //   days: [{date, kcal, logged(bool), reliable(bool)}] — intake per day
  //   weights: [{date, weightKg}]
  //   plan: current plan {kcalTarget, weeklyRateKg}
  //   opts: {units, alpha, sensitivity: 'gentle'|'standard'|'responsive', windowDays}
  // Output: full check-in object with recommendation + reasons, or reason why not.
  function weeklyCheckin(days, weights, plan, opts) {
    opts = opts || {};
    const windowDays = opts.windowDays || 21;
    const alpha = opts.alpha || 0.1;
    const sens = opts.sensitivity || 'standard';
    const maxAdj = { gentle: 100, standard: 150, responsive: 250 }[sens] || 150;
    const damp = { gentle: 0.4, standard: 0.6, responsive: 0.8 }[sens] || 0.6;

    const today = new Date();
    const cutoff = isoDate(new Date(today.getTime() - windowDays * 86400000));
    const win = days.filter((d) => d.date >= cutoff);
    const reliable = win.filter((d) => d.logged && d.reliable);
    const winWeights = weights.filter((w) => w.date >= cutoff);

    const result = {
      windowDays,
      daysLogged: win.filter((d) => d.logged).length,
      daysReliable: reliable.length,
      weighIns: winWeights.length,
      ready: true, blockers: []
    };

    if (reliable.length < 10) {
      result.ready = false;
      result.blockers.push(`Only ${reliable.length} reliably logged days in the last ${windowDays} — at least 10 are needed for a trustworthy estimate.`);
    }
    if (winWeights.length < 8) {
      result.ready = false;
      result.blockers.push(`Only ${winWeights.length} weigh-ins in the last ${windowDays} days — at least 8 are needed to read the trend.`);
    }
    if (!result.ready) return result;

    // Average intake over reliable days only.
    const avgKcal = Math.round(reliable.reduce((s, d) => s + d.kcal, 0) / reliable.length);

    // Trend from EWMA slope (robust to single-day fluctuations).
    const t = trendSeries(weights, alpha).filter((w) => w.date >= cutoff);
    const t0 = new Date(t[0].date).getTime();
    const pts = t.map((w) => ({ x: (new Date(w.date).getTime() - t0) / 86400000, y: w.trendKg }));
    const kgPerDay = slope(pts);
    const kgPerWeek = kgPerDay * 7;

    // Estimated maintenance = intake − stored/released energy.
    const estTdee = Math.round(avgKcal - kgPerDay * KCAL_PER_KG);

    const targetRate = plan.weeklyRateKg || 0;         // negative = losing
    const gapKgPerWeek = kgPerWeek - targetRate;       // + means losing slower than target
    const gapKcalPerDay = gapKgPerWeek * KCAL_PER_KG / 7;

    // Confidence from data completeness.
    const completeness = reliable.length / windowDays;
    const weighDensity = winWeights.length / windowDays;
    const confScore = completeness * 0.6 + weighDensity * 0.4;
    const confidence = confScore > 0.8 ? 'high' : confScore > 0.55 ? 'medium' : 'low';

    // Deadband: don't chase small gaps.
    const deadband = 0.045 * Math.max(1, Math.abs(estTdee) / 22); // ~100 kcal at 2200
    let recommendedDelta = 0;
    if (Math.abs(gapKcalPerDay) > Math.max(100, deadband)) {
      recommendedDelta = -Math.round(gapKcalPerDay * damp / 10) * 10;
      recommendedDelta = Math.max(-maxAdj, Math.min(maxAdj, recommendedDelta));
    }
    if (confidence === 'low') recommendedDelta = Math.round(recommendedDelta / 2 / 10) * 10;

    let newTarget = plan.kcalTarget + recommendedDelta;

    const u = opts.units || 'metric';
    const rateStr = (x) => u === 'us'
      ? `${Math.abs(x / KG_PER_LB).toFixed(1)} lb/week`
      : `${Math.abs(x).toFixed(2)} kg/week`;
    const dir = (x) => x < -0.01 ? 'decreased' : x > 0.01 ? 'increased' : 'held steady';

    const reasons = [];
    reasons.push(`Over the last ${windowDays} days your smoothed weight trend ${dir(kgPerWeek)} about ${rateStr(kgPerWeek)} while your average intake on reliably logged days was ${avgKcal.toLocaleString()} kcal.`);
    reasons.push(`That implies your maintenance is roughly ${estTdee.toLocaleString()} kcal/day right now. This is an estimate — logging accuracy, water shifts, and normal fluctuation all add uncertainty.`);
    if (recommendedDelta === 0) {
      reasons.push(`Your observed rate is close to your selected target of ${rateStr(targetRate)}, so no change is recommended. Keep doing what you're doing.`);
    } else if (recommendedDelta < 0) {
      reasons.push(`Your observed rate is slower than your target of ${rateStr(targetRate)}. A modest reduction of ${Math.abs(recommendedDelta)} kcal/day should move you closer without a drastic change.`);
    } else {
      reasons.push(`You're losing faster than your target of ${rateStr(targetRate)}. Adding ${recommendedDelta} kcal/day keeps progress sustainable and protects energy and lean mass.`);
    }
    if (confidence !== 'high') {
      reasons.push(`Confidence is ${confidence} because ${reliable.length}/${windowDays} days were reliably logged and there were ${winWeights.length} weigh-ins. More consistent logging sharpens the estimate.`);
    }

    // Never recommend below the floor.
    const floor = opts.floor || 1200;
    if (newTarget < floor) {
      newTarget = floor;
      recommendedDelta = floor - plan.kcalTarget;
      reasons.push(`The recommendation was limited so your target does not fall below ${floor} kcal/day. If progress stalls at this level, please speak with a healthcare professional rather than cutting further.`);
    }

    return Object.assign(result, {
      avgKcal, kgPerWeek, estTdee, targetRate,
      observedVsTarget: gapKgPerWeek,
      recommendedDelta, newTarget, confidence, reasons
    });
  }

  // ---------- Exercise (MET estimates) ----------
  const MET = {
    strength: 4.5, walking: 3.5, running: 9.0, cycling: 7.0,
    swimming: 6.5, class: 6.0, sports: 7.0, custom: 5.0
  };
  function exerciseKcal(type, minutes, weightKg) {
    const met = MET[type] || 5;
    return Math.round(met * 3.5 * weightKg / 200 * minutes);
  }

  // ---------- Dates ----------
  function isoDate(d) {
    // Local-time ISO date (avoids UTC off-by-one for evening users).
    const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  function todayISO() { return isoDate(new Date()); }
  function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + n);
    return isoDate(dt);
  }
  function fmtDate(iso, style) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (style === 'short') return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    if (style === 'dow') return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  }

  window.CALC = {
    KG_PER_LB, CM_PER_IN, KCAL_PER_KG, KCAL_PER_LB,
    MASS_UNITS, VOL_UNITS, ACTIVITY, MET,
    kgToDisplay, displayToKg, weightUnitLabel, cmToDisplay, displayToCm,
    toGrams, nutrientsFor, parseQty,
    bmr, tdee, dailyDeltaForRate, calorieFloor, buildPlan, proteinGrams,
    macroTargets, kcalFromMacros,
    trendSeries, slope, weeklyCheckin, exerciseKcal,
    isoDate, todayISO, addDays, fmtDate
  };
})();
