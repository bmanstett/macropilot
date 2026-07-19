/* MacroPilot — natural-language food entry parser.
   Parses "6 oz grilled chicken, 1 cup rice, 2 tbsp salsa" against the local
   food database. Every parse is shown for confirmation before saving.
   Global: window.PARSER */
(function () {
  'use strict';

  const UNIT_ALIASES = {
    g: 'g', gram: 'g', grams: 'g', gr: 'g',
    oz: 'oz', ounce: 'oz', ounces: 'oz',
    lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
    ml: 'ml', milliliter: 'ml', milliliters: 'ml',
    floz: 'floz', 'fl oz': 'floz',
    cup: 'cup', cups: 'cup', c: 'cup',
    tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tbs: 'tbsp',
    tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
    slice: 'slice', slices: 'slice',
    piece: 'piece', pieces: 'piece', pc: 'piece',
    serving: 'serving', servings: 'serving', srv: 'serving',
    scoop: 'scoop', scoops: 'scoop',
    can: 'can', cans: 'can',
    egg: 'egg', eggs: 'egg',
    small: 'small', medium: 'medium', large: 'large',
    handful: 'handful',
    bar: 'bar', glass: 'glass', container: 'container', breast: 'breast', fillet: 'fillet'
  };

  const QTY_RE = /^((?:\d+\s+\d+\s*\/\s*\d+)|(?:\d+\s*\/\s*\d+)|(?:\d*\.?\d+)|[½¼¾⅓⅔⅛])\s*/;
  const A_RE = /^(a|an|one)\s+/i;

  // Split a free-text line into candidate item phrases.
  function splitItems(text) {
    return String(text || '')
      .split(/,|;|\band\b|\bwith\b|\bplus\b|\n/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  // Parse one phrase into {qty, unit, query}
  function parsePhrase(phrase) {
    let rest = phrase.trim();
    let qty = 1, unit = null;

    const aM = rest.match(A_RE);
    if (aM) { qty = 1; rest = rest.slice(aM[0].length); }
    else {
      const qM = rest.match(QTY_RE);
      if (qM) {
        qty = window.CALC.parseQty(qM[1]);
        if (!isFinite(qty) || qty <= 0) qty = 1;
        rest = rest.slice(qM[0].length);
      }
    }

    // Try two-word unit ("fl oz") then one-word
    const words = rest.split(/\s+/);
    if (words.length >= 2) {
      const two = (words[0] + ' ' + words[1]).toLowerCase();
      if (UNIT_ALIASES[two]) { unit = UNIT_ALIASES[two]; rest = words.slice(2).join(' '); }
    }
    if (!unit && words.length >= 1) {
      const one = words[0].toLowerCase().replace(/[.,]/g, '');
      if (UNIT_ALIASES[one]) { unit = UNIT_ALIASES[one]; rest = words.slice(1).join(' '); }
    }
    rest = rest.replace(/^of\s+/i, '').trim();
    // "2 eggs" / "1 banana-style" phrases: the count word IS the food. When the
    // unit token consumed everything, search for the token itself.
    return { qty, unit, query: rest || unit || phrase.trim() };
  }

  // Score how well a food matches a query (0..1). Plural-insensitive:
  // "eggs" matches "Egg, whole, large".
  function singular(w) { return w.replace(/([^su])s$/, '$1'); }
  function matchScore(food, query) {
    const q = query.toLowerCase().trim();
    const qs = singular(q);
    const name = food.nameLower || food.name.toLowerCase();
    if (!q) return 0;
    if (name === q || name === qs) return 1;
    if (name.startsWith(q) || name.startsWith(qs)) return 0.9;
    if (name.includes(q) || name.includes(qs)) return 0.75;
    const qWords = q.split(/\s+/).filter((w) => w.length > 2);
    if (qWords.length === 0) return 0;
    let hits = 0;
    for (const w of qWords) if (name.includes(w) || name.includes(singular(w))) hits++;
    return hits === 0 ? 0 : 0.4 + 0.35 * (hits / qWords.length);
  }

  // Choose the best unit on the matched food for the parsed unit token.
  function resolveUnit(food, unitToken, qty) {
    if (!unitToken) {
      return { unit: food.defaultUnit || 'g', qty: qty === 1 && (food.defaultUnit === 'g' || !food.defaultUnit) ? (food.defaultQty || 100) : qty };
    }
    // Exact generic units
    if (['g', 'oz', 'lb', 'ml', 'floz', 'cup', 'tbsp', 'tsp'].includes(unitToken)) {
      const own = (food.units || []).find((u) => u.name.toLowerCase().startsWith(unitToken));
      return { unit: own ? own.name : unitToken, qty };
    }
    // Food-specific unit whose name contains the token (e.g. "slice (32 g)")
    const own = (food.units || []).find((u) => u.name.toLowerCase().includes(unitToken));
    if (own) return { unit: own.name, qty };
    // "serving" → default unit
    if (unitToken === 'serving') return { unit: food.defaultUnit || 'g', qty: qty * (food.defaultUnit === 'g' ? (food.defaultQty || 100) : 1) };
    return { unit: food.defaultUnit || 'g', qty };
  }

  // Main entry: parse text against a food list. Returns items needing confirmation.
  function parse(text, foods) {
    const phrases = splitItems(text);
    return phrases.map((phrase) => {
      const p = parsePhrase(phrase);
      const scored = foods
        .filter((f) => !f.hidden)
        .map((f) => ({ food: f, score: matchScore(f, p.query) + (f.useCount ? Math.min(0.1, f.useCount * 0.01) : 0) }))
        .filter((x) => x.score >= 0.4)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
      const best = scored[0] || null;
      let resolved = null;
      if (best) resolved = resolveUnit(best.food, p.unit, p.qty);
      return {
        phrase,
        query: p.query,
        qty: p.qty,
        unitToken: p.unit,
        match: best ? best.food : null,
        confidence: best ? Math.min(1, best.score) : 0,
        alternatives: scored.slice(1).map((x) => x.food),
        resolvedUnit: resolved ? resolved.unit : null,
        resolvedQty: resolved ? resolved.qty : p.qty
      };
    });
  }

  window.PARSER = { parse, splitItems, parsePhrase, matchScore };
})();
