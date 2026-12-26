#!/usr/bin/env node
/*
 * build-public-site.cjs — geriye dönük uyumlu giriş noktası (ince kabuk)
 * --------------------------------------------------------------------------
 * Asıl üretim kodu artık scripts/build-public-site.cjs dosyasındadır.
 * Bu dosya yalnızca eski alışkanlığı korur:
 *
 *   node build-public-site.cjs
 *
 * komutu, argümanları olduğu gibi geçirerek yeni derleyiciyi çalıştırır.
 * Önerilen komutlar:
 *
 *   npm run build        -> görselleri optimize eder + yayın paketini üretir
 *   npm run build:html   -> sadece yayın paketini üretir
 *   npm run verify       -> paketi denetler
 */
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const target = path.join(__dirname, 'scripts', 'build-public-site.cjs');
const res = spawnSync(process.execPath, [target, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(res.status === null ? 1 : res.status);
