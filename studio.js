/* ==========================================================================
   BENSZ MİMARLIK — Solo Studio Customization UI
   Full no-code visual customizer for every element, layout, palette & export
   ========================================================================== */

'use strict';

(function () {
  let studioOpen = false;
  let activeTab = 'genel';
  let subTab = {
    anasayfa: 'kolaj',
    projeler: 'sayfa',
    visual: 'visual',
    hakkinda: 'about',
    medya: 'yayin'
  };
  let selectedProjectId = null;
  let expandedItemKey = '';
  let isInternalInput = false;
  let uploadOpts = { maxDim: 1600, quality: 0.85 };
  let localPublishNotice = '';
  let isPublishingLocal = false;

  let drawerEl = null;
  let bodyEl = null;
  let statusEl = null;
  let tabsEl = null;

  /* ------------------------------------------------------------------------
     1. Boot & DOM Shell Creation
     ------------------------------------------------------------------------ */
  document.addEventListener('bensz:ready', () => {
    createStudioShell();
    bindLauncherButtons();
    updateHeaderAndStatus();
  });

  document.addEventListener('bensz:state-changed', () => {
    if (!isPublishingLocal) localPublishNotice = '';
    updateHeaderAndStatus();
    if (studioOpen && !isInternalInput) {
      renderStudioBody({ preserveScroll: true });
    } else if (studioOpen && activeTab === 'tasarim') {
      updateLiveContrastPill();
    }
  });

  document.addEventListener('bensz:inquiries-changed', () => {
    renderTabs();
    if (studioOpen && activeTab === 'hakkinda' && subTab.hakkinda === 'talepler') {
      renderStudioBody({ preserveScroll: true });
    }
  });

  function createStudioShell() {
    if (document.getElementById('studioRoot')) return;
    drawerEl = document.createElement('aside');
    drawerEl.id = 'studioRoot';
    drawerEl.className = 'st-root';
    drawerEl.setAttribute('aria-label', 'Bensz Stüdyo Özelleştirme Paneli');
    drawerEl.setAttribute('aria-hidden', 'true');

    drawerEl.innerHTML = `
      <header class="st-header">
        <div class="st-title-wrap">
          <strong class="st-title">BENSZ STÜDYO</strong>
          <span class="st-status-pill" id="stStatusPill">Hazır</span>
        </div>
        <div class="st-header-actions">
          <button type="button" class="st-icon-btn" id="stPublishJumpBtn" title="Yayına Kaydet bölümünü aç">⬆ Yayınla</button>
          <button type="button" class="st-icon-btn" id="stLockBtn" title="Stüdyoyu kilitle (şifre yeniden sorulur)">🔒 Kilitle</button>
          <button type="button" class="st-icon-btn" id="stUndoBtn" title="Geri Al (Ctrl+Z)">↶</button>
          <button type="button" class="st-icon-btn" id="stRedoBtn" title="Yinele">↷</button>
          <button type="button" class="st-icon-btn" id="stPreviewBtn" title="Ziyaretçi Önizlemesi (düzenleme izlerini gizle)">👁 Önizle</button>
          <button type="button" class="st-icon-btn" id="stCloseBtn" title="Kapat">✕</button>
        </div>
      </header>
      <nav class="st-tabs" id="stTabs" aria-label="Stüdyo Bölümleri"></nav>
      <div class="st-body" id="stBody"></div>
    `;

    document.body.appendChild(drawerEl);
    bodyEl = drawerEl.querySelector('#stBody');
    statusEl = drawerEl.querySelector('#stStatusPill');
    tabsEl = drawerEl.querySelector('#stTabs');

    drawerEl.querySelector('#stPublishJumpBtn').addEventListener('click', () => {
      activeTab = 'medya';
      subTab.medya = 'yayin';
      renderTabs();
      renderStudioBody();
    });
    drawerEl.querySelector('#stUndoBtn').addEventListener('click', () => window.BenszApp.undo());
    drawerEl.querySelector('#stRedoBtn').addEventListener('click', () => window.BenszApp.redo());
    drawerEl.querySelector('#stCloseBtn').addEventListener('click', closeStudio);
    drawerEl.querySelector('#stLockBtn').addEventListener('click', () => {
      if (window.BenszOwnerGate) {
        window.BenszOwnerGate.lock();
        window.location.reload();
      } else {
        window.BenszApp.showToast('Yönetici giriş kapısı bulunamadı.');
      }
    });

    const previewBtn = drawerEl.querySelector('#stPreviewBtn');
    previewBtn.addEventListener('click', () => {
      const next = !window.BenszApp.isVisitorPreview();
      window.BenszApp.setVisitorPreview(next);
      previewBtn.classList.toggle('is-active', next);
      previewBtn.textContent = next ? '👁 Önizleme Açık' : '👁 Önizle';
      window.BenszApp.showToast(next ? 'Ziyaretçi önizlemesi açık (düzenle butonları gizli).' : 'Normal stüdyo moduna dönüldü.');
    });

    renderTabs();
  }

  function bindLauncherButtons() {
    document.getElementById('studioOpenBtn')?.addEventListener('click', requestOpen);
  }

  // Stüdyo API'si de owner gate'i doğrular; public paket bu dosyayı hiç yüklemez.
  function isUnlocked() {
    return Boolean(window.BenszOwnerGate?.isUnlocked());
  }

  async function requestUnlock(onSuccess) {
    if (!window.BenszOwnerGate) return false;
    const unlocked = await window.BenszOwnerGate.ensureUnlocked();
    if (unlocked && isUnlocked()) onSuccess?.();
    return Boolean(unlocked && isUnlocked());
  }

  async function requestOpen() {
    if (!isUnlocked()) {
      await requestUnlock(() => openStudio());
      return;
    }
    if (studioOpen) {
      closeStudio();
      return;
    }
    openStudio();
  }

  function openStudio() {
    if (!isUnlocked()) return;
    studioOpen = true;
    const st = window.BenszApp.getState();
    if (!selectedProjectId || !st.projects.some((p) => p.id === selectedProjectId)) {
      selectedProjectId = st.projects[0]?.id || null;
    }
    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('studio-is-open');
    window.BenszApp.updateDockVisibility();
    updateHeaderAndStatus();
    renderTabs();
    renderStudioBody();
  }

  function closeStudio() {
    studioOpen = false;
    drawerEl?.classList.remove('is-open');
    drawerEl?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('studio-is-open');
    window.BenszApp.updateDockVisibility();
  }

  function updateHeaderAndStatus() {
    if (!drawerEl) return;
    const stats = window.BenszApp.getStorageStats();
    const u = drawerEl.querySelector('#stUndoBtn');
    const r = drawerEl.querySelector('#stRedoBtn');
    if (u) u.disabled = stats.undoCount === 0;
    if (r) r.disabled = stats.redoCount === 0;
    if (statusEl) {
      statusEl.classList.toggle('is-dirty', stats.hasUnpublishedDraft);
      statusEl.textContent = stats.hasUnpublishedDraft
        ? 'Yayınlanmamış değişiklik var · ⬆ Yayınla → Yayına Kaydet'
        : 'Yayındaki sürümle güncel';
    }
  }

  /* ------------------------------------------------------------------------
     2. Tab Bar
     ------------------------------------------------------------------------ */
  function renderTabs() {
    if (!tabsEl) return;
    const unread = window.BenszApp.getInquiries().filter((i) => !i.read).length;
    const tabs = [
      { id: 'genel', label: 'Genel & Menü' },
      { id: 'tasarim', label: 'Tasarım & Tema' },
      { id: 'anasayfa', label: 'Ana Sayfa' },
      { id: 'projeler', label: 'Projeler' },
      { id: 'visual', label: 'Visual & Atölye' },
      { id: 'hakkinda', label: 'Hakkında & İletişim', badge: unread },
      { id: 'medya', label: 'Medya & Yayın' }
    ];

    tabsEl.innerHTML = tabs.map((t) => `
      <button type="button" class="st-tab-btn ${activeTab === t.id ? 'is-active' : ''}" data-st-tab="${t.id}">
        <span>${t.label}</span>
        ${t.badge ? `<span class="st-badge">${t.badge}</span>` : ''}
      </button>
    `).join('');

    tabsEl.querySelectorAll('[data-st-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.stTab;
        renderTabs();
        renderStudioBody();
        // Sync site view cleanly for visual feedback
        const viewMap = {
          anasayfa: 'ana-sayfa',
          projeler: subTab.projeler === 'detay' && selectedProjectId ? `proje/${selectedProjectId}` : 'projeler',
          visual: subTab.visual === 'atolye' ? 'atolye' : 'visual',
          hakkinda: subTab.hakkinda === 'about' ? 'hakkinda' : 'on-gorusme'
        };
        if (viewMap[activeTab]) window.BenszApp.navigateTo(viewMap[activeTab], { keepScroll: true });
      });
    });
  }

  /* ------------------------------------------------------------------------
     3. Tab Content Router
     ------------------------------------------------------------------------ */
  function renderStudioBody(opts = {}) {
    if (!bodyEl) return;
    const prevScroll = opts.preserveScroll ? bodyEl.scrollTop : 0;
    bodyEl.innerHTML = '';

    if (activeTab === 'genel') renderTabGenel(bodyEl);
    else if (activeTab === 'tasarim') renderTabTasarim(bodyEl);
    else if (activeTab === 'anasayfa') renderTabAnaSayfa(bodyEl);
    else if (activeTab === 'projeler') renderTabProjeler(bodyEl);
    else if (activeTab === 'visual') renderTabVisualAtolye(bodyEl);
    else if (activeTab === 'hakkinda') renderTabHakkindaIletisim(bodyEl);
    else if (activeTab === 'medya') renderTabMedyaYayin(bodyEl);

    if (opts.preserveScroll) bodyEl.scrollTop = prevScroll;
  }

  /* ------------------------------------------------------------------------
     4. TAB 1: GENEL & MENÜ
     ------------------------------------------------------------------------ */
  function renderTabGenel(root) {
    const app = window.BenszApp;
    const s = app.getState().site;

    // Identity & SEO
    const cardId = makeCard('Marka Kimliği, Başlık & Favicon');
    cardId.append(
      makeInputField('Stüdyo / Marka Adı (Üst Sol)', s.brandName, (v) => commitSite((st) => { st.site.brandName = v; }, 'site-brand')),
      makeInputField('Tarayıcı Sekme Başlığı (<title>)', s.htmlTitle, (v) => commitSite((st) => { st.site.htmlTitle = v; }, 'site-title')),
      makeTextareaField('SEO Açıklama (meta description)', s.metaDescription, (v) => commitSite((st) => { st.site.metaDescription = v; }, 'site-desc')),
      makeSelectField('Favicon (Sekme Simgesi)', s.faviconMode || 'monogram', [
        { value: 'monogram', label: 'Otomatik BENSZ Monogramı (Tema Rengine Uyar)' },
        { value: 'custom', label: 'Özel Yüklenmiş Görsel / Simge' }
      ], (v) => {
        commitSite((st) => { st.site.faviconMode = v; });
        renderStudioBody({ preserveScroll: true });
      })
    );
    if (s.faviconMode === 'custom') {
      cardId.append(makeImageControl('Özel Favicon Görseli', s.faviconCustom, (ref) => {
        commitSite((st) => { st.site.faviconCustom = ref; });
        renderStudioBody({ preserveScroll: true });
      }));
    }
    root.append(cardId);

    // Header Behavior
    const cardHead = makeCard('Üst Menü (Header) Davranışı');
    cardHead.append(
      makeRangeField('Header Yüksekliği', s.headerHeight || 68, 52, 92, 2, 'px', (v) => commitSite((st) => { st.site.headerHeight = v; }, 'hdr-h')),
      makeCheckboxField('Aşağı kaydırırken üst menüyü otomatik gizle', s.autoHideHeader !== false, (c) => commitSite((st) => { st.site.autoHideHeader = c; })),
      makeCheckboxField('Site içi Geri / İleri oklarını göster', s.showHistoryNav !== false, (c) => commitSite((st) => { st.site.showHistoryNav = c; })),
      makeCheckboxField('Ziyaretçiler için Gündüz / Gece (◐) tema düğmesini göster', s.showVisitorThemeToggle !== false, (c) => commitSite((st) => { st.site.showVisitorThemeToggle = c; }))
    );
    root.append(cardHead);

    // Navigation Items CRUD
    const cardNav = makeCard('Menü Bağlantıları (Sırala, Yeniden Adlandır, Gizle)');
    const navList = el('div', 'st-list');
    const routeChoices = getAllRouteChoices();

    (s.navItems || []).forEach((item, idx) => {
      const row = makeCollapsibleItem(`nav-${idx}`, `${item.label} ${item.visible === false ? '(Gizli)' : ''} ${item.isCta ? '· CTA' : ''}`, '', (body) => {
        body.append(
          makeFieldRow([
            makeInputField('Görünen Etiket', item.label, (v) => commitSite((st) => { st.site.navItems[idx].label = v; }, `nav-lbl-${idx}`)),
            makeSelectField('Hedef Sayfa / Proje', routeChoices.some((o) => o.value === item.route) ? item.route : '__custom__', [
              ...routeChoices,
              { value: '__custom__', label: 'Özel URL / Harici Bağlantı' }
            ], (v) => {
              if (v !== '__custom__') {
                commitSite((st) => { st.site.navItems[idx].route = v; });
                renderStudioBody({ preserveScroll: true });
              }
            })
          ]),
          makeInputField('Hedef Rota veya URL (ör: projeler, https://..., mailto:...)', item.route, (v) => commitSite((st) => { st.site.navItems[idx].route = v; }, `nav-rt-${idx}`)),
          makeFieldRow([
            makeCheckboxField('Menüde görünür', item.visible !== false, (c) => commitSite((st) => { st.site.navItems[idx].visible = c; })),
            makeCheckboxField('Vurgulu hap düğme (CTA)', Boolean(item.isCta), (c) => commitSite((st) => { st.site.navItems[idx].isCta = c; }))
          ])
        );
      }, {
        onUp: idx > 0 ? () => moveArrayItem((st) => st.site.navItems, idx, -1) : null,
        onDown: idx < s.navItems.length - 1 ? () => moveArrayItem((st) => st.site.navItems, idx, 1) : null,
        onDelete: s.navItems.length > 1 ? () => deleteArrayItem((st) => st.site.navItems, idx) : null
      });
      navList.append(row);
    });

    const addNavBtn = makeBtn('+ Yeni Menü Bağlantısı Ekle', 'st-btn is-primary', () => {
      commitSite((st) => {
        st.site.navItems.push({ id: 'nav_' + Date.now(), label: 'yeni link', route: 'hakkinda', visible: true, isCta: false });
      });
      expandedItemKey = `nav-${app.getState().site.navItems.length - 1}`;
      renderStudioBody({ preserveScroll: true });
    });
    cardNav.append(navList, addNavBtn);
    root.append(cardNav);

    // Footer
    const cardFoot = makeCard('Alt Bilgi (Footer) & Mobil Alt Not');
    cardFoot.append(
      makeInputField('Sol Telif Metni', s.footerLeft, (v) => commitSite((st) => { st.site.footerLeft = v; }, 'ft-l')),
      makeInputField('Orta Konum / Renk Metni', s.footerCenter, (v) => commitSite((st) => { st.site.footerCenter = v; }, 'ft-c')),
      makeCheckboxField('Orta metindeki renk kodunu aktif tema rengiyle otomatik güncelle', s.footerCenterSyncHex !== false, (c) => commitSite((st) => { st.site.footerCenterSyncHex = c; })),
      makeFieldRow([
        makeInputField('Sağ Link Yazısı', s.footerRightLabel, (v) => commitSite((st) => { st.site.footerRightLabel = v; }, 'ft-rl')),
        makeInputField('Sağ Link Hedefi (rota veya mailto:)', s.footerRightRoute, (v) => commitSite((st) => { st.site.footerRightRoute = v; }, 'ft-rr'))
      ]),
      makeInputField('Mobil Menü Alt Bilgisi', s.mobileMeta, (v) => commitSite((st) => { st.site.mobileMeta = v; }, 'mob-meta'))
    );
    root.append(cardFoot);
  }

  /* ------------------------------------------------------------------------
     5. TAB 2: TASARIM & TEMA (Matematiksel Renk, WCAG, Tipografi, Geometri)
     ------------------------------------------------------------------------ */
  function renderTabTasarim(root) {
    const app = window.BenszApp;
    const d = app.getState().design;

    // 1. Presets
    const cardPre = makeCard('Hazır Mimarlık Renk Paketleri (Tek Tıkla Uygula)');
    const pGrid = el('div', 'st-preset-grid');
    app.THEME_PRESETS.forEach((p) => {
      const btn = el('button', `st-preset-btn ${d.presetId === p.id ? 'is-active' : ''}`);
      btn.type = 'button';
      btn.innerHTML = `
        <div class="st-preset-dots">
          <span style="background:${p.bg}"></span>
          <span style="background:${p.bgSoft}"></span>
          <span style="background:${p.ink}"></span>
          <span style="background:${p.accent}"></span>
        </div>
        <span class="st-preset-name">${p.name}</span>
      `;
      btn.addEventListener('click', () => {
        commitSite((st) => {
          Object.assign(st.design, {
            presetId: p.id,
            bg: p.bg,
            bgSoft: p.bgSoft,
            bgStage: p.bgStage,
            planBg: p.planBg,
            ink: p.ink,
            inkSecondary: p.inkSecondary,
            inkMuted: p.inkMuted,
            accent: p.accent,
            headingColor: p.headingColor,
            lineOpacity: p.lineOpacity
          });
        });
        renderStudioBody({ preserveScroll: true });
      });
      pGrid.append(btn);
    });
    cardPre.append(pGrid);
    root.append(cardPre);

    // 2. Primary Colors & WCAG Contrast Calculator
    const cardCol = makeCard('Özel Renk Paleti & WCAG Kontrast Hesabı');
    const contrastBox = el('div', 'st-contrast-box');
    contrastBox.id = 'stContrastBox';
    cardCol.append(contrastBox);

    cardCol.append(
      makeFieldRow([
        makeColorField('Ana Zemin (--bg)', d.bg, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.bg = v; }, 'col-bg')),
        makeColorField('Ana Metin (--ink)', d.ink, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.ink = v; }, 'col-ink'))
      ]),
      makeFieldRow([
        makeColorField('Mimari Vurgu (--accent)', d.accent, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.accent = v; }, 'col-acc')),
        makeColorField('Başlık Rengi', d.headingColor, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.headingColor = v; }, 'col-hd'))
      ]),
      makeFieldRow([
        makeColorField('İkincil Yüzey (--bg-soft)', d.bgSoft, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.bgSoft = v; }, 'col-soft')),
        makeColorField('Moodboard Sahne Zemini', d.bgStage, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.bgStage = v; }, 'col-stg'))
      ]),
      makeFieldRow([
        makeColorField('İkincil Metin', d.inkSecondary, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.inkSecondary = v; }, 'col-i2')),
        makeColorField('Plan Paftası Zemini', d.planBg, (v) => commitSite((st) => { st.design.presetId = 'custom'; st.design.planBg = v; }, 'col-pl'))
      ]),
      makeRangeField('Çizgi Yoğunluğu (1px Izgara)', Number(d.lineOpacity ?? 0.11), 0.04, 0.36, 0.01, '', (v) => commitSite((st) => { st.design.lineOpacity = v; }, 'col-line')),
      makeBtn('Ana 3 Renkten Tüm Ara Tonları Matematiksel Hesapla', 'st-btn', () => {
        commitSite((st) => {
          const derived = app.ColorMath.derivePaletteFromBase(st.design.bg, st.design.ink, st.design.accent);
          Object.assign(st.design, derived);
          st.design.presetId = 'custom';
        });
        renderStudioBody({ preserveScroll: true });
        app.showToast('Ara yüzey ve metin tonları zemin kontrastına göre hesaplandı.');
      })
    );
    root.append(cardCol);
    updateLiveContrastPill();

    // 3. Alt / Night Theme Palette
    const cardAlt = makeCard('İkincil Tema (Ziyaretçi ◐ Düğmesine Bastığında)');
    const alt = d.altTheme || app.THEME_PRESETS[3];
    cardAlt.append(
      makeHint('Ziyaretçiler üst menüdeki ◐ simgesine tıkladığında geçilecek alternatif tema paleti.'),
      makeFieldRow([
        makeColorField('Alternatif Zemin', alt.bg, (v) => commitSite((st) => { st.design.altTheme.bg = v; }, 'alt-bg')),
        makeColorField('Alternatif Metin', alt.ink, (v) => commitSite((st) => { st.design.altTheme.ink = v; }, 'alt-ink'))
      ]),
      makeFieldRow([
        makeColorField('Alternatif Vurgu', alt.accent, (v) => commitSite((st) => { st.design.altTheme.accent = v; }, 'alt-acc')),
        makeBtn('Ters Temadan Otomatik Türet', 'st-btn', () => {
          commitSite((st) => {
            const derived = app.ColorMath.derivePaletteFromBase(st.design.altTheme.bg, st.design.altTheme.ink, st.design.altTheme.accent);
            Object.assign(st.design.altTheme, derived);
          });
          renderStudioBody({ preserveScroll: true });
        })
      ])
    );
    root.append(cardAlt);

    // 4. Typography
    const cardTypo = makeCard('Tipografi & Yazı Hiyerarşisi');
    cardTypo.append(
      makeSelectField('Marka Başlık Fontu', d.brandFont, app.FONT_CATALOG.brand.map((f) => ({ value: f.stack, label: f.label })), (v) => commitSite((st) => { st.design.brandFont = v; })),
      makeSelectField('Ana Metin & Arayüz Fontu', d.sansFont, app.FONT_CATALOG.sans.map((f) => ({ value: f.stack, label: f.label })), (v) => commitSite((st) => { st.design.sansFont = v; })),
      makeSelectField('Moodboard El Yazısı Fontu', d.handFont, app.FONT_CATALOG.hand.map((f) => ({ value: f.stack, label: f.label })), (v) => commitSite((st) => { st.design.handFont = v; })),
      makeFieldRow([
        makeRangeField('Temel Yazı Boyutu', d.baseFontSize || 16, 13, 20, 0.5, 'px', (v) => commitSite((st) => { st.design.baseFontSize = v; }, 'typ-sz')),
        makeRangeField('Satır Yüksekliği', d.bodyLineHeight || 1.62, 1.35, 1.95, 0.02, '', (v) => commitSite((st) => { st.design.bodyLineHeight = v; }, 'typ-lh'))
      ]),
      makeFieldRow([
        makeRangeField('Başlık Harf Aralığı', d.headingTracking ?? 0.14, 0, 0.28, 0.01, 'em', (v) => commitSite((st) => { st.design.headingTracking = v; }, 'typ-tr')),
        makeRangeField('Başlık Kalınlığı', d.headingWeight || 300, 200, 700, 100, '', (v) => commitSite((st) => { st.design.headingWeight = v; }, 'typ-wt'))
      ])
    );
    root.append(cardTypo);

    // 5. Layout, Geometry & Motion
    const cardGeo = makeCard('Izgara, Köşe & Hareket Matematiği');
    cardGeo.append(
      makeFieldRow([
        makeRangeField('Maksimum İçerik Genişliği', d.maxWidth || 1440, 1040, 1760, 20, 'px', (v) => commitSite((st) => { st.design.maxWidth = v; }, 'geo-mw')),
        makeRangeField('Izgara Boşluk Ölçeği', d.gapScale || 1, 0.65, 1.5, 0.05, '×', (v) => commitSite((st) => { st.design.gapScale = v; }, 'geo-gap'))
      ]),
      makeFieldRow([
        makeRangeField('Görsel Köşe Yumuşaklığı', d.radiusPx || 0, 0, 24, 1, 'px', (v) => commitSite((st) => { st.design.radiusPx = v; }, 'geo-rad')),
        makeRangeField('Animasyon Hız Çarpanı', d.motionSpeed || 1, 0.3, 2, 0.1, '×', (v) => commitSite((st) => { st.design.motionSpeed = v; }, 'geo-mot'))
      ]),
      makeCheckboxField('Görsellerin üzerine gelince hafif yakınlaştır (Hover Zoom)', d.hoverZoom !== false, (c) => commitSite((st) => { st.design.hoverZoom = c; })),
      d.hoverZoom !== false ? makeRangeField('Yakınlaşma Oranı', d.hoverZoomScale || 1.035, 1, 1.1, 0.005, '×', (v) => commitSite((st) => { st.design.hoverZoomScale = v; }, 'geo-zm')) : document.createTextNode('')
    );
    root.append(cardGeo);
  }

  function updateLiveContrastPill() {
    const box = document.getElementById('stContrastBox');
    if (!box) return;
    const d = window.BenszApp.getState().design;
    const ratio = window.BenszApp.ColorMath.getContrastRatio(d.bg, d.ink);
    const info = window.BenszApp.ColorMath.getContrastGrade(ratio);
    box.innerHTML = `
      <span>Zemin / Metin Kontrastı: <strong>${ratio}:1</strong> (${info.label})</span>
      <span class="st-contrast-pill ${info.ok ? '' : 'is-warn'}">${info.grade}</span>
    `;
  }

  /* ------------------------------------------------------------------------
     6. TAB 3: ANA SAYFA & YATAY GALERİ
     ------------------------------------------------------------------------ */
  function renderTabAnaSayfa(root) {
    const app = window.BenszApp;
    const h = app.getState().home;

    root.append(makeSubtabs('anasayfa', [
      { id: 'kolaj', label: 'Kolaj & Metinler' },
      { id: 'galeri', label: `Yatay Galeri (${app.getState().assets.length})` }
    ]));

    if (subTab.anasayfa === 'kolaj') {
      const cardLay = makeCard('Ana Sayfa Bölüm Düzeni');
      cardLay.append(
        makeFieldRow([
          makeCheckboxField('Kolaj bölümünü göster', h.showCollage !== false, (c) => commitSite((st) => { st.home.showCollage = c; })),
          makeCheckboxField('GALLERY şeridini göster', h.showGallery !== false, (c) => commitSite((st) => { st.home.showGallery = c; }))
        ]),
        makeFieldRow([
          makeSelectField('Bölüm Sırası', h.sectionOrder || 'collage-first', [
            { value: 'collage-first', label: 'Üstte Kolaj → Altta Galeri' },
            { value: 'gallery-first', label: 'Üstte Galeri → Altta Kolaj' }
          ], (v) => commitSite((st) => { st.home.sectionOrder = v; })),
          makeSelectField('3 Sütun Oranı', h.collageColumns || 'editorial', [
            { value: 'editorial', label: 'Editoryal Asimetrik (Varsayılan)' },
            { value: 'balanced', label: 'Eşit 3 Sütun (1:1:1)' },
            { value: 'compact', label: 'Daraltılmış Kompakt (1120px)' }
          ], (v) => commitSite((st) => { st.home.collageColumns = v; }))
        ]),
        makeCheckboxField('Görsel karelerinin köşesindeki yönlendirme etiketlerini (atölye ↗) göster', h.showTileHints !== false, (c) => commitSite((st) => { st.home.showTileHints = c; }))
      );
      root.append(cardLay);

      const cardTxt = makeCard('CONCEPT & AESTHETIC Metin Kutuları');
      cardTxt.append(
        makeCheckboxField('CONCEPT kutusunu göster', h.conceptVisible !== false, (c) => commitSite((st) => { st.home.conceptVisible = c; })),
        makeInputField('CONCEPT Başlığı', h.conceptTitle, (v) => commitSite((st) => { st.home.conceptTitle = v; }, 'hm-ct')),
        makeTextareaField('CONCEPT Paragrafı (<em>, <strong> destekler)', h.conceptBody, (v) => commitSite((st) => { st.home.conceptBody = v; }, 'hm-cb')),
        makeCheckboxField('AESTHETIC kutusunu göster', h.aestheticVisible !== false, (c) => commitSite((st) => { st.home.aestheticVisible = c; })),
        makeInputField('AESTHETIC Başlığı', h.aestheticTitle, (v) => commitSite((st) => { st.home.aestheticTitle = v; }, 'hm-at')),
        makeTextareaField('AESTHETIC Paragrafı', h.aestheticBody, (v) => commitSite((st) => { st.home.aestheticBody = v; }, 'hm-ab'))
      );
      root.append(cardTxt);

      const cardTiles = makeCard('Ana Sayfa Kolaj Kareleri (9 Alan)');
      const routeChoices = getAllRouteChoices();
      const list = el('div', 'st-list');
      (h.tiles || []).forEach((tile, idx) => {
        const title = `${idx + 1}. ${tile.alt || tile.id} ${tile.visible === false ? '(Gizli)' : ''}`;
        list.append(makeCollapsibleItem(`ht-${idx}`, title, tile.src, (body) => {
          body.append(
            makeImageControl('Görsel', tile.src, (ref) => {
              commitSite((st) => { st.home.tiles[idx].src = ref; });
              renderStudioBody({ preserveScroll: true });
            }),
            makeFieldRow([
              makeInputField('Açıklama (Alt)', tile.alt, (v) => commitSite((st) => { st.home.tiles[idx].alt = v; }, `ht-alt-${idx}`)),
              makeInputField('Köşe Etiketi', tile.hint, (v) => commitSite((st) => { st.home.tiles[idx].hint = v; }, `ht-hnt-${idx}`))
            ]),
            makeFieldRow([
              makeSelectField('Tıklama Davranışı', tile.clickMode || 'route', [
                { value: 'route', label: 'Sekmeye / Projeye Git' },
                { value: 'lightbox', label: 'Tam Ekran Büyüt' },
                { value: 'none', label: 'Tıklanmaz (Statik)' }
              ], (v) => {
                commitSite((st) => { st.home.tiles[idx].clickMode = v; });
                renderStudioBody({ preserveScroll: true });
              }),
              tile.clickMode !== 'none' && tile.clickMode !== 'lightbox'
                ? makeSelectField('Hedef Sekme / Proje', tile.targetRoute || 'atolye', routeChoices, (v) => commitSite((st) => { st.home.tiles[idx].targetRoute = v; }))
                : document.createTextNode('')
            ]),
            makeFieldRow([
              makeSelectField('Oran (Aspect)', tile.aspect || 'auto', [
                { value: 'auto', label: 'Varsayılan Kolaj Oranı' },
                { value: '16 / 9', label: '16:9 Sinemaskop (Çok Alçak Yatay)' },
                { value: '1 / 1', label: '1:1 Kare' },
                { value: '4 / 3', label: '4:3 Yatay' },
                { value: '3 / 4', label: '3:4 Dikey' },
                { value: '16 / 10', label: '16:10 Geniş' },
                { value: '4 / 5', label: '4:5 Editoryal' }
              ], (v) => commitSite((st) => { st.home.tiles[idx].aspect = v; })),
              makeSelectField('Sütun Konumu', tile.col, [
                { value: 'left', label: 'Sol Alt Izgara' },
                { value: 'center', label: 'Orta Odak Sütunu' },
                { value: 'rightPair', label: 'Sağ Üst İkili' },
                { value: 'right', label: 'Sağ Orta Geniş' }
              ], (v) => commitSite((st) => { st.home.tiles[idx].col = v; }))
            ]),
            makeFieldRow([
              makeRangeField('Odak Yatay (X)', tile.focalX ?? 50, 0, 100, 5, '%', (v) => commitSite((st) => { st.home.tiles[idx].focalX = v; }, `ht-fx-${idx}`)),
              makeRangeField('Odak Dikey (Y)', tile.focalY ?? 50, 0, 100, 5, '%', (v) => commitSite((st) => { st.home.tiles[idx].focalY = v; }, `ht-fy-${idx}`))
            ]),
            makeFieldRow([
              makeCheckboxField('Görünür', tile.visible !== false, (c) => commitSite((st) => { st.home.tiles[idx].visible = c; })),
              makeCheckboxField('Teknik Plan Çerçevesi (contain)', Boolean(tile.isPlan), (c) => commitSite((st) => { st.home.tiles[idx].isPlan = c; }))
            ])
          );
        }));
      });
      cardTiles.append(list);
      root.append(cardTiles);
    } else {
      // GALLERY MANAGER
      const cardGalSet = makeCard('Galeri Başlık ve Kontrolleri');
      const fl = h.galleryFilterLabels || {};
      cardGalSet.append(
        makeFieldRow([
          makeInputField('Galeri Başlığı', h.galleryTitle, (v) => commitSite((st) => { st.home.galleryTitle = v; }, 'gal-t')),
          makeInputField('Sürükleme İpucu', h.galleryDragHint, (v) => commitSite((st) => { st.home.galleryDragHint = v; }, 'gal-dh'))
        ]),
        makeFieldRow([
          makeCheckboxField('Sayacı (01 / 13) göster', h.showGalleryCounter !== false, (c) => commitSite((st) => { st.home.showGalleryCounter = c; })),
          makeCheckboxField('Filtre düğmelerini göster', h.showGalleryFilters !== false, (c) => commitSite((st) => { st.home.showGalleryFilters = c; }))
        ]),
        makeFieldRow([
          makeInputField('Etiket: Tümü', fl.all || 'tümü', (v) => commitSite((st) => { st.home.galleryFilterLabels.all = v; }, 'gf-a')),
          makeInputField('Etiket: Fotoğraf', fl.photo || 'fotoğraflar', (v) => commitSite((st) => { st.home.galleryFilterLabels.photo = v; }, 'gf-p'))
        ]),
        makeFieldRow([
          makeInputField('Etiket: Eskiz', fl.sketch || 'eskizler', (v) => commitSite((st) => { st.home.galleryFilterLabels.sketch = v; }, 'gf-s')),
          makeInputField('Etiket: Plan', fl.plan || 'planlar', (v) => commitSite((st) => { st.home.galleryFilterLabels.plan = v; }, 'gf-pl'))
        ])
      );
      root.append(cardGalSet);

      const assets = app.getState().assets;
      const cardAssets = makeCard(`Galeri Öğeleri (${assets.length})`);
      const list = el('div', 'st-list');
      const routeChoices = getAllRouteChoices();

      assets.forEach((asset, idx) => {
        list.append(makeCollapsibleItem(`gal-${idx}`, `${asset.title} (${asset.typeLabel}) ${asset.visible === false ? '(Gizli)' : ''}`, asset.src, (body) => {
          body.append(
            makeImageControl('Görsel', asset.src, (ref) => {
              commitSite((st) => { st.assets[idx].src = ref; });
              renderStudioBody({ preserveScroll: true });
            }),
            makeFieldRow([
              makeInputField('Başlık', asset.title, (v) => commitSite((st) => { st.assets[idx].title = v; }, `ga-t-${idx}`)),
              makeInputField('Tür Etiketi', asset.typeLabel, (v) => commitSite((st) => { st.assets[idx].typeLabel = v; }, `ga-tl-${idx}`))
            ]),
            makeFieldRow([
              makeSelectField('Filtre Kategorisi', asset.type, [
                { value: 'photo', label: 'Fotoğraf' },
                { value: 'sketch', label: 'Eskiz' },
                { value: 'plan', label: 'Plan' }
              ], (v) => commitSite((st) => { st.assets[idx].type = v; })),
              makeSelectField('Kare Oranı', asset.ratioClass || 'is-landscape', [
                { value: 'is-cinema', label: 'Sinemaskop 16:9 (Çok Alçak Yatay)' },
                { value: 'is-wide', label: 'Geniş (16:10)' },
                { value: 'is-landscape', label: 'Yatay (4:3)' },
                { value: 'is-portrait', label: 'Dikey (3:4)' },
                { value: 'is-plan', label: 'Teknik Plan Çerçevesi' }
              ], (v) => commitSite((st) => { st.assets[idx].ratioClass = v; }))
            ]),
            makeFieldRow([
              makeSelectField('Tıklama Eylemi', asset.clickAction || 'lightbox', [
                { value: 'lightbox', label: 'Tam Ekran Işık Kutusu' },
                { value: 'route', label: 'Hedef Projeye / Sekmeye Git' }
              ], (v) => {
                commitSite((st) => { st.assets[idx].clickAction = v; });
                renderStudioBody({ preserveScroll: true });
              }),
              asset.clickAction === 'route'
                ? makeSelectField('Hedef Rota', asset.targetRoute || 'projeler', routeChoices, (v) => commitSite((st) => { st.assets[idx].targetRoute = v; }))
                : document.createTextNode('')
            ]),
            makeTextareaField('Alt Açıklama (Lightbox)', asset.caption, (v) => commitSite((st) => { st.assets[idx].caption = v; }, `ga-c-${idx}`)),
            makeCheckboxField('Galeride görünür', asset.visible !== false, (c) => commitSite((st) => { st.assets[idx].visible = c; }))
          );
        }, {
          onUp: idx > 0 ? () => moveArrayItem((st) => st.assets, idx, -1) : null,
          onDown: idx < assets.length - 1 ? () => moveArrayItem((st) => st.assets, idx, 1) : null,
          onDelete: () => deleteArrayItem((st) => st.assets, idx)
        }));
      });

      const addBtn = makeBtn('+ Galeriye Yeni Görsel Ekle', 'st-btn is-primary', () => {
        openImagePickerModal((ref, label) => {
          commitSite((st) => {
            st.assets.unshift({
              id: 'a_' + Date.now().toString(36),
              src: ref,
              title: label || 'Yeni Çalışma',
              type: 'photo',
              typeLabel: 'fotoğraf',
              ratioClass: 'is-landscape',
              caption: '',
              targetRoute: 'projeler',
              clickAction: 'lightbox',
              visible: true
            });
          });
          expandedItemKey = 'gal-0';
          renderStudioBody({ preserveScroll: true });
        });
      });

      cardAssets.append(list, addBtn);
      root.append(cardAssets);
    }
  }

  /* ------------------------------------------------------------------------
     7. TAB 4: PROJELER & MOODBOARD
     ------------------------------------------------------------------------ */
  function renderTabProjeler(root) {
    const app = window.BenszApp;
    const st = app.getState();

    root.append(makeSubtabs('projeler', [
      { id: 'sayfa', label: 'Projeler Kolajı & Düzen' },
      { id: 'detay', label: `Proje & Moodboard (${st.projects.length})` }
    ]));

    if (subTab.projeler === 'sayfa') {
      const pp = st.projectsPage;
      const cardCfg = makeCard('Projeler Sayfası Görünüm Modu');
      const placing = app.isProjectsPlacingMode();
      cardCfg.append(
        makeSelectField('Sayfa Yerleşim Tipi', pp.layoutMode || 'collage', [
          { value: 'collage', label: 'Organik Serbest Kolaj (Varsayılan)' },
          { value: 'grid', label: 'Mimari Proje Dizini (3 Sütun Izgara)' },
          { value: 'both', label: 'Üstte Kolaj + Altta Proje Dizini' }
        ], (v) => commitSite((s) => { s.projectsPage.layoutMode = v; })),
        makeFieldRow([
          makeInputField('Alt İmza Yazısı', pp.signatureText || 'BENSZ', (v) => commitSite((s) => { s.projectsPage.signatureText = v; }, 'pp-sig')),
          makeCheckboxField('İmzayı göster', pp.showSignature !== false, (c) => commitSite((s) => { s.projectsPage.showSignature = c; }))
        ]),
        makeBtn(
          placing ? '✓ Kolaj Konumlandırmayı Bitir' : '✥ Kolajı Sayfada Sürükleyerek Konumlandır',
          `st-btn ${placing ? 'is-accent' : 'is-primary'}`,
          () => {
            app.setProjectsPlacingMode(!placing);
            renderStudioBody({ preserveScroll: true });
          }
        )
      );
      root.append(cardCfg);

      const cardSlots = makeCard(`Kolaj Kareleri (${pp.slots.length})`);
      const list = el('div', 'st-list');
      const projChoices = st.projects.map((p) => ({ value: p.id, label: `${p.code} — ${p.title}` }));

      pp.slots.forEach((slot, idx) => {
        list.append(makeCollapsibleItem(`ps-${idx}`, `${idx + 1}. ${slot.label}`, slot.src, (body) => {
          body.append(
            makeImageControl('Görsel', slot.src, (ref) => {
              commitSite((s) => { s.projectsPage.slots[idx].src = ref; });
              renderStudioBody({ preserveScroll: true });
            }),
            makeFieldRow([
              makeInputField('Üzerindeki Etiket', slot.label, (v) => commitSite((s) => { s.projectsPage.slots[idx].label = v; }, `ps-lbl-${idx}`)),
              makeSelectField('Bağlı Proje Sayfası', slot.projectId, projChoices, (v) => commitSite((s) => { s.projectsPage.slots[idx].projectId = v; }))
            ]),
            makeFieldRow([
              makeRangeField('Sol (X)', slot.x, 0, 90, 0.5, '%', (v) => commitSite((s) => { s.projectsPage.slots[idx].x = v; }, `ps-x-${idx}`)),
              makeRangeField('Üst (Y)', slot.y, 0, 90, 0.5, '%', (v) => commitSite((s) => { s.projectsPage.slots[idx].y = v; }, `ps-y-${idx}`))
            ]),
            makeFieldRow([
              makeRangeField('Genişlik (W)', slot.w, 8, 90, 0.5, '%', (v) => commitSite((s) => { s.projectsPage.slots[idx].w = v; }, `ps-w-${idx}`)),
              makeRangeField('Yükseklik (H)', slot.h, 8, 90, 0.5, '%', (v) => commitSite((s) => { s.projectsPage.slots[idx].h = v; }, `ps-h-${idx}`))
            ]),
            makeFieldRow([
              makeRangeField('Katman (Z)', slot.z || 1, 1, 20, 1, '', (v) => commitSite((s) => { s.projectsPage.slots[idx].z = v; }, `ps-z-${idx}`)),
              makeCheckboxField('Siyah-Beyaz Doku Efekti', Boolean(slot.grayscale), (c) => commitSite((s) => { s.projectsPage.slots[idx].grayscale = c; }))
            ]),
            makeCheckboxField('Teknik Plan Çerçevesi (is-plan)', Boolean(slot.isPlan), (c) => commitSite((s) => { s.projectsPage.slots[idx].isPlan = c; }))
          );
        }, {
          onDelete: () => deleteArrayItem((s) => s.projectsPage.slots, idx)
        }));
      });

      const addSlotBtn = makeBtn('+ Kolaja Yeni Çerçeve Ekle', 'st-btn is-primary', () => {
        openImagePickerModal((ref, name) => {
          commitSite((s) => {
            s.projectsPage.slots.push({
              id: 'slot-' + Date.now(),
              projectId: s.projects[0]?.id || '',
              src: ref,
              label: name || 'Yeni Kare',
              isPlan: false,
              grayscale: false,
              x: 35, y: 35, w: 24, h: 24, z: 6
            });
          });
          expandedItemKey = `ps-${app.getState().projectsPage.slots.length - 1}`;
          renderStudioBody({ preserveScroll: true });
        });
      });
      cardSlots.append(list, addSlotBtn);
      root.append(cardSlots);
    } else {
      // PROJECTS & MOODBOARD CRUD
      const projects = st.projects;
      if (!selectedProjectId || !projects.some((p) => p.id === selectedProjectId)) {
        selectedProjectId = projects[0]?.id || null;
      }
      const pIdx = projects.findIndex((p) => p.id === selectedProjectId);
      const proj = projects[pIdx];

      const cardPicker = makeCard('Proje Seç & Yönet');
      cardPicker.append(
        makeSelectField('Düzenlenen Proje', selectedProjectId || '', projects.map((p) => ({
          value: p.id,
          label: `${p.code} — ${p.title} ${p.visible === false ? '(Taslak/Gizli)' : ''}`
        })), (v) => {
          selectedProjectId = v;
          app.navigateTo(`proje/${v}`);
          renderStudioBody();
        }),
        makeBtnRow([
          makeBtn('+ Yeni Proje', 'st-btn is-primary st-btn-sm', () => {
            const num = String(projects.length + 1).padStart(2, '0');
            const newId = ensureUniqueSlug(`proje-${num}`);
            commitSite((s) => {
              s.projects.push({
                id: newId,
                visible: true,
                code: `PROJE ${num}`,
                title: `Yeni Proje ${num}`,
                category: 'Konut Taslağı',
                location: 'Alanya',
                year: '2026',
                area: '~200 m²',
                scale: '1:100 · Etüt',
                defaultSpread: 15,
                handwriting: 'Mekân ve ışık üzerine yeni bir eskiz notu...',
                materialNote: 'Doğal taş, ahşap ve kireç sıva dengesi.',
                summary: 'Yeni proje özeti buraya yazılabilir.',
                specs: [
                  { label: 'konum', value: 'Alanya' },
                  { label: 'yaklaşık alan', value: '200 m²' }
                ],
                moodboard: [
                  { roman: 'I.', name: 'Ana Görünüş', source: 'Bensz 2026', img: 'assets/hero-pavilion.jpg', ar: '4 / 3' },
                  { roman: 'II.', name: 'Doğal Taş', source: 'Doku Örneği', swatch: '#DFD6C7', ar: '4 / 5' }
                ]
              });
            });
            selectedProjectId = newId;
            app.navigateTo(`proje/${newId}`);
            renderStudioBody();
          }),
          proj ? makeBtn('Çoğalt', 'st-btn st-btn-sm', () => {
            const clone = JSON.parse(JSON.stringify(proj));
            clone.id = ensureUniqueSlug(`${proj.id}-kopya`);
            clone.title = `${proj.title} (Kopya)`;
            clone.code = `PROJE ${String(projects.length + 1).padStart(2, '0')}`;
            commitSite((s) => { s.projects.splice(pIdx + 1, 0, clone); });
            selectedProjectId = clone.id;
            app.navigateTo(`proje/${clone.id}`);
            renderStudioBody();
          }) : null,
          proj && pIdx > 0 ? makeBtn('↑', 'st-btn st-btn-sm', () => moveArrayItem((s) => s.projects, pIdx, -1)) : null,
          proj && pIdx < projects.length - 1 ? makeBtn('↓', 'st-btn st-btn-sm', () => moveArrayItem((s) => s.projects, pIdx, 1)) : null,
          proj && projects.length > 1 ? makeBtn('Sil', 'st-btn is-danger st-btn-sm', () => {
            if (!window.confirm(`"${proj.title}" projesini silmek istiyor musunuz?`)) return;
            const deletedId = proj.id;
            commitSite((s) => {
              s.projects.splice(pIdx, 1);
              const fallbackId = s.projects[0]?.id || '';
              s.projectsPage.slots.forEach((sl) => { if (sl.projectId === deletedId) sl.projectId = fallbackId; });
            });
            selectedProjectId = app.getState().projects[0]?.id || null;
            if (selectedProjectId) app.navigateTo(`proje/${selectedProjectId}`);
            renderStudioBody();
          }) : null
        ].filter(Boolean))
      );
      root.append(cardPicker);

      if (!proj) return;

      // Project Fields
      const cardMeta = makeCard('Proje Bilgileri & Metinler');
      cardMeta.append(
        makeCheckboxField('Proje Dizini ve Gezinmede Görünür', proj.visible !== false, (c) => commitSite((s) => { s.projects[pIdx].visible = c; })),
        makeFieldRow([
          makeInputField('Proje Kodu', proj.code, (v) => commitSite((s) => { s.projects[pIdx].code = v; }, `pr-cd-${pIdx}`)),
          makeInputField('Proje Başlığı', proj.title, (v) => commitSite((s) => { s.projects[pIdx].title = v; }, `pr-ti-${pIdx}`))
        ]),
        makeFieldRow([
          makeInputField('Kategori', proj.category, (v) => commitSite((s) => { s.projects[pIdx].category = v; }, `pr-ct-${pIdx}`)),
          makeInputField('Yıl', proj.year, (v) => commitSite((s) => { s.projects[pIdx].year = v; }, `pr-yr-${pIdx}`))
        ]),
        makeFieldRow([
          makeInputField('Konum', proj.location, (v) => commitSite((s) => { s.projects[pIdx].location = v; }, `pr-lc-${pIdx}`)),
          makeInputField('Alan', proj.area, (v) => commitSite((s) => { s.projects[pIdx].area = v; }, `pr-ar-${pIdx}`))
        ]),
        makeFieldRow([
          (() => {
            const slugField = makeInputField('URL Adresi (#proje/...)', proj.id, () => {});
            const inp = slugField.querySelector('input');
            inp.addEventListener('change', () => {
              const clean = ensureUniqueSlug(inp.value, proj.id);
              if (!clean) return;
              inp.value = clean;
              const oldId = proj.id;
              commitSite((s) => {
                s.projects[pIdx].id = clean;
                s.projectsPage.slots.forEach((sl) => { if (sl.projectId === oldId) sl.projectId = clean; });
              });
              selectedProjectId = clean;
              app.navigateTo(`proje/${clean}`, { replaceHistory: true, keepScroll: true });
            });
            return slugField;
          })(),
          makeRangeField('Varsayılan Moodboard Açılımı', proj.defaultSpread ?? 15, 0, 100, 1, '%', (v) => {
            commitSite((s) => { s.projects[pIdx].defaultSpread = v; }, `pr-sp-${pIdx}`);
            const sl = document.getElementById('moodboardSpreadSlider');
            if (sl) { sl.value = String(v); sl.dispatchEvent(new Event('input')); }
          })
        ]),
        makeInputField('El Yazısı Alıntısı (Moodboard Üstü)', proj.handwriting, (v) => commitSite((s) => { s.projects[pIdx].handwriting = v; }, `pr-hw-${pIdx}`)),
        makeTextareaField('Malzeme Notu (Moodboard Altı)', proj.materialNote, (v) => commitSite((s) => { s.projects[pIdx].materialNote = v; }, `pr-mn-${pIdx}`)),
        makeTextareaField('Proje Özeti (NOT Bölümü)', proj.summary, (v) => commitSite((s) => { s.projects[pIdx].summary = v; }, `pr-sm-${pIdx}`)),
        makeImageControl('Izgara Görünümü Özel Kapak (İsteğe Bağlı)', proj.coverImg || '', (ref) => {
          commitSite((s) => { s.projects[pIdx].coverImg = ref; });
          renderStudioBody({ preserveScroll: true });
        }, true)
      );
      root.append(cardMeta);

      // Specs CRUD
      const cardSpecs = makeCard(`Teknik Künye Satırları (${proj.specs.length})`);
      const specList = el('div', 'st-list');
      (proj.specs || []).forEach((sp, sIdx) => {
        const row = el('div', 'st-item');
        row.innerHTML = `<div class="st-item-body"></div>`;
        const b = row.querySelector('.st-item-body');
        b.append(
          makeFieldRow([
            makeInputField('Başlık (ör: konum)', sp.label, (v) => commitSite((s) => { s.projects[pIdx].specs[sIdx].label = v; }, `sp-l-${pIdx}-${sIdx}`)),
            makeInputField('Değer', sp.value, (v) => commitSite((s) => { s.projects[pIdx].specs[sIdx].value = v; }, `sp-v-${pIdx}-${sIdx}`))
          ]),
          makeBtn('Satırı Sil', 'st-btn is-danger st-btn-sm', () => deleteArrayItem((s) => s.projects[pIdx].specs, sIdx))
        );
        specList.append(row);
      });
      cardSpecs.append(specList, makeBtn('+ Künye Satırı Ekle', 'st-btn', () => {
        commitSite((s) => { s.projects[pIdx].specs.push({ label: 'yeni başlık', value: 'değer' }); });
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardSpecs);

      // Moodboard Cards CRUD
      const mbList = el('div', 'st-list');
      const cardMb = makeCard(`Moodboard Kartları (${proj.moodboard.length})`);
      const mbPlacing = app.isMoodboardPlacingMode();

      cardMb.append(
        makeBtnRow([
          makeBtn(mbPlacing ? '✓ Moodboard Yerleşimini Bitir' : '✥ Kartları Kolajda Sürükleyerek Konumlandır', `st-btn ${mbPlacing ? 'is-accent' : ''}`, () => {
            app.setMoodboardPlacingMode(!mbPlacing);
            renderStudioBody({ preserveScroll: true });
          }),
          makeBtn('Romen Rakamla (I, II...)', 'st-btn', () => {
            const romans = ['I.', 'II.', 'III.', 'IV.', 'V.', 'VI.', 'VII.', 'VIII.', 'IX.', 'X.', 'XI.', 'XII.', 'XIII.', 'XIV.', 'XV.', 'XVI.'];
            commitSite((s) => {
              s.projects[pIdx].moodboard.forEach((m, i) => { m.roman = romans[i] || `${i + 1}.`; });
            });
            renderStudioBody({ preserveScroll: true });
          })
        ])
      );

      (proj.moodboard || []).forEach((m, mIdx) => {
        const pose = app.getMoodboardCollagePose(mIdx, proj.moodboard.length, m.pose);
        mbList.append(makeCollapsibleItem(`mb-${pIdx}-${mIdx}`, `${m.roman} ${m.name} (${m.img ? 'Görsel' : 'Renk'})`, m.img || '', (body) => {
          body.append(
            makeFieldRow([
              makeInputField('Romen Rakamı', m.roman, (v) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].roman = v; }, `mb-r-${mIdx}`)),
              makeInputField('Kart Başlığı', m.name, (v) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].name = v; }, `mb-n-${mIdx}`))
            ]),
            makeFieldRow([
              makeInputField('Alt Bilgi / Kaynak', m.source, (v) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].source = v; }, `mb-s-${mIdx}`)),
              makeSelectField('En-Boy Oranı', m.ar || '4 / 5', [
                { value: '16 / 9', label: '16:9 Sinemaskop (Çok Alçak Yatay)' },
                { value: '4 / 5', label: '4:5 Dikey' },
                { value: '4 / 3', label: '4:3 Yatay' },
                { value: '3 / 4', label: '3:4 İnce Dikey' },
                { value: '16 / 10', label: '16:10 Geniş' },
                { value: '1 / 1', label: '1:1 Kare' },
                { value: '4 / 4.4', label: '4:4.4 Plan' }
              ], (v) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].ar = v; }))
            ]),
            makeImageControl('Kart Görseli (Boş bırakılırsa Renk Kartelası olur)', m.img || '', (ref) => {
              commitSite((s) => { s.projects[pIdx].moodboard[mIdx].img = ref; });
              renderStudioBody({ preserveScroll: true });
            }, true),
            makeFieldRow([
              makeColorField('Renk Kartelası (Swatch)', m.swatch || '#DFD6C7', (v) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].swatch = v; }, `mb-sw-${mIdx}`)),
              makeCheckboxField('Teknik Plan (isPlan)', Boolean(m.isPlan), (c) => commitSite((s) => { s.projects[pIdx].moodboard[mIdx].isPlan = c; }))
            ]),
            makeHint('Kolaj (0%) Görünüm Konumu:'),
            makeFieldRow3([
              makeRangeField('X', pose.x, 0, 88, 1, '%', (v) => commitSite((s) => { ensureMbPose(s.projects[pIdx].moodboard[mIdx], mIdx, s.projects[pIdx].moodboard.length).x = v; }, `mbp-x-${mIdx}`)),
              makeRangeField('Y', pose.y, 0, 82, 1, '%', (v) => commitSite((s) => { ensureMbPose(s.projects[pIdx].moodboard[mIdx], mIdx, s.projects[pIdx].moodboard.length).y = v; }, `mbp-y-${mIdx}`)),
              makeRangeField('Genişlik', pose.w, 10, 48, 1, '%', (v) => commitSite((s) => { ensureMbPose(s.projects[pIdx].moodboard[mIdx], mIdx, s.projects[pIdx].moodboard.length).w = v; }, `mbp-w-${mIdx}`))
            ]),
            makeFieldRow([
              makeRangeField('Eğim (Açı)', pose.r, -12, 12, 0.5, '°', (v) => commitSite((s) => { ensureMbPose(s.projects[pIdx].moodboard[mIdx], mIdx, s.projects[pIdx].moodboard.length).r = v; }, `mbp-r-${mIdx}`)),
              makeRangeField('Katman (Z)', pose.z, 1, 20, 1, '', (v) => commitSite((s) => { ensureMbPose(s.projects[pIdx].moodboard[mIdx], mIdx, s.projects[pIdx].moodboard.length).z = v; }, `mbp-z-${mIdx}`))
            ])
          );
        }, {
          onUp: mIdx > 0 ? () => moveArrayItem((s) => s.projects[pIdx].moodboard, mIdx, -1) : null,
          onDown: mIdx < proj.moodboard.length - 1 ? () => moveArrayItem((s) => s.projects[pIdx].moodboard, mIdx, 1) : null,
          onDelete: () => deleteArrayItem((s) => s.projects[pIdx].moodboard, mIdx)
        }));
      });

      cardMb.append(mbList, makeBtnRow([
        makeBtn('+ Görsel Kartı Ekle', 'st-btn is-primary', () => {
          openImagePickerModal((ref, name) => {
            commitSite((s) => {
              const idx = s.projects[pIdx].moodboard.length + 1;
              s.projects[pIdx].moodboard.push({ roman: `${idx}.`, name: name || 'Yeni Görsel', source: 'Bensz 2026', img: ref, ar: '4 / 5' });
            });
            expandedItemKey = `mb-${pIdx}-${app.getState().projects[pIdx].moodboard.length - 1}`;
            renderStudioBody({ preserveScroll: true });
          });
        }),
        makeBtn('+ Renk Kartelası Ekle', 'st-btn', () => {
          commitSite((s) => {
            const idx = s.projects[pIdx].moodboard.length + 1;
            s.projects[pIdx].moodboard.push({ roman: `${idx}.`, name: 'Doğal Taş', source: 'Doku Paleti', swatch: '#DFD6C7', ar: '4 / 5' });
          });
          expandedItemKey = `mb-${pIdx}-${app.getState().projects[pIdx].moodboard.length - 1}`;
          renderStudioBody({ preserveScroll: true });
        })
      ]));
      root.append(cardMb);
    }
  }

  function ensureMbPose(item, idx, total) {
    if (!item.pose) item.pose = Object.assign({}, window.BenszApp.getMoodboardCollagePose(idx, total));
    return item.pose;
  }

  /* ------------------------------------------------------------------------
     8. TAB 5: VISUAL & ATÖLYE
     ------------------------------------------------------------------------ */
  function renderTabVisualAtolye(root) {
    const app = window.BenszApp;
    const st = app.getState();

    root.append(makeSubtabs('visual', [
      { id: 'visual', label: `Visual (${st.visual.spreads.length} Blok)` },
      { id: 'atolye', label: `Atölye (${st.atolye.drawings.length} Çizim)` }
    ]));

    if (subTab.visual === 'visual') {
      const v = st.visual;
      const cardHead = makeCard('Visual Sayfa Başlığı');
      cardHead.append(
        makeInputField('Başlık', v.title, (val) => commitSite((s) => { s.visual.title = val; }, 'vis-t')),
        makeTextareaField('Alt Açıklama', v.subtitle, (val) => commitSite((s) => { s.visual.subtitle = val; }, 'vis-s'))
      );
      root.append(cardHead);

      const cardSp = makeCard('5 Karelik Editoryal Bloklar');
      const list = el('div', 'st-list');
      (v.spreads || []).forEach((sp, sIdx) => {
        list.append(makeCollapsibleItem(`vs-${sIdx}`, `${sp.pageLabel} — ${sp.date}`, sp.large?.src, (body) => {
          body.append(
            makeFieldRow([
              makeInputField('Sol Üst Etiket', sp.pageLabel, (val) => commitSite((s) => { s.visual.spreads[sIdx].pageLabel = val; }, `vs-pl-${sIdx}`)),
              makeInputField('Sağ Üst Seri', sp.seriesLabel, (val) => commitSite((s) => { s.visual.spreads[sIdx].seriesLabel = val; }, `vs-sl-${sIdx}`))
            ]),
            makeFieldRow([
              makeInputField('Tarih / Tema Notu', sp.date, (val) => commitSite((s) => { s.visual.spreads[sIdx].date = val; }, `vs-dt-${sIdx}`)),
              makeSelectField('Ayna Yönü', sp.mirror || 'auto', [
                { value: 'auto', label: 'Otomatik Sırayla Tersle' },
                { value: 'normal', label: 'Büyük Kare Solda' },
                { value: 'mirrored', label: 'Büyük Kare Sağda' }
              ], (val) => commitSite((s) => { s.visual.spreads[sIdx].mirror = val; }))
            ]),
            makeTextareaField('Alıntı / Not', sp.quote, (val) => commitSite((s) => { s.visual.spreads[sIdx].quote = val; }, `vs-qt-${sIdx}`)),
            makeFieldRow([
              makeInputField('Blok Alt Sol', sp.footerLeft || 'BENSZ MİMARLIK', (val) => commitSite((s) => { s.visual.spreads[sIdx].footerLeft = val; }, `vs-fl-${sIdx}`)),
              makeInputField('Blok Alt Sağ', sp.footerRight || 'ALANYA · 2026', (val) => commitSite((s) => { s.visual.spreads[sIdx].footerRight = val; }, `vs-fr-${sIdx}`))
            ]),
            makeImageControl('Büyük Ana Görsel', sp.large?.src, (ref) => {
              commitSite((s) => { s.visual.spreads[sIdx].large.src = ref; });
              renderStudioBody({ preserveScroll: true });
            }),
            makeFieldRow([
              makeInputField('Büyük Görsel Alt Metni', sp.large?.alt, (val) => commitSite((s) => { s.visual.spreads[sIdx].large.alt = val; }, `vs-la-${sIdx}`)),
              makeCheckboxField('Teknik Plan (isPlan)', Boolean(sp.large?.isPlan), (c) => commitSite((s) => { s.visual.spreads[sIdx].large.isPlan = c; }))
            ])
          );
          (sp.small || []).forEach((sm, smIdx) => {
            body.append(
              makeHint(`Küçük Kare ${smIdx + 1}:`),
              makeImageControl(`Görsel #${smIdx + 1}`, sm.src, (ref) => {
                commitSite((s) => { s.visual.spreads[sIdx].small[smIdx].src = ref; });
                renderStudioBody({ preserveScroll: true });
              }),
              makeFieldRow3([
                makeInputField('Alt Metin', sm.alt, (val) => commitSite((s) => { s.visual.spreads[sIdx].small[smIdx].alt = val; }, `vs-sma-${sIdx}-${smIdx}`)),
                makeSelectField('Oran', sm.cls || 'v-sq', [
                  { value: 'v-tall', label: 'Dikey (v-tall)' },
                  { value: 'v-sq', label: 'Kare (v-sq)' },
                  { value: 'v-wide', label: 'Geniş (v-wide)' },
                  { value: 'v-med', label: 'Orta (v-med)' }
                ], (val) => commitSite((s) => { s.visual.spreads[sIdx].small[smIdx].cls = val; })),
                makeCheckboxField('Plan', Boolean(sm.isPlan), (c) => commitSite((s) => { s.visual.spreads[sIdx].small[smIdx].isPlan = c; }))
              ])
            );
          });
        }, {
          onUp: sIdx > 0 ? () => moveArrayItem((s) => s.visual.spreads, sIdx, -1) : null,
          onDown: sIdx < v.spreads.length - 1 ? () => moveArrayItem((s) => s.visual.spreads, sIdx, 1) : null,
          onDelete: v.spreads.length > 1 ? () => deleteArrayItem((s) => s.visual.spreads, sIdx) : null
        }));
      });

      cardSp.append(list, makeBtn('+ Yeni 5 Karelik Blok Ekle', 'st-btn is-primary', () => {
        const nextNum = v.spreads.length + 1;
        commitSite((s) => {
          s.visual.spreads.push({
            id: 'vs-' + Date.now(),
            pageLabel: `Page ${nextNum}`,
            seriesLabel: s.site.signatureWord || 'BENSZ',
            date: '2026 · Yeni Seri',
            quote: '“Yeni mekânsal ışık ve doku etüdü.”',
            footerLeft: 'BENSZ MİMARLIK',
            footerRight: 'ALANYA · 2026',
            mirror: 'auto',
            large: { src: 'assets/hero-pavilion.jpg', alt: 'Ana Kare', isPlan: false },
            small: [
              { src: 'assets/project-aegean-courtyard.jpg', alt: 'Kare 1', cls: 'v-tall', isPlan: false },
              { src: 'assets/project-atelier-interior.jpg', alt: 'Kare 2', cls: 'v-sq', isPlan: false },
              { src: 'assets/project-bosphorus-villa.jpg', alt: 'Kare 3', cls: 'v-wide', isPlan: false },
              { src: 'assets/draft-kaleici-interior.jpg', alt: 'Kare 4', cls: 'v-med', isPlan: false }
            ]
          });
        });
        expandedItemKey = `vs-${app.getState().visual.spreads.length - 1}`;
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardSp);
    } else {
      // ATÖLYE STRIP
      const at = st.atolye;
      const cardHead = makeCard('Atölye Sayfa Başlığı');
      cardHead.append(
        makeInputField('Başlık', at.title, (val) => commitSite((s) => { s.atolye.title = val; }, 'at-t')),
        makeTextareaField('Alt Açıklama', at.subtitle, (val) => commitSite((s) => { s.atolye.subtitle = val; }, 'at-s'))
      );
      root.append(cardHead);

      const cardDraw = makeCard(`Yatay Eskiz Şeridi (${at.drawings.length})`);
      const list = el('div', 'st-list');
      (at.drawings || []).forEach((dr, idx) => {
        list.append(makeCollapsibleItem(`at-${idx}`, `• ${dr.label}`, dr.src, (body) => {
          body.append(
            makeImageControl('Eskiz / Çizim Görseli', dr.src, (ref) => {
              commitSite((s) => { s.atolye.drawings[idx].src = ref; });
              renderStudioBody({ preserveScroll: true });
            }),
            makeFieldRow([
              makeInputField('Üst Etiket', dr.label, (val) => commitSite((s) => { s.atolye.drawings[idx].label = val; }, `at-l-${idx}`)),
              makeSelectField('Kare Boyutu (Ritim)', dr.heightClass || 'h-med', [
                { value: 'h-cine', label: 'Çok Alçak Yatay — 16:9 Sinemaskop (h-cine)' },
                { value: 'h-short', label: 'Alçak Yatay (h-short)' },
                { value: 'h-med', label: 'Orta (h-med)' },
                { value: 'h-tall', label: 'Yüksek (h-tall)' },
                { value: 'h-xtall', label: 'Çok Yüksek Pafta (h-xtall)' }
              ], (val) => commitSite((s) => { s.atolye.drawings[idx].heightClass = val; }))
            ]),
            makeTextareaField('Açıklama (Lightbox)', dr.caption, (val) => commitSite((s) => { s.atolye.drawings[idx].caption = val; }, `at-c-${idx}`)),
            makeCheckboxField('Teknik Plan Çerçevesi (contain)', Boolean(dr.isPlan), (c) => commitSite((s) => { s.atolye.drawings[idx].isPlan = c; }))
          );
        }, {
          onUp: idx > 0 ? () => moveArrayItem((s) => s.atolye.drawings, idx, -1) : null,
          onDown: idx < at.drawings.length - 1 ? () => moveArrayItem((s) => s.atolye.drawings, idx, 1) : null,
          onDelete: () => deleteArrayItem((s) => s.atolye.drawings, idx)
        }));
      });

      cardDraw.append(list, makeBtn('+ Atölyeye Yeni Çizim Ekle', 'st-btn is-primary', () => {
        openImagePickerModal((ref, name) => {
          commitSite((s) => {
            s.atolye.drawings.push({
              id: 'at-' + Date.now(),
              label: name || 'Yeni Eskiz',
              src: ref,
              heightClass: 'h-med',
              isPlan: false,
              caption: ''
            });
          });
          expandedItemKey = `at-${app.getState().atolye.drawings.length - 1}`;
          renderStudioBody({ preserveScroll: true });
        });
      }));
      root.append(cardDraw);
    }
  }

  /* ------------------------------------------------------------------------
     9. TAB 6: HAKKINDA, İLETİŞİM & GELEN TALEPLER
     ------------------------------------------------------------------------ */
  function renderTabHakkindaIletisim(root) {
    const app = window.BenszApp;
    const st = app.getState();
    const unread = app.getInquiries().filter((i) => !i.read).length;

    root.append(makeSubtabs('hakkinda', [
      { id: 'about', label: 'Hakkında' },
      { id: 'contact', label: 'Ön Görüşme' },
      { id: 'talepler', label: `Gelen Talepler (${app.getInquiries().length})${unread ? ' •' : ''}` }
    ]));

    if (subTab.hakkinda === 'about') {
      const ab = st.about;
      const cardIntro = makeCard('Stüdyo Tanıtımı & Portre');
      cardIntro.append(
        makeInputField('Üst Etiket', ab.microLabel, (v) => commitSite((s) => { s.about.microLabel = v; }, 'ab-ml')),
        makeTextareaField('Ana Manşet', ab.headline, (v) => commitSite((s) => { s.about.headline = v; }, 'ab-hl')),
        makeImageControl('Sağ Yan Görsel', ab.portraitSrc, (ref) => {
          commitSite((s) => { s.about.portraitSrc = ref; });
          renderStudioBody({ preserveScroll: true });
        }),
        makeFieldRow([
          makeInputField('Görsel Alt Açıklaması', ab.portraitAlt, (v) => commitSite((s) => { s.about.portraitAlt = v; }, 'ab-pa')),
          makeCheckboxField('Teknik Plan (isPlan)', Boolean(ab.portraitIsPlan), (c) => commitSite((s) => { s.about.portraitIsPlan = c; }))
        ])
      );
      const pList = el('div', 'st-list');
      (ab.paragraphs || []).forEach((p, idx) => {
        const box = el('div', 'st-item');
        box.innerHTML = '<div class="st-item-body"></div>';
        const b = box.querySelector('.st-item-body');
        b.append(
          makeTextareaField(`Paragraf ${idx + 1}`, p, (v) => commitSite((s) => { s.about.paragraphs[idx] = v; }, `ab-p-${idx}`)),
          ab.paragraphs.length > 1 ? makeBtn('Paragrafı Sil', 'st-btn is-danger st-btn-sm', () => deleteArrayItem((s) => s.about.paragraphs, idx)) : document.createTextNode('')
        );
        pList.append(box);
      });
      cardIntro.append(pList, makeBtn('+ Yeni Paragraf Ekle', 'st-btn', () => {
        commitSite((s) => { s.about.paragraphs.push('Yeni açıklama paragrafı...'); });
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardIntro);

      // Materials CRUD
      const cardMat = makeCard('Malzeme Paleti Bölümü');
      cardMat.append(
        makeCheckboxField('Malzeme Paleti bölümünü göster', ab.showMaterials !== false, (c) => commitSite((s) => { s.about.showMaterials = c; })),
        makeFieldRow([
          makeInputField('Bölüm Başlığı', ab.materialsTitle, (v) => commitSite((s) => { s.about.materialsTitle = v; }, 'ab-mt')),
          makeInputField('Alt Yazı', ab.materialsSubtitle, (v) => commitSite((s) => { s.about.materialsSubtitle = v; }, 'ab-ms'))
        ])
      );
      const matList = el('div', 'st-list');
      (ab.materials || []).forEach((mat, idx) => {
        matList.append(makeCollapsibleItem(`mat-${idx}`, `${mat.name} (${mat.code})`, mat.textureSrc || '', (body) => {
          body.append(
            makeFieldRow([
              makeInputField('Malzeme Adı', mat.name, (v) => commitSite((s) => { s.about.materials[idx].name = v; }, `mt-n-${idx}`)),
              makeColorField('Renk Kodu', mat.code || '#DFD6C7', (v) => commitSite((s) => { s.about.materials[idx].code = v; }, `mt-c-${idx}`))
            ]),
            makeTextareaField('Açıklama', mat.desc, (v) => commitSite((s) => { s.about.materials[idx].desc = v; }, `mt-d-${idx}`)),
            makeImageControl('Doku Fotoğrafı (İsteğe Bağlı)', mat.textureSrc || '', (ref) => {
              commitSite((s) => { s.about.materials[idx].textureSrc = ref; });
              renderStudioBody({ preserveScroll: true });
            }, true)
          );
        }, {
          onUp: idx > 0 ? () => moveArrayItem((s) => s.about.materials, idx, -1) : null,
          onDown: idx < ab.materials.length - 1 ? () => moveArrayItem((s) => s.about.materials, idx, 1) : null,
          onDelete: () => deleteArrayItem((s) => s.about.materials, idx)
        }));
      });
      cardMat.append(matList, makeBtn('+ Malzeme Kartı Ekle', 'st-btn', () => {
        commitSite((s) => { s.about.materials.push({ name: 'Yeni Yüzey', code: '#DFD6C7', desc: 'Malzeme açıklaması.', textureSrc: '' }); });
        expandedItemKey = `mat-${app.getState().about.materials.length - 1}`;
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardMat);

      // Process Steps CRUD
      const cardProc = makeCard('Çalışma Süreci Adımları');
      cardProc.append(
        makeCheckboxField('Süreç bölümünü göster', ab.showProcess !== false, (c) => commitSite((s) => { s.about.showProcess = c; })),
        makeFieldRow([
          makeInputField('Bölüm Başlığı', ab.processTitle, (v) => commitSite((s) => { s.about.processTitle = v; }, 'ab-pt')),
          makeInputField('Alt Yazı', ab.processSubtitle, (v) => commitSite((s) => { s.about.processSubtitle = v; }, 'ab-ps'))
        ])
      );
      const prList = el('div', 'st-list');
      (ab.process || []).forEach((step, idx) => {
        prList.append(makeCollapsibleItem(`pr-${idx}`, `${step.step} — ${step.title}`, '', (body) => {
          body.append(
            makeFieldRow([
              makeInputField('Numara (01)', step.step, (v) => commitSite((s) => { s.about.process[idx].step = v; }, `ps-s-${idx}`)),
              makeInputField('Aşama Adı', step.title, (v) => commitSite((s) => { s.about.process[idx].title = v; }, `ps-t-${idx}`))
            ]),
            makeTextareaField('Açıklama', step.desc, (v) => commitSite((s) => { s.about.process[idx].desc = v; }, `ps-d-${idx}`))
          );
        }, {
          onUp: idx > 0 ? () => moveArrayItem((s) => s.about.process, idx, -1) : null,
          onDown: idx < ab.process.length - 1 ? () => moveArrayItem((s) => s.about.process, idx, 1) : null,
          onDelete: () => deleteArrayItem((s) => s.about.process, idx)
        }));
      });
      cardProc.append(prList, makeBtn('+ Süreç Adımı Ekle', 'st-btn', () => {
        commitSite((s) => {
          const n = String(s.about.process.length + 1).padStart(2, '0');
          s.about.process.push({ step: n, title: 'Yeni Aşama', desc: 'Aşama detayı.' });
        });
        expandedItemKey = `pr-${app.getState().about.process.length - 1}`;
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardProc);
    } else if (subTab.hakkinda === 'contact') {
      const c = st.contact;
      const cardInfo = makeCard('İletişim Metinleri & Bilgileri');
      cardInfo.append(
        makeInputField('Üst Etiket', c.microLabel, (v) => commitSite((s) => { s.contact.microLabel = v; }, 'ct-ml')),
        makeInputField('Başlık', c.headline, (v) => commitSite((s) => { s.contact.headline = v; }, 'ct-hl')),
        makeTextareaField('Açıklama', c.body, (v) => commitSite((s) => { s.contact.body = v; }, 'ct-bd'))
      );

      const metaList = el('div', 'st-list');
      (c.metaItems || []).forEach((m, idx) => {
        metaList.append(makeCollapsibleItem(`cm-${idx}`, `${m.label}: ${m.value}`, '', (body) => {
          body.append(
            makeFieldRow([
              makeInputField('Etiket (ör: konum, telefon)', m.label, (v) => commitSite((s) => { s.contact.metaItems[idx].label = v; }, `cm-l-${idx}`)),
              makeInputField('Değer', m.value, (v) => commitSite((s) => { s.contact.metaItems[idx].value = v; }, `cm-v-${idx}`))
            ]),
            makeInputField('Bağlantı (isteğe bağlı: mailto:..., tel:..., https:...)', m.href || '', (v) => commitSite((s) => { s.contact.metaItems[idx].href = v; }, `cm-h-${idx}`))
          );
        }, {
          onDelete: () => deleteArrayItem((s) => s.contact.metaItems, idx)
        }));
      });
      cardInfo.append(metaList, makeBtn('+ İletişim Satırı Ekle', 'st-btn', () => {
        commitSite((s) => { s.contact.metaItems.push({ label: 'instagram', value: '@benszmimarlik', href: 'https://instagram.com' }); });
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardInfo);

      const deliveryMode = c.deliveryMode || 'mailto';
      const recipient = String(c.recipientEmail || '').trim();
      const endpoint = String(c.endpointUrl || '').trim();
      let deliveryWarn = '';
      if (deliveryMode === 'local') {
        deliveryWarn = 'Uyarı: Yerel Gelen Kutusu talepleri yalnızca bu tarayıcıya kaydeder. Herkese açık sitede ziyaretçilerin form mesajları size ulaşmaz. Ziyaretçilerden talep almak için "E-posta Uygulamasını Aç (mailto:)" veya Formspree / Web3Forms kullanın.';
      } else if (deliveryMode === 'mailto') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) deliveryWarn = 'Uyarı: Alıcı e-posta adresi boş veya geçersiz. Bu haliyle mailto formu çalışmaz.';
      } else if (deliveryMode === 'formspree') {
        if (!/^https:\/\/(?:formspree\.io|formspree\.com)\/f\/[A-Za-z0-9_-]+/i.test(endpoint)) deliveryWarn = 'Uyarı: Formspree form adresi boş veya geçersiz (https://formspree.io/f/... biçiminde olmalı). Bu haliyle yayınlanan sitede form gönderilemez.';
      } else if (deliveryMode === 'web3forms') {
        if (endpoint.length < 8) deliveryWarn = 'Uyarı: Web3Forms erişim anahtarı boş veya geçersiz. Bu haliyle yayınlanan sitede form gönderilemez.';
      }
      const cardDel = makeCard('Form Gönderim Yöntemi & E-posta Entegrasyonu');
      cardDel.append(
        makeSelectField('Form Nasıl İletilsin?', deliveryMode, [
          { value: 'mailto', label: 'E-posta Uygulamasını Aç (mailto: — önerilen, kurulum gerektirmez)' },
          { value: 'formspree', label: 'Formspree E-posta Endpoint (sunucudan otomatik teslim)' },
          { value: 'web3forms', label: 'Web3Forms Access Key (sunucudan otomatik teslim)' },
          { value: 'local', label: 'Yerel Gelen Kutusu (yalnızca bu tarayıcı — ziyaretçilerden veri gelmez)' }
        ], (v) => {
          commitSite((s) => { s.contact.deliveryMode = v; });
          renderStudioBody({ preserveScroll: true });
        }),
        (deliveryMode === 'formspree' || deliveryMode === 'web3forms')
          ? makeInputField(deliveryMode === 'formspree' ? 'Formspree Form URL (https://formspree.io/f/...)' : 'Web3Forms Access Key', c.endpointUrl || '', (v) => commitSite((s) => { s.contact.endpointUrl = v; }, 'ct-ep'))
          : document.createTextNode(''),
        deliveryMode === 'mailto'
          ? makeInputField('Alıcı E-posta Adresi', c.recipientEmail || '', (v) => commitSite((s) => { s.contact.recipientEmail = v; }, 'ct-rec'))
          : document.createTextNode(''),
        makeHint('mailto: ziyaretçinin kendi e-posta uygulamasını hazır mesajla açar; form doğrudan sunucuya veri göndermez. Formspree / Web3Forms seçildiğinde mesajlar hem e-posta ile stüdyoya iletilir hem de bu tarayıcıdaki Gelen Talepler kutusuna kaydedilir. Gönderim başarısız olursa ziyaretçiye hata gösterilir ve form bilgileri silinmez.')
      );
      if (deliveryWarn) {
        const warn = el('p', 'st-warn-box');
        warn.textContent = deliveryWarn;
        cardDel.append(warn);
      }
      root.append(cardDel);

      const L = c.labels || {};
      const cardForm = makeCard('Form Alan Etiketleri & Çalışma Kapsamı Seçenekleri');
      cardForm.append(
        makeFieldRow([
          makeInputField('Ad Soyad Etiketi', L.name, (v) => commitSite((s) => { s.contact.labels.name = v; }, 'fl-n')),
          makeInputField('E-posta Etiketi', L.email, (v) => commitSite((s) => { s.contact.labels.email = v; }, 'fl-e'))
        ]),
        makeFieldRow([
          makeInputField('Kapsam Etiketi', L.scope, (v) => commitSite((s) => { s.contact.labels.scope = v; }, 'fl-s')),
          makeInputField('Alan & Bölge Etiketi', L.area, (v) => commitSite((s) => { s.contact.labels.area = v; }, 'fl-a'))
        ]),
        makeFieldRow([
          makeInputField('Mesaj Etiketi', L.message, (v) => commitSite((s) => { s.contact.labels.message = v; }, 'fl-m')),
          makeInputField('Gönder Düğmesi Yazısı', L.submit, (v) => commitSite((s) => { s.contact.labels.submit = v; }, 'fl-sub'))
        ]),
        makeTextareaField('Başarılı Gönderim Mesajı ({name}, {email}, {scope})', L.successTemplate, (v) => commitSite((s) => { s.contact.labels.successTemplate = v; }, 'fl-suc')),
        makeHint('Çalışma Kapsamı Açılır Liste Seçenekleri:')
      );
      const optList = el('div', 'st-list');
      (c.scopeOptions || []).forEach((opt, idx) => {
        const box = el('div', 'st-item');
        box.innerHTML = '<div class="st-item-body"></div>';
        const b = box.querySelector('.st-item-body');
        b.append(
          makeFieldRow([
            makeInputField('Seçenek Etiketi', opt.label, (v) => commitSite((s) => { s.contact.scopeOptions[idx].label = v; }, `so-l-${idx}`)),
            makeBtn('Sil', 'st-btn is-danger st-btn-sm', () => deleteArrayItem((s) => s.contact.scopeOptions, idx))
          ])
        );
        optList.append(box);
      });
      cardForm.append(optList, makeBtn('+ Kapsam Seçeneği Ekle', 'st-btn', () => {
        commitSite((s) => { s.contact.scopeOptions.push({ value: 'secenek-' + Date.now(), label: 'Yeni Çalışma Türü' }); });
        renderStudioBody({ preserveScroll: true });
      }));
      root.append(cardForm);
    } else {
      // INBOX (GELEN TALEPLER)
      const list = app.getInquiries();
      const cardInq = makeCard(`Gelen Ön Görüşme Talepleri (${list.length})`);
      if (list.length) {
        cardInq.append(makeBtnRow([
          makeBtn('CSV Olarak İndir', 'st-btn st-btn-sm', () => exportInquiriesCsv(list)),
          makeBtn('Tümünü Okundu İşaretle', 'st-btn st-btn-sm', async () => {
            const next = list.map((i) => Object.assign({}, i, { read: true }));
            await app.setInquiries(next);
            renderStudioBody({ preserveScroll: true });
          }),
          makeBtn('Kutuyu Temizle', 'st-btn is-danger st-btn-sm', async () => {
            if (!window.confirm('Tüm gelen mesaj kayıtlarını silmek istiyor musunuz?')) return;
            await app.setInquiries([]);
            renderStudioBody();
          })
        ]));
      }

      if (!list.length) {
        cardInq.append(makeHint('Henüz gelen ön görüşme talebi yok. "Ön Görüşme" sayfasından gönderilen formlar burada listelenir.'));
      } else {
        list.forEach((item, idx) => {
          const card = el('div', `st-inq-card ${item.read ? 'is-read' : ''}`);
          const dt = new Date(item.createdAt).toLocaleString('tr-TR');
          card.innerHTML = `
            <div class="st-card-head">
              <strong>${app.escapeHtml(item.name)} · <a href="mailto:${app.escapeHtml(item.email)}" style="text-decoration:underline">${app.escapeHtml(item.email)}</a></strong>
              <span class="st-hint">${dt}</span>
            </div>
            <div class="st-hint"><strong>${app.escapeHtml(item.scope || '')}</strong>${item.area ? ' · ' + app.escapeHtml(item.area) : ''}</div>
            <p style="margin:0.25rem 0;">${app.escapeHtml(item.message)}</p>
          `;
          const actRow = makeBtnRow([
            makeBtn(item.read ? 'Okunmadı Yap' : 'Okundu İşaretle', 'st-btn st-btn-sm', async () => {
              const next = list.slice();
              next[idx] = Object.assign({}, item, { read: !item.read });
              await app.setInquiries(next);
              renderStudioBody({ preserveScroll: true });
            }),
            makeBtn('Sil', 'st-btn is-danger st-btn-sm', async () => {
              const next = list.slice();
              next.splice(idx, 1);
              await app.setInquiries(next);
              renderStudioBody({ preserveScroll: true });
            })
          ]);
          card.append(actRow);
          cardInq.append(card);
        });
      }
      root.append(cardInq);
    }
  }

  /* ------------------------------------------------------------------------
     10. TAB 7: MEDYA, YAYIN & GÜVENLİK
     ------------------------------------------------------------------------ */
  function renderTabMedyaYayin(root) {
    const app = window.BenszApp;
    const stats = app.getStorageStats();
    const st = app.getState();

    root.append(makeSubtabs('medya', [
      { id: 'yayin', label: 'Yayınla & Yedekle' },
      { id: 'havuz', label: `Medya Havuzu (${stats.mediaCount})` },
      { id: 'guvenlik', label: 'Erişim & Güvenlik' }
    ]));

    if (subTab.medya === 'yayin') {
      /* --- Tek tıkla yayın: özel stüdyo sunucusu (npm run studio) ---
         Değişiklikler doğrulanır, yayin/ paketi derlenir ve GitHub deposuna
         kaydedilir (commit + push). GitHub Actions herkese açık siteyi yayınlar.
         Yönetim kodu, kapı ve düzenleme araçları yayın paketine hiçbir zaman girmez. */
      const cardLocal = makeCard('Yayına Kaydet — Tek Tıkla');
      const localStatus = el('p', 'st-hint');
      localStatus.textContent = 'Yerel yayın sunucusu denetleniyor…';
      let localReady = false;
      const localPublishBtn = makeBtn('Yayına Kaydet ve GitHub\'a Gönder', 'st-btn is-primary', async () => {
        if (!localReady) {
          localStatus.textContent = 'Yerel yayın sunucusu yok. Kök klasörde "npm run studio" çalıştırıp http://localhost:8788 adresinden açın; alternatif için aşağıdaki GitHub anahtarı yöntemine bakın.';
          return;
        }
        localPublishBtn.disabled = true;
        localSyncBtn.disabled = true;
        isPublishingLocal = true;
        localPublishNotice = 'Kaydediliyor: yayın paketi derleniyor, doğrulanıyor ve GitHub\'a gönderiliyor…';
        localStatus.textContent = localPublishNotice;
        try {
          const res = await app.publishViaLocalServer();
          localPublishNotice = (res && res.unchanged)
            ? 'Yayındaki sürüm zaten güncel — gönderilecek yeni değişiklik yok.'
            : 'Yayına kaydedildi ✓ Commit: ' + String((res && res.commit) || '').slice(0, 7) + ' — GitHub Pages 1-2 dakika içinde güncellenir.';
        } catch (err) {
          localPublishNotice = 'Yayınlanamadı: ' + (err?.message || err);
        } finally {
          isPublishingLocal = false;
        }
        // Panel, state-changed olayıyla yeniden çizildiği için sonucu kalıcı not olarak göster
        renderStudioBody({ preserveScroll: true });
      });
      const localSyncBtn = makeBtn('GitHub\'daki Son Yayını Bu Bilgisayara Çek', 'st-btn', async () => {
        if (!localReady) return;
        localPublishBtn.disabled = true;
        localSyncBtn.disabled = true;
        localStatus.textContent = 'GitHub\'dan çekiliyor…';
        try {
          const res = await app.syncFromLocalServer();
          localStatus.textContent = 'Güncellendi — sayfa yenileniyor…';
          window.setTimeout(() => window.location.reload(), 600);
        } catch (err) {
          localStatus.textContent = 'Çekilemedi: ' + (err?.message || err);
          localPublishBtn.disabled = false;
          localSyncBtn.disabled = false;
        }
      });
      localPublishBtn.hidden = true;
      localSyncBtn.hidden = true;
      cardLocal.append(
        makeHint('Stüdyoda yaptığınız tüm özelleştirmeler (tema, renk, yazı, görsel, proje, menü, form...) tek tıkla GitHub deposuna kaydedilir ve herkese açık site 1-2 dakika içinde güncellenir. Kayıt sırasında önce yayın paketi derlenir, ardından sızıntı/SEO/boyut denetimi çalışır; hata olursa yayın geri alınır. Yönetim paneli, düzenleme araçları ve bu düğmeler herkese açık yayına hiç girmez.'),
        makeBtnRow([localPublishBtn, localSyncBtn]),
        localStatus
      );
      root.append(cardLocal);
      (async () => {
        let info = null;
        try { info = app.getLocalStudioStatus ? await app.getLocalStudioStatus() : null; } catch (_) { info = null; }
        if (!localStatus.isConnected) return; // panel bu arada yeniden çizildiyse eski DOM'u güncelleme
        if (info && info.ok) {
          localReady = true;
          localPublishBtn.hidden = false;
          localPublishBtn.disabled = false;
          localSyncBtn.hidden = false;
          localSyncBtn.disabled = false;
          if (localPublishNotice) {
            localStatus.textContent = localPublishNotice;
            return;
          }
          localStatus.textContent = 'Hazır: ' + String(info.remote || 'GitHub deposu') + ' (' + String(info.branch || 'main') + ')' + (info.pendingChanges ? ' · yayin/ klasöründe henüz gönderilmemiş değişiklik var' : '') + '. Değişiklikleriniz "Yayına Kaydet" ile depoya işlenir.';
        } else {
          localStatus.textContent = 'Yerel yayın sunucusu bulunamadı (file:// ya da düz sunucu). Tek tıkla yayın için kök klasörde "npm run studio" çalıştırıp http://localhost:8788 adresini açın. Alternatif: aşağıdaki GitHub anahtarı yöntemi veya elle indirme.';
        }
      })();

      const cardPub = makeCard('Elle Yayınlama & Yedek (İsteğe Bağlı)');
      const cCfg = st.contact || {};
      const cMode = cCfg.deliveryMode || 'mailto';
      const cEndpoint = String(cCfg.endpointUrl || '').trim();
      const cRecipient = String(cCfg.recipientEmail || '').trim();
      const publishWarnings = [];
      if (cMode === 'local') {
        publishWarnings.push('Ön görüşme formu "Yerel Gelen Kutusu" modunda. Bu modda ziyaretçilerin talepleri yalnızca kendi tarayıcılarına yazılır ve size ulaşmaz.');
      } else if (cMode === 'mailto' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cRecipient)) {
        publishWarnings.push('Ön görüşme formu mailto modunda ancak alıcı e-posta adresi geçersiz.');
      } else if (cMode === 'formspree' && !/^https:\/\/(?:formspree\.io|formspree\.com)\/f\/[A-Za-z0-9_-]+/i.test(cEndpoint)) {
        publishWarnings.push('Formspree form adresi boş veya geçersiz; yayınlanan sitede ön görüşme formu gönderilemez.');
      } else if (cMode === 'web3forms' && cEndpoint.length < 8) {
        publishWarnings.push('Web3Forms erişim anahtarı boş veya geçersiz; yayınlanan sitede ön görüşme formu gönderilemez.');
      }
      cardPub.append(
        makeHint(`Yaptığınız tüm değişiklikler bu tarayıcıda taslak olarak güvende (${app.formatBytes(stats.totalBytes)}). Normalde yukarıdaki "Yayına Kaydet" düğmesini kullanın; bu bölüm yedek almak veya elle yayınlamak içindir.`),
        makeBtn('1. site-data.js Kaydet / İndir (yayin/site-data.js)', 'st-btn', () => app.saveOrDownloadSiteDataJs()),
        makeHint('Kaydedilen veya indirilen "site-data.js" dosyasını proje klasörünüzdeki yayin/site-data.js dosyasının üzerine yazın. Yayın paketinde stüdyo, düzenleme araçları ve yönetici girişi bulunmaz; ziyaretçiler sitenizi yalnızca gezer.'),
        makeHint('2. Proje klasöründe "npm run build" komutunu çalıştırın. Bu komut yayin/site-data.js dosyanızı koruyarak HTML meta etiketlerini, proje sayfalarını, sitemap.xml, robots.txt, 404 sayfasını, güvenlik başlıklarını ve optimize görselleri yeniden üretir.'),
        makeBtn('3. yayin/index.html Önizlemesini Aç', 'st-btn', () => window.open('yayin/index.html', '_blank', 'noopener')),
        makeHint('Yayın paketini kendi tarayıcınızda kontrol etmek için önizlemeyi açabilirsiniz. Canlıya alma adımları için YONETIM_VE_YAYIN.md ve RAPOR_VE_YAYIN_KILAVUZU.md dosyalarına bakın; yönetim klasörünü (kök dizini) sunucuya yüklemeyin.')
      );
      if (publishWarnings.length) {
        const warn = el('p', 'st-warn-box');
        warn.textContent = 'Yayın öncesi uyarı: ' + publishWarnings.join(' ');
        cardPub.prepend(warn);
      }
      root.append(cardPub);

      /* GitHub Pages'e tek tıkla yayın — yalnızca site sahibi (token bu tarayıcıda saklanır) */
      const ghCfg = app.getGitHubPublishConfig ? app.getGitHubPublishConfig() : { owner: 'lord1453-cloud', repo: 'bensz-mimarlik', branch: 'main', token: '', hasToken: false };
      let ghOwner = ghCfg.owner;
      let ghRepo = ghCfg.repo;
      let ghBranch = ghCfg.branch;
      let ghToken = '';
      let ghHasToken = Boolean(ghCfg.hasToken);
      const cardGh = makeCard('GitHub Pages\'e Yayınla — Erişim Anahtarı Yöntemi (Alternatif)');
      const ghTokenField = makeInputField('GitHub Erişim Anahtarı — Fine-grained PAT (yalnızca bu tarayıcıda saklanır)', '', (v) => { ghToken = v; });
      const ghTokenInput = ghTokenField.querySelector('input');
      if (ghTokenInput) {
        ghTokenInput.type = 'password';
        ghTokenInput.autocomplete = 'off';
        ghTokenInput.spellcheck = false;
        ghTokenInput.placeholder = ghHasToken ? 'Kayıtlı anahtar var — değiştirmek için yenisini yapıştırın' : 'github_pat_... (Contents: Read and write)';
      }
      const ghStatus = el('p', 'st-hint');
      ghStatus.textContent = 'Yayınla düğmesi yayin/site-data.js dosyasını GitHub deposuna işler; GitHub Actions yayin/ klasörünü GitHub Pages\'e dağıtır. Anahtar yalnızca sizin tarayıcınızda kalır; siteye, yayın paketine ve depoya asla yazılmaz.';
      const ghPublishBtn = makeBtn('GitHub\'a Yayınla (site-data.js)', 'st-btn is-primary', async () => {
        const current = app.getGitHubPublishConfig ? app.getGitHubPublishConfig() : { token: '' };
        const tokenToUse = ghToken.trim() || current.token || '';
        if (!tokenToUse) { ghStatus.textContent = 'Önce GitHub erişim anahtarını yapıştırıp "Anahtarı Kaydet" düğmesine basın.'; return; }
        ghPublishBtn.disabled = true;
        ghStatus.textContent = 'GitHub\'a gönderiliyor…';
        try {
          app.saveGitHubPublishConfig({ owner: ghOwner, repo: ghRepo, branch: ghBranch, token: tokenToUse });
          ghHasToken = true;
          const res = await app.publishToGitHub({ owner: ghOwner, repo: ghRepo, branch: ghBranch, token: tokenToUse });
          ghToken = '';
          if (ghTokenInput) ghTokenInput.value = '';
          ghStatus.textContent = 'Yayınlandı ✓ Commit: ' + String(res.commit || '').slice(0, 7) + ' — GitHub Pages 1-2 dakika içinde güncellenir.';
        } catch (err) {
          ghStatus.textContent = 'Yayınlanamadı: ' + (err?.message || err);
        }
        ghPublishBtn.disabled = false;
      });
      const ghSaveBtn = makeBtn('Anahtarı Kaydet', 'st-btn', () => {
        const t = ghToken.trim();
        if (!t) { ghStatus.textContent = 'Yapıştırılan anahtar boş.'; return; }
        app.saveGitHubPublishConfig({ owner: ghOwner, repo: ghRepo, branch: ghBranch, token: t });
        ghHasToken = true;
        ghToken = '';
        if (ghTokenInput) { ghTokenInput.value = ''; ghTokenInput.placeholder = 'Kayıtlı anahtar var — değiştirmek için yenisini yapıştırın'; }
        ghStatus.textContent = 'Anahtar bu tarayıcıya kaydedildi (site verisine ve depoya yazılmaz).';
      });
      const ghClearBtn = makeBtn('Anahtarı Sil', 'st-btn is-danger', () => {
        if (app.clearGitHubPublishToken) app.clearGitHubPublishToken();
        ghHasToken = false;
        ghToken = '';
        if (ghTokenInput) { ghTokenInput.value = ''; ghTokenInput.placeholder = 'github_pat_... (Contents: Read and write)'; }
        ghStatus.textContent = 'Kayıtlı GitHub anahtarı bu tarayıcıdan silindi.';
      });
      cardGh.append(
        makeFieldRow([
          makeInputField('GitHub Kullanıcı Adı', ghOwner, (v) => { ghOwner = v; }),
          makeInputField('Depo Adı', ghRepo, (v) => { ghRepo = v; })
        ]),
        makeFieldRow([
          makeInputField('Dal (Branch)', ghBranch, (v) => { ghBranch = v; }),
          ghTokenField
        ]),
        makeBtnRow([ghSaveBtn, ghClearBtn, ghPublishBtn]),
        ghStatus
      );
      root.append(cardGh);

      const cardBkp = makeCard('Tam Yedekleme (JSON Dışa / İçe Aktar)');
      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.accept = '.json,application/json';
      fileInp.hidden = true;
      fileInp.addEventListener('change', async () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        try {
          await app.importFullJson(f);
          renderStudioBody();
        } catch (err) {
          app.showToast('Yükleme hatası: ' + (err?.message || 'Geçersiz dosya'));
        } finally {
          fileInp.value = '';
        }
      });

      cardBkp.append(
        makeBtnRow([
          makeBtn('Tam Yedeği İndir (.json)', 'st-btn', () => app.exportFullJson()),
          makeBtn('Yedekten Geri Yükle (.json)', 'st-btn', () => fileInp.click())
        ]),
        fileInp,
        makeHint('JSON yedeği tüm metinleri, renkleri, projeleri, moodboard ayarlarını ve yüklediğiniz görselleri tek dosyada saklar.')
      );
      root.append(cardBkp);
    } else if (subTab.medya === 'havuz') {
      const cardStats = makeCard('Depolama & Görsel Sıkıştırma Ayarı');
      cardStats.append(
        makeHint(`Kullanılan Alan: ${app.formatBytes(stats.totalBytes)} (${stats.mediaCount} yüklü görsel · ${app.formatBytes(stats.mediaBytes)} medya + ${app.formatBytes(stats.jsonBytes)} ayarlar). Görseller otomatik olarak WebP/JPEG formatında optimize edilir.`),
        makeFieldRow([
          makeSelectField('Maks. Yükleme Çözünürlüğü', String(uploadOpts.maxDim), [
            { value: '1200', label: '1200px (Çok Hafif)' },
            { value: '1600', label: '1600px (Dengeli - Önerilen)' },
            { value: '2000', label: '2000px (Yüksek Detay)' },
            { value: '2400', label: '2400px (Maksimum)' }
          ], (v) => { uploadOpts.maxDim = Number(v); }),
          makeRangeField('Kalite', Math.round(uploadOpts.quality * 100), 65, 95, 5, '%', (v) => { uploadOpts.quality = v / 100; })
        ])
      );
      root.append(cardStats);

      const cardLib = makeCard('Görsel Yükle & Medya Havuzu');
      const dz = makeUploadDropzone(async (files) => {
        for (const f of files) {
          await app.MediaEngine.importFile(f, uploadOpts);
        }
        commitSite(() => {});
        app.showToast(`${files.length} görsel optimize edilip havuza eklendi.`);
        renderStudioBody({ preserveScroll: true });
      });
      cardLib.append(dz);

      const usedIds = app.MediaEngine.getReferencedIds();
      const mediaEntries = Object.values(st.media || {});
      const unusedCount = mediaEntries.filter((m) => !usedIds.has(m.id)).length;
      if (unusedCount > 0) {
        cardLib.append(makeBtn(`Kullanılmayan ${unusedCount} Görseli Temizle`, 'st-btn is-danger st-btn-sm', () => {
          commitSite((s) => {
            Object.keys(s.media || {}).forEach((id) => {
              if (!usedIds.has(id)) delete s.media[id];
            });
          });
          renderStudioBody({ preserveScroll: true });
        }));
      }

      if (mediaEntries.length) {
        const grid = el('div', 'st-media-grid');
        mediaEntries.forEach((rec) => {
          const inUse = usedIds.has(rec.id);
          const tile = el('div', 'st-media-tile');
          tile.innerHTML = `
            <div class="st-media-tile-img"><img src="${rec.dataUrl}" alt="${app.escapeHtml(rec.name)}" /></div>
            <div class="st-media-tile-meta">
              <span class="st-media-tile-name" title="${app.escapeHtml(rec.name)}">${app.escapeHtml(rec.name)}</span>
              <div class="st-media-tile-foot">
                <span>${rec.width ? `${rec.width}×${rec.height}` : 'SVG'} · ${app.formatBytes(rec.sizeBytes)}</span>
                <span>${inUse ? 'Aktif' : 'Boşta'}</span>
              </div>
            </div>
          `;
          const delBtn = makeBtn('Sil', 'st-btn is-danger st-btn-sm', () => {
            if (inUse && !window.confirm('Bu görsel şu an sitede kullanılıyor. Silinirse kullanıldığı tüm alanlardan (kareler, galeri, proje kapağı, moodboard, planlar...) kaldırılır ve site hafızasından temizlenir. Devam edilsin mi?')) return;
            commitSite((s) => {
              delete s.media[rec.id];
              stripMediaTokenDeep(s, 'media://' + rec.id);
            });
            app.showToast('Görsel medya havuzundan ve siteden silindi.');
            renderStudioBody({ preserveScroll: true });
          });
          delBtn.style.margin = '0 0.45rem 0.45rem';
          tile.append(delBtn);
          grid.append(tile);
        });
        cardLib.append(grid);
      } else {
        cardLib.append(makeHint('Henüz bilgisayardan yeni görsel yüklemediniz. Yukarıya sürükleyip bırakabilir veya yerleşik 13 mimari dosyayı kullanabilirsiniz.'));
      }
      root.append(cardLib);

      /* Harici URL ile eklenmiş görseller: siteden kaldırma listesi */
      const extUrls = collectExternalImageUrls(st, [], []);
      if (extUrls.length) {
        const cardExt = makeCard(`Harici Görsel URL'leri (${extUrls.length})`);
        cardExt.append(makeHint('Kare, galeri veya proje görsellerine dış bağlantı (https://...) olarak eklenmiş görseller. "Kaldır" düğmesi bağlantıyı siteden ve hafızasından siler; ilgili alan boş kalır.'));
        extUrls.forEach((item) => {
          const row = el('div', 'st-field-row');
          const label = el('span', 'st-hint');
          label.textContent = item.url;
          label.title = item.url;
          label.style.wordBreak = 'break-all';
          const rmBtn = makeBtn('Kaldır', 'st-btn is-danger st-btn-sm', () => {
            commitSite((s) => { clearDeepByKeys(s, item.keys); });
            app.showToast('Harici URL siteden kaldırıldı.');
            renderStudioBody({ preserveScroll: true });
          });
          row.append(label, rmBtn);
          cardExt.append(row);
        });
        root.append(cardExt);
      }
    } else {
      // ACCESS & SECURITY
      const gate = window.BenszOwnerGate;
      const cardAccess = makeCard('Tek Kişilik Yönetim Erişimi');
      cardAccess.append(
        makeHint('Bu yönetim stüdyosu yönetici şifresiyle korunur ve yalnızca bu özel klasörde (kök index.html) bulunur. Herkese açık yayın paketi (yayin/) düzenleme kodu içermediği için ziyaretçiler sitenizi özelleştiremez; yalnızca siz buradan düzenleyip yayınlayabilirsiniz.'),
        makeHint('Şifreniz bu tarayıcıda PBKDF2-SHA256 ile şifrelenmiş olarak saklanır; yayınlanan site verisine asla yazılmaz. Oturumunuz sekmeyi kapatınca kilitlenir; üstteki "Kilitle" düğmesiyle de hemen kilitleyebilirsiniz.')
      );

      if (gate) {
        let curPw = '';
        let nextPw = '';
        const curInp = makeInputField('Mevcut yönetici şifresi', '', (v) => { curPw = v; });
        curInp.querySelector('input').type = 'password';
        curInp.querySelector('input').autocomplete = 'current-password';
        const newInp = makeInputField('Yeni yönetici şifresi (en az 8 karakter)', '', (v) => { nextPw = v; });
        newInp.querySelector('input').type = 'password';
        newInp.querySelector('input').autocomplete = 'new-password';

        cardAccess.append(
          makeFieldRow([curInp, newInp]),
          makeBtnRow([
            makeBtn('Yönetici Şifresini Değiştir', 'st-btn is-primary', async () => {
              if (!nextPw.trim()) {
                app.showToast('Lütfen yeni şifreyi girin.');
                return;
              }
              const res = await gate.changePassword(curPw, nextPw);
              if (!res?.ok) {
                app.showToast(res?.error || 'Şifre değiştirilemedi.');
                return;
              }
              app.showToast('Yönetici şifresi değiştirildi.');
              renderStudioBody({ preserveScroll: true });
            }),
            makeBtn('Stüdyoyu Kilitle', 'st-btn is-danger', () => {
              if (!window.confirm('Stüdyo kilitlensin mi? Tekrar açmak için yönetici şifrenizi girmeniz gerekir.')) return;
              gate.lock();
              window.location.reload();
            })
          ])
        );
      } else {
        cardAccess.append(makeHint('Yönetici giriş kapısı bu sayfada yüklü değil.'));
      }
      root.append(cardAccess);

      const cardReset = makeCard('Fabrika Ayarları');
      cardReset.append(
        makeHint('Tüm metinleri, renkleri, projeleri ve yüklenen medyaları temizleyip ilk orijinal tasarıma döner. Yayınlanmış site (yayin/) bu işlemden etkilenmez; değişikliği canlıya almak için yeniden yayınlamanız gerekir.'),
        makeBtn('Tüm Siteyi Varsayılana Sıfırla', 'st-btn is-danger', async () => {
          if (!window.confirm('DİKKAT: Tüm özelleştirmeleriniz ve yüklediğiniz görseller sıfırlanacak. Emin misiniz?')) return;
          await app.resetToDefaults();
          selectedProjectId = app.getState().projects[0]?.id || null;
          renderStudioBody();
        })
      );
      root.append(cardReset);
    }
  }

  /* ------------------------------------------------------------------------
     11. Unified Image Picker Modal (Upload / Media Library / Built-in / URL)
     ------------------------------------------------------------------------ */
  function openImagePickerModal(onSelect) {
    const app = window.BenszApp;
    const st = app.getState();

    const backdrop = el('div', 'st-modal-backdrop');
    backdrop.innerHTML = `
      <div class="st-modal" role="dialog" aria-modal="true" aria-label="Görsel Seç">
        <div class="st-header">
          <strong class="st-title">Görsel Seç veya Yükle</strong>
          <button type="button" class="st-icon-btn" id="mpCloseBtn">✕</button>
        </div>
        <div class="st-modal-body" id="mpBody"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.querySelector('#mpCloseBtn').addEventListener('click', close);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });

    const body = backdrop.querySelector('#mpBody');

    // 1. Upload Dropzone
    body.append(makeHint('Bilgisayarınızdan yükleyin (otomatik optimize edilir):'));
    body.append(makeUploadDropzone(async (files) => {
      const f = files[0];
      if (!f) return;
      const res = await app.MediaEngine.importFile(f, uploadOpts);
      commitSite(() => {});
      onSelect(res.ref, f.name.replace(/\.[^.]+$/, ''));
      app.showToast(`Görsel yüklendi (${app.formatBytes(res.savedBytes)}).`);
      close();
    }));

    // 2. External URL
    let extUrl = '';
    const urlRow = el('div', 'st-field-row');
    urlRow.append(
      makeInputField('Veya Harici Görsel URL Yapıştır', '', (v) => { extUrl = v; }),
      makeBtn('URL Kullan', 'st-btn', () => {
        if (!extUrl.trim()) return;
        onSelect(extUrl.trim(), 'Harici Görsel');
        close();
      })
    );
    body.append(urlRow);

    // 3. Uploaded Media Library
    const uploaded = Object.values(st.media || {});
    if (uploaded.length) {
      body.append(makeHint('Yüklediğiniz Medya Havuzu:'));
      const g1 = el('div', 'st-media-grid');
      uploaded.forEach((rec) => {
        const tile = el('div', 'st-media-tile');
        tile.innerHTML = `
          <div class="st-media-tile-img"><img src="${rec.dataUrl}" alt="${app.escapeHtml(rec.name)}" /></div>
          <div class="st-media-tile-meta"><span class="st-media-tile-name">${app.escapeHtml(rec.name)}</span></div>
        `;
        tile.addEventListener('click', () => {
          onSelect('media://' + rec.id, rec.name.replace(/\.[^.]+$/, ''));
          close();
        });
        g1.append(tile);
      });
      body.append(g1);
    }

    // 4. Built-in Studio Assets
    body.append(makeHint('Yerleşik Stüdyo Arşivi (assets/):'));
    const g2 = el('div', 'st-media-grid');
    app.MediaEngine.getBuiltInAssetList().forEach((a) => {
      const tile = el('div', 'st-media-tile');
      tile.innerHTML = `
        <div class="st-media-tile-img"><img src="${a.ref}" alt="${app.escapeHtml(a.title)}" /></div>
        <div class="st-media-tile-meta"><span class="st-media-tile-name">${app.escapeHtml(a.title)}</span></div>
      `;
      tile.addEventListener('click', () => {
        onSelect(a.ref, a.title);
        close();
      });
      g2.append(tile);
    });
    body.append(g2);
  }

  function openQuickImagePicker(slotKey) {
    openImagePickerModal((ref) => {
      commitSite((st) => window.BenszApp.setImageSlotValue(st, slotKey, ref));
      window.BenszApp.showToast('Görsel güncellendi.');
    });
  }

  /* ------------------------------------------------------------------------
     12. State Mutation Helpers & CSV Export
     ------------------------------------------------------------------------ */
  function commitSite(mutator, coalesceKey = '') {
    isInternalInput = Boolean(coalesceKey);
    try {
      window.BenszApp.commitChange(mutator, { coalesceKey });
    } finally {
      isInternalInput = false;
    }
  }

  function moveArrayItem(getter, idx, dir) {
    commitSite((st) => {
      const arr = getter(st);
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return;
      const [item] = arr.splice(idx, 1);
      arr.splice(target, 0, item);
    });
    renderStudioBody({ preserveScroll: true });
  }

  function deleteArrayItem(getter, idx) {
    commitSite((st) => {
      const arr = getter(st);
      arr.splice(idx, 1);
    });
    renderStudioBody({ preserveScroll: true });
  }

  /* Medya havuzundan silinen görselin 'media://id' bağlantılarını tüm durumdan temizler */
  function stripMediaTokenDeep(obj, token) {
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        if (obj[i] === token) obj[i] = '';
        else if (obj[i] && typeof obj[i] === 'object') stripMediaTokenDeep(obj[i], token);
      }
      return;
    }
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((k) => {
        if (obj[k] === token) obj[k] = '';
        else if (obj[k] && typeof obj[k] === 'object') stripMediaTokenDeep(obj[k], token);
      });
    }
  }

  const EXTERNAL_IMG_KEYS = ['src', 'img', 'coverImg', 'portraitSrc', 'textureSrc', 'faviconCustom'];
  function collectExternalImageUrls(obj, keys, out) {
    if (Array.isArray(obj)) {
      obj.forEach((v, i) => collectExternalImageUrls(v, keys.concat(i), out));
      return out;
    }
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((k) => {
        const v = obj[k];
        if (EXTERNAL_IMG_KEYS.includes(k) && typeof v === 'string' && /^https?:\/\//i.test(v)) {
          out.push({ keys: keys.concat(k), url: v });
        } else if (v && typeof v === 'object') {
          collectExternalImageUrls(v, keys.concat(k), out);
        }
      });
    }
    return out;
  }
  function clearDeepByKeys(rootObj, keys) {
    let cur = rootObj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (cur == null) return;
      cur = cur[keys[i]];
    }
    if (cur && typeof cur === 'object') cur[keys[keys.length - 1]] = '';
  }

  function ensureUniqueSlug(raw, currentId = '') {
    const base = window.BenszApp.slugifyTr(raw);
    const existing = new Set(window.BenszApp.getState().projects.filter((p) => p.id !== currentId).map((p) => p.id));
    if (!existing.has(base)) return base;
    let n = 2;
    while (existing.has(`${base}-${n}`)) n += 1;
    return `${base}-${n}`;
  }

  function getAllRouteChoices() {
    const st = window.BenszApp.getState();
    return [
      { value: 'ana-sayfa', label: 'Ana Sayfa' },
      { value: 'projeler', label: 'Projeler' },
      { value: 'visual', label: 'Visual' },
      { value: 'atolye', label: 'Atölye' },
      { value: 'hakkinda', label: 'Hakkında' },
      { value: 'on-gorusme', label: 'Ön Görüşme' },
      ...st.projects.map((p) => ({ value: `proje/${p.id}`, label: `Proje: ${p.title}` }))
    ];
  }

  function exportInquiriesCsv(list) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Tarih', 'Ad Soyad', 'E-posta', 'Kapsam', 'Alan/Bölge', 'Not', 'Durum']];
    list.forEach((i) => {
      rows.push([i.createdAt, i.name, i.email, i.scope, i.area, i.message, i.read ? 'Okundu' : 'Yeni']);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bensz-gelen-talepler.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ------------------------------------------------------------------------
     14. Reusable Studio UI Component Builders
     ------------------------------------------------------------------------ */
  function el(tag, cls = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  }

  function makeCard(title) {
    const card = el('section', 'st-card');
    if (title) {
      const head = el('div', 'st-card-head');
      const h = el('h3', 'st-card-title');
      h.textContent = title;
      head.append(h);
      card.append(head);
    }
    return card;
  }

  function makeSubtabs(groupKey, items) {
    const bar = el('div', 'st-subtabs');
    items.forEach((it) => {
      const b = el('button', `st-subtab ${subTab[groupKey] === it.id ? 'is-active' : ''}`);
      b.type = 'button';
      b.textContent = it.label;
      b.addEventListener('click', () => {
        subTab[groupKey] = it.id;
        renderStudioBody();
        if (groupKey === 'visual') window.BenszApp.navigateTo(it.id === 'atolye' ? 'atolye' : 'visual', { keepScroll: true });
        if (groupKey === 'hakkinda') window.BenszApp.navigateTo(it.id === 'about' ? 'hakkinda' : 'on-gorusme', { keepScroll: true });
        if (groupKey === 'projeler') window.BenszApp.navigateTo(it.id === 'detay' && selectedProjectId ? `proje/${selectedProjectId}` : 'projeler', { keepScroll: true });
      });
      bar.append(b);
    });
    return bar;
  }

  function makeHint(text) {
    const p = el('p', 'st-hint');
    p.textContent = text;
    return p;
  }

  function makeInputField(label, value, onInput) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    lbl.textContent = label;
    const inp = el('input', 'st-input');
    inp.type = 'text';
    inp.value = value ?? '';
    inp.addEventListener('input', () => onInput(inp.value));
    wrap.append(lbl, inp);
    return wrap;
  }

  function makeTextareaField(label, value, onInput) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    lbl.textContent = label;
    const ta = el('textarea', 'st-textarea');
    ta.value = value ?? '';
    ta.addEventListener('input', () => onInput(ta.value));
    wrap.append(lbl, ta);
    return wrap;
  }

  function makeSelectField(label, value, options, onChange) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    lbl.textContent = label;
    const sel = el('select', 'st-select');
    options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === value) o.selected = true;
      sel.append(o);
    });
    sel.addEventListener('change', () => onChange(sel.value));
    wrap.append(lbl, sel);
    return wrap;
  }

  function makeCheckboxField(label, checked, onChange) {
    const lbl = el('label', 'st-check');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(checked);
    cb.addEventListener('change', () => onChange(cb.checked));
    const sp = document.createElement('span');
    sp.textContent = label;
    lbl.append(cb, sp);
    return lbl;
  }

  function makeColorField(label, value, onChange) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    lbl.textContent = label;
    const pair = el('div', 'st-color-pair');
    const pick = document.createElement('input');
    pick.type = 'color';
    pick.value = window.BenszApp.ColorMath.normalizeHex(value, '#FAF9F6');
    const txt = el('input', 'st-input');
    txt.type = 'text';
    txt.value = pick.value;

    pick.addEventListener('input', () => {
      txt.value = pick.value.toUpperCase();
      onChange(txt.value);
    });
    txt.addEventListener('input', () => {
      const norm = window.BenszApp.ColorMath.normalizeHex(txt.value, '');
      if (norm) {
        pick.value = norm;
        onChange(norm);
      }
    });
    pair.append(pick, txt);
    wrap.append(lbl, pair);
    return wrap;
  }

  function makeRangeField(label, value, min, max, step, unit, onInput) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    const valTag = el('span', 'st-val-tag');
    valTag.textContent = `${value}${unit}`;
    lbl.append(document.createTextNode(label), valTag);

    const rng = el('input', 'st-range');
    rng.type = 'range';
    rng.min = String(min);
    rng.max = String(max);
    rng.step = String(step);
    rng.value = String(value);
    rng.addEventListener('input', () => {
      const num = Number(rng.value);
      valTag.textContent = `${num}${unit}`;
      onInput(num);
    });
    wrap.append(lbl, rng);
    return wrap;
  }

  function makeFieldRow(children) {
    const row = el('div', 'st-field-row');
    children.forEach((c) => row.append(c));
    return row;
  }

  function makeFieldRow3(children) {
    const row = el('div', 'st-field-row-3');
    children.forEach((c) => row.append(c));
    return row;
  }

  function makeBtn(label, cls, onClick) {
    const b = el('button', cls);
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(e);
    });
    return b;
  }

  function makeBtnRow(buttons) {
    const row = el('div', 'st-btn-row');
    buttons.forEach((b) => row.append(b));
    return row;
  }

  function makeImageControl(label, currentRef, onPicked, allowClear = false) {
    const wrap = el('div', 'st-field');
    const lbl = el('label', 'st-label');
    lbl.textContent = label;
    const row = el('div', 'st-img-picker-row');
    const resolved = window.BenszApp.resolveSrc(currentRef);
    const img = el('img', 'st-img-preview');
    img.src = resolved || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#ECE9E0"/></svg>');
    img.alt = '';

    const btns = makeBtnRow([
      makeBtn('Görsel Seç / Yükle', 'st-btn st-btn-sm', () => openImagePickerModal((ref) => onPicked(ref))),
      allowClear && currentRef ? makeBtn('Temizle', 'st-btn is-danger st-btn-sm', () => onPicked('')) : null
    ].filter(Boolean));
    row.append(img, btns);
    wrap.append(lbl, row);
    return wrap;
  }

  function makeUploadDropzone(onFiles) {
    const dz = el('div', 'st-dropzone');
    dz.innerHTML = '<strong>Görsel Yükle</strong><br><span class="st-hint">Dosyayı buraya sürükleyip bırakın veya tıklayıp seçin (JPG, PNG, WebP, SVG)</span>';
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = true;
    inp.hidden = true;
    dz.append(inp);

    dz.addEventListener('click', () => inp.click());
    inp.addEventListener('change', () => {
      if (inp.files?.length) onFiles(Array.from(inp.files));
      inp.value = '';
    });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.length) onFiles(Array.from(e.dataTransfer.files));
    });
    return dz;
  }

  function makeCollapsibleItem(itemKey, title, thumbRef, buildBody, actions = {}) {
    const box = el('div', 'st-item');
    const isOpen = expandedItemKey === itemKey;
    const head = el('div', 'st-item-head');
    const left = el('div', 'st-item-head-left');

    if (thumbRef) {
      const thumb = el('img', 'st-thumb-mini');
      thumb.src = window.BenszApp.resolveSrc(thumbRef);
      thumb.alt = '';
      left.append(thumb);
    }

    const tSpan = el('span', 'st-item-title');
    tSpan.textContent = title;
    left.append(tSpan);

    const actWrap = el('div', 'st-item-actions');
    if (actions.onUp) actWrap.append(makeBtn('↑', 'st-btn st-btn-sm', actions.onUp));
    if (actions.onDown) actWrap.append(makeBtn('↓', 'st-btn st-btn-sm', actions.onDown));
    if (actions.onDelete) actWrap.append(makeBtn('✕', 'st-btn is-danger st-btn-sm', actions.onDelete));
    const caret = el('span', 'st-hint');
    caret.textContent = isOpen ? '▾' : '▸';
    actWrap.append(caret);

    head.append(left, actWrap);
    box.append(head);

    const body = el('div', 'st-item-body');
    body.hidden = !isOpen;
    if (isOpen) buildBody(body);
    box.append(body);

    head.addEventListener('click', () => {
      expandedItemKey = expandedItemKey === itemKey ? '' : itemKey;
      renderStudioBody({ preserveScroll: true });
    });

    return box;
  }

  /* ------------------------------------------------------------------------
     15. Public Studio API
     ------------------------------------------------------------------------ */
  window.BenszStudio = {
    isOpen: () => studioOpen,
    isUnlocked,
    requestOpen,
    requestUnlock,
    openStudio,
    closeStudio,
    openQuickImagePicker,
    syncStatus: updateHeaderAndStatus
  };
})();
