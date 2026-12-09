/**
 * SaveSystem
 *
 * Persistent local storage built on IndexedDB (primary) with a resilient
 * localStorage mirror/fallback and corruption recovery so player progress
 * survives app restarts on both desktop browsers and Android Capacitor.
 */

const DB_NAME = 'the-last-light-db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const PRIMARY_SLOT = 'autosave';
const FALLBACK_KEY = 'the_last_light_save_v1';

export class SaveSystem {
  constructor() {
    this._dbPromise = null;
  }

  _openDb() {
    if (this._dbPromise) return this._dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }

    this._dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this._dbPromise;
  }

  _sanitizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    try {
      return {
        version: 1,
        introCompleted: Boolean(raw.introCompleted),
        chapterNumber: Math.max(1, Math.min(12, Number(raw.chapterNumber) || 1)),
        regionId: typeof raw.regionId === 'string' ? raw.regionId : 'greenwood_valley',
        objective: typeof raw.objective === 'string' ? raw.objective : '',
        heroPosition: {
          x: Number(raw.heroPosition?.x) || 0,
          y: Number(raw.heroPosition?.y) || 0,
          z: Number(raw.heroPosition?.z) || 0,
        },
        discoveredMemories: Array.isArray(raw.discoveredMemories)
          ? raw.discoveredMemories.filter((id) => typeof id === 'string')
          : [],
        settings: {
          quality: typeof raw.settings?.quality === 'string' ? raw.settings.quality : 'medium',
          palette: typeof raw.settings?.palette === 'string' ? raw.settings.palette : 'ash',
          glyphs: typeof raw.settings?.glyphs === 'string' ? raw.settings.glyphs : 'matrix',
          touchHud: typeof raw.settings?.touchHud === 'string' ? raw.settings.touchHud : 'auto',
          muted: Boolean(raw.settings?.muted),
        },
        updatedAt: Number(raw.updatedAt) || Date.now(),
      };
    } catch {
      return null;
    }
  }

  async save(state, slot = PRIMARY_SLOT) {
    const payload = this._sanitizeState({ ...state, updatedAt: Date.now() });
    if (!payload) return false;

    try {
      localStorage.setItem(`${FALLBACK_KEY}_${slot}`, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in fallback
    }

    const db = await this._openDb();
    if (!db) return true;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(payload, slot);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async load(slot = PRIMARY_SLOT) {
    const db = await this._openDb();
    if (db) {
      const idbData = await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(slot);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

      const sanitized = this._sanitizeState(idbData);
      if (sanitized) return sanitized;
    }

    try {
      const rawStr = localStorage.getItem(`${FALLBACK_KEY}_${slot}`);
      if (!rawStr) return null;
      return this._sanitizeState(JSON.parse(rawStr));
    } catch {
      return null;
    }
  }

  async hasSave(slot = PRIMARY_SLOT) {
    const data = await this.load(slot);
    return Boolean(data && data.introCompleted);
  }

  async clear(slot = PRIMARY_SLOT) {
    try {
      localStorage.removeItem(`${FALLBACK_KEY}_${slot}`);
    } catch {
      // Ignore
    }
    const db = await this._openDb();
    if (!db) return;
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(slot);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
