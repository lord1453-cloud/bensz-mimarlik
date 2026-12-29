'use strict';

(() => {
  const owner = 'lord1453-cloud';
  const repository = 'bensz-mimarlik';
  const branch = 'main';
  const apiRoot = `https://api.github.com/repos/${owner}/${repository}`;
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
  const sectionsList = el('sectionsList');
  const blocksList = el('blocksList');
  const projectsList = el('projectsList');
  const itemForm = el('itemForm');
  const emptyEditor = el('emptyEditor');
  const titleField = el('titleField');
  const subtitleField = el('subtitleField');
  const descriptionField = el('descriptionField');
  const menuLabelField = el('menuLabelField');
  const menuLabel = el('menuLabel');
  const imageField = el('imageField');
  const imagePathField = el('imagePathField');
  const visibleField = el('visibleField');
  const imageFile = el('imageFile');
  const dropzone = el('dropzone');
  const dropzoneEmpty = el('dropzoneEmpty');
  const imagePreview = el('imagePreview');
  const formStatus = el('formStatus');
  let token = '';
  let data = null;
  let selected = null;
  let autoSaveTimer = 0;
  let saving = false;
  let saveAgain = false;
  let dirty = false;
  const names = {
    'ana-sayfa': 'Ana sayfa', projeler: 'Projeler', visual: 'Visual', atolye: 'Atölye', hakkinda: 'Hakkında', 'on-gorusme': 'Ön görüşme'
  };
  const routeFields = {
    visual: { title: ['visual', 'title'], subtitle: ['visual', 'subtitle'], description: ['visual', 'spreads', 0, 'quote'], image: ['visual', 'spreads', 0, 'large', 'src'] },
    atolye: { title: ['atolye', 'title'], subtitle: ['atolye', 'subtitle'], description: ['atolye', 'drawings', 0, 'caption'], image: ['atolye', 'drawings', 0, 'src'] },
    hakkinda: { title: ['about', 'headline'], subtitle: ['about', 'microLabel'], description: ['about', 'paragraphs', 0], image: ['about', 'portraitSrc'] },
    'on-gorusme': { title: ['contact', 'headline'], subtitle: ['contact', 'microLabel'], description: ['contact', 'body'], image: null },
    projeler: { title: ['projectsPage', 'title'], subtitle: ['projectsPage', 'subtitle'], description: ['projectsPage', 'description'], image: ['projectsPage', 'slots', 0, 'src'] }
  };

  function setStatus(message, type = '') {
    statusBar.textContent = message;
    statusBar.className = `status-bar${type ? ` is-${type}` : ''}`;
  }

  async function githubRequest(path, options = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(`${apiRoot}${path}`, { ...options, headers });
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

  function ensureCollections() {
    if (!data.site) data.site = {};
    if (!Array.isArray(data.site.navItems)) data.site.navItems = [];
    if (!Array.isArray(data.projects)) data.projects = [];
    if (!Array.isArray(data.blocks)) data.blocks = [];
    if (!data.projectsPage) data.projectsPage = {};
    if (!Array.isArray(data.projectsPage.slots)) data.projectsPage.slots = [];
  }

  async function getContent() {
    const file = await githubRequest(`/contents/data/icerik.json?ref=${encodeURIComponent(branch)}`);
    if (file.encoding !== 'base64' || !file.content) throw new Error('data/icerik.json dosyası okunamadı.');
    const parsed = JSON.parse(decodeBase64(file.content));
    if (!parsed || !parsed.site || !Array.isArray(parsed.projects)) throw new Error('data/icerik.json şeması hatalı.');
    return parsed;
  }

  function makeCard(kind, item, title, subtitle) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `cms-card${selected?.kind === kind && selected.id === String(item.id) ? ' is-selected' : ''}`;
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
    card.addEventListener('click', (event) => { if (!event.target.closest('.drag-grip')) selectItem(kind, item.id); });
    return card;
  }

  function renderLists() {
    if (!data) return;
    sectionsList.replaceChildren(...data.site.navItems.map((item) => makeCard('section', item, names[item.route] || item.label, item.route)));
    blocksList.replaceChildren(...data.blocks.map((item) => makeCard('block', item, item.title, 'İçerik bloğu')));
    projectsList.replaceChildren(...data.projects.map((item) => makeCard('project', item, item.title, [item.category, item.location].filter(Boolean).join(' · '))));
    el('sectionCount').textContent = String(data.site.navItems.length);
    el('blockCount').textContent = String(data.blocks.length);
    el('projectCount').textContent = String(data.projects.length);
  }

  function readPath(path) {
    return path ? path.reduce((value, part) => value == null ? undefined : value[part], data) : '';
  }

  function writePath(path, value) {
    if (!path) return;
    let target = data;
    path.slice(0, -1).forEach((part, index) => {
      const next = path[index + 1];
      if (target[part] == null) target[part] = typeof next === 'number' ? [] : {};
      target = target[part];
    });
    target[path[path.length - 1]] = value;
  }

  function selectedItem() {
    if (!selected) return null;
    if (selected.kind === 'section') return data.site.navItems.find((item) => String(item.id) === selected.id) || null;
    if (selected.kind === 'project') return data.projects.find((item) => String(item.id) === selected.id) || null;
    return data.blocks.find((item) => String(item.id) === selected.id) || null;
  }

  function modelFor(item) {
    if (selected.kind === 'section') {
      const paths = routeFields[item.route] || {};
      return { item, paths, title: readPath(paths.title) ?? item.label ?? '', subtitle: readPath(paths.subtitle) ?? '', description: readPath(paths.description) ?? '', image: readPath(paths.image) ?? '', visible: item.visible !== false, menuLabel: item.label || '' };
    }
    if (selected.kind === 'project') return { item, title: item.title || '', subtitle: item.category || '', description: item.summary || '', image: item.coverImg || '', visible: item.visible !== false };
    return { item, title: item.title || '', subtitle: item.subtitle || '', description: item.description || '', image: item.image || '', visible: item.visible !== false };
  }

  function selectItem(kind, id) {
    selected = { kind, id: String(id) };
    renderLists();
    renderEditor();
  }

  function renderEditor() {
    const item = selectedItem();
    if (!item) {
      emptyEditor.hidden = false;
      itemForm.hidden = true;
      return;
    }
    const model = modelFor(item);
    emptyEditor.hidden = true;
    itemForm.hidden = false;
    el('selectedType').textContent = selected.kind === 'section' ? 'BÖLÜM' : selected.kind === 'project' ? 'PROJE KARTI' : 'İÇERİK BLOĞU';
    el('selectedTitle').textContent = model.title || model.menuLabel || 'Düzenleme';
    menuLabelField.hidden = selected.kind !== 'section';
    menuLabel.value = model.menuLabel || '';
    titleField.value = String(model.title || '');
    subtitleField.value = String(model.subtitle || '');
    descriptionField.value = String(model.description || '');
    imagePathField.value = String(model.image || '');
    visibleField.checked = model.visible;
    imageField.hidden = selected.kind === 'section' && !model.paths.image;
    updateImagePreview(model.image);
  }

  function updateImagePreview(path) {
    const clean = String(path || '').replace(/^\/+/, '');
    imagePreview.hidden = !clean;
    dropzoneEmpty.hidden = Boolean(clean);
    if (clean) imagePreview.src = clean.startsWith('http') ? clean : `../${clean}`;
    else imagePreview.removeAttribute('src');
  }

  function applyEditor() {
    const item = selectedItem();
    if (!item) return;
    if (selected.kind === 'section') {
      const paths = routeFields[item.route] || {};
      item.label = menuLabel.value.trim();
      item.visible = visibleField.checked;
      writePath(paths.title, titleField.value);
      writePath(paths.subtitle, subtitleField.value);
      writePath(paths.description, descriptionField.value);
      writePath(paths.image, imagePathField.value.trim());
    } else if (selected.kind === 'project') {
      item.title = titleField.value;
      item.category = subtitleField.value;
      item.summary = descriptionField.value;
      item.coverImg = imagePathField.value.trim();
      item.visible = visibleField.checked;
      (data.projectsPage.slots || []).forEach((slot) => {
        if (slot.projectId !== item.id) return;
        slot.label = item.title;
        if (item.coverImg) slot.src = item.coverImg;
      });
    } else {
      item.title = titleField.value;
      item.subtitle = subtitleField.value;
      item.description = descriptionField.value;
      item.image = imagePathField.value.trim();
      item.visible = visibleField.checked;
    }
    el('selectedTitle').textContent = titleField.value || menuLabel.value || 'Düzenleme';
    updateImagePreview(imagePathField.value);
    renderLists();
    markDirty();
  }

  function markDirty() {
    dirty = true;
    if (autoSaveToggle.checked) scheduleAutoSave();
    else setStatus('Değişiklik bekliyor. Kaydet ve Yayınla düğmesine basın.');
  }

  function scheduleAutoSave() {
    window.clearTimeout(autoSaveTimer);
    setStatus('Değişiklik algılandı; otomatik kayıt sırada…');
    autoSaveTimer = window.setTimeout(saveContent, 1000);
  }

  function encodeBase64(value) {
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value : new Uint8Array(value);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    return btoa(binary);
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

  function addItem(kind) {
    if (kind === 'project') {
      const id = makeId('proje');
      const project = { id, visible: true, code: `PROJE ${String(data.projects.length + 1).padStart(2, '0')}`, title: 'Yeni proje', category: '', location: '', year: String(new Date().getFullYear()), area: '', scale: '', coverImg: '', defaultSpread: 15, handwriting: '', materialNote: '', summary: '', specs: [], moodboard: [] };
      data.projects.push(project);
      const index = data.projectsPage.slots.length;
      data.projectsPage.slots.push({ id: makeId('slot'), projectId: id, src: 'assets/hero-pavilion.jpg', label: project.title, isPlan: false, grayscale: false, x: (index * 17) % 70 + 5, y: (index * 19) % 65 + 5, w: 22, h: 24, z: index + 1 });
      selectItem('project', id);
    } else {
      const id = makeId('blok');
      const block = { id, visible: true, title: 'Yeni içerik bloğu', subtitle: '', description: '', image: '' };
      data.blocks.push(block);
      selectItem('block', id);
    }
    markDirty();
    document.getElementById('addMenu').hidden = true;
  }

  function deleteSelected() {
    if (!selected || selected.kind === 'section') return;
    const item = selectedItem();
    if (!item || !window.confirm(`“${item.title}” öğesi silinsin mi?`)) return;
    if (selected.kind === 'project') {
      data.projects = data.projects.filter((entry) => String(entry.id) !== selected.id);
      data.projectsPage.slots = data.projectsPage.slots.filter((slot) => String(slot.projectId) !== selected.id);
    } else {
      data.blocks = data.blocks.filter((entry) => String(entry.id) !== selected.id);
    }
    selected = null;
    renderLists();
    itemForm.hidden = true;
    emptyEditor.hidden = false;
    markDirty();
  }

  function persistOrder(kind, ids) {
    const source = kind === 'sections' ? data.site.navItems : kind === 'blocks' ? data.blocks : data.projects;
    const index = new Map(source.map((item) => [String(item.id), item]));
    const ordered = ids.map((id) => index.get(String(id))).filter(Boolean);
    if (kind === 'sections') data.site.navItems = ordered;
    else if (kind === 'blocks') data.blocks = ordered;
    else data.projects = ordered;
    renderLists();
    markDirty();
  }

  async function uploadImage(file) {
    const extension = file.name.split('.').pop().toLowerCase();
    const allowed = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    if (!allowed[extension] || (file.type && file.type !== allowed[extension])) throw new Error('Yalnızca JPG, JPEG, PNG veya WebP yüklenebilir.');
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Görsel 5 MB sınırını aşmamalı.');
    setFormMessage('Görsel GitHub’a yükleniyor…');
    const path = `images/${makeId('image')}.${extension}`;
    await githubRequest(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: 'CMS: görsel yükle', content: encodeBase64(await file.arrayBuffer()), branch }) });
    imagePathField.value = path;
    applyEditor();
    setFormMessage('Görsel depoya yüklendi ve karta bağlandı.');
  }

  function setFormMessage(message, type = '') {
    formStatus.textContent = message;
    formStatus.className = `form-status${type ? ` is-${type}` : ''}`;
  }

  async function connect(candidate) {
    token = candidate.trim();
    data = await getContent();
    ensureCollections();
    sessionStorage.setItem(tokenKey, token);
    loginView.hidden = true;
    cmsView.hidden = false;
    autoSaveToggle.checked = sessionStorage.getItem(autoSaveKey) === 'true';
    renderLists();
    setStatus('GitHub’dan içerik yüklendi.', 'success');
  }

  function logout() {
    sessionStorage.removeItem(tokenKey);
    sessionStorage.removeItem(autoSaveKey);
    token = '';
    data = null;
    selected = null;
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

  document.getElementById('logoutButton').addEventListener('click', logout);
  document.getElementById('publishButton').addEventListener('click', saveContent);
  autoSaveToggle.addEventListener('change', () => {
    sessionStorage.setItem(autoSaveKey, String(autoSaveToggle.checked));
    if (autoSaveToggle.checked && dirty) scheduleAutoSave();
    else if (!autoSaveToggle.checked) setStatus('Otomatik kayıt kapalı; değişiklikler yayınlanmaz.');
  });
  document.getElementById('addItemButton').addEventListener('click', () => { document.getElementById('addMenu').hidden = !document.getElementById('addMenu').hidden; });
  document.querySelectorAll('[data-add-kind]').forEach((button) => button.addEventListener('click', () => addItem(button.dataset.addKind)));
  document.getElementById('deleteItemButton').addEventListener('click', deleteSelected);
  itemForm.addEventListener('input', applyEditor);
  visibleField.addEventListener('change', applyEditor);
  imagePathField.addEventListener('change', applyEditor);

  document.getElementById('chooseImageButton').addEventListener('click', (event) => { event.stopPropagation(); imageFile.click(); });
  dropzone.addEventListener('click', () => imageFile.click());
  dropzone.addEventListener('dragover', (event) => { event.preventDefault(); dropzone.classList.add('is-over'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-over'));
  dropzone.addEventListener('drop', async (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-over');
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      try { await uploadImage(file); } catch (error) { setFormMessage(error.message, 'error'); }
    }
  });
  imageFile.addEventListener('change', async () => {
    const file = imageFile.files?.[0];
    if (!file) return;
    try { await uploadImage(file); } catch (error) { setFormMessage(error.message, 'error'); }
    imageFile.value = '';
  });

  [['sectionsList', 'sections'], ['blocksList', 'blocks'], ['projectsList', 'projects']].forEach(([id, kind]) => {
    const list = document.getElementById(id);
    if (typeof Sortable !== 'undefined') new Sortable(list, { animation: 150, handle: '.drag-grip', ghostClass: 'sort-ghost', onEnd: () => persistOrder(kind, [...list.querySelectorAll('.cms-card')].map((card) => card.dataset.id)) });
  });

  const savedToken = sessionStorage.getItem(tokenKey);
  if (savedToken) connect(savedToken).catch((error) => {
    sessionStorage.removeItem(tokenKey);
    token = '';
    loginStatus.textContent = error.message || 'Token süresi dolmuş olabilir. Yeniden giriş yapın.';
  });
})();
