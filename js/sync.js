/* MacroPilot — optional encrypted cloud backup to a private GitHub repository.
   - Everything is encrypted ON DEVICE with AES-256-GCM (key derived from your
     passphrase via PBKDF2, 310k iterations) before it leaves the phone.
     GitHub only ever stores ciphertext.
   - Uses the GitHub Contents API with a fine-grained personal access token
     scoped to ONE private repo. Token and passphrase are stored only in this
     device's local database, like all other app data.
   Global: window.SYNC */
(function () {
  'use strict';

  const API = 'https://api.github.com';
  const FILE_PATH = 'macropilot-backup.enc.json';
  const PBKDF2_ITERS = 310000;

  // ---------- base64 helpers (binary-safe, chunked) ----------
  function b64encode(bytes) {
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(s);
  }
  function b64decode(str) {
    const bin = atob(str.replace(/\s/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ---------- crypto ----------
  async function deriveKey(passphrase, salt) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITERS, hash: 'SHA-256' },
      raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }

  async function encrypt(plaintext, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
    return JSON.stringify({
      app: 'MacroPilot', format: 'macropilot-encrypted-backup', v: 1,
      kdf: 'PBKDF2-SHA256', iters: PBKDF2_ITERS, cipher: 'AES-256-GCM',
      salt: b64encode(salt), iv: b64encode(iv), ct: b64encode(new Uint8Array(ct)),
      encryptedAt: new Date().toISOString()
    });
  }

  async function decrypt(envelopeJson, passphrase) {
    let env;
    try { env = JSON.parse(envelopeJson); } catch (_) { throw new Error('The cloud file is not valid JSON.'); }
    if (env.format !== 'macropilot-encrypted-backup') throw new Error('The cloud file is not a MacroPilot encrypted backup.');
    const key = await deriveKey(passphrase, b64decode(env.salt));
    let pt;
    try {
      pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(env.iv) }, key, b64decode(env.ct));
    } catch (_) {
      throw new Error('Decryption failed — the passphrase is wrong (or the file is corrupted).');
    }
    return new TextDecoder().decode(pt);
  }

  // ---------- GitHub Contents API ----------
  function headers(cfg) {
    return {
      'Authorization': 'Bearer ' + cfg.token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
  }
  function fileUrl(cfg) {
    return `${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${FILE_PATH}`;
  }

  async function getRemote(cfg) {
    const res = await fetch(fileUrl(cfg), { headers: headers(cfg) });
    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('GitHub rejected the token (401). Check that it is valid and not expired.');
    if (res.status === 403) throw new Error('GitHub denied access (403). The token needs Contents read/write permission on that repo.');
    if (!res.ok) throw new Error('GitHub error ' + res.status);
    const data = await res.json();
    return { sha: data.sha, content: new TextDecoder().decode(b64decode(data.content)) };
  }

  async function putRemote(cfg, text, sha) {
    const body = {
      message: 'MacroPilot encrypted backup ' + new Date().toISOString(),
      content: b64encode(new TextEncoder().encode(text))
    };
    if (sha) body.sha = sha;
    const res = await fetch(fileUrl(cfg), { method: 'PUT', headers: headers(cfg), body: JSON.stringify(body) });
    if (res.status === 401) throw new Error('GitHub rejected the token (401).');
    if (res.status === 403) throw new Error('GitHub denied write access (403). The token needs Contents read/write on that repo.');
    if (res.status === 404) throw new Error('Repo not found (404). Check the owner/repo names — and that the token can see the private repo.');
    if (res.status === 409) throw new Error('Conflict (409) — the file changed remotely. Try again.');
    if (!res.ok) throw new Error('GitHub error ' + res.status);
    return res.json();
  }

  async function repoIsPrivate(cfg) {
    try {
      const res = await fetch(`${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, { headers: headers(cfg) });
      if (!res.ok) return null;
      return (await res.json()).private === true;
    } catch (_) { return null; }
  }

  // ---------- high-level operations ----------
  async function getCfg() { return (await DB.kvGet('cloudBackup')) || null; }
  async function setCfg(cfg) { await DB.kvSet('cloudBackup', cfg); }

  async function backupNow(cfg, quiet) {
    if (!navigator.onLine) throw new Error('You appear to be offline.');
    const data = await DB.exportAll(false);
    const envelope = await encrypt(JSON.stringify(data), cfg.passphrase);
    const remote = await getRemote(cfg);
    await putRemote(cfg, envelope, remote ? remote.sha : undefined);
    cfg.lastSync = new Date().toISOString();
    cfg.lastError = null;
    await setCfg(cfg);
    App.settings.lastBackupAt = cfg.lastSync;
    await App.saveSettings();
    if (!quiet) UI.toast('Encrypted backup uploaded to GitHub');
    return true;
  }

  async function restorePreview(cfg) {
    if (!navigator.onLine) throw new Error('You appear to be offline.');
    const remote = await getRemote(cfg);
    if (!remote) throw new Error('No backup file found in that repo yet.');
    const plaintext = await decrypt(remote.content, cfg.passphrase);
    let data;
    try { data = JSON.parse(plaintext); } catch (_) { throw new Error('Decrypted data is not valid JSON.'); }
    const v = DB.validateBackup(data);
    if (!v.ok) throw new Error('Backup failed validation: ' + v.errors.join(' '));
    return { data, summary: v.summary, exportedAt: data.exportedAt };
  }

  // Silent daily auto-backup, called from App.init. Never throws.
  async function maybeAutoBackup() {
    try {
      const cfg = await getCfg();
      if (!cfg || !cfg.auto || !cfg.token || !cfg.passphrase) return;
      if (!navigator.onLine) return;
      const last = cfg.lastSync ? new Date(cfg.lastSync).getTime() : 0;
      if (Date.now() - last < 20 * 3600 * 1000) return; // ~daily
      await backupNow(cfg, true);
      UI.toast('Daily encrypted cloud backup completed', 2500);
    } catch (err) {
      const cfg = await getCfg();
      if (cfg) { cfg.lastError = String(err.message || err); await setCfg(cfg); }
      UI.toast('Cloud backup failed: ' + (err.message || err), 4500);
    }
  }

  // ---------- settings sheet ----------
  async function openSheet() {
    const cfg = (await getCfg()) || { owner: '', repo: '', token: '', passphrase: '', auto: true, lastSync: null, lastError: null };
    const s = UI.sheet(`
      <h2>Cloud backup (GitHub)</h2>
      <p class="muted small">Backs up an <strong>encrypted</strong> copy of all your data to a <strong>private GitHub repository you own</strong>. Encryption happens on this device with your passphrase — GitHub (or anyone who sees the repo) only ever stores unreadable ciphertext.</p>
      <details ${cfg.token ? '' : 'open'}><summary>One-time setup (2 minutes)</summary>
        <ol class="small" style="padding-left:20px">
          <li>On github.com, create a <strong>new private repository</strong>, e.g. <code>macropilot-data</code>. Don't put anything in it.</li>
          <li>Go to <em>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</em>.</li>
          <li>Resource owner: you. Repository access: <strong>Only select repositories → macropilot-data</strong>. Permissions: <strong>Contents → Read and write</strong>. Nothing else.</li>
          <li>Set an expiry you're comfortable with, generate, and paste the token below. The token can touch only that one repo.</li>
        </ol>
      </details>
      <div class="field-pair">
        <label class="field"><span>GitHub username</span><input data-k="owner" value="${UI.esc(cfg.owner)}" autocapitalize="off" autocomplete="off"></label>
        <label class="field"><span>Repository name</span><input data-k="repo" value="${UI.esc(cfg.repo)}" autocapitalize="off" autocomplete="off" placeholder="macropilot-data"></label>
      </div>
      <label class="field"><span>Fine-grained access token</span><input type="password" data-k="token" value="${UI.esc(cfg.token)}" autocomplete="off">
        <p class="hint">Stored only on this device. Scope it to the one backup repo so it can't touch anything else.</p></label>
      <label class="field"><span>Encryption passphrase</span><input type="password" data-k="passphrase" value="${UI.esc(cfg.passphrase)}" autocomplete="off">
        <p class="hint">Pick something long and memorable. <strong>If you lose it, the cloud backup is unrecoverable</strong> — that's the point of the encryption. It is stored on this device so daily backups can run.</p></label>
      <label class="check"><input type="checkbox" data-k="auto" ${cfg.auto ? 'checked' : ''}><span>Automatic daily backup when the app opens</span></label>
      <p class="tiny" data-status>${cfg.lastSync ? 'Last backup: ' + new Date(cfg.lastSync).toLocaleString() : 'Never backed up yet.'}${cfg.lastError ? ' · Last error: ' + UI.esc(cfg.lastError) : ''}</p>
      <div class="stack mt">
        <button class="btn btn-primary btn-block" data-x="backup">🔐 Save settings & back up now</button>
        <button class="btn btn-block" data-x="restore">⬇ Restore from cloud…</button>
        <button class="btn btn-block" data-x="test">Test connection</button>
        ${cfg.token ? '<button class="btn btn-block btn-danger" data-x="off">Turn off & forget token</button>' : ''}
      </div>
      <div data-preview class="mt"></div>`, { label: 'Cloud backup' });

    const read = () => {
      cfg.owner = s.root.querySelector('[data-k="owner"]').value.trim();
      cfg.repo = s.root.querySelector('[data-k="repo"]').value.trim();
      cfg.token = s.root.querySelector('[data-k="token"]').value.trim();
      cfg.passphrase = s.root.querySelector('[data-k="passphrase"]').value;
      cfg.auto = s.root.querySelector('[data-k="auto"]').checked;
      if (!cfg.owner || !cfg.repo || !cfg.token) { UI.toast('Fill in username, repo, and token'); return null; }
      return cfg;
    };
    const status = (msg) => { s.root.querySelector('[data-status]').textContent = msg; };

    s.root.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]'); if (!x) return;
      try {
        if (x.dataset.x === 'test') {
          if (!read()) return;
          status('Testing…');
          const priv = await repoIsPrivate(cfg);
          const remote = await getRemote(cfg);
          await setCfg(cfg);
          status(`Connected ✓ Repo is ${priv === false ? 'PUBLIC ⚠ — please make it private!' : priv === true ? 'private ✓' : 'reachable'}. ${remote ? 'A backup file exists (updated by last push).' : 'No backup file yet.'}`);
        }
        if (x.dataset.x === 'backup') {
          if (!read()) return;
          if (!cfg.passphrase || cfg.passphrase.length < 8) return UI.toast('Use a passphrase of at least 8 characters');
          const priv = await repoIsPrivate(cfg);
          if (priv === false && !(await UI.confirm('Repo is public!', 'That repository is PUBLIC. The backup is encrypted, but it belongs in a private repo. Continue anyway?', 'Back up anyway', true))) return;
          status('Encrypting & uploading…');
          await backupNow(cfg);
          status('Last backup: ' + new Date(cfg.lastSync).toLocaleString());
        }
        if (x.dataset.x === 'restore') {
          if (!read()) return;
          if (!cfg.passphrase) return UI.toast('Enter the passphrase used for the backup');
          status('Downloading & decrypting…');
          const { data, summary, exportedAt } = await restorePreview(cfg);
          await setCfg(cfg);
          status('Backup decrypted ✓');
          s.root.querySelector('[data-preview]').innerHTML = `
            <div class="card card-tint"><h3 style="margin-top:0">Cloud backup preview</h3>
            <p class="small">Exported ${new Date(exportedAt).toLocaleString()}</p>
            <table class="data"><tbody>${Object.entries(summary).map(([k, n]) => `<tr><td>${k}</td><td class="num">${n} records</td></tr>`).join('')}</tbody></table>
            <p class="tiny">A safety export of the current data downloads automatically before restoring.</p>
            <div class="ob-actions"><button class="btn" data-m="merge">Merge</button><button class="btn btn-danger" data-m="replace">Replace everything</button></div></div>`;
          s.root.querySelector('[data-preview]').addEventListener('click', async (ev) => {
            const b = ev.target.closest('[data-m]'); if (!b) return;
            const mode = b.dataset.m;
            if (mode === 'replace' && !(await UI.confirm('Replace all local data?', 'Every record on this device will be replaced by the cloud backup.', 'Replace', true))) return;
            const safety = await DB.exportAll(false);
            const blob = new Blob([JSON.stringify(safety)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `macropilot-prerestore-${Date.now()}.json`;
            a.click();
            const res = await DB.importAll(data, mode);
            App.profile = await DB.kvGet('profile');
            const setts = await DB.kvGet('settings');
            if (setts) App.settings = Object.assign(App.settings, setts);
            await App.reloadCaches();
            s.close();
            UI.toast(`Cloud restore complete: ${res.imported} imported, ${res.skipped} skipped`);
            UI.refresh();
          }, { once: true });
        }
        if (x.dataset.x === 'off') {
          if (await UI.confirm('Turn off cloud backup?', 'The token and passphrase are removed from this device. The encrypted file in your GitHub repo is NOT deleted — remove it there if you want it gone.', 'Turn off', true)) {
            await DB.kvDel('cloudBackup');
            s.close(); UI.toast('Cloud backup turned off');
          }
        }
      } catch (err) {
        status('Error: ' + (err.message || err));
      }
    });
  }

  window.SYNC = { openSheet, maybeAutoBackup, encrypt, decrypt, FILE_PATH };
})();
