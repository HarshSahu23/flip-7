import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  getLanguageOption,
  isSupportedLocale,
  normalizeLocale,
  translate,
} from './translations';

test('supports all 7 tabletop languages with expected badges and native labels', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 7);
  assert.deepEqual(
    SUPPORTED_LANGUAGES.map((l) => l.code),
    ['en', 'hi', 'es', 'fr', 'de', 'zh', 'ja']
  );
  assert.deepEqual(
    SUPPORTED_LANGUAGES.map((l) => l.badge),
    ['ENG', 'HIN', 'SPA', 'FRA', 'DEU', 'ZHO', 'JPN']
  );
  assert.equal(getLanguageOption('hi').nativeLabel, 'हिंदी');
  assert.equal(getLanguageOption('ja').nativeLabel, '日本語');
});

test('every locale defines every translation key from English with non-empty values', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  for (const lang of SUPPORTED_LANGUAGES) {
    const localeDict = TRANSLATIONS[lang.code];
    const localeKeys = Object.keys(localeDict).sort();
    assert.deepEqual(
      localeKeys,
      enKeys,
      `Locale ${lang.code} is missing or has extra keys`
    );
    for (const key of enKeys) {
      const value = localeDict[key as keyof typeof localeDict];
      assert.equal(typeof value, 'string');
      assert.ok(value.length > 0, `Empty translation for ${lang.code}.${key}`);
    }
  }
});

test('interpolates parameters accurately across locales', () => {
  assert.equal(
    translate('en', 'board.deckDiscard', { draw: 54, discard: 12 }),
    'Deck (54) · Discard (12)'
  );
  assert.equal(
    translate('es', 'board.deckDiscard', { draw: 54, discard: 12 }),
    'Mazo (54) · Descarte (12)'
  );
  assert.equal(
    translate('zh', 'landing.playTogether', { max: 64 }),
    '多人同乐 · 最多 64 名玩家'
  );
});

test('normalizes locale strings and falls back to en for unsupported codes', () => {
  assert.equal(isSupportedLocale('es'), true);
  assert.equal(isSupportedLocale('pt'), false);
  assert.equal(normalizeLocale('es-MX'), 'es');
  assert.equal(normalizeLocale('ja_JP'), 'ja');
  assert.equal(normalizeLocale('HI'), 'hi');
  assert.equal(normalizeLocale('unknown'), 'en');
  assert.equal(normalizeLocale(null), 'en');
});
