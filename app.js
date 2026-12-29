/* ==========================================================================
   BENSZ MİMARLIK — Core Portfolio Engine & Unified Reactive State
   Storage (IndexedDB + localStorage) · Color/WCAG Math · Dynamic Moodboard
   Collage Placement · Media Optimization · Static Export · SPA Router
   ========================================================================== */

'use strict';

(function () {
  /* ------------------------------------------------------------------------
     0. Runtime Mode
     ------------------------------------------------------------------------ */
  // Herkese açık yayın paketi (yayin/) BENSZ_PUBLIC_SITE=true ile yüklenir:
  // bu modda düzenleme araçları, stüdyo tetikleri ve yerel taslak okuma tamamen kapalıdır.
  const IS_PUBLIC_SITE = Boolean(window.BENSZ_PUBLIC_SITE);

  /* ------------------------------------------------------------------------
     1. Presets & Font Registry
     ------------------------------------------------------------------------ */
  const SHARED_DEFAULTS = window.BENSZ_SITE_DEFAULTS;
  if (!SHARED_DEFAULTS) throw new Error('site-defaults.js yüklenmedi.');
  const THEME_PRESETS = SHARED_DEFAULTS.THEME_PRESETS;
  const FONT_CATALOG = SHARED_DEFAULTS.FONT_CATALOG;
  const DEFAULT_SITE_DATA = SHARED_DEFAULTS.DEFAULT_SITE_DATA;

  /* Default Moodboard poses (extended algorithmically beyond index 7) */
  const MB_COLLAGE_POSES = [
    { x: 2,  y: 26, w: 22, r: -2, z: 4 },
    { x: 18, y: 12, w: 24, r: 1,  z: 3 },
    { x: 40, y: 6,  w: 18, r: -3, z: 2 },
    { x: 56, y: 14, w: 22, r: 2,  z: 5 },
    { x: 74, y: 28, w: 20, r: -1, z: 3 },
    { x: 14, y: 54, w: 28, r: 0,  z: 6 },
    { x: 44, y: 52, w: 20, r: 3,  z: 4 },
    { x: 60, y: 54, w: 24, r: -2, z: 5 }
  ];

  /* ------------------------------------------------------------------------
     3. Color Math & WCAG 2.1 Calculator
     ------------------------------------------------------------------------ */
  const ColorMath = {
    normalizeHex(input, fallback = '#FAF9F6') {
      if (typeof input !== 'string') return fallback;
      const raw = input.trim();
      const short = /^#([0-9a-f]{3})$/i.exec(raw);
      if (short) {
        const s = short[1];
        return ('#' + s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toUpperCase();
      }
      if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase();
      return fallback;
    },
    hexToRgb(hex) {
      const clean = this.normalizeHex(hex, '#FAF9F6').slice(1);
      return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
      };
    },
    rgbToHex(r, g, b) {
      const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
      return ('#' + [r, g, b].map((c) => clampByte(c).toString(16).padStart(2, '0')).join('')).toUpperCase();
    },
    getLuminance(hex) {
      const { r, g, b } = this.hexToRgb(hex);
      const lin = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    },
    getContrastRatio(hexA, hexB) {
      const l1 = this.getLuminance(hexA);
      const l2 = this.getLuminance(hexB);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return Math.round(ratio * 100) / 100;
    },
    getContrastGrade(ratio) {
      if (ratio >= 7) return { grade: 'AAA', ok: true, label: 'Mükemmel Kontrast' };
      if (ratio >= 4.5) return { grade: 'AA', ok: true, label: 'Yüksek Okunabilirlik' };
      if (ratio >= 3) return { grade: 'AA-L', ok: true, label: 'Orta (Büyük Metin)' };
      return { grade: 'DÜŞÜK', ok: false, label: 'Okunması Zor' };
    },
    pickContrastText(bgHex) {
      const dark = '#181715';
      const light = '#FAF9F6';
      return this.getContrastRatio(bgHex, dark) >= this.getContrastRatio(bgHex, light) ? dark : light;
    },
    mix(hexA, hexB, t) {
      const a = this.hexToRgb(hexA);
      const b = this.hexToRgb(hexB);
      return this.rgbToHex(
        a.r + (b.r - a.r) * t,
        a.g + (b.g - a.g) * t,
        a.b + (b.b - a.b) * t
      );
    },
    derivePaletteFromBase(bgHex, inkHex, accentHex) {
      const bg = this.normalizeHex(bgHex, '#FAF9F6');
      const ink = this.normalizeHex(inkHex, '#181715');
      const accent = this.normalizeHex(accentHex, '#8C6A4A');
      const isLight = this.getLuminance(bg) > 0.45;
      return {
        bg,
        bgSoft: this.mix(bg, ink, isLight ? 0.035 : 0.06),
        bgStage: this.mix(bg, ink, isLight ? 0.03 : 0.045),
        planBg: isLight ? this.mix(bg, '#E8E0D0', 0.25) : '#EAE4D9',
        ink,
        inkSecondary: this.mix(ink, bg, 0.28),
        inkMuted: this.mix(ink, bg, 0.36),
        accent,
        headingColor: this.mix(ink, bg, 0.06)
      };
    }
  };

  /* ------------------------------------------------------------------------
     4. Resilient Storage Engine (IndexedDB + localStorage Dual Layer)
     ------------------------------------------------------------------------ */
  const DB_NAME = 'bensz_mimarlik_studio_v3';
  const DB_VERSION = 1;
  const LS_DRAFT_KEY = 'bensz_studio_draft_v3';
  const LS_INQ_KEY = 'bensz_studio_inquiries_v3';
  const LS_THEME_KEY = 'bensz_visitor_theme_v3';
  /* @public:strip-start — eski v2 yerel düzenleme anahtarları yalnızca kök yönetim modunda gerekir */
  const LEGACY_TEXT_KEY = 'bensz_v2_texts';
  const LEGACY_IMG_KEY = 'bensz_v2_images';
  /* @public:strip-end */

  const StorageEngine = {
    dbPromise: null,
    openDb() {
      if (this.dbPromise) return this.dbPromise;
      if (typeof indexedDB === 'undefined') {
        this.dbPromise = Promise.resolve(null);
        return this.dbPromise;
      }
      this.dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
            if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
      return this.dbPromise;
    },
    async idbGet(storeName, key) {
      const db = await this.openDb();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    },
    async idbPut(storeName, val, key) {
      const db = await this.openDb();
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const req = key !== undefined ? store.put(val, key) : store.put(val);
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    },
    async idbGetAllMedia() {
      const db = await this.openDb();
      if (!db) return {};
      return new Promise((resolve) => {
        try {
          const tx = db.transaction('media', 'readonly');
          const req = tx.objectStore('media').getAll();
          req.onsuccess = () => {
            const map = {};
            (req.result || []).forEach((rec) => {
              if (rec && rec.id) map[rec.id] = rec;
            });
            resolve(map);
          };
          req.onerror = () => resolve({});
        } catch (_) {
          resolve({});
        }
      });
    },
    async idbSyncMedia(mediaMap) {
      const db = await this.openDb();
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction('media', 'readwrite');
          const store = tx.objectStore('media');
          store.clear();
          Object.values(mediaMap || {}).forEach((rec) => {
            if (rec && rec.id) store.put(rec);
          });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    },
    readLocalJson(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    writeLocalJson(key, obj) {
      try {
        localStorage.setItem(key, JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    },
    async loadDraft() {
      const idbDraft = await this.idbGet('kv', 'draft');
      const idbMedia = await this.idbGetAllMedia();
      const lsDraft = this.readLocalJson(LS_DRAFT_KEY, null);

      let chosen = null;
      if (idbDraft && lsDraft) {
        const idbTime = Date.parse(idbDraft.updatedAt || '') || 0;
        const lsTime = Date.parse(lsDraft.updatedAt || '') || 0;
        chosen = idbTime >= lsTime ? idbDraft : lsDraft;
      } else {
        chosen = idbDraft || lsDraft;
      }
      if (chosen && Object.keys(idbMedia).length) {
        chosen.media = Object.assign({}, chosen.media || {}, idbMedia);
      }
      return chosen;
    },
    async saveDraft(state) {
      const copyNoMedia = Object.assign({}, state, { media: undefined });
      const mediaMap = state.media || {};
      const idbOk = await this.idbPut('kv', copyNoMedia, 'draft');
      await this.idbSyncMedia(mediaMap);

      // Write full payload to localStorage if compact; otherwise omit media in LS mirror
      const fullSaved = this.writeLocalJson(LS_DRAFT_KEY, state);
      if (!fullSaved) {
        this.writeLocalJson(LS_DRAFT_KEY, copyNoMedia);
      }
      return idbOk || fullSaved;
    },
    async clearDraft() {
      try { localStorage.removeItem(LS_DRAFT_KEY); } catch (_) {}
      const db = await this.openDb();
      if (!db) return;
      try {
        const tx = db.transaction(['kv', 'media'], 'readwrite');
        tx.objectStore('kv').delete('draft');
        tx.objectStore('media').clear();
      } catch (_) {}
    },
    async loadInquiries() {
      const idbInq = await this.idbGet('kv', 'inquiries');
      const lsInq = this.readLocalJson(LS_INQ_KEY, []);
      if (Array.isArray(idbInq) && idbInq.length >= (lsInq?.length || 0)) return idbInq;
      return Array.isArray(lsInq) ? lsInq : [];
    },
    async saveInquiries(list) {
      await this.idbPut('kv', list, 'inquiries');
      this.writeLocalJson(LS_INQ_KEY, list);
    }
  };

  /* ------------------------------------------------------------------------
     5. App State & History
     ------------------------------------------------------------------------ */
  let siteState = deepClone(DEFAULT_SITE_DATA);
  let inquiries = [];
  let hasUnpublishedDraft = false;
  let undoStack = [];
  let redoStack = [];
  let lastCoalesceKey = '';
  let lastCoalesceTime = 0;

  let currentRoute = 'ana-sayfa';
  // Yonetim modu basligi icin on ek; degeri yalnizca owner tarafi alir (asagidaki strip blogu).
  let ownerTitlePrefix = '';
  let historyIndex = 0;
  let historyMaxIndex = 0;
  let currentProjectId = DEFAULT_SITE_DATA.projects[0].id;
  let visitorThemeMode = 'primary'; // 'primary' | 'alt'
  let isEditMode = false;
  let isVisitorPreview = false;
  let isProjectsPlacingMode = false;
  let isMoodboardPlacingMode = false;
  let activeImageSlotEl = null;
  let lightboxItems = [];
  let lightboxIndex = 0;
  let currentGalleryFilter = 'all';
  let saveTimer = null;

  /* ------------------------------------------------------------------------
     6. Boot Sequence (Yönetim Stüdyosu — yönetici şifresi arkasında)
     ------------------------------------------------------------------------ */
  async function bootApp() {
    /* @public:strip-start — Yönetici kapısı yalnızca özel stüdyoda çalışır */
    if (!IS_PUBLIC_SITE) {
      if (window.BENSZ_REQUIRE_OWNER_GATE && !window.BenszOwnerGate) return; // kapı yoksa yönetim arayüzü açılmaz
      if (window.BENSZ_OwnerGate || window.BenszOwnerGate) {
        await window.BenszOwnerGate.ensureUnlocked();
      }
    }
    /* @public:strip-end */

    await initializeState();
    applyThemeAndTokens();
    renderAll();

    initAutoHidingHeader();
    initHistoryControls();
    initMobileMenu();
    initGalleryControls();
    initMoodboardSlider();
    initAtolyeControls();
    initContactForm();
    initLightbox();
    /* @public:strip-start */
    if (!IS_PUBLIC_SITE) {
      initInlineEditor();
      initSecretStudioTriggers();
    }
    /* @public:strip-end */

    // Load visitor theme choice if visitor theme toggle enabled
    if (siteState.site.showVisitorThemeToggle) {
      const savedVt = StorageEngine.readLocalJson(LS_THEME_KEY, 'primary');
      if (savedVt === 'alt') {
        visitorThemeMode = 'alt';
        applyThemeAndTokens();
      }
    }

    // Check URL route + browser history state
    const initialRoute = normalizeRoute(window.location.hash.replace(/^#/, ''));
    const initialState = readHistoryState();
    if (initialState && typeof initialState.idx === 'number' && initialState.idx >= 0) {
      historyIndex = initialState.idx;
      historyMaxIndex = historyIndex;
    }
    navigateTo(initialRoute, { replaceHistory: true });

    window.addEventListener('popstate', () => {
      const st = readHistoryState();
      const h = window.location.hash.replace(/^#/, '');
      /* @public:strip-start */
      if (!IS_PUBLIC_SITE && (h === 'yonetim' || h === 'studio')) {
        window.BenszStudio?.requestOpen();
        return;
      }
      /* @public:strip-end */
      if (st && typeof st.idx === 'number') {
        historyIndex = st.idx;
        historyMaxIndex = Math.max(historyMaxIndex, st.idx);
      } else {
        historyIndex = 0;
      }
      navigateTo(normalizeRoute(st && st.route ? st.route : h), { fromHistory: true });
    });

    window.addEventListener('hashchange', () => {
      // pushState/replaceState ile yazılan hash'ler hashchange tetiklemez; buraya yalnızca
      // adres çubuğu düzenlemesi veya <a href="#..."> gibi dış değişiklikler düşer.
      if (window.history.state && window.history.state.benszHistory) return;
      const h = window.location.hash.replace(/^#/, '');
      if (h === 'appMain') return;
      /* @public:strip-start */
      if (!IS_PUBLIC_SITE && (h === 'yonetim' || h === 'studio')) {
        window.BenszStudio?.requestOpen();
        return;
      }
      /* @public:strip-end */
      navigateTo(normalizeRoute(h), { fromHashChange: true });
    });

    document.dispatchEvent(new CustomEvent('bensz:ready'));

    /* @public:strip-start */
    if (!IS_PUBLIC_SITE && window.BENSZ_ADMIN_MODE) {
      ownerTitlePrefix = 'Yönetim · ';
      renderHeadMeta();
      window.setTimeout(() => {
        try { window.BenszStudio?.openStudio(); } catch (_) {}
      }, 90);
    }
    /* @public:strip-end */
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp, { once: true });
  } else {
    bootApp();
  }

  async function initializeState() {
    let publishedRaw = (window.BENSZ_PUBLISHED_DATA && typeof window.BENSZ_PUBLISHED_DATA === 'object')
      ? window.BENSZ_PUBLISHED_DATA
      : null;

    if (IS_PUBLIC_SITE) {
      if (!publishedRaw) {
        try {
          const dataPath = window.location.pathname.includes('/yayin/') ? '../data/icerik.json' : 'data/icerik.json';
          const response = await fetch(dataPath, { cache: 'no-store' });
          if (response.ok) publishedRaw = await response.json();
        } catch (_) {
        }
      }
      siteState = publishedRaw ? hydrateState(publishedRaw) : deepClone(DEFAULT_SITE_DATA);
      if (!siteState.projects.some((p) => p.id === currentProjectId) && siteState.projects.length) {
        currentProjectId = siteState.projects[0].id;
      }
      return;
    }

    /* @public:strip-start — Özel yönetim modu: taslak okuma yalnızca kök klasörde aktiftir */
    const bakedEl = document.getElementById('bensz-baked-state');
    let bakedData = null;
    if (bakedEl && bakedEl.textContent.trim() && bakedEl.textContent.trim() !== 'null') {
      try { bakedData = JSON.parse(bakedEl.textContent); } catch (_) {}
    }
    const publishedData = bakedData || publishedRaw;

    const draftData = await StorageEngine.loadDraft();
    inquiries = await StorageEngine.loadInquiries();

    let base = deepClone(DEFAULT_SITE_DATA);
    const pubTime = publishedData ? (Date.parse(publishedData.updatedAt || '') || 1) : 0;
    const draftTime = draftData ? (Date.parse(draftData.updatedAt || '') || 0) : 0;

    if (draftData && (!publishedData || draftTime > pubTime)) {
      base = hydrateState(draftData);
      hasUnpublishedDraft = true;
    } else if (publishedData) {
      base = hydrateState(publishedData);
      hasUnpublishedDraft = false;
    } else {
      // Check legacy v2 inline edits and migrate cleanly (v2 goc yolu; ustteki @public:strip bolgesiyle birlikte herkese acik paketten cikarilir)
      const oldTexts = StorageEngine.readLocalJson(LEGACY_TEXT_KEY, null);
      const oldImgs = StorageEngine.readLocalJson(LEGACY_IMG_KEY, null);
      if ((oldTexts && Object.keys(oldTexts).length) || (oldImgs && Object.keys(oldImgs).length)) {
        base = migrateLegacyV2Edits(base, oldTexts || {}, oldImgs || {});
        hasUnpublishedDraft = true;
      }
    }

    siteState = base;
    if (!siteState.projects.some((p) => p.id === currentProjectId) && siteState.projects.length) {
      currentProjectId = siteState.projects[0].id;
    }
    /* @public:strip-end */
  }

  function hydrateState(raw) {
    const target = deepClone(DEFAULT_SITE_DATA);
    target.blocks = [];
    if (!raw || typeof raw !== 'object') return target;
    if (Array.isArray(raw.blocks)) target.blocks = deepClone(raw.blocks);

    if (raw.updatedAt) target.updatedAt = raw.updatedAt;
    if (raw.site) {
      Object.assign(target.site, raw.site);
      if (Array.isArray(raw.site.navItems)) target.site.navItems = deepClone(raw.site.navItems);
      // Eski sürümlerden kalan erişim alanları yayın verisine asla taşınmaz
      delete target.site.studioPinHash;
      delete target.site.hideEditorFromVisitors;
    }
    if (raw.design) {
      Object.assign(target.design, raw.design);
      if (raw.design.altTheme) target.design.altTheme = Object.assign({}, target.design.altTheme, raw.design.altTheme);
    }
    if (raw.home) {
      Object.assign(target.home, raw.home);
      if (Array.isArray(raw.home.tiles)) target.home.tiles = deepClone(raw.home.tiles);
      if (raw.home.galleryFilterLabels) target.home.galleryFilterLabels = Object.assign({}, target.home.galleryFilterLabels, raw.home.galleryFilterLabels);
    }
    if (Array.isArray(raw.assets)) target.assets = deepClone(raw.assets);
    if (raw.projectsPage) {
      Object.assign(target.projectsPage, raw.projectsPage);
      if (Array.isArray(raw.projectsPage.slots)) target.projectsPage.slots = deepClone(raw.projectsPage.slots);
    }
    if (Array.isArray(raw.projects)) target.projects = deepClone(raw.projects);
    if (raw.visual) {
      Object.assign(target.visual, raw.visual);
      if (Array.isArray(raw.visual.spreads)) target.visual.spreads = deepClone(raw.visual.spreads);
    }
    if (raw.atolye) {
      Object.assign(target.atolye, raw.atolye);
      if (Array.isArray(raw.atolye.drawings)) target.atolye.drawings = deepClone(raw.atolye.drawings);
    }
    if (raw.about) {
      Object.assign(target.about, raw.about);
      if (Array.isArray(raw.about.paragraphs)) target.about.paragraphs = deepClone(raw.about.paragraphs);
      if (Array.isArray(raw.about.materials)) target.about.materials = deepClone(raw.about.materials);
      if (Array.isArray(raw.about.process)) target.about.process = deepClone(raw.about.process);
    }
    if (raw.contact) {
      Object.assign(target.contact, raw.contact);
      if (Array.isArray(raw.contact.metaItems)) target.contact.metaItems = deepClone(raw.contact.metaItems);
      if (raw.contact.labels) target.contact.labels = Object.assign({}, target.contact.labels, raw.contact.labels);
      if (Array.isArray(raw.contact.scopeOptions)) target.contact.scopeOptions = deepClone(raw.contact.scopeOptions);
    }
    if (raw.media && typeof raw.media === 'object') {
      target.media = deepClone(raw.media);
    }
    return target;
  }

  /* Eski v2 düzenlemelerinin taşınması yalnızca kök yönetim modunda, özel API bloğunun içinde tanımlıdır. */

  /* ------------------------------------------------------------------------
     7. State Mutation, Undo/Redo & Persistence
     ------------------------------------------------------------------------ */
  function commitChange(mutator, opts = {}) {
    if (IS_PUBLIC_SITE) return;
    const now = Date.now();
    const coalesceKey = opts.coalesceKey || '';
    const shouldCoalesce = coalesceKey && coalesceKey === lastCoalesceKey && (now - lastCoalesceTime) < 900;

    if (!opts.skipUndo && !shouldCoalesce) {
      undoStack.push(deepClone(siteState));
      if (undoStack.length > 30) undoStack.shift();
      redoStack = [];
    }
    lastCoalesceKey = coalesceKey;
    lastCoalesceTime = now;

    mutator(siteState);
    siteState.updatedAt = new Date().toISOString();
    hasUnpublishedDraft = true;

    applyThemeAndTokens();
    if (!opts.skipRender) {
      renderAll({ preserveProject: true });
    }
    updateUndoRedoButtons();

    // Stüdyo başlığındaki Geri Al / Yinele ve taslak durumu hemen güncellenir
    /* @public:strip-start */
    window.BenszStudio?.syncStatus?.();
    /* @public:strip-end */

    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
      await StorageEngine.saveDraft(siteState);
      document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    }, 160);
  }

  function undo() {
    if (IS_PUBLIC_SITE || !undoStack.length) return false;
    redoStack.push(deepClone(siteState));
    siteState = undoStack.pop();
    applyThemeAndTokens();
    renderAll({ preserveProject: true });
    updateUndoRedoButtons();
    StorageEngine.saveDraft(siteState);
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('Son değişiklik geri alındı.');
    return true;
  }

  function redo() {
    if (IS_PUBLIC_SITE || !redoStack.length) return false;
    undoStack.push(deepClone(siteState));
    siteState = redoStack.pop();
    applyThemeAndTokens();
    renderAll({ preserveProject: true });
    updateUndoRedoButtons();
    StorageEngine.saveDraft(siteState);
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('Değişiklik yinelendi.');
    return true;
  }

  function updateUndoRedoButtons() {
    const uBtn = document.getElementById('editorUndoBtn');
    const rBtn = document.getElementById('editorRedoBtn');
    if (uBtn) uBtn.disabled = undoStack.length === 0;
    if (rBtn) rBtn.disabled = redoStack.length === 0;
  }

  /* ------------------------------------------------------------------------
     8. Theme Tokens, Fonts & Favicon Computation
     ------------------------------------------------------------------------ */
  function getActivePalette() {
    const d = siteState.design;
    if (siteState.site.showVisitorThemeToggle && visitorThemeMode === 'alt') {
      return d.altTheme || THEME_PRESETS[3];
    }
    return d;
  }

  function applyThemeAndTokens() {
    const d = siteState.design;
    const p = getActivePalette();
    const root = document.documentElement;

    const bg = ColorMath.normalizeHex(p.bg, '#FAF9F6');
    const ink = ColorMath.normalizeHex(p.ink, '#181715');
    const accent = ColorMath.normalizeHex(p.accent, '#8C6A4A');
    const bgRgb = ColorMath.hexToRgb(bg);
    const inkRgb = ColorMath.hexToRgb(ink);
    const lineOp = clampNum(Number(p.lineOpacity ?? d.lineOpacity ?? 0.11), 0.04, 0.45);
    const strongOp = Math.min(0.75, lineOp * 2.5);

    const vars = {
      '--bg': bg,
      '--bg-rgb': `${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}`,
      '--bg-soft': ColorMath.normalizeHex(p.bgSoft, ColorMath.derivePaletteFromBase(bg, ink, accent).bgSoft),
      '--bg-stage': ColorMath.normalizeHex(p.bgStage, ColorMath.derivePaletteFromBase(bg, ink, accent).bgStage),
      '--bg-overlay': `rgba(${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}, 0.94)`,
      '--plan-bg': ColorMath.normalizeHex(p.planBg, '#F5F2EB'),
      '--bg-header': `rgba(${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}, 0.9)`,
      '--ink': ink,
      '--ink-rgb': `${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}`,
      '--ink-secondary': ColorMath.normalizeHex(p.inkSecondary, ColorMath.derivePaletteFromBase(bg, ink, accent).inkSecondary),
      '--ink-muted': ColorMath.normalizeHex(p.inkMuted, ColorMath.derivePaletteFromBase(bg, ink, accent).inkMuted),
      '--ink-contrast': ColorMath.pickContrastText(ink),
      '--heading-color': ColorMath.normalizeHex(p.headingColor, ink),
      '--accent': accent,
      '--accent-contrast': ColorMath.pickContrastText(accent),
      '--line': `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, ${lineOp.toFixed(3)})`,
      '--line-strong': `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, ${strongOp.toFixed(3)})`,
      '--font-brand': d.brandFont || FONT_CATALOG.brand[0].stack,
      '--font-sans': d.sansFont || FONT_CATALOG.sans[0].stack,
      '--font-hand': d.handFont || FONT_CATALOG.hand[0].stack,
      '--base-font-size': `${clampNum(Number(d.baseFontSize || 16), 13, 20)}px`,
      '--body-line-height': String(clampNum(Number(d.bodyLineHeight || 1.62), 1.35, 2.0)),
      '--heading-tracking': `${clampNum(Number(d.headingTracking ?? 0.14), 0, 0.3)}em`,
      '--heading-weight': String(clampNum(Number(d.headingWeight || 300), 200, 700)),
      '--radius': `${clampNum(Number(d.radiusPx || 0), 0, 24)}px`,
      '--max-w': `${clampNum(Number(d.maxWidth || 1440), 1040, 1760)}px`,
      '--gap-scale': String(clampNum(Number(d.gapScale || 1), 0.65, 1.5)),
      '--hover-zoom': d.hoverZoom === false ? '1' : String(clampNum(Number(d.hoverZoomScale || 1.035), 1, 1.12)),
      '--motion-scale': String(clampNum(Number(d.motionSpeed || 1), 0.3, 2)),
      '--header-h': `${clampNum(Number(siteState.site.headerHeight || 68), 52, 92)}px`
    };

    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));

    // Sync Google Fonts for non-default choices
    const needed = new Set();
    ['brand', 'sans', 'hand'].forEach((group) => {
      const val = group === 'brand' ? d.brandFont : group === 'sans' ? d.sansFont : d.handFont;
      const found = FONT_CATALOG[group].find((f) => f.stack === val);
      if (found && found.google) needed.add(found.google);
    });
    // Yalnızca varsayılan dışı (Google Fonts kataloğundan) bir yazı tipi seçildiyse
    // harici stil bağlantısını gerektiğinde oluştur; boş href'li etiket bırakma.
    let fontLink = document.getElementById('dynamicFontsLink');
    if (!needed.size) {
      if (fontLink) fontLink.remove();
    } else {
      const nextHref = `https://fonts.googleapis.com/css2?${Array.from(needed).map((g) => `family=${g}`).join('&')}&display=swap`;
      if (!fontLink) {
        fontLink = document.createElement('link');
        fontLink.id = 'dynamicFontsLink';
        fontLink.rel = 'stylesheet';
        document.head.appendChild(fontLink);
      }
      if (fontLink.getAttribute('href') !== nextHref) fontLink.setAttribute('href', nextHref);
    }

    // Update theme-color & monogram favicon
    const tc = document.getElementById('docThemeColor');
    if (tc) tc.setAttribute('content', bg);

    const fav = document.getElementById('docFavicon');
    if (fav) {
      if (siteState.site.faviconMode === 'custom' && siteState.site.faviconCustom) {
        fav.setAttribute('href', resolveSrc(siteState.site.faviconCustom));
      } else {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" fill="${bg}"/><rect x="3" y="3" width="22" height="22" fill="none" stroke="${ink}" stroke-width="1.4"/><path d="M10 3V25" stroke="${ink}" stroke-width="1.4"/><path d="M3 14H18C20.5 14 22.5 12 22.5 9.5C22.5 7 20.5 5 18 5" fill="none" stroke="${accent}" stroke-width="1.5"/></svg>`;
        fav.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(svg));
      }
    }

    // Update visitor toggle icon state
    const toggleSymbol = visitorThemeMode === 'alt' ? '☀' : '◐';
    ['visitorThemeToggleBtn', 'mobileVisitorThemeToggleBtn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.textContent = toggleSymbol;
    });
  }

  /* ------------------------------------------------------------------------
     9. Master Reactive Render Pipeline
     ------------------------------------------------------------------------ */
  function renderAll(opts = {}) {
    renderHeadMeta();
    renderHeaderAndFooter();
    renderHome();
    renderHomeGallery();
    renderCustomBlocks();
    renderProjectsPage();
    if (opts.preserveProject && document.getElementById('view-proje-detay')?.classList.contains('is-active')) {
      renderProjectDetail(currentProjectId, { preserveSlider: true });
    }
    renderVisualSpreads();
    renderAtolyeStrip();
    renderAbout();
    renderContact();
    /* @public:strip-start: satir ici duzenleme + panel gorevleri (yalnizca kisisel) */
    if (!IS_PUBLIC_SITE) {
      syncInlineEditAttributes();
      updateDockVisibility();
    }
    /* @public:strip-end */
  }

  function renderHeadMeta() {
    const s = siteState.site;
    document.title = `${ownerTitlePrefix}${s.htmlTitle || 'Bensz Mimarlık'}`;
    const desc = document.getElementById('docDescription');
    if (desc) desc.setAttribute('content', s.metaDescription || '');
    const ogTitle = document.getElementById('ogTitle');
    if (ogTitle) ogTitle.setAttribute('content', s.htmlTitle || '');
    const ogDesc = document.getElementById('ogDescription');
    if (ogDesc) ogDesc.setAttribute('content', s.metaDescription || '');
  }

  function renderHeaderAndFooter() {
    const s = siteState.site;
    const brandEl = document.getElementById('brandNameLink');
    if (brandEl) {
      brandEl.textContent = s.brandName || 'bensz mimarlık';
      brandEl.setAttribute('aria-label', `${s.brandName} Ana Sayfa`);
    }

    const histNav = document.getElementById('historyNav');
    if (histNav) histNav.hidden = s.showHistoryNav === false;

    const header = document.getElementById('siteHeader');
    if (header && s.autoHideHeader === false) header.classList.remove('is-hidden');

    // Desktop nav
    const navEl = document.getElementById('headerNav');
    if (navEl) {
      const visibleItems = (s.navItems || []).filter((item) => item.visible !== false);
      const navParts = [];
      let previousWasRegular = false;
      visibleItems.forEach((item) => {
        if (!item.isCta && previousWasRegular) navParts.push('<span class="nav-sep" aria-hidden="true">/</span>');
        navParts.push(renderNavAnchor(item, item.isCta ? 'btn-consult' : 'nav-link'));
        previousWasRegular = !item.isCta;
      });
      if (s.showVisitorThemeToggle) {
        const sym = visitorThemeMode === 'alt' ? '☀' : '◐';
        navParts.push(`<button type="button" class="theme-switch-btn" id="visitorThemeToggleBtn" aria-label="Tema modunu değiştir" title="Gündüz / Gece Teması">${sym}</button>`);
      }
      navEl.innerHTML = navParts.join('');
    }

    // Mobile header theme button
    const mobThemeBtn = document.getElementById('mobileVisitorThemeToggleBtn');
    if (mobThemeBtn) {
      mobThemeBtn.hidden = !s.showVisitorThemeToggle;
      mobThemeBtn.textContent = visitorThemeMode === 'alt' ? '☀' : '◐';
    }

    // Mobile menu links
    const mobLinks = document.getElementById('mobileMenuLinks');
    if (mobLinks) {
      const visibleItems = (s.navItems || []).filter((item) => item.visible !== false);
      const parts = [`<a href="#ana-sayfa" data-route="ana-sayfa">ana sayfa</a>`];
      visibleItems.forEach((item) => {
        parts.push(renderNavAnchor(item, item.isCta ? 'mobile-consult' : ''));
      });
      mobLinks.innerHTML = parts.join('');
    }

    const mobMeta = document.getElementById('mobileMenuMeta');
    if (mobMeta) mobMeta.textContent = s.mobileMeta || '';

    // Footer
    const fLeft = document.getElementById('footerLeft');
    const fCenter = document.getElementById('footerCenter');
    const fRight = document.getElementById('footerRight');
    if (fLeft) fLeft.textContent = s.footerLeft || '';
    if (fCenter) {
      const activeBg = ColorMath.normalizeHex(getActivePalette().bg, '#FAF9F6');
      let txt = s.footerCenter || '';
      if (s.footerCenterSyncHex) {
        if (/#[0-9a-f]{3,6}/i.test(txt)) {
          txt = txt.replace(/#[0-9a-f]{3,6}/i, activeBg);
        } else if (txt) {
          txt = `${txt} · ${activeBg}`;
        } else {
          txt = activeBg;
        }
      }
      fCenter.textContent = txt;
    }
    if (fRight) {
      fRight.textContent = s.footerRightLabel || '';
      const rRoute = s.footerRightRoute || 'on-gorusme';
      if (isExternalLink(rRoute)) {
        fRight.setAttribute('href', sanitizeUrl(rRoute));
        fRight.removeAttribute('data-route');
      } else {
        fRight.setAttribute('href', `#${rRoute}`);
        fRight.setAttribute('data-route', rRoute);
      }
    }

    // Re-bind visitor theme buttons
    ['visitorThemeToggleBtn', 'mobileVisitorThemeToggleBtn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.onclick = toggleVisitorTheme;
      }
    });

    highlightActiveNav(currentRoute || 'ana-sayfa');
  }

  function renderNavAnchor(item, cls) {
    const label = escapeHtml(item.label || '');
    const r = item.route || 'ana-sayfa';
    if (isExternalLink(r)) {
      const safe = sanitizeUrl(r);
      const isMail = safe.startsWith('mailto:') || safe.startsWith('tel:');
      return `<a href="${safe}" class="${cls}" ${isMail ? '' : 'target="_blank" rel="noopener noreferrer"'}>${label}</a>`;
    }
    return `<a href="#${escapeHtml(r)}" class="${cls}" data-route="${escapeHtml(r)}">${label}</a>`;
  }

  function toggleVisitorTheme() {
    visitorThemeMode = visitorThemeMode === 'primary' ? 'alt' : 'primary';
    StorageEngine.writeLocalJson(LS_THEME_KEY, visitorThemeMode);
    applyThemeAndTokens();
    renderHeaderAndFooter();
  }

  function renderHome() {
    const h = siteState.home;
    const stack = document.getElementById('homeMainStack');
    const collageWrap = document.getElementById('homeCollageSection');
    const collageGrid = document.getElementById('homeCollageGrid');
    const galleryWrap = document.getElementById('homeGallerySection');

    if (stack) stack.classList.toggle('is-gallery-first', h.sectionOrder === 'gallery-first');
    if (collageWrap) collageWrap.hidden = h.showCollage === false;
    if (galleryWrap) galleryWrap.hidden = h.showGallery === false;

    if (collageGrid) {
      collageGrid.classList.remove('layout-balanced', 'layout-compact');
      if (h.collageColumns === 'balanced') collageGrid.classList.add('layout-balanced');
      if (h.collageColumns === 'compact') collageGrid.classList.add('layout-compact');

      const tiles = h.tiles || [];
      const leftTiles = tiles.filter((t) => t.col === 'left' && t.visible !== false);
      const centerTiles = tiles.filter((t) => t.col === 'center' && t.visible !== false);
      const rightPairTiles = tiles.filter((t) => t.col === 'rightPair' && t.visible !== false);
      const rightTiles = tiles.filter((t) => t.col === 'right' && t.visible !== false);

      const renderTile = (tile) => {
        const src = resolveSrc(tile.src);
        const clickable = tile.clickMode !== 'none';
        const attrAction = tile.clickMode === 'lightbox'
          ? `data-home-lightbox="${escapeHtml(tile.id)}"`
          : (tile.clickMode !== 'none' && tile.targetRoute ? `data-go-route="${escapeHtml(tile.targetRoute)}"` : '');
        const arStyle = tile.aspect && tile.aspect !== 'auto' ? `aspect-ratio: ${escapeHtml(tile.aspect)};` : '';
        const focalStyle = `--focal-x:${tile.focalX ?? 50}%; --focal-y:${tile.focalY ?? 50}%;`;
        const hintHtml = (h.showTileHints !== false && tile.hint)
          ? `<span class="tile-hint">${escapeHtml(tile.hint)}</span>`
          : '';
        return `
          <figure class="collage-tile ${escapeHtml(tile.roleClass || '')} ${clickable ? '' : 'is-static'}"
            ${attrAction}
            data-image-slot="${escapeHtml(tile.id)}"
            style="${arStyle} ${focalStyle}"
            ${clickable ? 'tabindex="0" role="button"' : ''}
            aria-label="${escapeHtml(tile.alt || '')}">
            ${responsivePicture(tile.src, {
              alt: tile.alt || '',
              className: tile.isPlan ? 'is-plan' : '',
              loading: tile.fetchPriority === 'high' ? 'eager' : 'lazy',
              fetchPriority: tile.fetchPriority === 'high' ? 'high' : '',
              sizes: '(max-width: 820px) 92vw, 46vw'
            })}
            ${hintHtml}
          </figure>
        `;
      };

      const conceptHtml = h.conceptVisible !== false ? `
        <article class="editable-text-box hc-concept-box">
          <h1 class="editorial-heading" data-editable="home.conceptTitle">${sanitizeRichHtml(h.conceptTitle)}</h1>
          <p class="editorial-body" data-editable="home.conceptBody">${sanitizeRichHtml(h.conceptBody)}</p>
        </article>
      ` : '';

      const aestheticHtml = h.aestheticVisible !== false ? `
        <article class="editable-text-box hc-aesthetic-box">
          <h2 class="editorial-heading" data-editable="home.aestheticTitle">${sanitizeRichHtml(h.aestheticTitle)}</h2>
          <p class="editorial-body" data-editable="home.aestheticBody">${sanitizeRichHtml(h.aestheticBody)}</p>
        </article>
      ` : '';

      collageGrid.innerHTML = `
        <div class="hc-col hc-col-left">
          ${conceptHtml}
          ${leftTiles.length ? `<div class="hc-left-media">${leftTiles.map(renderTile).join('')}</div>` : ''}
        </div>
        <div class="hc-col hc-col-center">
          ${centerTiles.map(renderTile).join('')}
        </div>
        <div class="hc-col hc-col-right">
          ${rightPairTiles.length ? `<div class="hc-right-top-pair">${rightPairTiles.map(renderTile).join('')}</div>` : ''}
          ${rightTiles.map(renderTile).join('')}
          ${aestheticHtml}
        </div>
      `;

      // Bind home lightbox-mode tiles
      collageGrid.querySelectorAll('[data-home-lightbox]').forEach((el) => {
        el.addEventListener('click', () => {
          if (isEditMode) return;
          const tId = el.dataset.homeLightbox;
          const visibleTiles = (h.tiles || []).filter((t) => t.visible !== false);
          const idx = visibleTiles.findIndex((t) => t.id === tId);
          openLightbox(visibleTiles.map((t) => ({ src: resolveSrc(t.src), caption: t.alt || t.hint || '' })), Math.max(0, idx));
        });
      });
    }

    // Gallery Header Controls
    const gTitle = document.getElementById('galleryTitle');
    const gHint = document.getElementById('galleryDragHint');
    const gCounter = document.getElementById('galleryCounter');
    const gFilters = document.getElementById('galleryFilters');
    if (gTitle) gTitle.innerHTML = sanitizeRichHtml(h.galleryTitle || 'GALLERY');
    if (gHint) gHint.innerHTML = sanitizeRichHtml(h.galleryDragHint || '');
    if (gCounter) gCounter.hidden = h.showGalleryCounter === false;
    if (gFilters) {
      gFilters.hidden = h.showGalleryFilters === false;
      const labels = h.galleryFilterLabels || {};
      const keys = ['all', 'photo', 'sketch', 'plan'];
      const tabId = (k) => `galleryFilterTab${k.charAt(0).toUpperCase()}${k.slice(1)}`;
      gFilters.innerHTML = keys.map((k) => {
        const selected = currentGalleryFilter === k;
        return `
        <button type="button" class="gallery-filter-btn ${selected ? 'is-active' : ''}" id="${tabId(k)}" role="tab" aria-selected="${selected ? 'true' : 'false'}" aria-controls="homeGalleryViewport" tabindex="${selected ? '0' : '-1'}" data-gallery-filter="${k}">
          ${escapeHtml(labels[k] || k)}
        </button>`;
      }).join('');
      const activate = (k, focusTab) => {
        if (!keys.includes(k)) return;
        currentGalleryFilter = k;
        gFilters.querySelectorAll('[data-gallery-filter]').forEach((b) => {
          const sel = b.dataset.galleryFilter === k;
          b.classList.toggle('is-active', sel);
          b.setAttribute('aria-selected', String(sel));
          b.tabIndex = sel ? 0 : -1;
          if (sel && focusTab) b.focus();
        });
        const vp = document.getElementById('homeGalleryViewport');
        if (vp) vp.setAttribute('aria-labelledby', tabId(k));
        renderHomeGallery();
        if (vp) vp.scrollTo({ left: 0, behavior: 'smooth' });
      };
      gFilters.querySelectorAll('[data-gallery-filter]').forEach((btn) => {
        btn.addEventListener('click', () => activate(btn.dataset.galleryFilter, false));
      });
      gFilters.onkeydown = (e) => {
        const currentIdx = Math.max(0, keys.indexOf(currentGalleryFilter));
        let nextIdx = currentIdx;
        if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % keys.length;
        else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + keys.length) % keys.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = keys.length - 1;
        else return;
        e.preventDefault();
        activate(keys[nextIdx], true);
      };
    }
  }

  function renderCustomBlocks() {
    const host = document.getElementById('homeCustomBlocks');
    if (!host) return;
    const blocks = (siteState.blocks || []).filter((block) => block.visible !== false);
    host.hidden = blocks.length === 0;
    host.innerHTML = blocks.map((block, index) => `
      <article class="home-custom-block ${block.image ? 'has-image' : ''}" data-block-index="${index}">
        <div class="home-custom-copy">
          ${block.subtitle ? `<span class="micro-label">${escapeHtml(block.subtitle)}</span>` : ''}
          <h2 class="editorial-heading">${sanitizeRichHtml(block.title || '')}</h2>
          <div class="editorial-body">${sanitizeRichHtml(block.description || '')}</div>
        </div>
        ${block.image ? `<figure>${responsivePicture(block.image, { alt: block.title || '', loading: 'lazy', sizes: '(max-width: 760px) 94vw, 44vw' })}</figure>` : ''}
      </article>
    `).join('');
  }

  /* ------------------------------------------------------------------------
     10. Home Horizontal Gallery
     ------------------------------------------------------------------------ */
  function initGalleryControls() {
    const viewport = document.getElementById('homeGalleryViewport');
    const prevBtn = document.getElementById('galleryPrevBtn');
    const nextBtn = document.getElementById('galleryNextBtn');

    const scrollStep = () => Math.max(320, Math.round((viewport?.clientWidth || 800) * 0.65));
    prevBtn?.addEventListener('click', () => viewport?.scrollBy({ left: -scrollStep(), behavior: 'smooth' }));
    nextBtn?.addEventListener('click', () => viewport?.scrollBy({ left: scrollStep(), behavior: 'smooth' }));

    viewport?.addEventListener('scroll', () => {
      window.requestAnimationFrame(updateGalleryProgress);
    }, { passive: true });

    if (viewport) enableHorizontalDrag(viewport);
  }

  function getFilteredGalleryAssets() {
    const visible = (siteState.assets || []).filter((a) => a.visible !== false);
    if (currentGalleryFilter === 'all') return visible;
    return visible.filter((item) => item.type === currentGalleryFilter);
  }

  function renderHomeGallery() {
    const track = document.getElementById('homeGalleryTrack');
    if (!track) return;

    const list = getFilteredGalleryAssets();
    if (!list.length) {
      track.innerHTML = `<p class="editorial-body" style="padding:2rem 0;">Bu kategoride henüz görünür görsel yok.</p>`;
      updateGalleryProgress();
      return;
    }

    track.innerHTML = list.map((item, idx) => `
      <article class="gallery-card ${escapeHtml(item.ratioClass || 'is-landscape')}" data-gallery-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(item.title)} görselini aç">
        <div class="gallery-card-frame" data-image-slot="asset.${escapeHtml(item.id)}">
          ${responsivePicture(item.src, { alt: item.title, loading: idx < 3 ? 'eager' : 'lazy', sizes: '(max-width: 820px) 84vw, 420px' })}
        </div>
        <div class="gallery-card-meta">
          <span class="gallery-card-title">${escapeHtml(item.title)}</span>
          <span class="gallery-card-type">${escapeHtml(item.typeLabel || item.type)}</span>
        </div>
      </article>
    `).join('');

    track.querySelectorAll('.gallery-card').forEach((card) => {
      const open = () => {
        if (isEditMode) return;
        const idx = Number(card.dataset.galleryIdx);
        const item = list[idx];
        if (!item) return;
        if (item.clickAction === 'route' && item.targetRoute) {
          navigateTo(item.targetRoute);
          return;
        }
        openLightbox(list.map((i) => ({ src: resolveSrc(i.src), caption: `${i.title}${i.caption ? ' — ' + i.caption : ''}` })), idx);
      };
      card.addEventListener('click', () => {
        if (card.closest('.gallery-viewport')?.dataset.wasDragged === 'true') return;
        open();
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    updateGalleryProgress();
  }

  function updateGalleryProgress() {
    const viewport = document.getElementById('homeGalleryViewport');
    const progressBar = document.getElementById('galleryProgressBar');
    const counter = document.getElementById('galleryCounter');
    if (!viewport || !progressBar || !counter) return;

    const list = getFilteredGalleryAssets();
    const total = Math.max(1, list.length);
    const maxScroll = Math.max(1, viewport.scrollWidth - viewport.clientWidth);
    const ratio = Math.min(1, Math.max(0, viewport.scrollLeft / maxScroll));

    const pct = Math.max(12, Math.round(ratio * 100));
    progressBar.style.width = `${pct}%`;

    const currentIdx = Math.min(total, Math.max(1, Math.round(ratio * (total - 1)) + 1));
    counter.textContent = `${String(currentIdx).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  }

  /* ------------------------------------------------------------------------
     11. Projects Page (Dynamic Collage Coordinates + Optional Grid)
     ------------------------------------------------------------------------ */
  function renderProjectsPage() {
    const pp = siteState.projectsPage;
    const stage = document.getElementById('projectsCollageStage');
    const canvas = document.getElementById('projectsCollageCanvas');
    const sig = document.getElementById('projectsSignature');
    const banner = document.getElementById('projectsPlacingBanner');
    const doneBtn = document.getElementById('projectsPlacingDoneBtn');
    const gridWrap = document.getElementById('projectsGridWrap');
    const dirGrid = document.getElementById('projectsDirectoryGrid');
    const gridCount = document.getElementById('projectsGridCount');
    const gridTitle = document.getElementById('projectsGridTitle');
    const gridSubtitle = document.getElementById('projectsGridSubtitle');
    const gridDescription = document.getElementById('projectsGridDescription');

    if (gridTitle) gridTitle.innerHTML = sanitizeRichHtml(pp.title || 'PROJELER DİZİNİ');
    if (gridSubtitle) gridSubtitle.innerHTML = sanitizeRichHtml(pp.subtitle || '');
    if (gridDescription) gridDescription.innerHTML = sanitizeRichHtml(pp.description || '');
    const mode = pp.layoutMode || 'collage';
    const showCollage = mode === 'collage' || mode === 'both';
    const showGrid = mode === 'grid' || mode === 'both';

    if (stage) stage.hidden = !showCollage;
    if (gridWrap) gridWrap.hidden = !showGrid;

    if (sig) {
      sig.hidden = pp.showSignature === false;
      sig.innerHTML = sanitizeRichHtml(pp.signatureText || 'BENSZ');
    }

    if (banner) banner.hidden = !isProjectsPlacingMode;
    if (doneBtn) {
      doneBtn.onclick = () => {
        setProjectsPlacingMode(false);
        document.dispatchEvent(new CustomEvent('bensz:state-changed'));
      };
    }

    if (canvas && showCollage) {
      canvas.classList.toggle('is-placing-mode', isProjectsPlacingMode);
      const slots = pp.slots || [];
      canvas.innerHTML = slots.map((slot, idx) => {
        const linkedProject = (siteState.projects || []).find((project) => project.id === slot.projectId);
        if (linkedProject && linkedProject.visible === false) return '';
        const slotSrc = linkedProject?.coverImg || slot.src;
        const cls = ['pc-item'];
        if (slot.isPlan) cls.push('is-plan');
        if (slot.grayscale) cls.push('is-grayscale');
        const styleStr = `left:${slot.x}%; top:${slot.y}%; width:${slot.w}%; height:${slot.h}%; z-index:${slot.z || (idx + 1)};`;
        const routeAttr = isProjectsPlacingMode ? '' : `data-go-route="proje/${escapeHtml(slot.projectId)}"`;
        return `
          <figure class="${cls.join(' ')}"
            data-slot-idx="${idx}"
            data-image-slot="projects.${idx}"
            ${routeAttr}
            style="${styleStr}"
            tabindex="0"
            role="button"
            aria-label="${escapeHtml(slot.label)} proje sayfasını aç">
            ${responsivePicture(slotSrc, { alt: slot.label, sizes: '(max-width: 820px) 70vw, 34vw' })}
            <span class="pc-item-label">${escapeHtml(slot.label)}</span>
            ${isProjectsPlacingMode ? `<span class="collage-coord-badge">${Math.round(slot.x)}%, ${Math.round(slot.y)}% · ${Math.round(slot.w)}×${Math.round(slot.h)}</span><span class="collage-resize-handle" data-resize-slot="${idx}" title="Boyutlandır">↘</span>` : ''}
          </figure>
        `;
      }).join('');

      if (isProjectsPlacingMode) {
        bindProjectsPlacingInteractions(canvas);
      }
    }

    if (dirGrid && showGrid) {
      const visibleProjects = (siteState.projects || []).filter((p) => p.visible !== false);
      if (gridCount) gridCount.textContent = `${visibleProjects.length} PROJE`;
      dirGrid.innerHTML = visibleProjects.map((proj) => {
        const thumbCard = (proj.moodboard || []).find((m) => m.img) || {};
        const thumbSrc = resolveSrc(proj.coverImg || thumbCard.img || 'assets/hero-pavilion.jpg');
        const isPlan = Boolean(thumbCard.isPlan && !proj.coverImg);
        return `
          <article class="project-dir-card" data-go-route="proje/${escapeHtml(proj.id)}" tabindex="0" role="button" aria-label="${escapeHtml(proj.title)}">
            <div class="project-dir-media ${isPlan ? 'is-plan' : ''}">
              ${responsivePicture(proj.coverImg || thumbCard.img || 'assets/hero-pavilion.jpg', { alt: proj.title, sizes: '(max-width: 820px) 92vw, 32vw' })}
            </div>
            <div class="project-dir-meta">
              <span class="micro-label">${escapeHtml(proj.code)}</span>
              <span class="project-dir-sub">${escapeHtml(proj.year)} · ${escapeHtml(proj.area)}</span>
            </div>
            <h2 class="project-dir-title">${escapeHtml(proj.title)}</h2>
            <p class="project-dir-sub">${escapeHtml(proj.category)} · ${escapeHtml(proj.location)}</p>
          </article>
        `;
      }).join('');
    }
  }

  function setProjectsPlacingMode(enabled) {
    isProjectsPlacingMode = Boolean(enabled);
    if (isProjectsPlacingMode) navigateTo('projeler');
    renderProjectsPage();
  }

  function bindProjectsPlacingInteractions(canvas) {
    canvas.querySelectorAll('.pc-item').forEach((el) => {
      const idx = Number(el.dataset.slotIdx);
      const resizeHandle = el.querySelector('[data-resize-slot]');

      const startInteraction = (e, mode) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = canvas.getBoundingClientRect();
        const slot = siteState.projectsPage.slots[idx];
        if (!slot || !rect.width || !rect.height) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const orig = { x: slot.x, y: slot.y, w: slot.w, h: slot.h };
        const badge = el.querySelector('.collage-coord-badge');

        const onMove = (ev) => {
          const dxPct = ((ev.clientX - startX) / rect.width) * 100;
          const dyPct = ((ev.clientY - startY) / rect.height) * 100;
          if (mode === 'move') {
            slot.x = round1(clampNum(orig.x + dxPct, 0, Math.max(0, 100 - slot.w)));
            slot.y = round1(clampNum(orig.y + dyPct, 0, Math.max(0, 100 - slot.h)));
          } else {
            slot.w = round1(clampNum(orig.w + dxPct, 8, 100 - slot.x));
            slot.h = round1(clampNum(orig.h + dyPct, 8, 100 - slot.y));
          }
          el.style.left = `${slot.x}%`;
          el.style.top = `${slot.y}%`;
          el.style.width = `${slot.w}%`;
          el.style.height = `${slot.h}%`;
          if (badge) badge.textContent = `${Math.round(slot.x)}%, ${Math.round(slot.y)}% · ${Math.round(slot.w)}×${Math.round(slot.h)}`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          commitChange(() => {}, { coalesceKey: `pc-slot-${idx}` });
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };

      el.addEventListener('pointerdown', (e) => {
        if (e.target === resizeHandle) return;
        startInteraction(e, 'move');
      });
      resizeHandle?.addEventListener('pointerdown', (e) => startInteraction(e, 'resize'));
    });
  }

  /* ------------------------------------------------------------------------
     12. Project Detail & Dynamic Moodboard Spread Math
     ------------------------------------------------------------------------ */
  function getMoodboardCollagePose(idx, total, customPose) {
    if (customPose && typeof customPose.x === 'number') {
      return {
        x: customPose.x,
        y: customPose.y,
        w: customPose.w ?? 22,
        r: customPose.r ?? 0,
        z: customPose.z ?? (idx + 1)
      };
    }
    if (idx < MB_COLLAGE_POSES.length) return MB_COLLAGE_POSES[idx];
    // Algorithmic scatter for cards beyond 8
    const extraIdx = idx - MB_COLLAGE_POSES.length;
    const cols = 4;
    const col = extraIdx % cols;
    const row = Math.floor(extraIdx / cols);
    return {
      x: clampNum(6 + col * 22 + ((idx % 2) * 3), 2, 74),
      y: clampNum(18 + row * 28 + ((idx % 3) * 5), 4, 72),
      w: 20,
      r: ((idx % 5) - 2) * 1.5,
      z: idx + 1
    };
  }

  function getMoodboardGridPose(idx, total, isMobile) {
    const safeTotal = Math.max(1, total);
    const cols = isMobile
      ? Math.min(2, safeTotal)
      : (safeTotal <= 2 ? safeTotal : safeTotal === 3 ? 3 : safeTotal <= 6 ? 3 : 4);
    const rows = Math.max(1, Math.ceil(safeTotal / cols));
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const gapX = isMobile ? 4 : 3.2;
    const marginX = isMobile ? 3 : 2;
    const w = (100 - marginX * 2 - gapX * (cols - 1)) / cols;
    const x = marginX + col * (w + gapX);
    const rowPct = 100 / rows;
    const y = row * rowPct + 1.5;
    return { x, y, w, r: 0, z: idx + 1, cols, rows };
  }

  function renderProjectDetail(projectId, opts = {}) {
    const projects = siteState.projects;
    if (!projects.length) return;
    let idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) idx = 0;
    const project = projects[idx];
    currentProjectId = project.id;

    document.getElementById('pdKicker').textContent = `${project.code} · ${(project.category || '').toUpperCase()} · ${project.year}`;
    const titleEl = document.getElementById('pdTitle');
    titleEl.textContent = project.title;
    titleEl.dataset.editable = `project.${project.id}.title`;

    const sumEl = document.getElementById('pdSummary');
    sumEl.innerHTML = sanitizeRichHtml(project.summary);
    sumEl.dataset.editable = `project.${project.id}.summary`;

    const hwEl = document.getElementById('moodboardHandwriting');
    hwEl.textContent = project.handwriting || '';

    const matEl = document.getElementById('moodboardMaterialNote');
    matEl.textContent = project.materialNote || '';
    matEl.dataset.editable = `project.${project.id}.materialNote`;

    document.getElementById('pdSpecs').innerHTML = (project.specs || []).map((s, sIdx) => `
      <div class="pd-spec-item">
        <span class="micro-label">${escapeHtml(s.label)}</span>
        <strong data-editable="project.${escapeHtml(project.id)}.spec.${sIdx}">${escapeHtml(s.value)}</strong>
      </div>
    `).join('');

    const stage = document.getElementById('moodboardStage');
    const canvas = document.getElementById('moodboardCanvas');
    stage?.classList.toggle('is-placing-mode', isMoodboardPlacingMode);

    const mb = project.moodboard || [];
    canvas.innerHTML = mb.map((item, i) => `
      <article class="mb-card" data-mb-idx="${i}" tabindex="0" role="button" aria-label="${escapeHtml(item.name)}">
        <span class="mb-card-num">${escapeHtml(item.roman)}</span>
        <div class="mb-card-img-wrap ${item.isPlan ? 'is-plan' : ''}"
          data-image-slot="project.${escapeHtml(project.id)}.mb.${i}"
          style="--mb-ar: ${escapeHtml(item.ar || '4 / 5')}; ${item.swatch ? `background-color:${escapeHtml(item.swatch)};` : ''}">
          ${item.img ? responsivePicture(item.img, { alt: item.name, sizes: '(max-width: 820px) 46vw, 24vw' }) : ''}
        </div>
        <div class="mb-card-caption">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.source)}</span>
        </div>
      </article>
    `).join('');

    canvas.querySelectorAll('.mb-card').forEach((card) => {
      const i = Number(card.dataset.mbIdx);
      const entry = mb[i];
      if (!entry) return;

      if (isMoodboardPlacingMode) {
        bindMoodboardCardDrag(card, canvas, project, i);
        return;
      }

      if (!entry.img) return;
      card.addEventListener('click', () => {
        if (isEditMode) return;
        const photos = mb.filter((m) => m.img).map((m) => ({
          src: resolveSrc(m.img),
          caption: `${m.roman} ${m.name} — ${m.source}`
        }));
        const targetIndex = photos.findIndex((p) => p.src === resolveSrc(entry.img));
        openLightbox(photos, Math.max(0, targetIndex));
      });
    });

    // Prev / Next visible projects
    const visibleProjects = projects.filter((p) => p.visible !== false);
    const navList = visibleProjects.length ? visibleProjects : projects;
    const vIdx = Math.max(0, navList.findIndex((p) => p.id === project.id));
    const prevProj = navList[(vIdx - 1 + navList.length) % navList.length];
    const nextProj = navList[(vIdx + 1) % navList.length];

    const prevBtn = document.getElementById('pdPrevBtn');
    const nextBtn = document.getElementById('pdNextBtn');
    if (prevBtn && prevProj) {
      prevBtn.textContent = `← ${prevProj.title}`;
      prevBtn.onclick = () => navigateTo(`proje/${prevProj.id}`);
    }
    if (nextBtn && nextProj) {
      nextBtn.textContent = `${nextProj.title} →`;
      nextBtn.onclick = () => navigateTo(`proje/${nextProj.id}`);
    }

    const slider = document.getElementById('moodboardSpreadSlider');
    if (slider) {
      if (!opts.preserveSlider) {
        slider.value = String(clampNum(Number(project.defaultSpread ?? 15), 0, 100));
      }
      updateMoodboardSpread(Number(slider.value));
    }
    /* @public:strip-start: moodboard sonrasi satir ici senkron (yalnizca kisisel) */
    if (!IS_PUBLIC_SITE) syncInlineEditAttributes();
    /* @public:strip-end */
  }

  function bindMoodboardCardDrag(card, canvas, project, idx) {
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      const item = project.moodboard[idx];
      if (!item || !rect.width || !rect.height) return;
      const basePose = getMoodboardCollagePose(idx, project.moodboard.length, item.pose);
      item.pose = Object.assign({}, basePose);
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = item.pose.x;
      const origY = item.pose.y;

      const onMove = (ev) => {
        const dxPct = ((ev.clientX - startX) / rect.width) * 100;
        const dyPct = ((ev.clientY - startY) / rect.height) * 100;
        item.pose.x = round1(clampNum(origX + dxPct, 0, Math.max(0, 100 - item.pose.w)));
        item.pose.y = round1(clampNum(origY + dyPct, 0, 82));
        updateMoodboardSpread(0);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        commitChange(() => {}, { coalesceKey: `mb-pose-${project.id}-${idx}` });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function initMoodboardSlider() {
    const slider = document.getElementById('moodboardSpreadSlider');
    const toCollageBtn = document.getElementById('sliderToCollageBtn');
    const toGridBtn = document.getElementById('sliderToGridBtn');
    if (!slider) return;

    slider.addEventListener('input', () => {
      updateMoodboardSpread(Number(slider.value));
    });

    toCollageBtn?.addEventListener('click', () => animateSliderTo(slider, 0));
    toGridBtn?.addEventListener('click', () => animateSliderTo(slider, 100));

    window.addEventListener('resize', () => {
      if (document.getElementById('view-proje-detay')?.classList.contains('is-active')) {
        updateMoodboardSpread(Number(slider.value));
      }
      const footer = document.getElementById('siteFooter');
      const inAtolye = document.getElementById('view-atolye')?.classList.contains('is-active');
      if (footer) {
        footer.style.display = inAtolye && window.innerWidth <= 680 ? 'none' : '';
      }
    });
  }

  function animateSliderTo(slider, targetVal) {
    const start = Number(slider.value);
    const delta = targetVal - start;
    const duration = 460;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(start + delta * eased);
      slider.value = String(val);
      updateMoodboardSpread(val);
      if (t < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }

  function updateMoodboardSpread(rawVal) {
    const stage = document.getElementById('moodboardStage');
    const canvas = document.getElementById('moodboardCanvas');
    const pctLabel = document.getElementById('sliderPctLabel');
    const topBtn = document.getElementById('sliderToCollageBtn');
    const bottomBtn = document.getElementById('sliderToGridBtn');
    if (!stage || !canvas) return;

    const spread = Math.min(1, Math.max(0, rawVal / 100));
    stage.style.setProperty('--spread', spread.toFixed(3));
    if (pctLabel) pctLabel.textContent = `${Math.round(rawVal)}%`;
    topBtn?.classList.toggle('is-active', spread < 0.35);
    bottomBtn?.classList.toggle('is-active', spread > 0.65);

    const project = siteState.projects.find((p) => p.id === currentProjectId);
    const cards = canvas.querySelectorAll('.mb-card');
    const total = cards.length || 1;
    const isMobile = window.innerWidth <= 680;
    const canvasW = Math.max(280, canvas.clientWidth || (isMobile ? 340 : 920));
    const collageH = isMobile ? 420 : Math.max(460, Math.min(620, Math.round(canvasW * 0.56)));

    const gridRef = getMoodboardGridPose(0, total, isMobile);
    const cardW = canvasW * (gridRef.w / 100);
    const estRowH = Math.min(280, cardW * 1.25) + 74;
    const gridH = Math.max(collageH, Math.round(gridRef.rows * estRowH + 24));
    const canvasHeight = lerp(collageH, gridH, spread);
    canvas.style.height = `${Math.round(canvasHeight)}px`;

    const labelOpacity = Math.max(0, Math.min(1, (spread - 0.25) / 0.5));

    cards.forEach((card, i) => {
      const mbEntry = project?.moodboard?.[i];
      const a = getMoodboardCollagePose(i, total, mbEntry?.pose);
      const b = getMoodboardGridPose(i, total, isMobile);

      const x = lerp(a.x, b.x, spread);
      const y = lerp(a.y, b.y, spread);
      const w = lerp(a.w, b.w, spread);
      const r = lerp(a.r, b.r, spread);

      card.style.left = `${x.toFixed(2)}%`;
      card.style.top = `${y.toFixed(2)}%`;
      card.style.setProperty('--mb-w', `${w.toFixed(2)}%`);
      card.style.setProperty('--label-opacity', labelOpacity.toFixed(3));
      card.style.transform = `rotate(${r.toFixed(2)}deg)`;
      card.style.zIndex = String(spread > 0.7 ? b.z : a.z);
    });
  }

  /* ------------------------------------------------------------------------
     13. Visual Page
     ------------------------------------------------------------------------ */
  function renderVisualSpreads() {
    const v = siteState.visual;
    const vTitle = document.getElementById('visualTitle');
    const vSub = document.getElementById('visualSubtitle');
    if (vTitle) vTitle.innerHTML = sanitizeRichHtml(v.title || 'VISUAL');
    if (vSub) vSub.innerHTML = sanitizeRichHtml(v.subtitle || '');

    const container = document.getElementById('visualBlocks');
    if (!container) return;

    const spreads = v.spreads || [];
    const flatLightbox = [];
    spreads.forEach((sp) => {
      flatLightbox.push({ src: resolveSrc(sp.large.src), caption: `${sp.pageLabel} · ${sp.large.alt}` });
      (sp.small || []).forEach((sm) => flatLightbox.push({ src: resolveSrc(sm.src), caption: `${sp.pageLabel} · ${sm.alt}` }));
    });

    let imgCounter = 0;

    container.innerHTML = spreads.map((spread, sIdx) => {
      const isMirrored = spread.mirror === 'mirrored'
        ? true
        : spread.mirror === 'normal'
          ? false
          : (sIdx % 2 === 1);
      const largeIdx = imgCounter++;
      const sm0 = imgCounter++;
      const sm1 = imgCounter++;
      const sm2 = imgCounter++;
      const sm3 = imgCounter++;
      const sm = spread.small || [];
      const tileAt = (idx, visIdx) => {
        const item = sm[idx] || { src: 'assets/hero-pavilion.jpg', alt: '', cls: 'v-sq', isPlan: false };
        return `
          <figure class="visual-small-tile ${escapeHtml(item.cls || 'v-sq')} ${item.isPlan ? 'is-plan' : ''}" data-vis-idx="${visIdx}" data-image-slot="visual.${sIdx}.${idx}" tabindex="0" role="button" aria-label="${escapeHtml(item.alt || '')}">
            ${responsivePicture(item.src, { alt: item.alt || '', sizes: '(max-width: 820px) 42vw, 20vw' })}
          </figure>
        `;
      };

      return `
        <article class="visual-spread ${isMirrored ? 'is-mirrored' : ''}">
          <figure class="visual-large-col ${spread.large?.isPlan ? 'is-plan' : ''}" data-vis-idx="${largeIdx}" data-image-slot="visual.${sIdx}.large" tabindex="0" role="button" aria-label="${escapeHtml(spread.large?.alt || '')}">
            ${responsivePicture(spread.large?.src || '', { alt: spread.large?.alt || '', sizes: '(max-width: 820px) 92vw, 46vw' })}
          </figure>

          <div class="visual-cluster-col">
            <div class="visual-cluster-topbar">
              <span>${escapeHtml(spread.pageLabel || '')}</span>
              <span>${escapeHtml(spread.seriesLabel || '')}</span>
            </div>

            <div class="visual-cluster-grid">
              <div class="visual-sub-col">
                ${tileAt(0, sm0)}
                ${tileAt(3, sm3)}
              </div>

              <div class="visual-sub-col">
                ${tileAt(1, sm1)}
                ${tileAt(2, sm2)}
                <div class="visual-quote-note">
                  <small data-editable="visual.date.${sIdx}">${sanitizeRichHtml(spread.date || '')}</small>
                  <p data-editable="visual.quote.${sIdx}">${sanitizeRichHtml(spread.quote || '')}</p>
                </div>
              </div>
            </div>

            <div class="visual-cluster-footer">
              <span>${escapeHtml(spread.footerLeft || 'BENSZ MİMARLIK')}</span>
              <span>${escapeHtml(spread.footerRight || 'ALANYA · 2026')}</span>
            </div>
          </div>
        </article>
      `;
    }).join('');

    container.querySelectorAll('[data-vis-idx]').forEach((el) => {
      const open = () => {
        if (isEditMode) return;
        openLightbox(flatLightbox, Number(el.dataset.visIdx));
      };
      el.addEventListener('click', open);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     14. Atölye Page (Separated Listener Init to Prevent Duplicate Binding!)
     ------------------------------------------------------------------------ */
  function initAtolyeControls() {
    const viewport = document.getElementById('atolyeViewport');
    const prevBtn = document.getElementById('atolyePrevBtn');
    const nextBtn = document.getElementById('atolyeNextBtn');
    if (!viewport) return;

    enableHorizontalDrag(viewport);
    prevBtn?.addEventListener('click', () => viewport.scrollBy({ left: -360, behavior: 'smooth' }));
    nextBtn?.addEventListener('click', () => viewport.scrollBy({ left: 360, behavior: 'smooth' }));
  }

  function renderAtolyeStrip() {
    const at = siteState.atolye;
    const titleEl = document.getElementById('atolyeTitle');
    const subEl = document.getElementById('atolyeSubtitle');
    if (titleEl) titleEl.innerHTML = sanitizeRichHtml(at.title || 'ATÖLYE');
    if (subEl) subEl.innerHTML = sanitizeRichHtml(at.subtitle || '');

    const track = document.getElementById('atolyeTrack');
    const viewport = document.getElementById('atolyeViewport');
    if (!track || !viewport) return;

    const drawings = at.drawings || [];
    track.innerHTML = drawings.map((item, idx) => `
      <article class="atolye-card ${escapeHtml(item.heightClass || 'h-med')} ${item.isPlan ? 'is-plan' : ''}" data-atolye-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(item.label)}">
        <span class="atolye-card-label" data-editable="atolye.label.${idx}">• ${escapeHtml(item.label)}</span>
        <div class="atolye-card-frame" data-image-slot="atolye.${idx}">
          ${responsivePicture(item.src, { alt: item.label, sizes: '(max-width: 820px) 78vw, 30vw' })}
        </div>
      </article>
    `).join('');

    const lbItems = drawings.map((i) => ({ src: resolveSrc(i.src), caption: `${i.label}${i.caption ? ' — ' + i.caption : ''}` }));
    track.querySelectorAll('.atolye-card').forEach((card) => {
      const open = () => {
        if (isEditMode) return;
        if (viewport.dataset.wasDragged === 'true') return;
        openLightbox(lbItems, Number(card.dataset.atolyeIdx));
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     15. Hakkında Page
     ------------------------------------------------------------------------ */
  function renderAbout() {
    const ab = siteState.about;
    const ml = document.getElementById('aboutMicroLabel');
    const hl = document.getElementById('aboutHeadline');
    const paras = document.getElementById('aboutParagraphs');
    const port = document.getElementById('aboutPortraitFrame');
    const matBlock = document.getElementById('aboutMaterialsBlock');
    const matTitle = document.getElementById('aboutMaterialsTitle');
    const matSub = document.getElementById('aboutMaterialsSubtitle');
    const matGrid = document.getElementById('materialsGrid');
    const procBlock = document.getElementById('aboutProcessBlock');
    const procTitle = document.getElementById('aboutProcessTitle');
    const procSub = document.getElementById('aboutProcessSubtitle');
    const procGrid = document.getElementById('processGrid');

    if (ml) ml.innerHTML = sanitizeRichHtml(ab.microLabel || '');
    if (hl) hl.innerHTML = sanitizeRichHtml(ab.headline || '');
    if (paras) {
      paras.innerHTML = (ab.paragraphs || []).map((p, idx) => `
        <p class="editorial-body" style="margin-top:${idx === 0 ? '0' : '0.9rem'}" data-editable="about.paragraphs.${idx}">${sanitizeRichHtml(p)}</p>
      `).join('');
    }
    if (port) {
      port.innerHTML = responsivePicture(ab.portraitSrc || 'assets/hero-pavilion.jpg', {
        alt: ab.portraitAlt || '',
        className: ab.portraitIsPlan ? 'is-plan' : '',
        sizes: '(max-width: 820px) 92vw, 42vw'
      });
    }

    if (matBlock) matBlock.hidden = ab.showMaterials === false;
    if (matTitle) matTitle.innerHTML = sanitizeRichHtml(ab.materialsTitle || 'MALZEME PALETİ');
    if (matSub) matSub.innerHTML = sanitizeRichHtml(ab.materialsSubtitle || '');
    if (matGrid) {
      matGrid.innerHTML = (ab.materials || []).map((mat) => {
        const bgStyle = mat.textureSrc
          ? `background-image:url('${escapeHtml(resolveSrc(mat.textureSrc))}'); background-color:${escapeHtml(mat.code || '#DFD6C7')};`
          : `background-color:${escapeHtml(mat.code || '#DFD6C7')};`;
        return `
          <article class="material-card">
            <div class="material-swatch-box" style="${bgStyle}">
              <span>${escapeHtml(mat.code || '')}</span>
            </div>
            <h3>${escapeHtml(mat.name || '')}</h3>
            <p>${escapeHtml(mat.desc || '')}</p>
          </article>
        `;
      }).join('');
    }

    if (procBlock) procBlock.hidden = ab.showProcess === false;
    if (procTitle) procTitle.innerHTML = sanitizeRichHtml(ab.processTitle || 'SÜREÇ');
    if (procSub) procSub.innerHTML = sanitizeRichHtml(ab.processSubtitle || '');
    if (procGrid) {
      procGrid.innerHTML = (ab.process || []).map((step) => `
        <article class="process-item">
          <span class="micro-label">${escapeHtml(step.step || '')}</span>
          <h3>${escapeHtml(step.title || '')}</h3>
          <p>${escapeHtml(step.desc || '')}</p>
        </article>
      `).join('');
    }
  }

  /* ------------------------------------------------------------------------
     16. Ön Görüşme / Contact Page & Live Delivery Modes
     ------------------------------------------------------------------------ */
  const CONTACT_EMAIL_FALLBACK = 'hello@benszmimarlik.com';
  const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function getContactDeliveryState(c) {
    const cfg = c || {};
    const mode = cfg.deliveryMode || 'mailto';
    const recipient = String(cfg.recipientEmail || '').trim();
    const endpoint = String(cfg.endpointUrl || '').trim();
    const recipientValid = CONTACT_EMAIL_RE.test(recipient);
    const fallbackEmail = recipientValid ? recipient : CONTACT_EMAIL_FALLBACK;

    if (mode === 'mailto') {
      return recipientValid
        ? { mode, usable: true, channel: 'mailto', recipient, fallbackEmail, reason: '' }
        : { mode, usable: false, channel: 'none', recipient, fallbackEmail, reason: 'Alıcı e-posta adresi geçerli değil.' };
    }
    if (mode === 'local') {
      return { mode, usable: false, channel: 'none', recipient, fallbackEmail, reason: 'Yerel mod açık: talepler yalnızca bu tarayıcıya kaydedilir, stüdyoya iletilmez.' };
    }
    if (mode === 'formspree') {
      const valid = /^https:\/\/(?:formspree\.io|formspree\.com)\/f\/[A-Za-z0-9_-]+/i.test(endpoint);
      return valid
        ? { mode, usable: true, channel: 'remote', endpoint, recipient, fallbackEmail, reason: '' }
        : { mode, usable: false, channel: 'none', endpoint, recipient, fallbackEmail, reason: 'Formspree form adresi yapılandırılmamış veya geçersiz.' };
    }
    if (mode === 'web3forms') {
      const valid = endpoint.length >= 8;
      return valid
        ? { mode, usable: true, channel: 'remote', endpoint, recipient, fallbackEmail, reason: '' }
        : { mode, usable: false, channel: 'none', endpoint, recipient, fallbackEmail, reason: 'Web3Forms erişim anahtarı yapılandırılmamış.' };
    }
    return { mode, usable: false, channel: 'none', recipient, fallbackEmail, reason: 'Bilinmeyen form gönderim yöntemi.' };
  }

  function buildMailtoHref(recipient, values) {
    const to = encodeURIComponent(recipient || CONTACT_EMAIL_FALLBACK);
    const sub = encodeURIComponent(`Ön Görüşme Talebi — ${values.name} (${values.scopeLabel})`);
    const bodyTxt = encodeURIComponent(
      `Ad Soyad: ${values.name}\nE-posta: ${values.email}\nKapsam: ${values.scopeLabel}\nAlan/Bölge: ${values.area || '-'}\n\nNot:\n${values.message}`
    );
    return `mailto:${to}?subject=${sub}&body=${bodyTxt}`;
  }

  function renderContact() {
    const c = siteState.contact;
    const ml = document.getElementById('contactMicroLabel');
    const hl = document.getElementById('contactHeadline');
    const body = document.getElementById('contactBody');
    const metaList = document.getElementById('contactMetaList');
    if (ml) ml.innerHTML = sanitizeRichHtml(c.microLabel || '');
    if (hl) hl.innerHTML = sanitizeRichHtml(c.headline || '');
    if (body) body.innerHTML = sanitizeRichHtml(c.body || '');

    if (metaList) {
      metaList.innerHTML = (c.metaItems || []).map((m) => `
        <div>
          <span class="micro-label">${escapeHtml(m.label || '')}</span>
          <p>${m.href ? `<a href="${sanitizeUrl(m.href)}">${escapeHtml(m.value || '')}</a>` : escapeHtml(m.value || '')}</p>
        </div>
      `).join('');
    }

    const L = c.labels || {};
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.textContent = v; };
    const setPh = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.placeholder = v; };

    setTxt('cfNameLabel', L.name);
    setPh('cfName', L.namePlaceholder);
    setTxt('cfEmailLabel', L.email);
    setPh('cfEmail', L.emailPlaceholder);
    setTxt('cfScopeLabel', L.scope);
    setTxt('cfAreaLabel', L.area);
    setPh('cfArea', L.areaPlaceholder);
    setTxt('cfMessageLabel', L.message);
    setPh('cfMessage', L.messagePlaceholder);
    setTxt('cfSubmitBtn', L.submit);

    const delivery = getContactDeliveryState(c);
    const noteEl = document.getElementById('contactDeliveryNote');
    if (noteEl) {
      const mailLink = `<a href="mailto:${escapeHtml(delivery.fallbackEmail)}">${escapeHtml(delivery.fallbackEmail)}</a>`;
      if (delivery.mode === 'mailto' && delivery.usable) {
        noteEl.innerHTML = `Bu form, talebinizi hazır bir e-posta olarak açar; gönderimi e-posta uygulamanızda tamamlarsınız: ${mailLink}`;
        noteEl.hidden = false;
      } else if (!delivery.usable) {
        noteEl.innerHTML = `<strong>Çevrimiçi form şu an kullanılamıyor.</strong> ${escapeHtml(delivery.reason)} Lütfen ${mailLink} adresine e-posta gönderin.`;
        noteEl.hidden = false;
      } else {
        noteEl.hidden = true;
        noteEl.textContent = '';
      }
    }

    const scopeSel = document.getElementById('cfScope');
    if (scopeSel) {
      const prevVal = scopeSel.value;
      scopeSel.innerHTML = (c.scopeOptions || []).map((opt) => `
        <option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>
      `).join('');
      if (prevVal && (c.scopeOptions || []).some((o) => o.value === prevVal)) {
        scopeSel.value = prevVal;
      }
    }
  }

  function initContactForm() {
    const form = document.getElementById('contactForm');
    const feedback = document.getElementById('formFeedback');
    const submitBtn = document.getElementById('cfSubmitBtn');
    if (!form || !feedback) return;

    const fields = ['name', 'email', 'area', 'message'];
    const inputOf = (field) => form.elements.namedItem(field);
    const errorElOf = (field) => document.getElementById(`cfError-${field}`);

    fields.forEach((field) => {
      const input = inputOf(field);
      if (!input) return;
      let errEl = errorElOf(field);
      if (!errEl) {
        errEl = document.createElement('span');
        errEl.className = 'field-error';
        errEl.id = `cfError-${field}`;
        errEl.setAttribute('aria-live', 'polite');
        input.insertAdjacentElement('afterend', errEl);
      }
      input.addEventListener('input', () => clearFieldError(field));
    });

    function clearFieldError(field) {
      const input = inputOf(field);
      const errEl = errorElOf(field);
      if (errEl) errEl.textContent = '';
      if (input) {
        input.removeAttribute('aria-invalid');
        if (errEl && input.getAttribute('aria-describedby') === errEl.id) input.removeAttribute('aria-describedby');
      }
    }

    function setFieldError(field, message) {
      const input = inputOf(field);
      const errEl = errorElOf(field);
      if (errEl) errEl.textContent = message;
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        if (errEl) input.setAttribute('aria-describedby', errEl.id);
      }
    }

    function setFeedback(kind, html) {
      feedback.classList.remove('is-error', 'is-success', 'is-pending', 'is-visible');
      if (!html) {
        feedback.innerHTML = '';
        return;
      }
      feedback.classList.add('is-visible', `is-${kind}`);
      feedback.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
      feedback.innerHTML = html;
    }

    function collectForm() {
      const scopeSelect = inputOf('scope');
      const scopeLabel = scopeSelect?.options?.[scopeSelect.selectedIndex]?.text || scopeSelect?.value || '';
      return {
        name: String(inputOf('name')?.value || '').trim(),
        email: String(inputOf('email')?.value || '').trim(),
        scopeLabel,
        area: String(inputOf('area')?.value || '').trim(),
        message: String(inputOf('message')?.value || '').trim()
      };
    }

    function validate(values) {
      const errors = [];
      if (values.name.length < 2) errors.push({ field: 'name', message: 'Ad soyadınızı en az 2 karakterle yazın.' });
      else if (values.name.length > 120) errors.push({ field: 'name', message: 'Ad soyad en fazla 120 karakter olabilir.' });
      if (!CONTACT_EMAIL_RE.test(values.email)) errors.push({ field: 'email', message: 'Geçerli bir e-posta adresi yazın (ör. ad@alanadi.com).' });
      else if (values.email.length > 254) errors.push({ field: 'email', message: 'E-posta adresi en fazla 254 karakter olabilir.' });
      if (values.area.length > 160) errors.push({ field: 'area', message: 'Alan ve bölge bilgisi en fazla 160 karakter olabilir.' });
      if (values.message.length < 10) errors.push({ field: 'message', message: 'Kısa notunuz en az 10 karakter olmalı.' });
      else if (values.message.length > 5000) errors.push({ field: 'message', message: 'Kısa notunuz en fazla 5000 karakter olabilir.' });
      return errors;
    }

    let isSubmitting = false;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      const c = siteState.contact;
      const L = c.labels || {};
      const values = collectForm();
      fields.forEach(clearFieldError);
      const errors = validate(values);

      if (errors.length) {
        errors.forEach((err) => setFieldError(err.field, err.message));
        setFeedback('error', `<strong>Form gönderilemedi. Lütfen şu alanları kontrol edin:</strong><ul>${errors.map((err) => `<li>${escapeHtml(err.message)}</li>`).join('')}</ul>`);
        const firstInput = inputOf(errors[0].field);
        if (firstInput && typeof firstInput.focus === 'function') firstInput.focus();
        return;
      }

      const delivery = getContactDeliveryState(c);
      const fallbackMail = delivery.fallbackEmail || CONTACT_EMAIL_FALLBACK;
      const fallbackLink = `<a href="mailto:${escapeHtml(fallbackMail)}">${escapeHtml(fallbackMail)}</a>`;
      const mailtoHref = buildMailtoHref(fallbackMail, values);

      // Yerel mod: yalnızca bu tarayıcıya kaydeder; stüdyoya gönderildiği söylenmez.
      if (delivery.mode === 'local') {
        const localRecord = {
          id: 'inq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          createdAt: new Date().toISOString(),
          read: false,
          deliveryStatus: 'local-only',
          ...values
        };
        inquiries.unshift(localRecord);
        await StorageEngine.saveInquiries(inquiries);
        if (!IS_PUBLIC_SITE) {
          /* @public:strip-start: panel gorecek sayaci guncelle (yalnizca kisisel) */
          updateDockVisibility();
          /* @public:strip-end */
          document.dispatchEvent(new CustomEvent('bensz:inquiries-changed'));
        }
        setFeedback('error', `<strong>Talep yalnızca bu tarayıcıya kaydedildi; stüdyoya gönderilmedi.</strong> Site yerel modda çalışıyor. Talebinizi iletmek için <a href="${escapeHtml(mailtoHref)}">hazır e-postayı açın</a> veya ${fallbackLink} adresine yazın.`);
        return;
      }

      // Yapılandırılmamış uzak servis / geçersiz alıcı: sessizce başarı gösterme.
      if (!delivery.usable) {
        setFeedback('error', `<strong>Form şu anda gönderilemiyor.</strong> ${escapeHtml(delivery.reason)} Lütfen ${fallbackLink} adresine e-posta gönderin veya <a href="${escapeHtml(mailtoHref)}">hazır e-postayı açın</a>.`);
        return;
      }

      // mailto: ziyaretçinin e-posta uygulamasını açar; gönderim orada tamamlanır.
      if (delivery.channel === 'mailto') {
        setFeedback('success', `<strong>E-posta uygulamanız açılıyor.</strong> Talebinizi göndermek için açılan e-postayı onaylayın. Açılmadıysa doğrudan ${fallbackLink} adresine yazabilirsiniz. Formdaki bilgileriniz ekranda kalır.`);
        showToast('E-posta uygulamanız açılıyor…');
        window.location.href = mailtoHref;
        return;
      }

      // Formspree / Web3Forms: gerçek ağ isteği, zaman aşımı ve hata yönetimi.
      isSubmitting = true;
      const originalBtnText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'gönderiliyor...';
      }
      setFeedback('pending', 'Talebiniz gönderiliyor…');

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);
      let remoteError = '';
      let delivered = false;

      try {
        if (delivery.mode === 'formspree') {
          const resp = await fetch(delivery.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              name: values.name,
              email: values.email,
              scope: values.scopeLabel,
              area: values.area,
              message: values.message
            }),
            signal: controller.signal
          });
          if (!resp.ok) {
            let detail = 'HTTP ' + resp.status;
            try {
              const data = await resp.json();
              detail = data?.errors?.[0]?.message || data?.error || detail;
            } catch (_) {}
            throw new Error(detail);
          }
          delivered = true;
        } else {
          const resp = await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              access_key: delivery.endpoint,
              subject: `${siteState.site.brandName || 'Bensz Mimarlık'} — Yeni Ön Görüşme Talebi (${values.name})`,
              from_name: values.name,
              email: values.email,
              scope: values.scopeLabel,
              area: values.area,
              message: values.message
            }),
            signal: controller.signal
          });
          let data = null;
          try { data = await resp.json(); } catch (_) {}
          if (!resp.ok || !data || data.success === false) throw new Error(data?.message || ('HTTP ' + resp.status));
          delivered = true;
        }
      } catch (err) {
        remoteError = err?.name === 'AbortError'
          ? 'İstek zaman aşımına uğradı (15 sn).'
          : (err?.message || 'Bağlantı hatası');
      } finally {
        window.clearTimeout(timeoutId);
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = L.submit || originalBtnText || 'ön görüşme talebi gönder';
        }
      }

      if (!delivered) {
        // Hata: form değerlerini koru, başarı mesajı gösterme, kaydı gönderilmiş sayma.
        setFeedback('error', `<strong>Talebiniz gönderilemedi.</strong> ${escapeHtml(remoteError)} Formdaki bilgileriniz korunuyor; lütfen tekrar deneyin veya ${fallbackLink} adresine e-posta gönderin.`);
        return;
      }

      const record = {
        id: 'inq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        createdAt: new Date().toISOString(),
        read: false,
        deliveryStatus: 'sent',
        ...values
      };
      inquiries.unshift(record);
      await StorageEngine.saveInquiries(inquiries);
      if (!IS_PUBLIC_SITE) {
        /* @public:strip-start: panel gorecek sayaci guncelle (yalnizca kisisel) */
        updateDockVisibility();
        /* @public:strip-end */
        document.dispatchEvent(new CustomEvent('bensz:inquiries-changed'));
      }

      const tpl = L.successTemplate || 'Teşekkürler {name}. Ön görüşme notunuz alındı; {email} adresinden en kısa sürede dönüş yapacağız.';
      const msgOut = escapeHtml(tpl)
        .replace(/\{name\}/g, `<strong>${escapeHtml(values.name)}</strong>`)
        .replace(/\{email\}/g, `<strong>${escapeHtml(values.email)}</strong>`)
        .replace(/\{scope\}/g, `<strong>${escapeHtml(values.scopeLabel)}</strong>`);
      setFeedback('success', msgOut);
      form.reset();
      fields.forEach(clearFieldError);
      showToast('Ön görüşme talebiniz alındı.');
    });
  }

  /* ------------------------------------------------------------------------
     17. Routing, Auto-Hiding Header, Mobile Menu & Shared Drag
     ------------------------------------------------------------------------ */
  function normalizeRoute(raw) {
    if (!raw || raw === 'top' || raw === 'yonetim' || raw === 'studio') return 'ana-sayfa';
    if (raw.startsWith('proje/')) {
      const slug = raw.slice(6);
      if (siteState.projects.some((p) => p.id === slug)) return raw;
    }
    const allowed = ['ana-sayfa', 'projeler', 'visual', 'atolye', 'hakkinda', 'on-gorusme'];
    return allowed.includes(raw) ? raw : 'ana-sayfa';
  }

  function highlightActiveNav(cleanRoute) {
    const isProjectDetail = cleanRoute.startsWith('proje/');
    document.querySelectorAll('.nav-link, .btn-consult, .mobile-menu-links a').forEach((el) => {
      const target = el.dataset.route;
      if (!target) return;
      const isActive = target === cleanRoute || (isProjectDetail && target === 'projeler');
      el.classList.toggle('is-active', isActive);
    });
  }

  function readHistoryState() {
    const st = window.history.state;
    return st && st.benszHistory ? st : null;
  }

  function writeHistoryState(mode, route, idx) {
    const state = { benszHistory: true, idx, route };
    const url = `#${route}`;
    if (mode === 'replace') window.history.replaceState(state, '', url);
    else window.history.pushState(state, '', url);
  }

  function navigateTo(route, opts = {}) {
    const clean = normalizeRoute(route);
    const isProjectDetail = clean.startsWith('proje/');
    const viewKey = isProjectDetail ? 'proje-detay' : clean;
    const prevRoute = currentRoute;

    document.querySelectorAll('.page-view').forEach((sec) => {
      const match = sec.dataset.view === viewKey;
      sec.classList.toggle('is-active', match);
      sec.hidden = !match;
    });

    currentRoute = clean;
    highlightActiveNav(clean);

    if (isProjectDetail) {
      renderProjectDetail(clean.slice(6));
    }

    const footer = document.getElementById('siteFooter');
    if (footer) {
      footer.style.display = clean === 'atolye' && window.innerWidth <= 680 ? 'none' : '';
    }

    // Tarayıcı geçmişi tek kaynaktır: pushState/replaceState + popstate.
    if (!opts.fromHistory) {
      if (opts.replaceHistory) {
        writeHistoryState('replace', clean, historyIndex);
      } else if (opts.fromHashChange) {
        // Adres çubuğunda oluşan yeni hash girdisini kendi indeksimizle etiketle.
        historyIndex += 1;
        historyMaxIndex = historyIndex;
        writeHistoryState('replace', clean, historyIndex);
      } else if (clean !== prevRoute) {
        historyIndex += 1;
        historyMaxIndex = historyIndex;
        writeHistoryState('push', clean, historyIndex);
      } else if (!readHistoryState() || readHistoryState().route !== clean) {
        writeHistoryState('replace', clean, historyIndex);
      }
    }
    updateHistoryButtons();

    const header = document.getElementById('siteHeader');
    header?.classList.remove('is-hidden');
    if (!opts.keepScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    closeMobileMenu();

    if (clean === 'ana-sayfa') {
      window.requestAnimationFrame(updateGalleryProgress);
    }
    if (isProjectDetail) {
      const slider = document.getElementById('moodboardSpreadSlider');
      if (slider) window.requestAnimationFrame(() => updateMoodboardSpread(Number(slider.value)));
    }
  }

  function initHistoryControls() {
    const backBtn = document.getElementById('historyBackBtn');
    const fwdBtn = document.getElementById('historyForwardBtn');

    backBtn?.addEventListener('click', () => {
      if (historyIndex > 0) window.history.back();
    });

    fwdBtn?.addEventListener('click', () => {
      if (historyIndex < historyMaxIndex) window.history.forward();
    });

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const skipEl = e.target.closest('.skip-link');
      if (skipEl) {
        e.preventDefault();
        const mainEl = document.getElementById(skipEl.getAttribute('href').slice(1)) || document.getElementById('appMain');
        if (mainEl) {
          mainEl.focus({ preventScroll: true });
          mainEl.scrollIntoView({ block: 'start' });
        }
        return;
      }

      const routeEl = e.target.closest('[data-route]');
      if (routeEl) {
        e.preventDefault();
        navigateTo(routeEl.dataset.route);
        return;
      }

      const goEl = e.target.closest('[data-go-route]');
      if (goEl) {
        if (isEditMode && goEl.hasAttribute('data-image-slot')) return;
        if (isProjectsPlacingMode && goEl.classList.contains('pc-item')) return;
        e.preventDefault();
        navigateTo(goEl.dataset.goRoute);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const goEl = e.target.closest('[data-go-route]');
      if (goEl && document.activeElement === goEl && !goEl.closest('a[href]')) {
        e.preventDefault();
        navigateTo(goEl.dataset.goRoute);
      }
    });
  }

  function updateHistoryButtons() {
    const backBtn = document.getElementById('historyBackBtn');
    const fwdBtn = document.getElementById('historyForwardBtn');
    if (backBtn) backBtn.disabled = historyIndex <= 0;
    if (fwdBtn) fwdBtn.disabled = historyIndex >= historyMaxIndex;
  }

  function initAutoHidingHeader() {
    const header = document.getElementById('siteHeader');
    if (!header) return;
    let lastY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (siteState.site.autoHideHeader === false) {
        header.classList.remove('is-hidden');
        header.classList.toggle('is-scrolled', window.scrollY > 16);
        return;
      }
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        header.classList.toggle('is-scrolled', y > 16);
        if (y > 90 && y > lastY + 4) {
          header.classList.add('is-hidden');
        } else if (y < lastY - 4 || y <= 40) {
          header.classList.remove('is-hidden');
        }
        lastY = y;
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
      if (el.hasAttribute('inert') || el.closest('[inert]')) return false;
      const style = window.getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    });
  }

  function trapTabKey(container, e) {
    if (e.key !== 'Tab') return;
    const list = getFocusable(container);
    if (!list.length) {
      e.preventDefault();
      container.focus?.();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !container.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  let mobileMenuReturnFocus = null;

  function openMobileMenu() {
    const btn = document.getElementById('mobileMenuToggle');
    const menu = document.getElementById('mobileMenu');
    if (!btn || !menu) return;
    mobileMenuReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : btn;
    menu.classList.add('is-open');
    menu.removeAttribute('inert');
    menu.setAttribute('aria-hidden', 'false');
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'Menüyü kapat');
    document.body.style.overflow = 'hidden';
    const first = getFocusable(menu)[0];
    if (first) window.requestAnimationFrame(() => first.focus());
  }

  function closeMobileMenu(opts = {}) {
    const btn = document.getElementById('mobileMenuToggle');
    const menu = document.getElementById('mobileMenu');
    if (!menu || !btn) return;
    const wasOpen = menu.classList.contains('is-open');
    menu.classList.remove('is-open');
    menu.setAttribute('inert', '');
    menu.setAttribute('aria-hidden', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Menüyü aç');
    if (!document.getElementById('lightbox')?.classList.contains('is-open')) document.body.style.overflow = '';
    if (wasOpen && opts.restoreFocus !== false && mobileMenuReturnFocus && document.contains(mobileMenuReturnFocus)) {
      mobileMenuReturnFocus.focus();
    }
    mobileMenuReturnFocus = null;
  }

  function initMobileMenu() {
    const btn = document.getElementById('mobileMenuToggle');
    const menu = document.getElementById('mobileMenu');
    if (!btn || !menu) return;
    menu.setAttribute('inert', '');
    btn.addEventListener('click', () => {
      if (menu.classList.contains('is-open')) closeMobileMenu();
      else openMobileMenu();
    });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMobileMenu();
        return;
      }
      trapTabKey(menu, e);
    });
  }

  function enableHorizontalDrag(viewport) {
    if (viewport.dataset.dragBound === 'true') return;
    viewport.dataset.dragBound = 'true';
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = 0;

    viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      isDown = true;
      moved = 0;
      startX = e.clientX;
      startScroll = viewport.scrollLeft;
      viewport.classList.add('is-dragging');
      viewport.dataset.wasDragged = 'false';
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      moved = Math.abs(dx);
      if (moved > 5) viewport.dataset.wasDragged = 'true';
      viewport.scrollLeft = startScroll - dx * 1.15;
    });

    const endDrag = () => {
      if (!isDown) return;
      isDown = false;
      viewport.classList.remove('is-dragging');
      window.setTimeout(() => { viewport.dataset.wasDragged = 'false'; }, 60);
    };

    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    viewport.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const isAtolye = viewport.id === 'atolyeViewport';
      if (e.shiftKey || isAtolye) {
        e.preventDefault();
        viewport.scrollLeft += e.deltaY * 1.1;
      }
    }, { passive: false });
  }

  /* ------------------------------------------------------------------------
     18. Lightbox
     ------------------------------------------------------------------------ */
  let lightboxReturnFocus = null;

  function initLightbox() {
    const lb = document.getElementById('lightbox');
    const closeBtn = document.getElementById('lightboxCloseBtn');
    const prevBtn = document.getElementById('lightboxPrevBtn');
    const nextBtn = document.getElementById('lightboxNextBtn');
    if (!lb) return;

    lb.setAttribute('inert', '');
    closeBtn?.addEventListener('click', closeLightbox);
    lb.addEventListener('click', (e) => {
      if (e.target === lb) closeLightbox();
    });
    prevBtn?.addEventListener('click', () => stepLightbox(-1));
    nextBtn?.addEventListener('click', () => stepLightbox(1));

    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Tab') {
        trapTabKey(lb, e);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLightbox();
      }
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    });
  }

  function openLightbox(items, index = 0) {
    if (!items || !items.length) return;
    lightboxItems = items;
    lightboxIndex = Math.max(0, Math.min(items.length - 1, index));
    lightboxReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    updateLightboxContent();

    const lb = document.getElementById('lightbox');
    if (!lb) return;
    lb.removeAttribute('inert');
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const closeBtn = document.getElementById('lightboxCloseBtn');
    window.requestAnimationFrame(() => closeBtn?.focus());
  }

  function closeLightbox() {
    const lb = document.getElementById('lightbox');
    if (!lb || !lb.classList.contains('is-open')) return;
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    lb.setAttribute('inert', '');
    if (!document.getElementById('mobileMenu')?.classList.contains('is-open')) document.body.style.overflow = '';
    const target = lightboxReturnFocus;
    lightboxReturnFocus = null;
    if (target && document.contains(target)) {
      window.requestAnimationFrame(() => target.focus());
    }
  }

  function stepLightbox(dir) {
    if (!lightboxItems.length) return;
    lightboxIndex = (lightboxIndex + dir + lightboxItems.length) % lightboxItems.length;
    updateLightboxContent();
  }

  function updateLightboxContent() {
    const item = lightboxItems[lightboxIndex];
    if (!item) return;
    const img = document.getElementById('lightboxImg');
    const cap = document.getElementById('lightboxCaption');
    if (img) {
      const raw = resolveSrc(item.src);
      const entry = getImageManifestEntry(item.src);
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.src = raw;
      if (entry) {
        const widths = entry.widths || [];
        const largest = widths[widths.length - 1];
        if (entry.webp) {
          img.srcset = widths.map((w) => `${entry.webp[w]} ${w}w`).join(', ');
          img.sizes = '92vw';
        }
        img.src = (entry.jpg && entry.jpg[largest]) || raw;
      }
      img.alt = item.caption || '';
    }
    if (cap) cap.textContent = item.caption || '';
  }

  /* @public:strip-start — Inline Quick Editor (yalnızca özel yönetim; herkese açık pakete girmez) */
  /* ------------------------------------------------------------------------
     19. Inline Quick Editor + Unified State Sync
     ------------------------------------------------------------------------ */
  function setEditMode(enabled) {
    if (IS_PUBLIC_SITE) return;
    isEditMode = Boolean(enabled);
    const toggleBtn = document.getElementById('editorToggleBtn');
    const toggleLabel = document.getElementById('editorToggleLabel');
    const extraActions = document.getElementById('editorExtraActions');

    document.body.classList.toggle('is-editing', isEditMode);
    if (toggleBtn) toggleBtn.setAttribute('aria-pressed', String(isEditMode));
    if (toggleLabel) toggleLabel.textContent = isEditMode ? 'tamamlandı' : 'hızlı düzenle';
    if (extraActions) extraActions.hidden = !isEditMode;

    syncInlineEditAttributes();
    updateUndoRedoButtons();
  }

  function syncInlineEditAttributes() {
    if (IS_PUBLIC_SITE) return;
    document.querySelectorAll('[data-editable]').forEach((el) => {
      el.setAttribute('contenteditable', isEditMode ? 'true' : 'false');
    });
  }

  function setEditableValue(state, key, html) {
    const cleanHtml = sanitizeRichHtml(html);
    const plain = stripHtml(cleanHtml);
    if (key === 'home.conceptTitle') state.home.conceptTitle = plain;
    else if (key === 'home.conceptBody') state.home.conceptBody = cleanHtml;
    else if (key === 'home.aestheticTitle') state.home.aestheticTitle = plain;
    else if (key === 'home.aestheticBody') state.home.aestheticBody = cleanHtml;
    else if (key === 'home.galleryTitle') state.home.galleryTitle = plain;
    else if (key === 'home.galleryDragHint') state.home.galleryDragHint = plain;
    else if (key === 'projectsPage.signatureText') state.projectsPage.signatureText = plain;
    else if (key === 'visual.title') state.visual.title = plain;
    else if (key === 'visual.subtitle') state.visual.subtitle = cleanHtml;
    else if (key === 'atolye.title') state.atolye.title = plain;
    else if (key === 'atolye.subtitle') state.atolye.subtitle = cleanHtml;
    else if (key === 'about.microLabel') state.about.microLabel = plain;
    else if (key === 'about.headline') state.about.headline = cleanHtml;
    else if (key === 'about.materialsTitle') state.about.materialsTitle = plain;
    else if (key === 'about.materialsSubtitle') state.about.materialsSubtitle = cleanHtml;
    else if (key === 'about.processTitle') state.about.processTitle = plain;
    else if (key === 'about.processSubtitle') state.about.processSubtitle = cleanHtml;
    else if (key.startsWith('about.paragraphs.')) {
      const idx = Number(key.split('.')[2]);
      if (!Number.isNaN(idx)) state.about.paragraphs[idx] = cleanHtml;
    } else if (key === 'contact.microLabel') state.contact.microLabel = plain;
    else if (key === 'contact.headline') state.contact.headline = cleanHtml;
    else if (key === 'contact.body') state.contact.body = cleanHtml;
    else if (key.startsWith('visual.date.')) {
      const idx = Number(key.split('.')[2]);
      if (state.visual.spreads[idx]) state.visual.spreads[idx].date = plain;
    } else if (key.startsWith('visual.quote.')) {
      const idx = Number(key.split('.')[2]);
      if (state.visual.spreads[idx]) state.visual.spreads[idx].quote = cleanHtml;
    } else if (key.startsWith('atolye.label.')) {
      const idx = Number(key.split('.')[2]);
      if (state.atolye.drawings[idx]) {
        state.atolye.drawings[idx].label = plain.replace(/^[•\s]+/, '');
      }
    } else if (key.startsWith('project.')) {
      const parts = key.split('.');
      const proj = state.projects.find((p) => p.id === parts[1]);
      if (proj) {
        if (parts[2] === 'title') proj.title = plain;
        else if (parts[2] === 'summary') proj.summary = cleanHtml;
        else if (parts[2] === 'materialNote') proj.materialNote = plain;
        else if (parts[2] === 'spec' && proj.specs[Number(parts[3])]) {
          proj.specs[Number(parts[3])].value = plain;
        }
      }
    }
  }

  function setImageSlotValue(state, slotKey, srcRef) {
    if (slotKey.startsWith('home.')) {
      const tile = state.home.tiles.find((t) => t.id === slotKey);
      if (tile) {
        tile.src = srcRef;
        tile.isPlan = false;
      }
    } else if (slotKey === 'about.portrait') {
      state.about.portraitSrc = srcRef;
      state.about.portraitIsPlan = false;
    } else if (slotKey.startsWith('projects.')) {
      const idx = Number(slotKey.split('.')[1]);
      if (state.projectsPage.slots[idx]) {
        state.projectsPage.slots[idx].src = srcRef;
        state.projectsPage.slots[idx].isPlan = false;
      }
    } else if (slotKey.startsWith('asset.')) {
      const id = slotKey.slice(6);
      const asset = state.assets.find((a) => a.id === id);
      if (asset) asset.src = srcRef;
    } else if (slotKey.startsWith('visual.')) {
      const [, sIdxStr, part] = slotKey.split('.');
      const spread = state.visual.spreads[Number(sIdxStr)];
      if (spread) {
        if (part === 'large') {
          spread.large.src = srcRef;
          spread.large.isPlan = false;
        } else if (spread.small[Number(part)]) {
          spread.small[Number(part)].src = srcRef;
          spread.small[Number(part)].isPlan = false;
        }
      }
    } else if (slotKey.startsWith('atolye.')) {
      const idx = Number(slotKey.split('.')[1]);
      if (state.atolye.drawings[idx]) {
        state.atolye.drawings[idx].src = srcRef;
        state.atolye.drawings[idx].isPlan = false;
      }
    } else if (slotKey.startsWith('project.')) {
      const parts = slotKey.split('.');
      const proj = state.projects.find((p) => p.id === parts[1]);
      if (proj && parts[2] === 'mb' && proj.moodboard[Number(parts[3])]) {
        proj.moodboard[Number(parts[3])].img = srcRef;
        proj.moodboard[Number(parts[3])].isPlan = false;
      }
    }
  }

  function initInlineEditor() {
    if (IS_PUBLIC_SITE) return;
    const toggleBtn = document.getElementById('editorToggleBtn');
    const resetBtn = document.getElementById('editorResetBtn');
    const undoBtn = document.getElementById('editorUndoBtn');
    const redoBtn = document.getElementById('editorRedoBtn');
    const fileInput = document.getElementById('imageReplaceInput');

    toggleBtn?.addEventListener('click', () => {
      setEditMode(!isEditMode);
      showToast(isEditMode ? 'Hızlı düzenleme açık: metinlere ve görsellere tıklayın.' : 'Değişiklikler kaydedildi.');
    });

    undoBtn?.addEventListener('click', undo);
    redoBtn?.addEventListener('click', redo);

    document.addEventListener('blur', (e) => {
      const el = e.target.closest?.('[data-editable]');
      if (!el || !isEditMode) return;
      const key = el.dataset.editable;
      const clean = sanitizeRichHtml(el.innerHTML);
      if (el.innerHTML !== clean) el.innerHTML = clean;
      commitChange((st) => setEditableValue(st, key, clean), { coalesceKey: `inline-${key}`, skipRender: true });
      showToast('Metin kaydedildi.');
    }, true);

    document.addEventListener('click', (e) => {
      if (!isEditMode) return;
      const slot = e.target.closest('[data-image-slot]');
      if (!slot) return;
      e.preventDefault();
      e.stopPropagation();
      activeImageSlotEl = slot;
      if (window.BenszStudio?.openQuickImagePicker) {
        window.BenszStudio.openQuickImagePicker(slot.dataset.imageSlot);
      } else {
        fileInput?.click();
      }
    }, true);

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file || !activeImageSlotEl) return;
      const slotKey = activeImageSlotEl.dataset.imageSlot;
      try {
        const res = await MediaEngine.importFile(file);
        commitChange((st) => setImageSlotValue(st, slotKey, res.ref));
        showToast(`Görsel güncellendi (${formatBytes(res.savedBytes)}).`);
      } catch (err) {
        showToast('Görsel yüklenemedi: ' + (err?.message || 'Hata'));
      } finally {
        fileInput.value = '';
      }
    });

    resetBtn?.addEventListener('click', async () => {
      if (!window.confirm('Tüm özelleştirmeleri fabrika ayarlarına döndürmek istiyor musunuz?')) return;
      await resetToDefaults();
    });
  }

  function initSecretStudioTriggers() {
    if (IS_PUBLIC_SITE) return;
    // Ctrl+Shift+E opens Studio Panel from anywhere (even when dock is hidden for visitors!)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        window.BenszStudio?.requestOpen();
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && (isEditMode || document.body.classList.contains('studio-is-open'))) {
        if (document.activeElement?.isContentEditable || document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        undo();
      }
    });

    // 4 rapid clicks on footer copyright unlocks/opens Studio even when hidden from visitors
    let tapCount = 0;
    let tapTimer = null;
    document.getElementById('footerLeft')?.addEventListener('click', () => {
      tapCount += 1;
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(() => { tapCount = 0; }, 1100);
      if (tapCount >= 4) {
        tapCount = 0;
        window.BenszStudio?.requestOpen();
      }
    });
  }

  function updateDockVisibility() {
    if (IS_PUBLIC_SITE) return;
    const dock = document.getElementById('editorDock');
    const badge = document.getElementById('studioInquiryBadge');
    // Yönetim klasörü zaten şifreli kapının arkasındadır; araç çubuğu yalnızca ziyaretçi önizlemesinde gizlenir
    const hideDock = isVisitorPreview;
    if (dock) dock.hidden = Boolean(hideDock);

    if (badge) {
      const unread = inquiries.filter((i) => !i.read).length;
      badge.hidden = unread === 0;
      badge.textContent = String(unread);
    }
  }
  /* @public:strip-end */

  /* ------------------------------------------------------------------------
     20. Media Optimization Engine (Canvas Compression + SVG Sanitization)
     ------------------------------------------------------------------------ */
  const MediaEngine = {
    resolveSrc(src) {
      if (!src) return '';
      if (typeof src === 'string' && src.startsWith('media://')) {
        const id = src.slice(8);
        return siteState.media?.[id]?.dataUrl || '';
      }
      if (typeof src === 'string' && src.startsWith('images/') && window.location.pathname.includes('/yayin/')) {
        return `../${src}`;
      }
      return src;
    },
    async importFile(file, opts = { maxDim: 1600, quality: 0.85 }) {
      const mime = (file.type || '').toLowerCase();
      if (mime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
        const rawText = await file.text();
        const safeSvg = sanitizeSvgString(rawText);
        const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(safeSvg);
        const id = 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const record = {
          id,
          name: file.name,
          mime: 'image/svg+xml',
          width: 0,
          height: 0,
          sizeBytes: safeSvg.length,
          dataUrl,
          createdAt: new Date().toISOString()
        };
        siteState.media[id] = record;
        return { id, ref: 'media://' + id, record, originalBytes: file.size, savedBytes: safeSvg.length };
      }

      const objUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error('Görsel okunamadı'));
          i.src = objUrl;
        });

        const maxDim = clampNum(Number(opts.maxDim || 1600), 400, 3200);
        const quality = clampNum(Number(opts.quality || 0.85), 0.4, 0.98);
        const w = img.naturalWidth || 1200;
        const h = img.naturalHeight || 900;
        const scale = Math.max(w, h) > maxDim ? (maxDim / Math.max(w, h)) : 1;
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, tw, th);

        // Try WebP first (supports alpha + superior compression); fallback to JPEG
        let dataUrl = canvas.toDataURL('image/webp', quality);
        let outMime = 'image/webp';
        if (!dataUrl.startsWith('data:image/webp')) {
          outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
          dataUrl = canvas.toDataURL(outMime, quality);
        }

        const estBytes = Math.round(dataUrl.length * 0.75);
        const id = 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const record = {
          id,
          name: file.name,
          mime: outMime,
          width: tw,
          height: th,
          sizeBytes: estBytes,
          dataUrl,
          createdAt: new Date().toISOString()
        };
        siteState.media[id] = record;
        return { id, ref: 'media://' + id, record, originalBytes: file.size, savedBytes: estBytes };
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    },
    getReferencedIds() {
      const used = new Set();
      const collect = (val) => {
        if (typeof val === 'string' && val.startsWith('media://')) used.add(val.slice(8));
      };
      collect(siteState.site.faviconCustom);
      (siteState.home.tiles || []).forEach((t) => collect(t.src));
      (siteState.assets || []).forEach((a) => collect(a.src));
      (siteState.projectsPage.slots || []).forEach((s) => collect(s.src));
      (siteState.projects || []).forEach((p) => {
        collect(p.coverImg);
        (p.moodboard || []).forEach((m) => collect(m.img));
      });
      (siteState.visual.spreads || []).forEach((sp) => {
        collect(sp.large?.src);
        (sp.small || []).forEach((sm) => collect(sm.src));
      });
      (siteState.atolye.drawings || []).forEach((d) => collect(d.src));
      collect(siteState.about.portraitSrc);
      (siteState.about.materials || []).forEach((m) => collect(m.textureSrc));
      return used;
    },
    getBuiltInAssetList() {
      return DEFAULT_SITE_DATA.assets.map((a) => ({
        ref: a.src,
        title: a.title,
        type: a.typeLabel,
        isBuiltIn: true
      }));
    }
  };

  function resolveSrc(src) {
    const resolved = MediaEngine.resolveSrc(src);
    if (typeof resolved === 'string' && resolved.startsWith('images/') && window.location.pathname.includes('/yayin/')) {
      return '../' + resolved;
    }
    return resolved;
  }

  function getImageManifestEntry(src) {
    const raw = MediaEngine.resolveSrc(src);
    const manifest = window.BENSZ_IMAGE_MANIFEST;
    if (!raw || !manifest || typeof raw !== 'string') return null;
    if (/^(data:|blob:|https?:)/i.test(raw)) return null;
    const clean = raw.replace(/^\.\//, '');
    return manifest[clean] || manifest[clean.replace(/^assets\//, '')] || null;
  }

  function responsivePicture(src, opts = {}) {
    const raw = MediaEngine.resolveSrc(src);
    if (!raw) return '';
    const alt = escapeHtml(opts.alt || '');
    const cls = opts.className ? ` class="${escapeHtml(opts.className)}"` : '';
    const loading = opts.loading === 'eager' ? 'eager' : (opts.loading === false ? '' : 'lazy');
    const decoding = 'async';
    const priority = opts.fetchPriority === 'high' ? ' fetchpriority="high"' : '';
    const sizes = opts.sizes || '100vw';
    const entry = getImageManifestEntry(src);
    if (!entry) {
      const loadAttr = loading ? ` loading="${loading}"` : '';
      return `<img src="${escapeHtml(raw)}" alt="${alt}"${cls}${loadAttr} decoding="${decoding}"${priority} />`;
    }
    const widths = entry.widths || [];
    const largest = widths[widths.length - 1];
    const srcset = (fmt) => widths.map((w) => `${escapeHtml(entry[fmt][w])} ${w}w`).join(', ');
    const loadAttr = loading ? ` loading="${loading}"` : '';
    const sources = [];
    if (entry.avif) sources.push(`<source type="image/avif" srcset="${srcset('avif')}" sizes="${escapeHtml(sizes)}" />`);
    if (entry.webp) sources.push(`<source type="image/webp" srcset="${srcset('webp')}" sizes="${escapeHtml(sizes)}" />`);
    const fallback = (entry.jpg && entry.jpg[largest]) || (entry.webp && entry.webp[largest]) || raw;
    return `<picture>${sources.join('')}<img src="${escapeHtml(fallback)}" width="${entry.width}" height="${entry.height}" alt="${alt}"${cls}${loadAttr} decoding="${decoding}"${priority} /></picture>`;
  }

  /* @public:strip-start — Yayın / yedekleme motoru (yalnızca özel yönetim) */
  /* ------------------------------------------------------------------------
     21. Publish, Export, Import & Static Baking Engine
     ------------------------------------------------------------------------ */
  function buildCleanExportPayload() {
    const payload = deepClone(siteState);
    payload.updatedAt = new Date().toISOString();
    // Güvenlik: yönetim şifresi/PIN ve editör görünürlük alanları yayınlanan veriye asla yazılmaz
    if (payload.site) {
      delete payload.site.studioPinHash;
      delete payload.site.hideEditorFromVisitors;
    }
    // Strip unused media entries from publish payload to keep file lean
    const used = MediaEngine.getReferencedIds();
    const cleanMedia = {};
    Object.entries(payload.media || {}).forEach(([id, rec]) => {
      if (used.has(id)) cleanMedia[id] = rec;
    });
    payload.media = cleanMedia;
    return payload;
  }

  function exportFullJson() {
    if (IS_PUBLIC_SITE) return;
    const payload = buildCleanExportPayload();
    downloadTextFile(JSON.stringify(payload, null, 2), 'bensz-mimarlik-tam-yedek.json', 'application/json');
    showToast('Tam site yedeği (.json) indirildi.');
  }

  function buildSiteDataJsContent() {
    const payload = buildCleanExportPayload();
    const json = JSON.stringify(payload, null, 2);
    return `/* ==========================================================================\n   BENSZ MİMARLIK — Yayınlanmış Site Konfigürasyonu (site-data.js)\n   Oluşturulma: ${payload.updatedAt}\n   ========================================================================== */\nwindow.BENSZ_PUBLISHED_DATA = ${json};\n`;
  }

  async function saveOrDownloadSiteDataJs() {
    if (IS_PUBLIC_SITE) return false;
    const content = buildSiteDataJsContent();
    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'site-data.js',
          types: [{ description: 'JavaScript Veri Dosyası', accept: { 'application/javascript': ['.js'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        hasUnpublishedDraft = false;
        document.dispatchEvent(new CustomEvent('bensz:state-changed'));
        showToast('site-data.js kaydedildi! Şimdi yalnızca "yayin" klasörünü yükleyin.');
        return true;
      } catch (err) {
        if (err?.name === 'AbortError') return false;
      }
    }
    downloadTextFile(content, 'site-data.js', 'application/javascript');
    hasUnpublishedDraft = false;
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('site-data.js indirildi — yayin/site-data.js üzerine kopyalayın.');
    return true;
  }

  /* --- GitHub'a tek tıkla yayın (yalnızca site sahibinin tarayıcısında) ----
     Erişim anahtarı (fine-grained PAT, yalnızca bu depoya Contents: Read & Write)
     bu tarayıcının localStorage'ında tutulur; site verisine ve yayın paketine
     asla yazılmaz. Yayınlama, depodaki yayin/site-data.js dosyasını günceller;
     GitHub Actions yayin/ klasörünü GitHub Pages'e dağıtır. */
  const GH_PUBLISH_KEY = 'bensz_github_publish_v1';
  let ghPublishTokenMemory = '';

  function getGitHubPublishConfig() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(GH_PUBLISH_KEY) || '{}') || {}; } catch (_) { saved = {}; }
    return {
      owner: String(saved.owner || 'lord1453-cloud'),
      repo: String(saved.repo || 'bensz-mimarlik'),
      branch: String(saved.branch || 'main'),
      hasToken: Boolean(saved.token || ghPublishTokenMemory),
      token: String(saved.token || ghPublishTokenMemory || '')
    };
  }

  function saveGitHubPublishConfig(cfg = {}) {
    const prev = getGitHubPublishConfig();
    const next = {
      owner: String(cfg.owner ?? prev.owner).trim() || 'lord1453-cloud',
      repo: String(cfg.repo ?? prev.repo).trim() || 'bensz-mimarlik',
      branch: String(cfg.branch ?? prev.branch).trim() || 'main',
      token: String(cfg.token ?? prev.token).trim()
    };
    ghPublishTokenMemory = next.token;
    try {
      if (next.token) localStorage.setItem(GH_PUBLISH_KEY, JSON.stringify(next));
      else {
        const keep = { owner: next.owner, repo: next.repo, branch: next.branch };
        localStorage.setItem(GH_PUBLISH_KEY, JSON.stringify(keep));
      }
      return true;
    } catch (_) { return false; }
  }

  function clearGitHubPublishToken() {
    ghPublishTokenMemory = '';
    const cfg = getGitHubPublishConfig();
    try { localStorage.setItem(GH_PUBLISH_KEY, JSON.stringify({ owner: cfg.owner, repo: cfg.repo, branch: cfg.branch })); } catch (_) {}
  }

  function toBase64Utf8(text) {
    const bytes = new TextEncoder().encode(String(text));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  async function publishToGitHub(opts = {}) {
    if (IS_PUBLIC_SITE) throw new Error('Yayınlanmış sitede yayınlama kapalıdır.');
    const cfg = Object.assign(getGitHubPublishConfig(), opts || {});
    const owner = String(cfg.owner || '').trim();
    const repo = String(cfg.repo || '').trim();
    const branch = String(cfg.branch || 'main').trim() || 'main';
    const token = String(cfg.token || '').trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('GitHub kullanıcı adı veya depo adı geçersiz.');
    if (!token) throw new Error('GitHub erişim anahtarı (token) gerekli.');
    const apiBase = `https://api.github.com/repos/${owner}/${repo}/contents/yayin/site-data.js`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    const errText = async (res) => {
      const raw = await res.text();
      try { const j = JSON.parse(raw); return String(j.message || raw); } catch (_) { return raw; }
    };
    let sha = null;
    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { headers, cache: 'no-store' });
    if (getRes.ok) {
      const j = await getRes.json();
      sha = j && j.sha ? j.sha : null;
    } else if (getRes.status !== 404) {
      throw new Error(`GitHub okuma hatası (${getRes.status}): ${await errText(getRes)}`);
    }
    const content = buildSiteDataJsContent();
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const body = {
      message: String(cfg.message || 'Bensz stüdyo: site içeriği güncellendi') + ` (${stamp} UTC)`,
      content: toBase64Utf8(content),
      branch
    };
    if (sha) body.sha = sha;
    const putRes = await fetch(apiBase, {
      method: 'PUT',
      headers: Object.assign({}, headers, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body)
    });
    if (!putRes.ok) throw new Error(`GitHub yazma hatası (${putRes.status}): ${await errText(putRes)}`);
    const data = await putRes.json();
    saveGitHubPublishConfig({ owner, repo, branch, token });
    hasUnpublishedDraft = false;
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('GitHub Pages\'e yayınlandı — 1-2 dakika içinde canlıya alınır.');
    return {
      commit: (data && data.commit && data.commit.sha) || '',
      commitUrl: (data && data.commit && data.commit.html_url) || '',
      fileUrl: (data && data.content && data.content.html_url) || ''
    };
  }

  /* --- Yerel stüdyo sunucusu (npm run studio -> http://localhost:8788) -------
     Tek tıkla yayın: stüdyodaki güncel içerik yayin/site-data.js olarak
     doğrulanır, yayin/ paketi derlenir, doğrulanır ve GitHub deposuna
     commit + push edilir. Bu kodlar yalnızca kök stüdyoda bulunur; herkese
     açık pakete hiçbir zaman girmez. */
  async function getLocalStudioStatus() {
    if (IS_PUBLIC_SITE) return null;
    if (!/^https?:$/.test(window.location.protocol)) return null;
    try {
      const res = await fetch('/__studio/status', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      return data && data.ok ? data : null;
    } catch (_) {
      return null;
    }
  }

  async function publishViaLocalServer(opts = {}) {
    if (IS_PUBLIC_SITE) throw new Error('Yayınlanmış sitede yayınlama kapalıdır.');
    const content = buildSiteDataJsContent();
    const res = await fetch('/__studio/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteDataJs: content, message: String(opts.message || '').slice(0, 100) })
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data.ok) throw new Error(data.error || `Yayın hatası (${res.status})`);
    hasUnpublishedDraft = false;
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast(data.unchanged ? 'Yayın zaten güncel — yeni değişiklik yok.' : 'Yayına kaydedildi — GitHub Pages 1-2 dakika içinde güncellenir.');
    return data;
  }

  async function syncFromLocalServer() {
    if (IS_PUBLIC_SITE) throw new Error('Yayınlanmış sitede kapalıdır.');
    const res = await fetch('/__studio/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok || !data.ok) throw new Error(data.error || `GitHub'dan çekilemedi (${res.status})`);
    return data;
  }

  async function importFullJson(file) {
    if (IS_PUBLIC_SITE) throw new Error('Yayınlanmış sitede içe aktarma kapalıdır.');
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || (!parsed.site && !parsed.projects && !parsed.home)) {
      throw new Error('Geçersiz Bensz yedek dosyası');
    }
    undoStack.push(deepClone(siteState));
    siteState = hydrateState(parsed);
    siteState.updatedAt = new Date().toISOString();
    hasUnpublishedDraft = true;
    await StorageEngine.saveDraft(siteState);
    applyThemeAndTokens();
    renderAll();
    updateUndoRedoButtons();
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('Yedek başarıyla geri yüklendi.');
  }

  async function resetToDefaults() {
    if (IS_PUBLIC_SITE) return;
    undoStack.push(deepClone(siteState));
    siteState = deepClone(DEFAULT_SITE_DATA);
    hasUnpublishedDraft = false;
    await StorageEngine.clearDraft();
    try {
      localStorage.removeItem(LEGACY_TEXT_KEY);
      localStorage.removeItem(LEGACY_IMG_KEY);
    } catch (_) {}
    applyThemeAndTokens();
    renderAll();
    updateUndoRedoButtons();
    document.dispatchEvent(new CustomEvent('bensz:state-changed'));
    showToast('Tüm ayarlar ve içerikler varsayılana döndürüldü.');
  }
  /* @public:strip-end */

  /* ------------------------------------------------------------------------
     22. Utilities & Sanitization
     ------------------------------------------------------------------------ */
  function deepClone(obj) {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(obj); } catch (_) {}
    }
    return JSON.parse(JSON.stringify(obj));
  }

  function clampNum(v, min, max) {
    if (Number.isNaN(v)) return min;
    return Math.min(max, Math.max(min, v));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function slugifyTr(str) {
    const map = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'İ': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u' };
    return String(str || 'proje')
      .split('')
      .map((ch) => map[ch] || ch)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'proje';
  }

  function isExternalLink(route) {
    return /^(https?:\/\/|mailto:|tel:)/i.test(route || '') || /\.html$/i.test(route || '');
  }

  function sanitizeUrl(url) {
    const raw = String(url || '').trim().replace(/[\u0000-\u001F\u007F]/g, '');
    if (/^(javascript|data|vbscript):/i.test(raw)) return '#';
    return escapeHtml(raw);
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[ch]);
  }

  function stripHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html ?? '');
    return (div.textContent || '').trim();
  }

  function sanitizeRichHtml(html) {
    const allowedTags = new Set(['EM', 'I', 'STRONG', 'B', 'BR', 'SPAN', 'A']);
    const template = document.createElement('template');
    template.innerHTML = String(html ?? '');

    const cleanNode = (node) => {
      const children = Array.from(node.childNodes);
      children.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) return;
        if (child.nodeType !== Node.ELEMENT_NODE) {
          child.remove();
          return;
        }
        const tag = child.tagName.toUpperCase();
        if (!allowedTags.has(tag)) {
          cleanNode(child);
          const frag = document.createDocumentFragment();
          while (child.firstChild) frag.appendChild(child.firstChild);
          child.replaceWith(frag);
          return;
        }
        // Remove all attributes except safe href/target on A
        Array.from(child.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase();
          if (tag === 'A' && name === 'href') {
            const val = attr.value.trim().replace(/[\u0000-\u001F\u007F]/g, '');
            child.setAttribute('href', val);
            if (/^(javascript|data|vbscript):/i.test(val)) child.removeAttribute('href');
          } else {
            child.removeAttribute(attr.name);
          }
        });
        if (tag === 'A' && child.getAttribute('href')?.startsWith('http')) {
          child.setAttribute('rel', 'noopener noreferrer');
          child.setAttribute('target', '_blank');
        }
        cleanNode(child);
      });
    };

    cleanNode(template.content);
    return template.innerHTML;
  }

  function sanitizeSvgString(raw) {
    const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
    const svg = doc.querySelector('svg');
    if (!svg) return raw.replace(/<script[\s\S]*?<\/script>/gi, '');
    svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
    svg.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name.toLowerCase().startsWith('on') || (/javascript:/i.test(attr.value))) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return new XMLSerializer().serializeToString(svg);
  }

  function downloadTextFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
  }

  async function sha256Hex(str) {
    const enc = new TextEncoder().encode(str);
    if (window.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback hash for non-secure contexts
    let h = 2166136261;
    for (let i = 0; i < enc.length; i++) {
      h ^= enc[i];
      h = Math.imul(h, 16777619);
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  }

  let toastTimer = null;
  function showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }

  /* ------------------------------------------------------------------------
     23. Public Engine API for Studio & Diagnostics
     ------------------------------------------------------------------------ */
  // Herkese açık yayın paketinde yalnızca salt-okunur ziyaretçi API'si açığa çıkar;
  // commit/undo/export/publish gibi düzenleme yetenekleri erişilebilir olmaz.
  if (IS_PUBLIC_SITE) {
    /* @public:strip-start */
    if (window.BENSZ_ADMIN_PREVIEW === true) {
      window.addEventListener('message', (event) => {
        if (event.source !== window.parent || event.origin !== window.location.origin || event.data?.type !== 'bensz-preview-update') return;
        if (!event.data.content || typeof event.data.content !== 'object') return;
        siteState = hydrateState(event.data.content);
        if (!siteState.projects.some((project) => project.id === currentProjectId)) {
          currentProjectId = siteState.projects[0]?.id || '';
        }
        applyThemeAndTokens();
        renderAll({ preserveProject: true });
        navigateTo(normalizeRoute(currentRoute), { replaceHistory: true });
        document.dispatchEvent(new CustomEvent('bensz:preview-updated'));
      });
    }
    /* @public:strip-end */

    window.BenszApp = {
      getState: () => siteState,
      navigateTo,
      getCurrentProjectId: () => currentProjectId,
      getCurrentRoute: () => currentRoute || 'ana-sayfa',
      refresh: () => {
        applyThemeAndTokens();
        renderAll({ preserveProject: true });
      },
      resolveSrc,
      escapeHtml,
      formatBytes
    };
    return;
  }

  /* @public:private-api-start — Özel yönetim API'si (herkese açık pakete girmez) */
  // Public Engine API for Studio & Diagnostics (yalnızca özel yönetim sayfası)
  window.BenszApp = {
    THEME_PRESETS,
    FONT_CATALOG,
    DEFAULT_SITE_DATA,
    ColorMath,
    MediaEngine,
    getState: () => siteState,
    getInquiries: () => inquiries,
    setInquiries: async (next) => {
      inquiries = next;
      await StorageEngine.saveInquiries(inquiries);
      updateDockVisibility();
      document.dispatchEvent(new CustomEvent('bensz:inquiries-changed'));
    },
    getStorageStats: () => {
      const mediaBytes = Object.values(siteState.media || {}).reduce((acc, m) => acc + (m.sizeBytes || 0), 0);
      const stateNoMedia = Object.assign({}, siteState, { media: {} });
      const jsonBytes = JSON.stringify(stateNoMedia).length;
      return {
        mediaCount: Object.keys(siteState.media || {}).length,
        mediaBytes,
        jsonBytes,
        totalBytes: mediaBytes + jsonBytes,
        hasUnpublishedDraft,
        undoCount: undoStack.length,
        redoCount: redoStack.length
      };
    },
    commitChange,
    undo,
    redo,
    navigateTo,
    renderProjectDetail,
    getCurrentProjectId: () => currentProjectId,
    getCurrentRoute: () => currentRoute || 'ana-sayfa',
    setEditMode,
    isEditMode: () => isEditMode,
    setVisitorPreview: (val) => {
      isVisitorPreview = Boolean(val);
      if (isVisitorPreview && isEditMode) setEditMode(false);
      updateDockVisibility();
    },
    isVisitorPreview: () => isVisitorPreview,
    setProjectsPlacingMode,
    isProjectsPlacingMode: () => isProjectsPlacingMode,
    setMoodboardPlacingMode: (val) => {
      isMoodboardPlacingMode = Boolean(val);
      if (isMoodboardPlacingMode) {
        navigateTo(`proje/${currentProjectId}`);
        const slider = document.getElementById('moodboardSpreadSlider');
        if (slider) {
          slider.value = '0';
          updateMoodboardSpread(0);
        }
      }
      renderProjectDetail(currentProjectId, { preserveSlider: true });
    },
    isMoodboardPlacingMode: () => isMoodboardPlacingMode,
    setImageSlotValue,
    exportFullJson,
    importFullJson,
    saveOrDownloadSiteDataJs,
    buildSiteDataJsContent,
    getGitHubPublishConfig,
    saveGitHubPublishConfig,
    clearGitHubPublishToken,
    publishToGitHub,
    getLocalStudioStatus,
    publishViaLocalServer,
    syncFromLocalServer,
    resetToDefaults,
    resolveSrc,
    slugifyTr,
    escapeHtml,
    formatBytes,
    sha256Hex,
    showToast,
    updateDockVisibility,
    getMoodboardCollagePose,
    getMoodboardGridPose
  };
  /* @public:private-api-end */
})();
