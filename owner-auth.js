/* ==========================================================================
   BENSZ MİMARLIK — Tek Kişilik Yönetim Girişi (Yerel Yönetici Şifresi)
   Yalnızca yönetim stüdyosunda (kök index.html) yüklenir; yayın paketine girmez.
   Şifre PBKDF2-SHA256 ile tuzlanır ve doğrulama kaydı yalnızca bu tarayıcının
   localStorage'ında tutulur. Yayınlanan site verisine asla yazılmaz.
   ========================================================================== */
'use strict';

(function () {
  const AUTH_KEY = 'bensz_owner_auth_v1';
  const SESSION_KEY = 'bensz_owner_session_v1';
  const PBKDF2_ITERATIONS = 210000;
  const FALLBACK_ITERATIONS = 12000;
  const MIN_PASSWORD_LEN = 8;
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MS = 30000;

  window.BENSZ_ADMIN_MODE = true;

  let gatePromise = null;
  let resolveGate = null;
  let gateRoot = null;
  let failCount = 0;
  let lockedUntil = 0;
  let lockoutTimer = null;
  let successCallback = null;

  /* ------------------------------------------------------------------------
     1. Storage & Session State
     ------------------------------------------------------------------------ */
  function readRecord() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      if (!rec || rec.v !== 1 || !rec.salt || !rec.hash || !rec.iter) return null;
      return rec;
    } catch (_) {
      return null;
    }
  }

  function writeRecord(rec) {
    try {
      localStorage.setItem(AUTH_KEY, JSON.stringify(rec));
      return true;
    } catch (_) {
      return false;
    }
  }

  function readSession() {
    try {
      return sessionStorage.getItem(SESSION_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function writeSession(hash) {
    try {
      sessionStorage.setItem(SESSION_KEY, hash);
    } catch (_) {}
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function isUnlocked() {
    const rec = readRecord();
    return Boolean(rec && readSession() === rec.hash);
  }

  /* ------------------------------------------------------------------------
     2. Cryptography (PBKDF2-SHA256 · SubtleCrypto + Saf JS yedeği)
     ------------------------------------------------------------------------ */
  function bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function hexToBytes(hex) {
    const clean = String(hex || '').replace(/[^0-9a-f]/gi, '');
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function randomSaltHex() {
    const bytes = new Uint8Array(16);
    if (window.crypto?.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytesToHex(bytes);
  }

  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function rotr(x, n) {
    return ((x >>> n) | (x << (32 - n))) >>> 0;
  }

  function sha256Bytes(bytes) {
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const len = bytes.length;
    const paddedLen = (((len + 9 + 63) >> 6) << 6);
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    const bitLen = len * 8;
    dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    for (let off = 0; off < paddedLen; off += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(off + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const x = w[t - 15];
        const y = w[t - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) => odv.setUint32(i * 4, v, false));
    return out;
  }

  function concatBytes(...parts) {
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    parts.forEach((p) => { out.set(p, off); off += p.length; });
    return out;
  }

  function fallbackDerive(password, saltHex, rounds) {
    const enc = new TextEncoder().encode(password);
    const salt = hexToBytes(saltHex);
    let digest = sha256Bytes(concatBytes(enc, salt));
    for (let i = 1; i < rounds; i++) {
      digest = sha256Bytes(concatBytes(digest, enc, salt));
    }
    return bytesToHex(digest);
  }

  async function derive(password, saltHex, iterations) {
    if (window.crypto?.subtle) {
      try {
        const keyMat = await crypto.subtle.importKey(
          'raw',
          new TextEncoder().encode(password),
          'PBKDF2',
          false,
          ['deriveBits']
        );
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations, hash: 'SHA-256' },
          keyMat,
          256
        );
        return bytesToHex(new Uint8Array(bits));
      } catch (_) {
        // Çok eski tarayıcı / kısıtlı ortam: güvenli yedek türetme
      }
    }
    return fallbackDerive(password, saltHex, Math.min(iterations, FALLBACK_ITERATIONS));
  }

  async function createRecord(password) {
    const salt = randomSaltHex();
    const useFallback = !window.crypto?.subtle;
    const iterations = useFallback ? FALLBACK_ITERATIONS : PBKDF2_ITERATIONS;
    const hash = await derive(password, salt, iterations);
    return { v: 1, alg: useFallback ? 'iter-sha256' : 'pbkdf2-sha256', iter: iterations, salt, hash, createdAt: new Date().toISOString() };
  }

  /* ------------------------------------------------------------------------
     3. Gate UI (Stil + Form)
     ------------------------------------------------------------------------ */
  function injectStyles() {
    if (document.getElementById('ownerGateStyles')) return;
    const style = document.createElement('style');
    style.id = 'ownerGateStyles';
    style.textContent = `
      html.owner-locked body > *:not(#ownerGate):not(script) { display: none !important; }
      #ownerGate {
        position: fixed; inset: 0; z-index: 99999; overflow-y: auto;
        background-color: #F5F2EB;
        background-image:
          linear-gradient(rgba(24,23,21,0.05) 1px, transparent 1px),
          linear-gradient(90deg, rgba(24,23,21,0.05) 1px, transparent 1px);
        background-size: 72px 72px;
        color: #181715;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      #ownerGate *, #ownerGate *::before, #ownerGate *::after { box-sizing: border-box; }
      .og-shell { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr); width: min(100%, 1180px); min-height: 100%; margin: 0 auto; }
      .og-brand { padding: clamp(2rem, 6vw, 5rem); border-right: 1px solid rgba(24,23,21,0.14); display: flex; flex-direction: column; justify-content: space-between; gap: 3rem; min-height: 100vh; }
      .og-kicker { font-size: 0.68rem; letter-spacing: 0.24em; text-transform: uppercase; color: #57534D; display: flex; align-items: center; gap: 0.7rem; }
      .og-kicker::before { content: ''; width: 26px; height: 1px; background: #8C6A4A; display: inline-block; }
      .og-wordmark { margin: 2.4rem 0 1.4rem; font-size: clamp(2.7rem, 5.4vw, 5rem); font-weight: 300; line-height: 0.94; letter-spacing: -0.035em; color: #181715; }
      .og-wordmark em { font-style: italic; font-weight: 300; color: #8C6A4A; }
      .og-lede { max-width: 34ch; font-size: 0.98rem; line-height: 1.7; color: #57534D; margin: 0; }
      .og-lede em { color: #181715; }
      .og-meta { display: flex; flex-wrap: wrap; gap: 0.55rem 1.6rem; padding-top: 1.2rem; border-top: 1px solid rgba(24,23,21,0.14); font-size: 0.66rem; letter-spacing: 0.16em; text-transform: uppercase; color: #8E887F; }
      .og-panel { display: flex; align-items: center; padding: clamp(2rem, 5.5vw, 4.5rem); background: rgba(250,249,246,0.86); backdrop-filter: blur(2px); }
      .og-card { width: 100%; max-width: 390px; margin: 0 auto; }
      .og-eyebrow { font-size: 0.64rem; letter-spacing: 0.24em; text-transform: uppercase; color: #8C6A4A; margin-bottom: 0.85rem; }
      .og-title { margin: 0 0 0.7rem; font-size: clamp(1.55rem, 2.4vw, 2rem); font-weight: 400; letter-spacing: -0.02em; line-height: 1.15; color: #181715; }
      .og-desc { margin: 0 0 1.7rem; font-size: 0.9rem; line-height: 1.65; color: #57534D; }
      .og-lock-icon { width: 42px; height: 42px; border: 1px solid rgba(24,23,21,0.2); display: flex; align-items: center; justify-content: center; color: #8C6A4A; margin-bottom: 1.2rem; }
      .og-form { display: flex; flex-direction: column; gap: 1rem; }
      .og-field { display: flex; flex-direction: column; gap: 0.42rem; }
      .og-label { font-size: 0.68rem; letter-spacing: 0.13em; text-transform: uppercase; color: #57534D; }
      .og-input { width: 100%; height: 46px; padding: 0 0.85rem; border: 1px solid rgba(24,23,21,0.24); border-radius: 0; background: #FFFFFF; color: #181715; font: inherit; font-size: 0.95rem; letter-spacing: 0.02em; transition: border-color 160ms ease, box-shadow 160ms ease; }
      .og-input:focus { outline: none; border-color: #8C6A4A; box-shadow: 0 0 0 1px #8C6A4A; }
      .og-input::placeholder { color: #A9A39A; }
      .og-hint { font-size: 0.74rem; line-height: 1.55; color: #8E887F; margin: 0; }
      .og-msg { min-height: 1.25rem; font-size: 0.8rem; line-height: 1.5; color: #A63A2E; margin: 0; }
      .og-msg.is-ok { color: #2E6B47; }
      .og-btn { height: 48px; width: 100%; border: 1px solid #181715; border-radius: 0; background: #181715; color: #FAF9F6; font: inherit; font-size: 0.72rem; font-weight: 500; letter-spacing: 0.18em; text-transform: uppercase; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 0.6rem; transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease; }
      .og-btn:hover:not(:disabled) { background: #8C6A4A; border-color: #8C6A4A; }
      .og-btn:disabled { opacity: 0.55; cursor: default; }
      .og-btn-ghost { height: 40px; width: auto; padding: 0 1rem; border: 1px solid rgba(24,23,21,0.24); background: transparent; color: #181715; display: inline-flex; align-items: center; justify-content: center; font: inherit; font-size: 0.66rem; letter-spacing: 0.14em; text-transform: uppercase; cursor: pointer; transition: border-color 160ms ease, background-color 160ms ease; }
      .og-btn-ghost:hover { border-color: #181715; background: #FFFFFF; }
      .og-foot { margin-top: 1.6rem; padding-top: 1rem; border-top: 1px solid rgba(24,23,21,0.12); display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; font-size: 0.66rem; letter-spacing: 0.06em; color: #8E887F; }
      .og-link { background: none; border: 0; padding: 0; color: #8C6A4A; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
      .og-link:hover { color: #181715; }
      .og-pw-wrap { position: relative; }
      .og-pw-wrap .og-input { padding-right: 4.1rem; }
      .og-pw-toggle { position: absolute; right: 0.45rem; top: 50%; transform: translateY(-50%); height: 32px; padding: 0 0.6rem; border: 0; background: transparent; color: #57534D; font: inherit; font-size: 0.64rem; letter-spacing: 0.12em; text-transform: uppercase; cursor: pointer; }
      .og-pw-toggle:hover { color: #181715; }
      .og-reset-box { margin-top: 1rem; padding: 0.85rem 0.95rem; border: 1px solid rgba(166,58,46,0.3); background: #FBF4F2; font-size: 0.78rem; line-height: 1.6; color: #57534D; }
      .og-reset-box p { margin: 0 0 0.65rem; }
      .og-reset-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
      @media (max-width: 900px) {
        .og-shell { grid-template-columns: 1fr; }
        .og-brand { min-height: 0; border-right: 0; border-bottom: 1px solid rgba(24,23,21,0.14); padding: 1.8rem 1.5rem 1.6rem; gap: 1.6rem; }
        .og-wordmark { margin: 1.2rem 0 0.7rem; }
        .og-meta { display: none; }
        .og-panel { padding: 2rem 1.5rem 3rem; }
        .og-card { margin: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        #ownerGate * { transition: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function lockGlyph() {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="0"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/></svg>`;
  }

  function brandMarkup() {
    return `
      <div class="og-brand">
        <div>
          <span class="og-kicker">Bensz Mimarlık · Özel Yönetim</span>
          <div class="og-wordmark">bensz<br><em>mimarlık</em></div>
          <p class="og-lede">Mekânı ışık, doğal taş ve sessiz oranlarla biçimlendiriyoruz. <em>Bu stüdyo yalnızca site sahibine açıktır.</em></p>
        </div>
        <div class="og-meta">
          <span>Alanya · Antalya</span>
          <span>Kuruluş 2026</span>
          <span>Tek Kişilik Yönetim</span>
        </div>
      </div>
    `;
  }

  function showGate(mode) {
    injectStyles();
    if (!gateRoot) {
      gateRoot = document.createElement('div');
      gateRoot.id = 'ownerGate';
      gateRoot.setAttribute('role', 'dialog');
      gateRoot.setAttribute('aria-modal', 'true');
      gateRoot.setAttribute('aria-label', mode === 'setup' ? 'Yönetici şifresi oluştur' : 'Yönetici girişi');
      document.body.appendChild(gateRoot);
    } else {
      gateRoot.setAttribute('aria-label', mode === 'setup' ? 'Yönetici şifresi oluştur' : 'Yönetici girişi');
    }
    document.documentElement.classList.add('owner-locked');

    if (mode === 'setup') renderSetup();
    else renderLogin();
  }

  function closeGate() {
    if (gateRoot) gateRoot.remove();
    gateRoot = null;
    document.documentElement.classList.remove('owner-locked');
    const resolve = resolveGate;
    resolveGate = null;
    gatePromise = null;
    resolve?.(true);
  }

  function pwToggleButton(inputId) {
    return `<button type="button" class="og-pw-toggle" data-og-toggle="${inputId}" aria-label="Şifreyi göster veya gizle">göster</button>`;
  }

  function bindPwToggles(scope) {
    scope.querySelectorAll('[data-og-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = scope.querySelector('#' + btn.dataset.ogToggle);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.textContent = show ? 'gizle' : 'göster';
        inp.focus();
      });
    });
  }

  function renderSetup() {
    gateRoot.innerHTML = `
      <div class="og-shell">
        ${brandMarkup()}
        <div class="og-panel">
          <div class="og-card">
            <div class="og-lock-icon">${lockGlyph()}</div>
            <div class="og-eyebrow">İlk Kurulum · Adım 1 / 1</div>
            <h1 class="og-title">Yönetici şifresi oluşturun</h1>
            <p class="og-desc">Bu stüdyoyu yalnızca siz kullanacaksınız. En az 8 karakterlik bir şifre belirleyin. Şifre yalnızca bu tarayıcıda şifrelenmiş olarak saklanır; yayın paketine veya site verisine asla yazılmaz.</p>
            <form class="og-form" id="ogSetupForm" novalidate>
              <div class="og-field">
                <label class="og-label" for="ogPw1">Yönetici şifresi</label>
                <div class="og-pw-wrap">
                  <input class="og-input" id="ogPw1" type="password" name="pw1" placeholder="En az 8 karakter" autocomplete="new-password" required autofocus />
                  ${pwToggleButton('ogPw1')}
                </div>
              </div>
              <div class="og-field">
                <label class="og-label" for="ogPw2">Şifre (tekrar)</label>
                <div class="og-pw-wrap">
                  <input class="og-input" id="ogPw2" type="password" name="pw2" placeholder="Şifreyi yeniden yazın" autocomplete="new-password" required />
                  ${pwToggleButton('ogPw2')}
                </div>
              </div>
              <p class="og-hint">İpucu: Büyük-küçük harf, rakam ve işaret içeren en az 10 karakterlik bir şifre daha güçlüdür. Bu şifreyi yalnızca siz bilmelisiniz.</p>
              <p class="og-msg" id="ogMsg" role="alert" aria-live="polite"></p>
              <button type="submit" class="og-btn" id="ogSetupSubmit">Şifreyi Oluştur ve Stüdyoyu Aç →</button>
            </form>
            <div class="og-foot">
              <span>Yalnızca bu tarayıcıda saklanır</span>
              <span>PBKDF2 · SHA-256</span>
            </div>
          </div>
        </div>
      </div>
    `;

    bindPwToggles(gateRoot);
    const form = gateRoot.querySelector('#ogSetupForm');
    const pw1 = gateRoot.querySelector('#ogPw1');
    const pw2 = gateRoot.querySelector('#ogPw2');
    const msg = gateRoot.querySelector('#ogMsg');
    const submit = gateRoot.querySelector('#ogSetupSubmit');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.classList.remove('is-ok');
      msg.textContent = '';
      const a = pw1.value;
      const b = pw2.value;
      if (a.length < MIN_PASSWORD_LEN) {
        msg.textContent = `Şifre en az ${MIN_PASSWORD_LEN} karakter olmalı.`;
        pw1.focus();
        return;
      }
      if (a !== b) {
        msg.textContent = 'İki şifre birbiriyle eşleşmiyor.';
        pw2.focus();
        return;
      }
      if (/^\s+$/.test(a)) {
        msg.textContent = 'Şifre yalnızca boşluklardan oluşamaz.';
        pw1.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Şifre hazırlanıyor…';
      try {
        const rec = await createRecord(a);
        if (!writeRecord(rec)) throw new Error('Tarayıcı depolamasına yazılamadı. Gizli/özel pencere kullanmıyorsanız tekrar deneyin.');
        writeSession(rec.hash);
        pw1.value = '';
        pw2.value = '';
        msg.classList.add('is-ok');
        msg.textContent = 'Yönetici şifresi oluşturuldu. Stüdyo açılıyor…';
        window.setTimeout(closeGate, 240);
      } catch (err) {
        submit.disabled = false;
        submit.textContent = 'Şifreyi Oluştur ve Stüdyoyu Aç →';
        msg.textContent = err?.message || 'Şifre oluşturulamadı. Lütfen tekrar deneyin.';
      }
    });
  }

  function remainingLockSeconds() {
    return Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
  }

  function renderLogin() {
    gateRoot.innerHTML = `
      <div class="og-shell">
        ${brandMarkup()}
        <div class="og-panel">
          <div class="og-card">
            <div class="og-lock-icon" id="ogLockIcon">${lockGlyph()}</div>
            <div class="og-eyebrow">Özel Alan · Yönetici Girişi</div>
            <h1 class="og-title">Stüdyo kilitli</h1>
            <p class="og-desc">Özelleştirme stüdyosunu açmak için yönetici şifrenizi girin. Bu sayfa yalnızca site sahibi içindir.</p>
            <form class="og-form" id="ogLoginForm" novalidate>
              <div class="og-field">
                <label class="og-label" for="ogLoginPw">Yönetici şifresi</label>
                <div class="og-pw-wrap">
                  <input class="og-input" id="ogLoginPw" type="password" name="pw" placeholder="Şifrenizi yazın" autocomplete="current-password" required autofocus />
                  ${pwToggleButton('ogLoginPw')}
                </div>
              </div>
              <p class="og-msg" id="ogMsg" role="alert" aria-live="polite"></p>
              <button type="submit" class="og-btn" id="ogLoginSubmit">Kilidi Aç →</button>
            </form>
            <div id="ogResetArea"></div>
            <div class="og-foot">
              <span>Bu cihazda oturum açılır</span>
              <button type="button" class="og-link" id="ogForgotBtn">Şifremi unuttum</button>
            </div>
          </div>
        </div>
      </div>
    `;

    bindPwToggles(gateRoot);
    const form = gateRoot.querySelector('#ogLoginForm');
    const pw = gateRoot.querySelector('#ogLoginPw');
    const msg = gateRoot.querySelector('#ogMsg');
    const submit = gateRoot.querySelector('#ogLoginSubmit');
    const resetArea = gateRoot.querySelector('#ogResetArea');

    const updateLockoutUi = () => {
      const left = remainingLockSeconds();
      if (left > 0) {
        submit.disabled = true;
        submit.textContent = `Çok fazla deneme · ${left} sn bekleyin`;
        msg.textContent = 'Ardı ardına çok fazla hatalı deneme yapıldı. Kısa bir süre sonra tekrar deneyin.';
        if (!lockoutTimer) {
          lockoutTimer = window.setInterval(() => {
            if (!gateRoot) { window.clearInterval(lockoutTimer); lockoutTimer = null; return; }
            if (remainingLockSeconds() <= 0) {
              window.clearInterval(lockoutTimer);
              lockoutTimer = null;
              failCount = 0;
              submit.disabled = false;
              submit.textContent = 'Kilidi Aç →';
              msg.textContent = '';
            } else {
              updateLockoutUi();
            }
          }, 500);
        }
      } else {
        submit.disabled = false;
        submit.textContent = 'Kilidi Aç →';
      }
    };
    updateLockoutUi();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (remainingLockSeconds() > 0) return;
      const rec = readRecord();
      if (!rec) {
        gateRoot.innerHTML = '';
        showGate('setup');
        return;
      }
      const value = pw.value;
      if (!value) {
        msg.textContent = 'Lütfen şifrenizi girin.';
        pw.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Doğrulanıyor…';
      msg.textContent = '';
      try {
        const hash = await derive(value, rec.salt, rec.iter);
        if (hash === rec.hash) {
          failCount = 0;
          lockedUntil = 0;
          writeSession(rec.hash);
          pw.value = '';
          window.setTimeout(closeGate, 120);
          return;
        }
        failCount += 1;
        if (failCount >= MAX_ATTEMPTS) {
          failCount = 0;
          lockedUntil = Date.now() + LOCKOUT_MS;
          updateLockoutUi();
          return;
        }
        msg.textContent = `Şifre hatalı. Kalan deneme: ${MAX_ATTEMPTS - failCount}`;
        pw.select();
      } catch (err) {
        msg.textContent = 'Doğrulama sırasında bir hata oluştu. Lütfen tekrar deneyin.';
      }
      submit.disabled = false;
      submit.textContent = 'Kilidi Aç →';
    });

    gateRoot.querySelector('#ogForgotBtn')?.addEventListener('click', () => {
      resetArea.innerHTML = `
        <div class="og-reset-box">
          <p><strong>Şifrenizi mi unuttunuz?</strong> Yönetici şifresi bu tarayıcıda saklandığı için sıfırlamak, bu tarayıcıdaki kayıtlı taslağı, yönetici şifresini ve gelen yerel talepleri siler. Yayınlanmış site (<code>yayin/</code>) etkilenmez.</p>
          <div class="og-reset-actions">
            <button type="button" class="og-btn-ghost" id="ogResetConfirmBtn">Yerel kaydı sıfırla ve yeni şifre belirle</button>
            <button type="button" class="og-btn-ghost" id="ogResetCancelBtn">Vazgeç</button>
          </div>
        </div>
      `;
      resetArea.querySelector('#ogResetCancelBtn')?.addEventListener('click', () => { resetArea.innerHTML = ''; });
      resetArea.querySelector('#ogResetConfirmBtn')?.addEventListener('click', async () => {
        try {
          localStorage.removeItem(AUTH_KEY);
          sessionStorage.removeItem(SESSION_KEY);
          localStorage.removeItem('bensz_studio_draft_v3');
          localStorage.removeItem('bensz_studio_inquiries_v3');
          localStorage.removeItem('bensz_v2_texts');
          localStorage.removeItem('bensz_v2_images');
          await new Promise((resolve) => {
            try {
              const req = indexedDB.deleteDatabase('bensz_mimarlik_studio_v3');
              req.onsuccess = req.onerror = req.onblocked = () => resolve();
            } catch (_) { resolve(); }
          });
        } catch (_) {}
        gateRoot.innerHTML = '';
        showGate('setup');
      });
    });
  }

  /* ------------------------------------------------------------------------
     4. Public API
     ------------------------------------------------------------------------ */
  function ensureUnlocked() {
    if (isUnlocked()) {
      document.documentElement.classList.remove('owner-locked');
      return Promise.resolve(true);
    }
    if (gatePromise) return gatePromise;
    gatePromise = new Promise((resolve) => {
      resolveGate = resolve;
      const start = () => showGate(readRecord() ? 'login' : 'setup');
      if (document.body) start();
      else document.addEventListener('DOMContentLoaded', start, { once: true });
    });
    return gatePromise;
  }

  function lock() {
    clearSession();
    document.documentElement.classList.add('owner-locked');
  }

  async function changePassword(currentPw, newPw) {
    const rec = readRecord();
    if (!rec) return { ok: false, error: 'Yönetici şifre kaydı bulunamadı.' };
    const nextPw = String(newPw ?? '');
    if (nextPw.length < MIN_PASSWORD_LEN) return { ok: false, error: `Yeni şifre en az ${MIN_PASSWORD_LEN} karakter olmalı.` };
    if (/^\s+$/.test(nextPw)) return { ok: false, error: 'Yeni şifre yalnızca boşluklardan oluşamaz.' };
    const curHash = await derive(String(currentPw ?? ''), rec.salt, rec.iter);
    if (curHash !== rec.hash) return { ok: false, error: 'Mevcut şifre hatalı.' };
    const next = await createRecord(nextPw);
    if (!writeRecord(next)) return { ok: false, error: 'Yeni şifre kaydedilemedi.' };
    clearSession();
    writeSession(next.hash);
    return { ok: true };
  }

  injectStyles();
  if (!isUnlocked()) document.documentElement.classList.add('owner-locked');

  window.BenszOwnerGate = {
    ensureUnlocked,
    isUnlocked,
    lock,
    changePassword,
    hasPassword: () => Boolean(readRecord())
  };
})();
