import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, LOCALES, pickLang, translate } from '../web/locales';
import { en } from '../web/locales/en';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const tags = (s: string) => [...s.matchAll(/<\/?[a-z]+[^>]*>/gi)].map((m) => m[0]).sort().join('|');

test('every language has exactly the English keys', () => {
  const keys = Object.keys(en).sort();
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(LOCALES[lang]).sort(), keys, lang);
  }
});

test('translations keep placeholders and markup of the English text and are not left untranslated', () => {
  const same: string[] = [];
  for (const lang of LANGS) {
    if (lang === 'en') continue;
    for (const [key, text] of Object.entries(LOCALES[lang])) {
      const src = (en as Record<string, string>)[key];
      assert.ok(text.trim().length > 0, `${lang}/${key} is empty`);
      assert.equal(placeholders(text), placeholders(src), `${lang}/${key} placeholders`);
      assert.equal(tags(text), tags(src), `${lang}/${key} markup`);
      // single words are often identical (Instruments, Note, auto, Stop); a copied sentence is a missing translation
      if (text === src && src.trim().split(/\s+/).length >= 3) same.push(`${lang}/${key}`);
    }
  }
  assert.deepEqual(same, []);
});

test('every key the page and the code ask for exists', () => {
  const html = readFileSync('web/index.html', 'utf8');
  const code = readFileSync('web/main.ts', 'utf8') + readFileSync('web/i18n.ts', 'utf8') + readFileSync('web/theme.ts', 'utf8');
  const used = new Set<string>();
  for (const m of html.matchAll(/data-i18n(?:-[a-z]+)?="([\w.]+)"/g)) used.add(m[1]);
  for (const m of code.matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
  for (const m of code.matchAll(/setAttribute\('data-i18n(?:-[a-z]+)?', '([\w.]+)'\)/g)) used.add(m[1]);
  for (const view of ['instruments', 'effects', 'composer']) { used.add(`view.${view}.title`); used.add(`view.${view}.sub`); }
  assert.ok(used.size > 60, `only ${used.size} keys found`);
  for (const key of used) assert.ok(key in en, `missing key ${key}`);
  // and nothing in en is dead weight
  const unused = Object.keys(en).filter((k) => !used.has(k) && !k.startsWith('style.') && !k.startsWith('prog.'));
  assert.deepEqual(unused, []);
});

test('language detection and text filling', () => {
  assert.equal(pickLang(['de-DE']), 'de');
  assert.equal(pickLang([null, 'sv_SE']), 'sv');
  assert.equal(pickLang(['ja', 'fr-CA']), 'fr');
  assert.equal(pickLang(['ja']), 'en');
  assert.equal(translate('it', 'bank.count', { n: 3, total: 9 }), '3 di 9');
  assert.equal(translate('es', 'nope.key'), 'nope.key');
});
