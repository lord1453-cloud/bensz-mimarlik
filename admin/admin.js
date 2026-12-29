'use strict';

(() => {
  const owner = 'lord1453-cloud';
  const repository = 'bensz-mimarlik';
  const branch = 'main';
  const apiRoot = `https://api.github.com/repos/${owner}/${repository}`;
  const rawRoot = `https://raw.githubusercontent.com/${owner}/${repository}/${branch}/`;
  const tokenKey = 'bensz-admin-token';
  const autoSaveKey = 'bensz-admin-autosave';
  const el = (id) => document.getElementById(id);
  const loginView = el('loginView');
  const cmsView = el('cmsView');
  const loginForm = el('loginForm');
  const loginStatus = el('loginStatus');
  const tokenInput = el('githubToken');
  const statusBar = el('statusBar');
  const autoSaveToggle = el('autoSaveToggle');
  const editModeToggle = el('editModeToggle');
  const previewFrame = el('previewFrame');
  const previewStage = el('previewStage');
  const previewLoading = el('previewLoading');
  const previewStatus = el('previewStatus');
  const editHint = el('editHint');
  const previewPageLabel = el('previewPageLabel');
  const sectionsList = el('sectionsList');
  const blocksList = el('blocksList');
  const projectsList = el('projectsList');
  const emptyEditor = el('emptyEditor');
  const visualForm = el('visualForm');
  const visualFields = el('visualFields');
  const imageEditor = el('imageEditor');
  const dropzone = el('dropzone');
  const dropzoneEmpty = el('dropzoneEmpty');
  const imagePreview = el('imagePreview');
  const imageFile = el('imageFile');
  const imagePathField = el('imagePathField');
  const visibleRow = el('visibleRow');
  const visibleField = el('visibleField');
  const formStatus = el('formStatus');
  const structureTab = el('structureTab');
  const itemTab = el('itemTab');
  const pageNames = {
    'ana-sayfa': 'Ana Sayfa', projeler: 'Projeler', visual: 'Visual', atolye: 'Atölye', hakkinda: 'Hakkında', 'on-gorusme': 'Ön Görüşme'
  };
  const rootKeys = ['site', 'design', 'home', 'assets', 'projectsPage', 'projects', 'visual', 'atolye', 'about', 'contact', 'blocks', 'media'];
  let token = '';
  let data = null;
  let selected = null;
  let previewWin = null;
  let previewDoc = null;
  let previewReady = false;
  let previewBaseAbs = '';
  let previewAssetRoot = '';
  let previewOverrides = new Map();
  let currentPageRoute = 'ana-sayfa';
  let editModeOn = true;
  let autoSaveTimer = 0;
  let previewTimer = 0;
  let saving = false;
  let saveAgain = false;
  let dirty = false;

  function setStatus(message, type = '') {
    statusBar.textContent = message;
    statusBar.className = `status-bar${type ? ` is-${type}` : ''}`;
  }

  function setFormStatus(message, type = '') {
    formStatus.textContent = message;
    formStatus.className = `form-status${type ? ` is-${type}` : ''}`;
  }

  function partsOf(path) {
    return String(path).split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part);
  }

  function getPath(root, path) {
    return partsOf(path).reduce((value, part) => value == null ? undefined : value[part], root);
  }

  function setPath(root, path, value) {
    let target = root;
    const parts = partsOf(path);
    parts.slice(0, -1).forEach((part, index) => {
      const next = parts[index + 1];
      if (target[part] == null) target[part] = typeof next === 'number' ? [] : {};
      target = target[part];
    });
    target[parts[parts.length - 1]] = value;
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  async function githubRequest(path, options = {}) {
    const response = await fetch(`${apiRoot}${path}`, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error('Token geçersiz veya depoda Contents: Read and write izni yok.');
      throw new Error(payload.message || `GitHub API hatası (${response.status}).`);
    }
    return payload;
  }

  function decodeBase64(value) {
    const binary = atob(String(value || '').replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  }

  function encodeBase64(value) {
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value : new Uint8Array(value);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return btoa(binary);
  }

  function ensureCollections() {
    if (!data.site) data.site = {};
    if (!Array.isArray(data.site.navItems)) data.site.navItems = [];
    if (!Array.isArray(data.projects)) data.projects = [];
    if (!Array.isArray(data.blocks)) data.blocks = [];
    if (!data.projectsPage) data.projectsPage = {};
    if (!Array.isArray(data.projectsPage.slots)) data.projectsPage.slots = [];
    if (!data.home) data.home = {};
    if (!Array.isArray(data.home.tiles)) data.home.tiles = [];
    if (!Array.isArray(data.assets)) data.assets = [];
    if (!data.visual) data.visual = {};
    if (!Array.isArray(data.visual.spreads)) data.visual.spreads = [];
    if (!data.atolye) data.atolye = {};
    if (!Array.isArray(data.atolye.drawings)) data.atolye.drawings = [];
    if (!data.about) data.about = {};
    if (!Array.isArray(data.about.paragraphs)) data.about.paragraphs = [];
    if (!Array.isArray(data.about.materials)) data.about.materials = [];
    if (!Array.isArray(data.about.process)) data.about.process = [];
    if (!data.contact) data.contact = {};
    if (!Array.isArray(data.contact.metaItems)) data.contact.metaItems = [];
  }

  async function getContent() {
    const file = await githubRequest(`/contents/data/icerik.json?ref=${encodeURIComponent(branch)}`);
    if (file.encoding !== 'base64' || !file.content) throw new Error('data/icerik.json dosyası okunamadı.');
    const parsed = JSON.parse(decodeBase64(file.content));
    if (!parsed || !parsed.site || !Array.isArray(parsed.projects)) throw new Error('data/icerik.json şeması hatalı.');
    return parsed;
  }

  function makeCard(kind, item, title, subtitle, key) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `cms-card${selected?.key === key ? ' is-selected' : ''}`;
    card.dataset.kind = kind;
    card.dataset.id = String(item.id);
    const grip = document.createElement('span');
    grip.className = 'drag-grip';
    grip.textContent = '⠿';
    const wrap = document.createElement('span');
    wrap.className = 'card-title-wrap';
    const name = document.createElement('span');
    name.className = 'card-title';
    name.textContent = title || 'Başlıksız';
    const meta = document.createElement('span');
    meta.className = 'card-meta';
    meta.textContent = subtitle || '';
    wrap.append(name, meta);
    const dot = document.createElement('span');
    dot.className = `card-state${item.visible === false ? ' is-hidden' : ''}`;
    card.append(grip, wrap, dot);
    card.addEventListener('click', (event) => {
      if (event.target.closest('.drag-grip')) return;
      selectFromStructure(kind, item);
    });
    return card;
  }

  function renderLists() {
    if (!data) return;
    sectionsList.replaceChildren(...data.site.navItems.map((item) => makeCard('section', item, pageNames[item.route] || item.label, item.route, `section:${item.route}`)));
    blocksList.replaceChildren(...data.blocks.map((item) => makeCard('block', item, item.title, 'İçerik bloğu', `block:${item.id}`)));
    projectsList.replaceChildren(...data.projects.map((item) => makeCard('project', item, item.title, [item.category, item.location].filter(Boolean).join(' · '), `project:${item.id}`)));
    el('sectionCount').textContent = String(data.site.navItems.length);
    el('blockCount').textContent = String(data.blocks.length);
    el('projectCount').textContent = String(data.projects.length);
  }

  function sectionDescriptor(route) {
    if (route === 'projeler') return {
      key: 'section:projeler', badge: 'BÖLÜM', heading: 'Projeler sayfası',
      fields: [
        { label: 'Dizin başlığı', path: 'projectsPage.title' },
        { label: 'Dizin alt başlığı', path: 'projectsPage.subtitle' },
        { label: 'Dizin açıklaması', path: 'projectsPage.description', long: true }
      ]
    };
    if (route === 'visual') return {
      key: 'section:visual', badge: 'BÖLÜM', heading: 'Visual sayfası',
      fields: [
        { label: 'Sayfa başlığı', path: 'visual.title' },
        { label: 'Sayfa açıklaması', path: 'visual.subtitle', long: true }
      ]
    };
    if (route === 'atolye') return {
      key: 'section:atolye', badge: 'BÖLÜM', heading: 'Atölye sayfası',
      fields: [
        { label: 'Sayfa başlığı', path: 'atolye.title' },
        { label: 'Sayfa açıklaması', path: 'atolye.subtitle', long: true }
      ]
    };
    if (route === 'hakkinda') return {
      key: 'section:hakkinda', badge: 'BÖLÜM', heading: 'Hakkında sayfası',
      fields: [
        { label: 'Küçük etiket', path: 'about.microLabel' },
        { label: 'Ana başlık', path: 'about.headline', long: true },
        { label: 'İlk paragraf', path: 'about.paragraphs.0', long: true }
      ]
    };
    if (route === 'on-gorusme') return {
      key: 'section:on-gorusme', badge: 'BÖLÜM', heading: 'Ön görüşme sayfası',
      fields: [
        { label: 'Küçük etiket', path: 'contact.microLabel' },
        { label: 'Ana başlık', path: 'contact.headline', long: true },
        { label: 'Açıklama', path: 'contact.body', long: true }
      ]
    };
    return {
      key: 'section:ana-sayfa', badge: 'BÖLÜM', heading: 'Ana sayfa tanıtımı',
      fields: [
        { label: 'Tanıtım başlığı', path: 'home.conceptTitle' },
        { label: 'Tanıtım metni', path: 'home.conceptBody', long: true },
        { label: 'Galeri başlığı', path: 'home.galleryTitle' },
        { label: 'Galeri kaydırma metni', path: 'home.galleryDragHint' }
      ]
    };
  }

  function projectDescriptor(index) {
    const project = data.projects[index];
    if (!project) return null;
    const base = `projects.${index}`;
    return {
      key: `project:${project.id}`, badge: 'PROJE KARTI', heading: project.title || 'Proje', hint: `projects[${index}]`,
      openProject: String(project.id),
      fields: [
        { label: 'Proje adı', path: `${base}.title` },
        { label: 'Kategori', path: `${base}.category` },
        { label: 'Konum', path: `${base}.location` },
        { label: 'Yıl', path: `${base}.year` },
        { label: 'Alan', path: `${base}.area` },
        { label: 'Ölçek / çizim türü', path: `${base}.scale` },
        { label: 'Açıklama', path: `${base}.summary`, long: true },
        { label: 'El yazısı notu', path: `${base}.handwriting`, long: true },
        { label: 'Malzeme notu', path: `${base}.materialNote`, long: true }
      ],
      image: { path: `${base}.coverImg`, label: 'Kapak görseli' },
      visible: { path: `${base}.visible` }
    };
  }

  function blockDescriptor(index) {
    const block = data.blocks[index];
    if (!block) return null;
    const base = `blocks.${index}`;
    return {
      key: `block:${block.id}`, badge: 'İÇERİK BLOĞU', heading: block.title || 'İçerik bloğu', hint: `blocks[${index}]`,
      fields: [
        { label: 'Başlık', path: `${base}.title` },
        { label: 'Alt başlık', path: `${base}.subtitle` },
        { label: 'Açıklama', path: `${base}.description`, long: true }
      ],
      image: { path: `${base}.image`, label: 'Blok görseli' },
      visible: { path: `${base}.visible` }
    };
  }

  function assetDescriptor(index) {
    const asset = data.assets[index];
    if (!asset) return null;
    const base = `assets.${index}`;
    return {
      key: `asset:${asset.id}`, badge: 'GALERİ GÖRSELİ', heading: asset.title || 'Galeri görseli', hint: `assets[${index}]`,
      fields: [
        { label: 'Başlık', path: `${base}.title` },
        { label: 'Açıklama', path: `${base}.caption`, long: true },
        { label: 'Tür etiketi', path: `${base}.typeLabel` },
        { label: 'Bağlantı hedefi', path: `${base}.targetRoute` }
      ],
      image: { path: `${base}.src`, label: 'Galeri görseli' },
      visible: { path: `${base}.visible` }
    };
  }

  function tileDescriptor(index) {
    const tile = data.home.tiles[index];
    if (!tile) return null;
    const base = `home.tiles.${index}`;
    return {
      key: `tile:${tile.id}`, badge: 'ANA SAYFA GÖRSELİ', heading: tile.alt || 'Ana sayfa görseli', hint: `home.tiles[${index}]`,
      fields: [
        { label: 'Görsel açıklaması (alt)', path: `${base}.alt` },
        { label: 'Görsel ipucu', path: `${base}.hint` },
        { label: 'Bağlantı hedefi (örn. projeler, atolye)', path: `${base}.targetRoute` }
      ],
      image: { path: `${base}.src`, label: 'Ana sayfa görseli' },
      visible: { path: `${base}.visible` }
    };
  }

  function moodboardDescriptor(projectIndex, itemIndex) {
    const project = data.projects[projectIndex];
    const item = project?.moodboard?.[itemIndex];
    if (!item) return null;
    const base = `projects.${projectIndex}.moodboard.${itemIndex}`;
    return {
      key: `moodboard:${project.id}:${itemIndex}`, badge: 'MOODBOARD', heading: item.name || 'Moodboard kartı', hint: `projects[${projectIndex}].moodboard[${itemIndex}]`,
      fields: [
        { label: 'Ad', path: `${base}.name` },
        { label: 'Kaynak', path: `${base}.source` },
        { label: 'Sıra etiketi', path: `${base}.roman` },
        { label: 'En-boy oranı', path: `${base}.ar` },
        { label: 'Renk örneği', path: `${base}.swatch` }
      ],
      image: { path: `${base}.img`, label: 'Moodboard görseli' },
      openProject: String(project.id)
    };
  }

  function specDescriptor(projectIndex, specIndex) {
    const project = data.projects[projectIndex];
    const spec = project?.specs?.[specIndex];
    if (!spec) return null;
    const base = `projects.${projectIndex}.specs.${specIndex}`;
    return {
      key: `spec:${project.id}:${specIndex}`, badge: 'PROJE BİLGİSİ', heading: spec.label || 'Teknik bilgi', hint: `projects[${projectIndex}].specs[${specIndex}]`,
      fields: [
        { label: 'Etiket', path: `${base}.label` },
        { label: 'Değer', path: `${base}.value` }
      ],
      openProject: String(project.id)
    };
  }

  function visualDescriptor(spreadIndex, kind, itemIndex = 0) {
    const spread = data.visual.spreads[spreadIndex];
    if (!spread) return null;
    if (kind === 'spread') {
      const base = `visual.spreads.${spreadIndex}`;
      return {
        key: `visual-spread:${spreadIndex}`, badge: 'VISUAL SAYFASI', heading: `Galeri sayfası ${spreadIndex + 1}`, hint: `visual.spreads[${spreadIndex}]`,
        fields: [
          { label: 'Sayfa etiketi', path: `${base}.pageLabel` },
          { label: 'Seri etiketi', path: `${base}.seriesLabel` },
          { label: 'Tarih / alt başlık', path: `${base}.date` },
          { label: 'Alıntı', path: `${base}.quote`, long: true },
          { label: 'Alt bilgi sol', path: `${base}.footerLeft` },
          { label: 'Alt bilgi sağ', path: `${base}.footerRight` }
        ]
      };
    }
    if (kind === 'large') {
      const base = `visual.spreads.${spreadIndex}.large`;
      return {
        key: `visual-large:${spreadIndex}`, badge: 'VISUAL GÖRSELİ', heading: spread.large?.alt || 'Visual ana görseli', hint: `visual.spreads[${spreadIndex}].large`,
        fields: [{ label: 'Görsel açıklaması (alt)', path: `${base}.alt` }],
        image: { path: `${base}.src`, label: 'Visual ana görseli' }
      };
    }
    const item = spread.small?.[itemIndex];
    if (!item) return null;
    const base = `visual.spreads.${spreadIndex}.small.${itemIndex}`;
    return {
      key: `visual-small:${spreadIndex}:${itemIndex}`, badge: 'VISUAL GÖRSELİ', heading: item.alt || 'Visual görseli', hint: `visual.spreads[${spreadIndex}].small[${itemIndex}]`,
      fields: [{ label: 'Görsel açıklaması (alt)', path: `${base}.alt` }],
      image: { path: `${base}.src`, label: 'Visual görseli' }
    };
  }

  function drawingDescriptor(index) {
    const item = data.atolye.drawings[index];
    if (!item) return null;
    const base = `atolye.drawings.${index}`;
    return {
      key: `drawing:${item.id}`, badge: 'ATÖLYE ÇİZİMİ', heading: item.label || 'Çizim', hint: `atolye.drawings[${index}]`,
      fields: [
        { label: 'Etiket', path: `${base}.label` },
        { label: 'Altyazı', path: `${base}.caption`, long: true }
      ],
      image: { path: `${base}.src`, label: 'Çizim görseli' }
    };
  }

  function materialDescriptor(index) {
    const item = data.about.materials[index];
    if (!item) return null;
    const base = `about.materials.${index}`;
    return {
      key: `material:${index}`, badge: 'MALZEME', heading: item.name || 'Malzeme', hint: `about.materials[${index}]`,
      fields: [
        { label: 'Malzeme adı', path: `${base}.name` },
        { label: 'Renk kodu', path: `${base}.code`, color: true },
        { label: 'Açıklama', path: `${base}.desc`, long: true }
      ],
      image: { path: `${base}.textureSrc`, label: 'Doku görseli (isteğe bağlı)' }
    };
  }

  function processDescriptor(index) {
    const item = data.about.process[index];
    if (!item) return null;
    const base = `about.process.${index}`;
    return {
      key: `process:${index}`, badge: 'SÜREÇ ADIMI', heading: item.title || 'Süreç adımı', hint: `about.process[${index}]`,
      fields: [
        { label: 'Adım numarası', path: `${base}.step` },
        { label: 'Başlık', path: `${base}.title` },
        { label: 'Açıklama', path: `${base}.desc`, long: true }
      ]
    };
  }

  function footerDescriptor() {
    return {
      key: 'site:footer', badge: 'ALT BİLGİ', heading: 'Alt bilgi',
      fields: [
        { label: 'Sol metin', path: 'site.footerLeft' },
        { label: 'Orta metin', path: 'site.footerCenter' },
        { label: 'Sağ metin', path: 'site.footerRightLabel' }
      ]
    };
  }

  function navDescriptor(index) {
    const item = data.site.navItems[index];
    if (!item) return null;
    const base = `site.navItems.${index}`;
    return {
      key: `section:${item.route}`, badge: 'MENÜ BAĞLANTISI', heading: `Menü: ${pageNames[item.route] || item.label}`, hint: base,
      fields: [{ label: 'Menüde görünen ad', path: `${base}.label` }],
      visible: { path: `${base}.visible` }
    };
  }

  function previewState() {
    return previewWin?.BenszApp?.getState?.() || null;
  }

  function currentProjectIndex() {
    const id = previewWin?.BenszApp?.getCurrentProjectId?.();
    return data.projects.findIndex((project) => String(project.id) === String(id));
  }

  function resolveDescriptor(target) {
    const elTarget = target?.closest ? target : target?.parentElement;
    if (!elTarget) return null;
    if (elTarget.closest('#brandNameLink')) return {
      key: 'site:brand', badge: 'MARKA', heading: 'Marka adı',
      fields: [{ label: 'Marka adı', path: 'site.brandName' }]
    };
    if (elTarget.closest('.hc-concept-box, #galleryTitle, #galleryDragHint')) return sectionDescriptor('ana-sayfa');
    if (elTarget.closest('.hc-aesthetic-box')) return {
      key: 'home:aesthetic', badge: 'ANA SAYFA METNİ', heading: 'Aesthetic kutusu',
      fields: [
        { label: 'Başlık', path: 'home.aestheticTitle' },
        { label: 'Metin', path: 'home.aestheticBody', long: true }
      ]
    };
    const blockEl = elTarget.closest('.home-custom-block[data-block-index]');
    if (blockEl) {
      const visibleIndexes = data.blocks.map((item, index) => item.visible !== false ? index : -1).filter((index) => index >= 0);
      const originalIndex = visibleIndexes[Number(blockEl.dataset.blockIndex)];
      if (originalIndex !== undefined) return blockDescriptor(originalIndex);
    }
    const galleryEl = elTarget.closest('.gallery-card[data-gallery-idx]');
    if (galleryEl) {
      const filter = previewDoc.querySelector('.gallery-filter-btn.is-active')?.dataset.galleryFilter || 'all';
      const visibleIndexes = data.assets.map((item, index) => item.visible !== false ? index : -1).filter((index) => index >= 0);
      const filtered = filter === 'all' ? visibleIndexes : visibleIndexes.filter((index) => data.assets[index].type === filter);
      const assetIndex = filtered[Number(galleryEl.dataset.galleryIdx)];
      if (assetIndex !== undefined) return assetDescriptor(assetIndex);
    }
    const tileEl = elTarget.closest('.collage-tile');
    if (tileEl) {
      const groups = [
        ['.hc-col-left .hc-left-media .collage-tile', 'left'],
        ['.hc-col-center .collage-tile', 'center'],
        ['.hc-col-right .hc-right-top-pair .collage-tile', 'rightPair'],
        ['.hc-col-right > .collage-tile', 'right']
      ];
      for (const [selector, col] of groups) {
        const matched = [...previewDoc.querySelectorAll(selector)];
        const position = matched.indexOf(tileEl);
        if (position < 0) continue;
        const indexes = data.home.tiles.map((item, index) => item.col === col && item.visible !== false ? index : -1).filter((index) => index >= 0);
        if (indexes[position] !== undefined) return tileDescriptor(indexes[position]);
      }
    }
    const projectEl = elTarget.closest('.project-dir-card, .pc-item');
    if (projectEl) {
      const slug = (projectEl.dataset.goRoute || '').replace(/^proje\//, '');
      const index = data.projects.findIndex((project) => String(project.id) === slug);
      if (index >= 0) return projectDescriptor(index);
    }
    const mbEl = elTarget.closest('.mb-card[data-mb-idx]');
    if (mbEl) {
      const projectIndex = currentProjectIndex();
      if (projectIndex >= 0) return moodboardDescriptor(projectIndex, Number(mbEl.dataset.mbIdx));
    }
    const specEl = elTarget.closest('.pd-spec-item');
    if (specEl) {
      const items = [...previewDoc.querySelectorAll('#pdSpecs .pd-spec-item')];
      const projectIndex = currentProjectIndex();
      if (projectIndex >= 0) return specDescriptor(projectIndex, items.indexOf(specEl));
    }
    if (elTarget.closest('#pdTitle, #pdSummary, #moodboardHandwriting, #moodboardMaterialNote')) {
      const projectIndex = currentProjectIndex();
      if (projectIndex >= 0) return projectDescriptor(projectIndex);
    }
    const visEl = elTarget.closest('#visualBlocks [data-vis-idx]');
    if (visEl) {
      const flat = [];
      let counter = 0;
      data.visual.spreads.forEach((spread, spreadIndex) => {
        flat[counter++] = { spreadIndex, kind: 'large' };
        for (let itemIndex = 0; itemIndex < 4; itemIndex++) {
          flat[counter++] = spread.small?.[itemIndex] ? { spreadIndex, kind: 'small', itemIndex } : null;
        }
      });
      const ref = flat[Number(visEl.dataset.visIdx)];
      if (ref) return visualDescriptor(ref.spreadIndex, ref.kind, ref.itemIndex);
    }
    const spreadEl = elTarget.closest('#visualBlocks .visual-spread');
    if (spreadEl) {
      const spreads = [...previewDoc.querySelectorAll('#visualBlocks .visual-spread')];
      return visualDescriptor(spreads.indexOf(spreadEl), 'spread');
    }
    if (elTarget.closest('#visualTitle, #visualSubtitle')) return sectionDescriptor('visual');
    const atolyeEl = elTarget.closest('.atolye-card[data-atolye-idx]');
    if (atolyeEl) return drawingDescriptor(Number(atolyeEl.dataset.atolyeIdx));
    if (elTarget.closest('#atolyeTitle, #atolyeSubtitle')) return sectionDescriptor('atolye');
    const materialEl = elTarget.closest('.material-card');
    if (materialEl) return materialDescriptor([...previewDoc.querySelectorAll('#materialsGrid .material-card')].indexOf(materialEl));
    const processEl = elTarget.closest('.process-item');
    if (processEl) return processDescriptor([...previewDoc.querySelectorAll('#processGrid .process-item')].indexOf(processEl));
    if (elTarget.closest('#aboutPortraitFrame')) {
      return {
        key: 'about:portrait', badge: 'HAKKINDA GÖRSELİ', heading: 'Portre görseli',
        fields: [{ label: 'Görsel açıklaması (alt)', path: 'about.portraitAlt' }],
        image: { path: 'about.portraitSrc', label: 'Portre görseli' }
      };
    }
    if (elTarget.closest('#aboutMicroLabel, #aboutHeadline, #aboutParagraphs')) {
      const paragraphEl = elTarget.closest('#aboutParagraphs p');
      const paragraphIndex = paragraphEl ? [...previewDoc.querySelectorAll('#aboutParagraphs p')].indexOf(paragraphEl) : 0;
      return {
        key: 'section:hakkinda', badge: 'HAKKINDA METNİ', heading: 'Hakkında metni',
        fields: [
          { label: 'Küçük etiket', path: 'about.microLabel' },
          { label: 'Ana başlık', path: 'about.headline', long: true },
          { label: `Paragraf ${Math.max(0, paragraphIndex) + 1}`, path: `about.paragraphs.${Math.max(0, paragraphIndex)}`, long: true }
        ]
      };
    }
    if (elTarget.closest('#aboutMaterialsTitle, #aboutMaterialsSubtitle')) return {
      key: 'about:materials-text', badge: 'MALZEME BÖLÜMÜ', heading: 'Malzeme paleti başlığı',
      fields: [
        { label: 'Başlık', path: 'about.materialsTitle' },
        { label: 'Açıklama', path: 'about.materialsSubtitle', long: true }
      ]
    };
    if (elTarget.closest('#aboutProcessTitle, #aboutProcessSubtitle')) return {
      key: 'about:process-text', badge: 'SÜREÇ BÖLÜMÜ', heading: 'Süreç başlığı',
      fields: [
        { label: 'Başlık', path: 'about.processTitle' },
        { label: 'Açıklama', path: 'about.processSubtitle', long: true }
      ]
    };
    const metaEl = elTarget.closest('.contact-meta-list > div');
    if (metaEl) {
      const index = [...previewDoc.querySelectorAll('.contact-meta-list > div')].indexOf(metaEl);
      const meta = data.contact.metaItems[index];
      if (!meta) return null;
      const base = `contact.metaItems.${index}`;
      return {
        key: `contact-meta:${index}`, badge: 'İLETİŞİM BİLGİSİ', heading: meta.label || 'İletişim bilgisi', hint: base,
        fields: [
          { label: 'Etiket', path: `${base}.label` },
          { label: 'Değer', path: `${base}.value` },
          { label: 'Bağlantı (href)', path: `${base}.href` }
        ]
      };
    }
    if (elTarget.closest('#contactMicroLabel, #contactHeadline, #contactBody')) return sectionDescriptor('on-gorusme');
    if (elTarget.closest('#footerLeft, #footerCenter, #footerRight')) return footerDescriptor();
    const navEl = elTarget.closest('#headerNav [data-route], #mobileMenuLinks [data-route]');
    if (navEl) {
      const index = data.site.navItems.findIndex((item) => item.route === navEl.dataset.route);
      if (index >= 0) return navDescriptor(index);
    }
    return null;
  }

  function selectDescriptor(descriptor) {
    if (!descriptor) return;
    selected = descriptor;
    renderLists();
    renderForm();
    switchEditorTab('item');
  }

  function selectFromStructure(kind, item) {
    if (kind === 'section') {
      selectDescriptor(sectionDescriptor(item.route));
    } else if (kind === 'project') {
      const index = data.projects.findIndex((project) => String(project.id) === String(item.id));
      selectDescriptor(projectDescriptor(index));
    } else {
      const index = data.blocks.findIndex((block) => String(block.id) === String(item.id));
      selectDescriptor(blockDescriptor(index));
    }
  }

  function switchEditorTab(name) {
    itemTab.hidden = name !== 'item';
    structureTab.hidden = name !== 'structure';
    document.querySelectorAll('[data-editor-tab]').forEach((button) => button.classList.toggle('is-active', button.dataset.editorTab === name));
  }

  function renderForm() {
    if (!selected) {
      emptyEditor.hidden = false;
      visualForm.hidden = true;
      return;
    }
    emptyEditor.hidden = true;
    visualForm.hidden = false;
    el('selectedBadge').textContent = selected.badge || 'İÇERİK';
    el('selectedHeading').textContent = selected.heading || 'Düzenleme';
    el('selectedPathText').textContent = selected.hint || '';
    visualFields.replaceChildren();
    (selected.fields || []).forEach((field) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'field';
      const label = document.createElement('label');
      label.textContent = field.label;
      const value = getPath(data, field.path);
      let input;
      if (field.long) {
        input = document.createElement('textarea');
        input.rows = 4;
        input.value = value == null ? '' : String(value);
      } else if (field.color || /^#[0-9a-f]{6}$/i.test(String(value || ''))) {
        input = document.createElement('input');
        input.type = 'color';
        input.value = /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : '#dfd6c7';
      } else {
        input = document.createElement('input');
        input.type = 'text';
        input.value = value == null ? '' : String(value);
      }
      input.dataset.path = field.path;
      input.dataset.label = field.label;
      label.htmlFor = `field-${field.path.replace(/\./g, '-')}`;
      input.id = label.htmlFor;
      wrapper.append(label, input);
      visualFields.append(wrapper);
    });
    if (selected.openProject || selected.key?.startsWith('project:') || selected.key?.startsWith('block:')) {
      const actions = document.createElement('div');
      actions.className = 'form-actions';
      if (selected.openProject) {
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'button';
        open.textContent = 'Proje detay sayfasını aç →';
        open.addEventListener('click', () => { navigatePreviewTo(`proje/${selected.openProject}`); });
        actions.append(open);
      }
      if (selected.key?.startsWith('project:') || selected.key?.startsWith('block:')) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'button delete-button';
        remove.textContent = 'Sil';
        remove.addEventListener('click', deleteSelected);
        actions.append(remove);
      }
      visualFields.append(actions);
    }
    imageEditor.hidden = !selected.image;
    if (selected.image) {
      imagePathField.value = String(getPath(data, selected.image.path) ?? '');
      updateImagePreview(getPath(data, selected.image.path));
    }
    visibleRow.hidden = !selected.visible;
    if (selected.visible) visibleField.checked = getPath(data, selected.visible.path) !== false;
    setFormStatus('');
  }

  function refreshSelectedHeading() {
    if (!selected) return;
    const titleField = selected.fields?.find((field) => field.path === 'title' || field.path.endsWith('.title') || field.path.endsWith('.alt') || field.path.endsWith('.name') || field.path.endsWith('.label'));
    if (titleField) {
      const value = getPath(data, titleField.path);
      if (value) selected.heading = String(value);
    }
    el('selectedHeading').textContent = selected.heading || 'Düzenleme';
  }

  function updateImagePreview(path) {
    const url = imageUrlForPreview(path);
    imagePreview.hidden = !url;
    dropzoneEmpty.hidden = Boolean(url);
    if (url) imagePreview.src = url;
    else imagePreview.removeAttribute('src');
  }

  function imageUrlForPreview(path) {
    const clean = String(path || '').trim();
    if (!clean) return '';
    if (previewOverrides.has(clean)) return previewOverrides.get(clean);
    if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
    if (!previewBaseAbs) return clean;
    return new URL(clean.replace(/^\/+/, ''), previewBaseAbs).href;
  }

  function afterPathChanged(path, value) {
    if (path.startsWith('projects.')) {
      (data.projectsPage?.slots || []).forEach((slot) => {
        const project = data.projects.find((item) => String(item.id) === String(slot.projectId));
        if (!project) return;
        slot.label = project.title || slot.label;
        if (project.coverImg) slot.src = project.coverImg;
      });
    }
    if ((selected?.key || '').startsWith('project:') && /\.coverImg$/.test(path) && value) {
      const project = data.projects.find((item) => `project:${item.id}` === selected.key);
      if (project && data.projectsPage) {
        data.projectsPage.slots = data.projectsPage.slots || [];
        data.projectsPage.slots.forEach((slot) => { if (String(slot.projectId) === String(project.id)) slot.src = value; });
      }
    }
  }

  function handleFieldInput(event) {
    const input = event.target.closest('[data-path]');
    if (!input || !selected) return;
    const path = input.dataset.path;
    const value = input.type === 'checkbox' ? input.checked : input.value;
    setPath(data, path, value);
    afterPathChanged(path, value);
    if (input.type === 'color') input.value = /^#[0-9a-f]{6}$/i.test(value) ? value : input.value;
    refreshSelectedHeading();
    syncPreviewSoon();
    markDirty();
  }

  function syncPreviewSoon() {
    window.clearTimeout(previewTimer);
    previewStatus.textContent = 'Taslak önizlemede…';
    previewTimer = window.setTimeout(syncPreviewNow, 110);
  }

  function absolutizeImages(value) {
    if (typeof value === 'string') return value.startsWith('images/') && previewAssetRoot ? `${previewAssetRoot}${value.replace(/^\/+/, '')}` : value;
    if (Array.isArray(value)) return value.map(absolutizeImages);
    if (value && typeof value === 'object') {
      Object.keys(value).forEach((key) => { value[key] = absolutizeImages(value[key]); });
    }
    return value;
  }

  function syncPreviewNow() {
    if (!previewReady || !previewWin?.BenszApp?.getState) return;
    const live = previewWin.BenszApp.getState();
    rootKeys.forEach((key) => {
      if (data[key] !== undefined) live[key] = absolutizeImages(clone(data[key]));
    });
    previewOverrides.forEach((url, path) => setPath(live, path, url));
    if (typeof previewWin.BenszApp.refresh === 'function') {
      previewWin.BenszApp.refresh();
      previewStatus.textContent = 'Taslak önizlemede';
    } else {
      previewStatus.textContent = 'Önizleme motoru yenileniyor; sayfayı yenileyin';
    }
    annotatePreview();
  }

  const annotateSelectors = [
    '#brandNameLink', '.hc-concept-box', '.hc-aesthetic-box', '#galleryTitle', '#galleryDragHint', '.home-custom-block',
    '.gallery-card', '.collage-tile', '.project-dir-card', '.pc-item', '#pdTitle', '#pdSummary', '#moodboardHandwriting',
    '#moodboardMaterialNote', '.pd-spec-item', '.mb-card', '#visualTitle', '#visualSubtitle', '.visual-spread',
    '#visualBlocks [data-vis-idx]', '#atolyeTitle', '#atolyeSubtitle', '.atolye-card', '#aboutMicroLabel', '#aboutHeadline',
    '#aboutParagraphs p', '#aboutPortraitFrame', '.material-card', '.process-item', '#aboutMaterialsTitle',
    '#aboutMaterialsSubtitle', '#aboutProcessTitle', '#aboutProcessSubtitle', '#contactMicroLabel', '#contactHeadline',
    '#contactBody', '.contact-meta-list > div', '#footerLeft', '#footerCenter', '#footerRight', '#headerNav [data-route]',
    '#mobileMenuLinks [data-route]'
  ];

  function annotatePreview() {
    if (!previewDoc) return;
    previewDoc.documentElement.classList.toggle('bensz-editing', editModeOn);
    annotateSelectors.forEach((selector) => {
      previewDoc.querySelectorAll(selector).forEach((node) => node.setAttribute('data-bensz-editable', 'true'));
    });
  }

  function setPreviewLoading(show, message = '') {
    previewLoading.classList.toggle('is-hidden', !show);
    if (message) previewLoading.textContent = message;
  }

  async function resolvePreviewBase() {
    for (const rel of ['../', '../yayin/']) {
      const abs = new URL(rel, window.location.href).href;
      try {
        const response = await fetch(`${abs}index.html`, { cache: 'no-store' });
        if (!response.ok) continue;
        const template = await response.text();
        if (template.includes('id="homeMainStack"') && template.includes('site-defaults.js')) return abs;
      } catch (_) {
      }
    }
    throw new Error('Yayın sayfası bulunamadı. GitHub Pages yayınının hazır olmasını bekleyin veya yerelde npm run build çalıştırın.');
  }

  async function setupPreview() {
    previewReady = false;
    previewDoc = null;
    previewWin = null;
    setPreviewLoading(true, 'Site önizlemesi hazırlanıyor…');
    try {
      previewBaseAbs = await resolvePreviewBase();
      previewAssetRoot = /\/yayin\/$/.test(previewBaseAbs) ? new URL('../', previewBaseAbs).href : previewBaseAbs;
      const response = await fetch(`${previewBaseAbs}index.html`, { cache: 'no-store' });
      const template = await response.text();
      const safeJson = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      const historyShim = `<script>(function(){try{var p=history.pushState.bind(history),r=history.replaceState.bind(history);history.pushState=function(){try{return p.apply(history,arguments)}catch(e){}};history.replaceState=function(){try{return r.apply(history,arguments)}catch(e){}};}catch(e){}})();<\/script>`;
      const editStyle = `<style>html.bensz-editing [data-bensz-editable]{cursor:pointer}html.bensz-editing [data-bensz-editable]:hover{outline:2px solid #c78d37!important;outline-offset:3px!important;background-color:rgba(199,141,55,.06)!important}</style>`;
      const dataScript = `<script>window.BENSZ_PUBLISHED_DATA = ${safeJson};<\/script>`;
      let html = template.replace(/<head([^>]*)>/i, `<head$1>\n<base href="${previewBaseAbs}">`);
      if (!template.toLowerCase().includes('<head')) html = `<base href="${previewBaseAbs}">${template}`;
      if (html.toLowerCase().includes('</head>')) html = html.replace(/<\/head>/i, `${historyShim}\n${editStyle}\n${dataScript}\n</head>`);
      else html = `${dataScript}${html}`;
      if (!html.includes('BENSZ_PUBLISHED_DATA')) throw new Error('Önizleme şablonuna içerik eklenemedi.');
      previewFrame.srcdoc = html;
    } catch (error) {
      setPreviewLoading(true, error.message || 'Önizleme yüklenemedi.');
      previewStatus.textContent = 'Önizleme yok';
    }
  }

  function attachPreviewListeners() {
    if (!previewDoc) return;
    previewDoc.addEventListener('click', (event) => {
      if (editModeOn) {
        const descriptor = resolveDescriptor(event.target);
        if (descriptor) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          selectDescriptor(descriptor);
          return;
        }
      }
      window.setTimeout(updatePageUiFromPreview, 60);
    }, true);
  }

  function updatePageUiFromPreview() {
    const route = previewWin?.BenszApp?.getCurrentRoute?.() || 'ana-sayfa';
    currentPageRoute = route;
    const base = route.startsWith('proje/') ? 'projeler' : route;
    previewPageLabel.textContent = route.startsWith('proje/') ? 'Proje Detayı' : (pageNames[base] || base);
    document.querySelectorAll('#pageTabs [data-page]').forEach((button) => button.classList.toggle('is-active', button.dataset.page === base));
  }

  function navigatePreviewTo(page) {
    currentPageRoute = page;
    const base = page.startsWith('proje/') ? 'projeler' : page;
    previewPageLabel.textContent = page.startsWith('proje/') ? 'Proje Detayı' : (pageNames[base] || base);
    document.querySelectorAll('#pageTabs [data-page]').forEach((button) => button.classList.toggle('is-active', button.dataset.page === base));
    if (previewReady && previewWin?.BenszApp?.navigateTo) previewWin.BenszApp.navigateTo(page);
  }

  function onPreviewLoad() {
    if (!previewFrame.contentWindow?.BenszApp) return;
    previewWin = previewFrame.contentWindow;
    previewDoc = previewWin.document;
    previewReady = true;
    setPreviewLoading(false);
    attachPreviewListeners();
    syncPreviewNow();
    navigatePreviewTo(currentPageRoute || 'ana-sayfa');
    previewStatus.textContent = 'Canlı önizleme hazır';
  }

  function markDirty() {
    dirty = true;
    if (autoSaveToggle.checked) scheduleAutoSave();
    else setStatus('Değişiklik bekliyor. Kaydet ve Yayınla düğmesine basın.');
  }

  function scheduleAutoSave() {
    window.clearTimeout(autoSaveTimer);
    setStatus('Değişiklik algılandı; otomatik kayıt sırada…');
    autoSaveTimer = window.setTimeout(saveContent, 1200);
  }

  async function saveContent() {
    if (!token || !data) return;
    if (saving) {
      saveAgain = true;
      return;
    }
    saving = true;
    saveAgain = false;
    data.updatedAt = new Date().toISOString();
    const snapshot = JSON.stringify(data, null, 2) + '\n';
    setStatus('Kaydediliyor…');
    try {
      const current = await githubRequest(`/contents/data/icerik.json?ref=${encodeURIComponent(branch)}`);
      await githubRequest('/contents/data/icerik.json', {
        method: 'PUT',
        body: JSON.stringify({ message: 'CMS: içerik ve sıralama güncellendi', content: encodeBase64(snapshot), sha: current.sha, branch })
      });
      dirty = JSON.stringify(data, null, 2) + '\n' !== snapshot;
      setStatus(dirty ? 'Bazı değişiklikler kayıt sırasında yapıldı; tekrar kaydedin.' : 'GitHub’a gönderildi, yayın 10–30 saniye içinde güncellenir.', dirty ? '' : 'success');
    } catch (error) {
      dirty = true;
      setStatus(error.message || 'Kaydetme başarısız oldu.', 'error');
    } finally {
      saving = false;
      if ((saveAgain || dirty) && autoSaveToggle.checked) scheduleAutoSave();
      saveAgain = false;
    }
  }

  function makeId(prefix) {
    return `${prefix}-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  }

  function clearSelection() {
    selected = null;
    renderLists();
    renderForm();
  }

  function addItem(kind) {
    if (kind === 'project') {
      const id = makeId('proje');
      const project = { id, visible: true, code: `PROJE ${String(data.projects.length + 1).padStart(2, '0')}`, title: 'Yeni proje', category: '', location: '', year: String(new Date().getFullYear()), area: '', scale: '', coverImg: '', defaultSpread: 15, handwriting: '', materialNote: '', summary: '', specs: [], moodboard: [] };
      data.projects.push(project);
      const index = data.projectsPage.slots.length;
      data.projectsPage.slots.push({ id: makeId('slot'), projectId: id, src: 'assets/hero-pavilion.jpg', label: project.title, isPlan: false, grayscale: false, x: (index * 17) % 70 + 5, y: (index * 19) % 65 + 5, w: 22, h: 24, z: index + 1 });
      selectFromStructure('project', project);
    } else {
      const id = makeId('blok');
      const block = { id, visible: true, title: 'Yeni içerik bloğu', subtitle: '', description: '', image: '' };
      data.blocks.push(block);
      selectFromStructure('block', block);
    }
    el('addMenu').hidden = true;
    syncPreviewNow();
    markDirty();
  }

  function deleteSelected() {
    if (!selected) return;
    if (selected.key?.startsWith('project:')) {
      const id = selected.key.slice(8);
      const project = data.projects.find((item) => String(item.id) === id);
      if (!project || !window.confirm(`“${project.title}” projesi silinsin mi?`)) return;
      data.projects = data.projects.filter((item) => String(item.id) !== id);
      data.projectsPage.slots = data.projectsPage.slots.filter((slot) => String(slot.projectId) !== id);
    } else if (selected.key?.startsWith('block:')) {
      const id = selected.key.slice(6);
      const block = data.blocks.find((item) => String(item.id) === id);
      if (!block || !window.confirm(`“${block.title}” bloğu silinsin mi?`)) return;
      data.blocks = data.blocks.filter((item) => String(item.id) !== id);
    } else {
      return;
    }
    clearSelection();
    syncPreviewNow();
    markDirty();
  }

  function persistOrder(kind, ids) {
    const source = kind === 'sections' ? data.site.navItems : kind === 'blocks' ? data.blocks : data.projects;
    const index = new Map(source.map((item) => [String(item.id), item]));
    const ordered = ids.map((id) => index.get(String(id))).filter(Boolean);
    if (kind === 'sections') data.site.navItems = ordered;
    else if (kind === 'blocks') data.blocks = ordered;
    else data.projects = ordered;
    clearSelection();
    syncPreviewNow();
    markDirty();
  }

  async function uploadImage(file) {
    if (!selected?.image) return;
    const extension = file.name.split('.').pop().toLowerCase();
    const allowed = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    if (!allowed[extension] || (file.type && file.type !== allowed[extension])) throw new Error('Yalnızca JPG, JPEG, PNG veya WebP yüklenebilir.');
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Görsel 5 MB sınırını aşmamalı.');
    setFormStatus('Görsel GitHub’a yükleniyor…');
    const path = `images/${makeId('image')}.${extension}`;
    await githubRequest(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: 'CMS: görsel yükle', content: encodeBase64(await file.arrayBuffer()), branch }) });
    previewOverrides.set(path, `${rawRoot}${path}`);
    setPath(data, selected.image.path, path);
    afterPathChanged(selected.image.path, path);
    imagePathField.value = path;
    updateImagePreview(path);
    syncPreviewNow();
    markDirty();
    setFormStatus('Görsel depoya yüklendi ve karta bağlandı.', 'success');
  }

  async function connect(candidate) {
    token = candidate.trim();
    data = await getContent();
    ensureCollections();
    sessionStorage.setItem(tokenKey, token);
    loginView.hidden = true;
    cmsView.hidden = false;
    autoSaveToggle.checked = sessionStorage.getItem(autoSaveKey) === 'true';
    editModeOn = editModeToggle.checked = true;
    previewOverrides = new Map();
    selected = null;
    currentPageRoute = 'ana-sayfa';
    renderLists();
    renderForm();
    updatePageUiFromPreview();
    previewPageLabel.textContent = pageNames[currentPageRoute];
    setStatus('GitHub’dan içerik yüklendi. Önizlemede bir öğeye tıklayarak düzenleyin.', 'success');
    await setupPreview();
  }

  function logout() {
    sessionStorage.removeItem(tokenKey);
    sessionStorage.removeItem(autoSaveKey);
    token = '';
    data = null;
    selected = null;
    previewReady = false;
    previewDoc = null;
    previewWin = null;
    previewOverrides = new Map();
    previewFrame.removeAttribute('srcdoc');
    cmsView.hidden = true;
    loginView.hidden = false;
    tokenInput.value = '';
    loginStatus.textContent = 'Çıkış yapıldı; token bu sekmeden silindi.';
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const candidate = tokenInput.value.trim();
    if (!candidate) return;
    loginStatus.textContent = 'GitHub deposu doğrulanıyor…';
    try {
      await connect(candidate);
      tokenInput.value = '';
    } catch (error) {
      token = '';
      sessionStorage.removeItem(tokenKey);
      loginStatus.textContent = error.message || 'Depoya bağlanılamadı.';
    }
  });

  el('logoutButton').addEventListener('click', logout);
  el('publishButton').addEventListener('click', saveContent);
  autoSaveToggle.addEventListener('change', () => {
    sessionStorage.setItem(autoSaveKey, String(autoSaveToggle.checked));
    if (autoSaveToggle.checked && dirty) scheduleAutoSave();
    else if (!autoSaveToggle.checked) setStatus('Otomatik kayıt kapalı; değişiklikler yayınlanmaz.');
  });
  editModeToggle.addEventListener('change', () => {
    editModeOn = editModeToggle.checked;
    annotatePreview();
    editHint.textContent = editModeOn ? 'Düzenlemek için metne veya fotoğrafa tıklayın' : 'Gezinme modu: siteyi ziyaretçi gibi kullanabilirsiniz';
    if (!previewReady && data) setupPreview();
  });
  document.querySelectorAll('[data-editor-tab]').forEach((button) => button.addEventListener('click', () => switchEditorTab(button.dataset.editorTab)));
  document.querySelectorAll('#pageTabs [data-page]').forEach((button) => button.addEventListener('click', () => navigatePreviewTo(button.dataset.page)));
  document.querySelectorAll('[data-device]').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('[data-device]').forEach((item) => item.classList.toggle('is-active', item === button));
    previewStage.classList.toggle('is-mobile', button.dataset.device === 'mobile');
  }));
  el('reloadPreview').addEventListener('click', () => { if (data) setupPreview(); });
  el('addItemButton').addEventListener('click', () => { el('addMenu').hidden = !el('addMenu').hidden; });
  document.querySelectorAll('[data-add-kind]').forEach((button) => button.addEventListener('click', () => addItem(button.dataset.addKind)));
  visualForm.addEventListener('submit', (event) => event.preventDefault());
  visualFields.addEventListener('input', handleFieldInput);
  visualFields.addEventListener('change', handleFieldInput);
  visibleField.addEventListener('change', () => {
    if (!selected?.visible) return;
    setPath(data, selected.visible.path, visibleField.checked);
    syncPreviewSoon();
    markDirty();
  });
  imagePathField.addEventListener('change', () => {
    if (!selected?.image) return;
    const path = imagePathField.value.trim();
    setPath(data, selected.image.path, path);
    afterPathChanged(selected.image.path, path);
    updateImagePreview(path);
    syncPreviewSoon();
    markDirty();
  });

  el('chooseImageButton').addEventListener('click', (event) => { event.stopPropagation(); imageFile.click(); });
  dropzone.addEventListener('click', () => imageFile.click());
  dropzone.addEventListener('dragover', (event) => { event.preventDefault(); dropzone.classList.add('is-over'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-over'));
  dropzone.addEventListener('drop', async (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-over');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      try { await uploadImage(file); } catch (error) { setFormStatus(error.message, 'error'); }
    }
  });
  imageFile.addEventListener('change', async () => {
    const file = imageFile.files?.[0];
    if (!file) return;
    try { await uploadImage(file); } catch (error) { setFormStatus(error.message, 'error'); }
    imageFile.value = '';
  });

  previewFrame.addEventListener('load', onPreviewLoad);

  [['sectionsList', 'sections'], ['blocksList', 'blocks'], ['projectsList', 'projects']].forEach(([id, kind]) => {
    const list = el(id);
    if (typeof Sortable !== 'undefined') new Sortable(list, { animation: 150, handle: '.drag-grip', ghostClass: 'sort-ghost', onEnd: () => persistOrder(kind, [...list.querySelectorAll('.cms-card')].map((card) => card.dataset.id)) });
  });

  const savedToken = sessionStorage.getItem(tokenKey);
  if (savedToken) {
    loginStatus.textContent = 'Oturum doğrulanıyor…';
    connect(savedToken).then(() => { loginStatus.textContent = ''; }).catch((error) => {
      sessionStorage.removeItem(tokenKey);
      token = '';
      loginStatus.textContent = error.message || 'Token süresi dolmuş olabilir. Yeniden giriş yapın.';
    });
  }
})();
