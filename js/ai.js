/* MacroPilot — optional AI photo analysis via the Anthropic Claude API.
   - Bring-your-own API key, entered in Settings and stored only on this device.
   - The photo is downscaled on-device and sent to api.anthropic.com ONLY when
     you tap Analyze. Estimates are always shown for confirmation and editing
     before anything is saved — photo estimates are approximations, not facts.
   Global: window.AI */
(function () {
  'use strict';
  const C = window.CALC, esc = () => {};

  const API_URL = 'https://api.anthropic.com/v1/messages';
  const MODELS = [
    { id: 'claude-opus-4-8', label: 'Claude Opus 4.8 — most accurate (~1–4¢/photo)' },
    { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5 — cheapest (<1¢/photo)' }
  ];

  const SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['is_food', 'items', 'notes'],
    properties: {
      is_food: { type: 'boolean' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'portion', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'confidence'],
          properties: {
            name: { type: 'string' },
            portion: { type: 'string' },
            grams: { type: 'number' },
            kcal: { type: 'number' },
            protein_g: { type: 'number' },
            carbs_g: { type: 'number' },
            fat_g: { type: 'number' },
            fiber_g: { type: 'number' },
            confidence: { type: 'string', enum: ['low', 'medium', 'high'] }
          }
        }
      },
      notes: { type: 'string' }
    }
  };

  const PROMPT = `Identify each distinct food or drink in this photo and estimate its portion size and nutrition.

Guidelines:
- Estimate the visible plated portion, not a standard serving.
- Use plate/utensil scale cues when available; state your portion assumption in "portion" (e.g. "about 1.5 cups, half the plate").
- kcal, protein_g, carbs_g, fat_g, fiber_g are for the estimated portion, not per 100 g.
- Set "confidence" honestly: "low" when the food or amount is hard to judge (sauces, mixed dishes, hidden ingredients).
- If the image contains no food or drink, set is_food to false with an empty items array and explain in notes.
- In "notes", mention anything that materially affects accuracy (hidden oil/butter, dressing, cooking method uncertainty).`;

  async function getCfg() { return (await DB.kvGet('aiPhoto')) || null; }
  async function setCfg(cfg) { await DB.kvSet('aiPhoto', cfg); }

  // Downscale on-device so we send a small image (faster, cheaper, more private).
  async function fileToJpegBase64(file, maxDim) {
    maxDim = maxDim || 1024;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return dataUrl.split(',')[1];
  }

  async function analyze(file, cfg) {
    const b64 = await fileToJpegBase64(file);
    const body = {
      model: cfg.model || 'claude-opus-4-8',
      max_tokens: 2000,
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
          { type: 'text', text: PROMPT }
        ]
      }]
    };
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(body)
    });
    if (res.status === 401) throw new Error('The API key was rejected (401). Check it in Settings → AI photo analysis.');
    if (res.status === 429) throw new Error('Rate limited (429) — wait a moment and try again.');
    if (!res.ok) {
      let msg = 'API error ' + res.status;
      try { msg += ': ' + (await res.json()).error.message; } catch (_) {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (data.stop_reason === 'refusal') throw new Error('The model declined to analyze this image.');
    const text = (data.content || []).find((blk) => blk.type === 'text');
    if (!text) throw new Error('No analysis returned.');
    let parsed;
    try { parsed = JSON.parse(text.text); }
    catch (_) { throw new Error('Could not parse the analysis result.'); }
    return parsed;
  }

  // ---------- Photo logging sheet ----------
  async function openSheet(ctx) {
    ctx = ctx || {};
    const cfg = await getCfg();
    const configured = !!(cfg && cfg.apiKey);
    const s = UI.sheet(`
      <h2>📸 Photo logging</h2>
      ${configured
        ? `<p class="muted small">Take or choose a meal photo. It's downscaled on your phone and sent to Anthropic's Claude API (using your key) only when you tap Analyze. <strong>Every value is an estimate you confirm and can edit</strong> — photo estimates are approximations, especially for oils, sauces, and mixed dishes.</p>`
        : `<p class="notice">AI photo analysis isn't set up yet. Add your Anthropic API key in <strong>More → AI photo analysis</strong> to enable it. You can still attach a photo to today's diary and log the foods manually.</p>`}
      <label class="field"><span>Meal photo</span><input type="file" accept="image/*" capture="environment"></label>
      <div class="row" data-previewrow style="display:none"><img data-img style="max-width:100%;max-height:220px;border-radius:12px" alt="Selected meal photo"></div>
      <div class="stack mt">
        ${configured ? `<button class="btn btn-primary btn-block" data-x="analyze" disabled>🔍 Analyze photo</button>` : `<button class="btn btn-primary btn-block" data-x="setup">Set up AI photo analysis</button>`}
        <button class="btn btn-block" data-x="attach" disabled>Attach photo to diary only (no AI)</button>
      </div>
      <p class="tiny" data-st></p>
      <div data-out></div>`, { label: 'Photo logging' });

    let file = null;
    const st = s.root.querySelector('[data-st]');
    s.root.querySelector('input[type=file]').addEventListener('change', (e) => {
      file = e.target.files[0] || null;
      const btnA = s.root.querySelector('[data-x="analyze"]');
      if (btnA) btnA.disabled = !file;
      s.root.querySelector('[data-x="attach"]').disabled = !file;
      if (file) {
        const img = s.root.querySelector('[data-img]');
        img.src = URL.createObjectURL(file);
        s.root.querySelector('[data-previewrow]').style.display = '';
      }
    });

    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'setup') { s.close(); settingsSheet(); return; }
      if (x.dataset.x === 'attach') {
        if (!file) return;
        const date = ctx.date || App.diaryDate;
        await DB.put('photos', { id: UI.uid('ph'), date, kind: 'meal', blob: file, created: new Date().toISOString() });
        s.close(); UI.toast('Photo attached to ' + CALC.fmtDate(date, 'short') + ' — log the foods with search or Describe');
        return;
      }
      if (x.dataset.x !== 'analyze' || !file) return;
      x.disabled = true;
      st.textContent = 'Analyzing… this usually takes a few seconds.';
      try {
        const result = await analyze(file, cfg);
        st.textContent = '';
        renderResult(s, result, file, ctx);
      } catch (err) {
        st.textContent = 'Analysis failed: ' + (err.message || err);
      }
      x.disabled = false;
    });
  }

  function renderResult(s, result, file, ctx) {
    const out = s.root.querySelector('[data-out]');
    if (!result.is_food || !result.items.length) {
      out.innerHTML = `<p class="notice">No food was recognized in this photo.${result.notes ? ' ' + UI.esc(result.notes) : ''}</p>`;
      return;
    }
    const confBadge = (c) => c === 'high' ? '<span class="badge verified">high confidence</span>'
      : c === 'medium' ? '<span class="badge info">medium confidence</span>' : '<span class="badge warn">low confidence</span>';
    out.innerHTML = `
      <h3>AI estimate — review & edit</h3>
      <p class="tiny">These are visual estimates, not measurements. Adjust anything that looks off before adding. ${result.notes ? 'Model notes: ' + UI.esc(result.notes) : ''}</p>
      ${result.items.map((it, i) => `
        <div class="card" data-item="${i}" style="padding:12px">
          <div class="spread"><input data-f="name" value="${UI.esc(it.name)}" aria-label="Food name" style="font-weight:600"> ${confBadge(it.confidence)}</div>
          <p class="tiny" style="margin:4px 0">Estimated portion: ${UI.esc(it.portion)} (~${Math.round(it.grams)} g)</p>
          <div class="field-pair">
            <label class="field"><span>Calories</span><input inputmode="numeric" data-f="kcal" value="${Math.round(it.kcal)}"></label>
            <label class="field"><span>Protein (g)</span><input inputmode="decimal" data-f="protein" value="${Math.round(it.protein_g)}"></label>
          </div>
          <div class="field-pair">
            <label class="field"><span>Carbs (g)</span><input inputmode="decimal" data-f="carbs" value="${Math.round(it.carbs_g)}"></label>
            <label class="field"><span>Fat (g)</span><input inputmode="decimal" data-f="fat" value="${Math.round(it.fat_g)}"></label>
          </div>
          <label class="check"><input type="checkbox" data-f="use" checked><span>Add this item</span></label>
        </div>`).join('')}
      <label class="field"><span>Meal</span><select data-f="meal">${App.mealSections().map((m) => `<option value="${m.id}" ${m.id === ctx.meal ? 'selected' : ''}>${UI.esc(m.label)}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-f="savephoto" checked><span>Attach the photo to the diary too</span></label>
      <button class="btn btn-primary btn-block" data-x="saveitems">Add confirmed items</button>`;
    out.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-x="saveitems"]')) return;
      const date = ctx.date || App.diaryDate;
      if ((await App.dayMeta(date)).locked) return UI.toast('That day is locked');
      const meal = out.querySelector('[data-f="meal"]').value;
      let added = 0;
      for (const card of out.querySelectorAll('[data-item]')) {
        if (!card.querySelector('[data-f="use"]').checked) continue;
        const num = (k) => { const n = Number(card.querySelector(`[data-f="${k}"]`).value); return isFinite(n) && n >= 0 ? n : 0; };
        const kcal = num('kcal');
        if (kcal <= 0 || kcal > 20000) continue;
        const idx = Number(card.dataset.item);
        await App.saveEntry({
          id: UI.uid('en'), date, meal, type: 'quick',
          name: card.querySelector('[data-f="name"]').value.trim() || 'Photo item',
          qty: 1, unit: 'serving', grams: Math.round(result.items[idx].grams) || null,
          nutrients: {
            kcal, protein: num('protein'), carbs: num('carbs'), fat: num('fat'),
            fiber: Math.round(result.items[idx].fiber_g * 10) / 10 || 0,
            satfat: 0, sugar: 0, addedsugar: 0, sodium: 0, chol: 0, potassium: 0, alcohol: 0
          },
          status: 'eaten', time: new Date().toTimeString().slice(0, 5),
          source: 'estimated', note: 'AI photo estimate (' + result.items[idx].confidence + ' confidence)'
        });
        added++;
      }
      if (out.querySelector('[data-f="savephoto"]').checked && file) {
        await DB.put('photos', { id: UI.uid('ph'), date, kind: 'meal', blob: file, created: new Date().toISOString() });
      }
      s.close();
      UI.toast(added ? `Added ${added} estimated item(s) — tap any entry to fine-tune` : 'Nothing added');
      if (added) { App.diaryDate = date; if (App.route === 'add') UI.go('diary'); else UI.refresh(); }
    }, { once: true });
  }

  // ---------- Settings sheet ----------
  async function settingsSheet() {
    const cfg = (await getCfg()) || { apiKey: '', model: 'claude-opus-4-8' };
    const s = UI.sheet(`
      <h2>AI photo analysis</h2>
      <p class="muted small">Estimate calories and macros from a meal photo using Anthropic's Claude API with <strong>your own API key</strong>. Pay-per-use from your key: very roughly 1–4¢ per photo on Opus, well under 1¢ on Haiku. Photos are downscaled on-device and sent only when you tap Analyze — never automatically.</p>
      <details ${cfg.apiKey ? '' : 'open'}><summary>How to get an API key (2 minutes)</summary>
        <ol class="small" style="padding-left:20px">
          <li>Create an account at <strong>platform.claude.com</strong> and add a small amount of credit ($5 lasts a very long time at these prices).</li>
          <li>Go to <em>API keys → Create key</em>, copy it, and paste it below.</li>
        </ol>
      </details>
      <label class="field"><span>Anthropic API key</span><input type="password" data-k="key" value="${UI.esc(cfg.apiKey)}" autocomplete="off" placeholder="sk-ant-...">
        <p class="hint">Stored only in this app's local database on this device.</p></label>
      <label class="field"><span>Model</span><select data-k="model">${MODELS.map((m) => `<option value="${m.id}" ${cfg.model === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
      <p class="tiny">Honesty note: photo estimates are useful ballparks, not measurements. Hidden oils, sauces, and portion depth can swing real values by 30% or more — the app labels these entries as estimates and always lets you edit them.</p>
      <div class="stack">
        <button class="btn btn-primary btn-block" data-x="save">Save</button>
        ${cfg.apiKey ? '<button class="btn btn-block btn-danger" data-x="off">Turn off & forget key</button>' : ''}
      </div>`, { label: 'AI photo analysis' });
    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      if (x.dataset.x === 'save') {
        cfg.apiKey = s.root.querySelector('[data-k="key"]').value.trim();
        cfg.model = s.root.querySelector('[data-k="model"]').value;
        if (!cfg.apiKey) return UI.toast('Paste your API key first');
        await setCfg(cfg);
        s.close(); UI.toast('Saved — use 📸 Photo from the Add screen');
      }
      if (x.dataset.x === 'off') {
        if (await UI.confirm('Turn off photo analysis?', 'The API key is removed from this device.', 'Turn off', true)) {
          await DB.kvDel('aiPhoto');
          s.close(); UI.toast('Photo analysis turned off');
        }
      }
    });
  }

  window.AI = { openSheet, settingsSheet, analyze, getCfg };
})();
