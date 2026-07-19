/* MacroPilot — IndexedDB layer with versioned migrations.
   Global: window.DB */
(function () {
  'use strict';

  const DB_NAME = 'macropilot';

  // Each migration receives (db, tx) during onupgradeneeded and must be additive
  // or carefully transform data. Never drop a store containing user data.
  const MIGRATIONS = [
    // v1 — initial schema
    function v1(db) {
      db.createObjectStore('kv'); // profile, settings, targetHistory, misc
      const foods = db.createObjectStore('foods', { keyPath: 'id' });
      foods.createIndex('barcode', 'barcode', { unique: false });
      foods.createIndex('name', 'nameLower', { unique: false });
      db.createObjectStore('recipes', { keyPath: 'id' });
      db.createObjectStore('meals', { keyPath: 'id' }); // saved meal templates
      const entries = db.createObjectStore('entries', { keyPath: 'id' });
      entries.createIndex('date', 'date', { unique: false });
      const days = db.createObjectStore('days', { keyPath: 'date' }); // water, status, notes, lock
      const weights = db.createObjectStore('weights', { keyPath: 'id' });
      weights.createIndex('date', 'date', { unique: false });
      const meas = db.createObjectStore('measurements', { keyPath: 'id' });
      meas.createIndex('date', 'date', { unique: false });
      const acts = db.createObjectStore('activities', { keyPath: 'id' });
      acts.createIndex('date', 'date', { unique: false });
      db.createObjectStore('checkins', { keyPath: 'id' });
      db.createObjectStore('trash', { keyPath: 'trashId' }); // soft-deleted items for undo
      db.createObjectStore('photos', { keyPath: 'id' });
    }
  ];
  const DB_VERSION = MIGRATIONS.length;

  let _db = null;
  let _failed = null;

  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        for (let v = e.oldVersion; v < DB_VERSION; v++) {
          MIGRATIONS[v](db, req.transaction);
        }
      };
      req.onsuccess = () => { _db = req.result; resolve(_db); };
      req.onerror = () => { _failed = req.error; reject(req.error); };
      req.onblocked = () => reject(new Error('Database blocked by another tab. Close other MacroPilot tabs and reload.'));
    });
  }

  function db() {
    if (!_db) throw new Error('Database not open');
    return _db;
  }

  function reqP(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function tx(store, mode) {
    return db().transaction(store, mode || 'readonly').objectStore(store);
  }

  const api = {
    open,
    version: DB_VERSION,
    get openFailure() { return _failed; },

    async get(store, key) { return reqP(tx(store).get(key)); },
    async all(store) { return reqP(tx(store).getAll()); },
    async put(store, value) { return reqP(tx(store, 'readwrite').put(value)); },
    async del(store, key) { return reqP(tx(store, 'readwrite').delete(key)); },
    async count(store) { return reqP(tx(store).count()); },
    async byIndex(store, index, value) {
      return reqP(tx(store).index(index).getAll(value));
    },
    async byIndexRange(store, index, lower, upper) {
      return reqP(tx(store).index(index).getAll(IDBKeyRange.bound(lower, upper)));
    },

    // kv helpers
    async kvGet(key) { return reqP(tx('kv').get(key)); },
    async kvSet(key, value) { return reqP(tx('kv', 'readwrite').put(value, key)); },
    async kvDel(key) { return reqP(tx('kv', 'readwrite').delete(key)); },

    // Soft delete: move to trash, return trash record for undo toasts.
    async softDelete(store, key) {
      const item = await api.get(store, key);
      if (item === undefined) return null;
      const trashRec = {
        trashId: 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        store, key, item, deletedAt: new Date().toISOString()
      };
      await api.put('trash', trashRec);
      await api.del(store, key);
      return trashRec;
    },
    async undoDelete(trashId) {
      const rec = await api.get('trash', trashId);
      if (!rec) return false;
      await api.put(rec.store, rec.item);
      await api.del('trash', trashId);
      return true;
    },
    async purgeTrash(olderThanDays) {
      const cutoff = Date.now() - (olderThanDays || 7) * 86400000;
      const all = await api.all('trash');
      for (const rec of all) {
        if (new Date(rec.deletedAt).getTime() < cutoff) await api.del('trash', rec.trashId);
      }
    },

    // Full export of every store (photos excluded from JSON by default — blobs).
    async exportAll(includePhotos) {
      const stores = ['foods', 'recipes', 'meals', 'entries', 'days', 'weights',
        'measurements', 'activities', 'checkins'];
      const data = {
        app: 'MacroPilot',
        format: 'macropilot-backup',
        formatVersion: 1,
        dbVersion: DB_VERSION,
        exportedAt: new Date().toISOString(),
        kv: {},
        stores: {}
      };
      for (const key of ['profile', 'settings', 'targetHistory', 'recentFoods', 'plannerPrefs']) {
        const v = await api.kvGet(key);
        if (v !== undefined) data.kv[key] = v;
      }
      for (const s of stores) data.stores[s] = await api.all(s);
      if (includePhotos) data.stores.photos = await api.all('photos');
      return data;
    },

    // Validate a parsed backup object. Returns {ok, errors, summary}.
    validateBackup(data) {
      const errors = [];
      if (!data || typeof data !== 'object') errors.push('Not a JSON object.');
      else {
        if (data.format !== 'macropilot-backup') errors.push('Missing or wrong "format" field — this does not look like a MacroPilot backup.');
        if (typeof data.formatVersion !== 'number') errors.push('Missing formatVersion.');
        if (data.formatVersion > 1) errors.push('Backup was made by a newer version of MacroPilot. Update the app first.');
        if (!data.stores || typeof data.stores !== 'object') errors.push('Missing "stores" section.');
      }
      const summary = {};
      if (data && data.stores) {
        for (const [k, v] of Object.entries(data.stores)) {
          if (!Array.isArray(v)) errors.push(`Store "${k}" is not an array.`);
          else summary[k] = v.length;
        }
      }
      return { ok: errors.length === 0, errors, summary };
    },

    // mode: 'replace' clears each store first; 'merge' keeps existing, imported
    // records win on ID collision only if newer (updated/created timestamp).
    async importAll(data, mode) {
      const v = api.validateBackup(data);
      if (!v.ok) throw new Error('Invalid backup: ' + v.errors.join(' '));
      const storeNames = ['foods', 'recipes', 'meals', 'entries', 'days', 'weights',
        'measurements', 'activities', 'checkins', 'photos'];
      let imported = 0, skipped = 0;
      for (const s of storeNames) {
        const rows = data.stores[s];
        if (!rows) continue;
        if (mode === 'replace') {
          await reqP(tx(s, 'readwrite').clear());
        }
        for (const row of rows) {
          if (!row || typeof row !== 'object') { skipped++; continue; }
          const keyField = s === 'days' ? 'date' : 'id';
          if (row[keyField] == null) { skipped++; continue; }
          if (mode === 'merge') {
            const existing = await api.get(s, row[keyField]);
            if (existing) {
              const a = new Date(row.updated || row.created || 0).getTime();
              const b = new Date(existing.updated || existing.created || 0).getTime();
              if (b >= a) { skipped++; continue; }
            }
          }
          await api.put(s, row);
          imported++;
        }
      }
      if (data.kv) {
        for (const [k, val] of Object.entries(data.kv)) {
          if (mode === 'replace' || (await api.kvGet(k)) === undefined) {
            await api.kvSet(k, val);
          }
        }
      }
      return { imported, skipped };
    },

    async deleteEverything() {
      _db && _db.close();
      _db = null;
      return new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('Delete blocked — close other MacroPilot tabs.'));
      });
    }
  };

  window.DB = api;
})();
