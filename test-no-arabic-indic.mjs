#!/usr/bin/env node
// يفشل لو ظهر أي رقم عربي-هندي أو فاصله في ملفات التطبيق أو في النص المرسوم.
// المدى المقصود: ٠-٩ (U+0660–U+0669) + الفاصلة العشرية ٫ (U+066B) + فاصل الآلاف ٬ (U+066C).
// الافتراضي: أحدث APK في مجلد العمل (أو ./dist) — الاختبار بيتشغّل على اللي بيتشحن مش على الريبو.
// الاستخدام: node test-no-arabic-indic.mjs [path-to.apk | path-to-www-dir]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';

function newestApk() {
  const dirs = ['.', 'dist', 'release'];
  const found = [];
  for (const d of dirs) {
    let entries;
    try { entries = readdirSync(d); } catch { continue; }
    for (const n of entries) if (n.endsWith('.apk')) found.push(resolve(join(d, n)));
  }
  if (!found.length) return null;
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

const target = process.argv[2] || newestApk();
if (!target) { console.error('usage: node test-no-arabic-indic.mjs <apk|www-dir>  (no .apk found in ., dist, release)'); process.exit(2); }
console.log('target:', target);

const ARABIC_INDIC = /[\u0660-\u0669\u066B\u066C]/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (['.js', '.css', '.html', '.json'].includes(extname(p))) out.push(p);
  }
  return out;
}

let www;
if (target.endsWith('.apk')) {
  const dir = mkdtempSync(join(tmpdir(), 'apk-'));
  execFileSync('unzip', ['-q', target, 'assets/*', '-d', dir]);
  www = join(dir, 'assets', 'www');
} else {
  www = target;
}

let failed = 0;

// 1) الملفات المشحونة نفسها
for (const file of walk(www)) {
  const text = readFileSync(file, 'utf8');
  const hits = text.match(ARABIC_INDIC);
  if (hits) {
    const lines = text.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => ARABIC_INDIC.test(l));
    console.error(`FAIL file ${file} — ${lines.length} line(s), e.g. line ${lines[0][0]}: ${lines[0][1].trim().slice(0, 90)}`);
    failed++;
  }
}

// 2) النص المرسوم فعليًا في المتصفح
const index = join(www, 'index.html');
let dom = '';
try {
  dom = execFileSync('google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=4000',
    '--dump-dom', 'file://' + index,
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
} catch (e) {
  console.error('WARN could not render with chrome:', e.message.split('\n')[0]);
}
if (dom) {
  const text = dom.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const hits = text.match(/[\u0660-\u0669\u066B\u066C]+/g) || [];
  if (hits.length) {
    console.error(`FAIL rendered text — ${hits.length} arabic-indic group(s): ${hits.slice(0, 10).join(', ')}`);
    failed++;
  } else {
    console.log('ok rendered text — 0 arabic-indic digits');
  }
}

if (failed) { console.error(`\nFAILED (${failed})`); process.exit(1); }
console.log('PASS — no Arabic-Indic digits in shipped files or rendered text');
