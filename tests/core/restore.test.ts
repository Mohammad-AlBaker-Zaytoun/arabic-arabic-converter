import { expect, test } from 'vitest';
import { convert, isConverted, restore } from '../../src/core';

const there = (text: string) => convert(text).output;

test.each([
  'مرحبا بكم في لبنان', 'أهل\u064Bا وسهل\u064Bا', 'م\u064Fح\u064Eم\u0651\u064Eد\u064C', 'ه\u0670ذا', '«نعم» (لا) [ربما]',
  'خصم 25% على iPhone 15', 'السعر $25 أو -5', 'اتصل +961 3 123 456', '٢٥٪ من ١٢٣', 'می\u200Cروم', 'بـب', 'ه\u200D ثم', 'ل\u064Eا', 'الأ\u064Eرض', 'ل\u0650أ\u064Eن\u0651\u064E',
  'سطر\nآخر\n\nHello, world!', 'گفتگو ہے ٹماٹر', 'عائلة 👨‍👩‍👧 هنا',
])('%s comes back', (text) => expect(restore(there(text))).toBe(text));

test('text converted with other settings comes back too', () => {
  const text = 'خصم 25% على iPhone.';
  expect(restore(convert(text, { signs: 'unicode' }).output)).toBe(text);
  // The same picture can be read from either side, so the page passes the direction it converted with.
  expect(restore(convert(text, { direction: 'ltr' }).output, { direction: 'ltr' })).toBe(text);
});

test('normal lines among converted ones are left alone', () =>
  expect(restore(`${there('سلام')}\nمرحبا (بكم)`)).toBe('سلام\nمرحبا (بكم)'));

test('shapes other converters write', () => {
  expect(restore('\uFEE2\uFC5E')).toBe(`${'\uFC5E'.normalize('NFKC').trimStart()}م`);
  expect(restore('\uFCCB\uFE8D')).toContain('ا');
});

test('shapes in typed order, as a PDF or an old keyboard gives them, are not turned round', () => {
  expect(restore('\uFEE3\uFEAE\uFEA3\uFE92\uFE8E \uFE91\uFEDC\uFEE2')).toBe('مرحبا بكم');
  expect(restore('\uFEE3\u064F\uFEA4\u064E\uFEE4\u0651\u064E\uFEAA')).toBe('م\u064Fح\u064Eم\u0651\u064Eد');
  expect(restore('مرحبا \uFEFB شكرا')).toBe('مرحبا لا شكرا');
});

test('knows converted text', () => {
  expect(isConverted(there('سلام'))).toBe(true);
  for (const text of ['سلام', 'hello', 'صلى الله عليه وسلم ﷺ', '﷼', '']) expect(isConverted(text)).toBe(false);
});

/** Repeatable random numbers. */
function randomFrom(seed: number) {
  let state = seed;
  return (limit: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >>> 8) % limit;
  };
}

test('random mixed lines come back', () => {
  const words = ['سلام', 'لبنان', 'الأرض', 'مُدُن', 'می\u200Cروم', 'لا', 'Beirut', 'iPhone 15', '25%', '١٢٣', '2026-12-30', '(نعم)', '«لا»', '(OK)', '،', '-', '...', '؟', '👍'];
  const random = randomFrom(20261230);
  const wrong: string[] = [];
  const total = 5000;
  for (let i = 0; i < total; i++) {
    const text = Array.from({ length: 1 + random(8) }, () => words[random(words.length)]).join(' ');
    // What matters is the picture: the text read back must convert to the very same line.
    if (there(restore(there(text))) !== there(text)) wrong.push(text);
  }
  // Reading a picture back is a guess where numbers, brackets and English meet without a letter between them.
  console.log(`random lines read back to the same picture: ${total - wrong.length} of ${total}`);
  expect(wrong.length).toBeLessThan(total / 100);
  expect(wrong.every((text) => text.split(' ').length > 3)).toBe(true);
});
