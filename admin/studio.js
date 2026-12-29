'use strict';

(() => {
  const form = document.getElementById('studioForm');
  const inspector = document.getElementById('inspector');
  const jsonField = document.getElementById('contentJson');
  const advancedJson = document.getElementById('advancedJson');
  const previewFrame = document.getElementById('previewFrame');
  const previewStatus = document.getElementById('previewStatus');
  const draftLabel = document.getElementById('draftLabel');
  const draftIndicator = document.getElementById('draftIndicator');
  const selectedLabel = document.getElementById('selectedLabel');
  const token = document.getElementById('csrfToken').value;
  const labels = {
    site: 'Site kimliği ve menü', design: 'Tema ve tasarım', home: 'Ana sayfa', assets: 'Görsel galerisi',
    projectsPage: 'Proje kolajı', projects: 'Projeler', visual: 'Visual sayfası', atolye: 'Atölye',
    about: 'Hakkında', contact: 'İletişim', media: 'Medya ayarları', title: 'Başlık', subtitle: 'Alt başlık',
    description: 'Açıklama', summary: 'Proje açıklaması', category: 'Kategori', location: 'Konum', year: 'Yıl',
    area: 'Alan', scale: 'Ölçek', visible: 'Yayında göster', src: 'Görsel yolu', img: 'Görsel yolu',
    alt: 'Görsel açıklaması', caption: 'Altyazı', label: 'Etiket', name: 'İsim', value: 'Değer', href: 'Bağlantı',
    code: 'Renk kodu', bg: 'Arka plan rengi', bgSoft: 'Yumuşak zemin rengi', bgStage: 'Sahne rengi',
    planBg: 'Plan rengi', ink: 'Metin rengi', inkSecondary: 'İkincil metin rengi', inkMuted: 'Soluk metin rengi',
    accent: 'Vurgu rengi', headingColor: 'Başlık rengi', lineOpacity: 'Çizgi opaklığı', brandFont: 'Marka yazı tipi',
    sansFont: 'Gövde yazı tipi', handFont: 'El yazısı tipi', baseFontSize: 'Temel yazı boyutu', bodyLineHeight: 'Satır aralığı',
    headingTracking: 'Başlık harf aralığı', headingWeight: 'Başlık kalınlığı', radiusPx: 'Köşe yuvarlaklığı',
    maxWidth: 'Maksimum içerik genişliği', gapScale: 'Boşluk ölçeği', hoverZoom: 'Üzerine gelince yakınlaştır',
    motionSpeed: 'Animasyon hızı', showGallery: 'Galeriyi göster', showCollage: 'Kolajı göster',
    conceptTitle: 'Tanıtım başlığı', conceptBody: 'Tanıtım metni', galleryTitle: 'Galeri başlığı', galleryDragHint: 'Galeri yönlendirmesi',
    headline: 'Ana başlık', paragraphs: 'Paragraflar', portraitSrc: 'Portre görseli', portraitAlt: 'Portre açıklaması',
    materialsTitle: 'Malzeme başlığı', materialsSubtitle: 'Malzeme açıklaması', processTitle: 'Süreç başlığı',
    processSubtitle: 'Süreç açıklaması', signatureText: 'İmza metni', targetRoute: 'Hedef sayfa', clickAction: 'Tıklama eylemi',
    roman: 'Sıra etiketi', source: 'Kaynak', swatch: 'Renk örneği', footerLeft: 'Alt bilgi sol metni',
    footerCenter: 'Alt bilgi orta metni', footerRightLabel: 'Alt bilgi sağ metni', mobileMeta: 'Mobil alt bilgi',
    navItems: 'Gezinme bağlantıları', scopeOptions: 'İletişim konu seçenekleri', metaItems: 'İletişim bilgileri',
    contact: 'İletişim', email: 'E-posta', phone: 'Telefon', address: 'Adres', endpointUrl: 'Form adresi',
    recipientEmail: 'Alıcı e-posta', deliveryMode: 'Form gönderim yöntemi', faviconCustom: 'Özel favicon',
    process: 'Çalışma aşamaları', materials: 'Malzeme kartları', drawings: 'Çizim galerisi', spreads: 'Galeri sayfaları',
    small: 'Küçük görseller', large: 'Ana görsel', slots: 'Kolaj görsel yuvaları', tiles: 'Ana sayfa görsel yuvaları',
    specs: 'Proje teknik bilgileri', moodboard: 'Moodboard kartları', assets: 'Görsel kartları',
    showMaterials: 'Malzemeleri göster', showProcess: 'Süreci göster', showSignature: 'İmzayı göster',
    showVisitorThemeToggle: 'Ziyaretçi tema düğmesi', autoHideHeader: 'Otomatik gizlenen üst menü',
    headerHeight: 'Üst menü yüksekliği', footerCenterSyncHex: 'Renk koduyla eşitle', footerRightRoute: 'Alt bilgi bağlantısı',
    isCta: 'Vurgu düğmesi', visible: 'Görünür', type: 'Görsel türü', typeLabel: 'Tür etiketi',
    ratioClass: 'Görsel oranı', isPlan: 'Plan görseli', grayscale: 'Siyah-beyaz', focalX: 'Yatay odak', focalY: 'Dikey odak',
    aspect: 'En-boy oranı', roleClass: 'Yerleşim biçimi', col: 'Kolon', hint: 'Görsel ipucu',
    defaultSpread: 'Başlangıç yerleşimi', handwriting: 'El yazısı notu', materialNote: 'Malzeme notu'
  };
  const excluded = new Set(['schemaVersion', 'updatedAt', 'migrationPending']);
  let data = JSON.parse(document.getElementById('studioData').textContent);
  let previewTimer = 0;
  let previewReady = false;
  let previewPending = false;
  let lastPreviewJson = '';

  function labelFor(key) {
    return labels[key] || String(key).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, (letter) => letter.toLocaleUpperCase('tr'));
  }

  function partsOf(path) {
    return path.split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part);
  }

  function getAt(root, path) {
    return partsOf(path).reduce((value, part) => value == null ? undefined : value[part], root);
  }

  function setAt(root, path, value) {
    const parts = partsOf(path);
    let target = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      const next = parts[i + 1];
      if (target[part] == null) target[part] = typeof next === 'number' ? [] : {};
      target = target[part];
    }
    target[parts[parts.length - 1]] = value;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function itemTitle(value, index) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return String(value.title || value.name || value.label || value.code || value.id || `Öğe ${index + 1}`);
    }
    return String(value ?? `Öğe ${index + 1}`).slice(0, 60);
  }

  function setUniqueIds(value, suffix) {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((item) => setUniqueIds(item, suffix));
    Object.entries(value).forEach(([key, child]) => {
      if (key === 'id' && typeof child === 'string') value[key] = `${child}-${suffix}`;
      else if (child && typeof child === 'object') value[key] = setUniqueIds(child, suffix);
    });
    return value;
  }

  function newArrayItem(path, array) {
    const last = path.split('.').pop();
    if (last === 'projects') {
      const suffix = Date.now().toString(36);
      return { id: `yeni-proje-${suffix}`, visible: false, code: `PROJE ${String(array.length + 1).padStart(2, '0')}`, title: 'Yeni proje', category: '', location: '', year: String(new Date().getFullYear()), area: '', scale: '', defaultSpread: 15, handwriting: '', materialNote: '', summary: '', specs: [], moodboard: [] };
    }
    if (array.length) {
      const item = clone(array[0]);
      return setUniqueIds(item, Date.now().toString(36));
    }
    return '';
  }

  function makeField(key, value, path) {
    const field = document.createElement('div');
    field.className = 'schema-field';
    field.dataset.searchable = `${labelFor(key)} ${path} ${typeof value === 'string' ? value : ''}`.toLocaleLowerCase('tr');
    const label = document.createElement('label');
    label.textContent = labelFor(key);
    field.append(label);
    let input;
    if (typeof value === 'boolean') {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = value;
    } else if (typeof value === 'number') {
      input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.value = String(value);
    } else if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      input = document.createElement('input');
      input.type = 'color';
      input.value = value;
    } else if (typeof value === 'string' && (value.length > 90 || /(body|summary|description|subtitle|note|desc|quote|handwriting|paragraph)/i.test(String(key)))) {
      input = document.createElement('textarea');
      input.value = value;
      input.rows = Math.min(7, Math.max(2, Math.ceil(value.length / 72)));
    } else {
      input = document.createElement('input');
      input.type = 'text';
      input.value = value == null ? '' : String(value);
    }
    input.dataset.studioPath = path;
    input.setAttribute('aria-label', labelFor(key));
    field.append(input);
    return field;
  }

  function renderValue(key, value, path, depth = 0) {
    if (Array.isArray(value)) {
      const details = document.createElement('details');
      details.className = depth === 0 ? 'schema-section' : 'schema-object';
      details.dataset.searchable = `${labelFor(key)} ${path}`.toLocaleLowerCase('tr');
      const summary = document.createElement('summary');
      const summaryText = document.createElement('span');
      summaryText.textContent = `${labelFor(key)} · ${value.length}`;
      summary.append(summaryText);
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'mini-btn';
      add.textContent = '+ Ekle';
      add.dataset.arrayAction = 'add';
      add.dataset.arrayPath = path;
      summary.append(add);
      details.append(summary);
      const body = document.createElement('div');
      body.className = 'schema-body';
      value.forEach((item, index) => {
        const itemDetails = document.createElement('details');
        itemDetails.className = 'schema-array-item';
        itemDetails.dataset.searchable = `${itemTitle(item, index)} ${path}.${index}`.toLocaleLowerCase('tr');
        const itemSummary = document.createElement('summary');
        const title = document.createElement('span');
        title.textContent = itemTitle(item, index);
        itemSummary.append(title);
        const actions = document.createElement('span');
        actions.className = 'item-actions';
        [['up', '↑'], ['down', '↓'], ['remove', 'Sil']].forEach(([action, text]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = text;
          button.title = action === 'up' ? 'Yukarı taşı' : action === 'down' ? 'Aşağı taşı' : 'Öğeyi sil';
          button.dataset.arrayAction = action;
          button.dataset.arrayPath = path;
          button.dataset.arrayIndex = String(index);
          actions.append(button);
        });
        itemSummary.append(actions);
        itemDetails.append(itemSummary);
        const itemBody = document.createElement('div');
        itemBody.className = 'schema-body schema-fields';
        if (item && typeof item === 'object') {
          Object.entries(item).forEach(([childKey, child]) => {
            if (!excluded.has(childKey)) itemBody.append(renderValue(childKey, child, `${path}.${index}.${childKey}`, depth + 1));
          });
        } else {
          itemBody.append(makeField(String(index + 1), item, `${path}.${index}`));
        }
        itemDetails.append(itemBody);
        body.append(itemDetails);
      });
      details.append(body);
      return details;
    }

    if (value && typeof value === 'object') {
      const details = document.createElement('details');
      details.className = depth === 0 ? 'schema-section' : 'schema-object';
      details.dataset.searchable = `${labelFor(key)} ${path}`.toLocaleLowerCase('tr');
      if (depth === 0 && ['site', 'design', 'home', 'projects', 'about'].includes(key)) details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = labelFor(key);
      details.append(summary);
      const body = document.createElement('div');
      body.className = 'schema-body schema-fields';
      Object.entries(value).forEach(([childKey, child]) => {
        if (!excluded.has(childKey)) body.append(renderValue(childKey, child, `${path}.${childKey}`, depth + 1));
      });
      details.append(body);
      return details;
    }

    return makeField(String(key), value, path);
  }

  function renderInspector() {
    inspector.replaceChildren();
    Object.entries(data).forEach(([key, value]) => {
      if (!excluded.has(key)) inspector.append(renderValue(key, value, key, 0));
    });
  }

  function writeJson() {
    const json = JSON.stringify(data, null, 2);
    jsonField.value = json;
    advancedJson.value = json;
    draftLabel.textContent = 'Kaydedilmemiş taslak';
    draftIndicator.classList.add('is-dirty');
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(syncPreview, 450);
  }

  async function syncPreview() {
    previewStatus.textContent = 'Önizleme güncelleniyor…';
    const content = JSON.stringify(data);
    try {
      const response = await fetch('preview-data.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body: content
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Önizleme güncellenemedi.');
      lastPreviewJson = content;
      previewPending = true;
      if (previewReady) sendPreview();
      previewStatus.textContent = 'Taslak önizlemede';
    } catch (error) {
      previewStatus.textContent = error.message || 'Önizleme bağlantısı kurulamadı';
    }
  }

  function sendPreview() {
    if (!previewReady || !previewPending || !previewFrame.contentWindow) return;
    try {
      previewFrame.contentWindow.postMessage({ type: 'bensz-preview-update', content: JSON.parse(lastPreviewJson) }, window.location.origin);
      previewPending = false;
    } catch (_) {
      previewStatus.textContent = 'Önizleme yeniden yükleniyor…';
      previewFrame.src = 'preview.php?refresh=' + Date.now();
    }
  }

  function selectedPath(path) {
    const input = inspector.querySelector(`[data-studio-path="${CSS.escape(path)}"]`);
    if (!input) {
      selectedLabel.textContent = path;
      return;
    }
    let parent = input.parentElement;
    while (parent && parent !== inspector) {
      if (parent.tagName === 'DETAILS') parent.open = true;
      parent = parent.parentElement;
    }
    inspector.querySelectorAll('.studio-field-selected').forEach((item) => item.classList.remove('studio-field-selected'));
    input.closest('.schema-field')?.classList.add('studio-field-selected');
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input.focus({ preventScroll: true });
    selectedLabel.textContent = path.split('.').map(labelFor).join(' / ');
    window.setTimeout(() => input.closest('.schema-field')?.classList.remove('studio-field-selected'), 2500);
  }

  inspector.addEventListener('input', (event) => {
    const input = event.target.closest('[data-studio-path]');
    if (!input) return;
    let value = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
    if (input.type === 'number' && !Number.isFinite(value)) return;
    setAt(data, input.dataset.studioPath, value);
    const field = input.closest('.schema-field');
    if (field) field.dataset.searchable = `${field.querySelector('label')?.textContent || ''} ${input.dataset.studioPath} ${String(value)}`.toLocaleLowerCase('tr');
    writeJson();
  });

  inspector.addEventListener('click', (event) => {
    const button = event.target.closest('[data-array-action]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const array = getAt(data, button.dataset.arrayPath);
    if (!Array.isArray(array)) return;
    const action = button.dataset.arrayAction;
    if (action === 'add') array.push(newArrayItem(button.dataset.arrayPath, array));
    else {
      const index = Number(button.dataset.arrayIndex);
      if (action === 'remove') array.splice(index, 1);
      if (action === 'up' && index > 0) [array[index - 1], array[index]] = [array[index], array[index - 1]];
      if (action === 'down' && index < array.length - 1) [array[index + 1], array[index]] = [array[index], array[index + 1]];
    }
    renderInspector();
    writeJson();
  });

  advancedJson.addEventListener('input', () => {
    try {
      data = JSON.parse(advancedJson.value);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON kökü nesne olmalı.');
      jsonField.value = JSON.stringify(data, null, 2);
      renderInspector();
      draftLabel.textContent = 'Kaydedilmemiş taslak';
      draftIndicator.classList.add('is-dirty');
      window.clearTimeout(previewTimer);
      previewTimer = window.setTimeout(syncPreview, 600);
    } catch (_) {
      previewStatus.textContent = 'JSON biçimini kontrol edin';
    }
  });

  form.addEventListener('submit', (event) => {
    try {
      if (advancedJson.value.trim()) data = JSON.parse(advancedJson.value);
      jsonField.value = JSON.stringify(data, null, 2);
    } catch (_) {
      event.preventDefault();
      previewStatus.textContent = 'Kaydetmeden önce JSON hatalarını düzeltin';
    }
  });

  document.getElementById('fieldSearch').addEventListener('input', (event) => {
    const query = event.target.value.trim().toLocaleLowerCase('tr');
    const nodes = [...inspector.querySelectorAll('[data-searchable]')];
    if (!query) {
      nodes.forEach((node) => { node.hidden = false; });
      return;
    }
    nodes.filter((node) => node.classList.contains('schema-field')).forEach((node) => {
      node.hidden = !node.dataset.searchable.includes(query);
    });
    nodes.filter((node) => node.tagName === 'DETAILS').reverse().forEach((node) => {
      const hasMatchingChild = [...node.querySelectorAll('.schema-field')].some((field) => !field.hidden);
      const matchesSelf = node.dataset.searchable.includes(query);
      node.hidden = !hasMatchingChild && !matchesSelf;
      if (hasMatchingChild) node.open = true;
    });
  });

  document.getElementById('expandAll').addEventListener('click', (event) => {
    const details = [...inspector.querySelectorAll('details')];
    const open = event.currentTarget.dataset.open !== 'true';
    details.forEach((item) => { item.open = open; });
    event.currentTarget.dataset.open = String(open);
    event.currentTarget.textContent = open ? 'Tümünü kapat' : 'Tümünü aç';
  });

  document.querySelectorAll('[data-device]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-device]').forEach((item) => item.classList.toggle('is-active', item === button));
      document.getElementById('previewStage').classList.toggle('is-mobile', button.dataset.device === 'mobile');
    });
  });
  document.getElementById('refreshPreview').addEventListener('click', () => { previewReady = false; previewFrame.src = 'preview.php?refresh=' + Date.now(); });
  previewFrame.addEventListener('load', () => { previewReady = true; if (previewPending) sendPreview(); });
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || event.source !== previewFrame.contentWindow || event.data?.type !== 'bensz-studio-select') return;
    selectedPath(String(event.data.path || ''));
  });
  document.getElementById('copyPath')?.addEventListener('click', async () => {
    const value = document.getElementById('uploadedPath')?.textContent?.trim() || '';
    try { await navigator.clipboard.writeText(value); } catch (_) {}
  });

  renderInspector();
})();
