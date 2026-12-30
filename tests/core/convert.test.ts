import { describe, expect, test } from 'vitest';
import { type ConvertOptions, convert, visualOrder } from '../../src/core';

// Expected text is listed as code points from the left edge to the right edge, because editors reorder Arabic.
const codes = (text: string) => [...text].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ');
const out = (text: string, options?: ConvertOptions) => convert(text, options).output;
const shapes = (text: string, options?: ConvertOptions) => codes(out(text, options));

describe('joining', () => {
  test('a plain word', () => expect(shapes('مرحبا')).toBe('FE8E FE92 FEA3 FEAE FEE3'));
  test('a letter alone, and hamza which never joins', () => expect(shapes('ب ماء')).toBe('FE80 FE8E FEE3 0020 FE8F'));
  test('all four lam-alefs', () => expect(shapes('لا لأ لإ لآ')).toBe('FEF5 0020 FEF9 0020 FEF7 0020 FEFB'));
  test('lam-alef after a joining letter', () => expect(shapes('سلام')).toBe('FEE1 FEFC FEB3'));
  test('Persian and Urdu letters', () => {
    expect(shapes('گچپژ')).toBe('FB8B FB59 FB7D FB94');
    expect(shapes('ٹڈڑ')).toBe('FB8C FB89 FB68');
    expect(shapes('ہے یہ')).toBe('FBA7 FBFE 0020 FBAF FBA8');
  });
  test('yeh barree joins only backwards', () => expect(shapes('ےب')).toBe('FE8F FBAE'));
  test('tatweel joins on both sides', () => expect(shapes('بـب')).toBe('FE90 0640 FE91'));
  test('non-joiner separates and disappears', () => expect(shapes('می\u200Cروم')).toBe('FEE1 FEED FEAD FBFD FEE3'));
  test('non-joiner stops lam-alef', () => expect(shapes('ل\u200Cا')).toBe('FE8D FEDD'));
  test('joiner forces a join and disappears', () => {
    expect(shapes('ه\u200D')).toBe('FEEB');
    expect(shapes('\u200Dه')).toBe('FEEA');
    expect(shapes('ا ه\u200D ب')).toBe('FE8F 0020 FEEB 0020 FE8D');
  });
  test('joiner then non-joiner: the left letter reaches, the right one does not', () =>
    expect(shapes('ه\u200D\u200Cب')).toBe('FE8F FEEB'));
  test('direction marks do not break a word and are not copied', () => expect(shapes('م\u200Fن')).toBe('FEE6 FEE3'));
});

describe('tashkeel', () => {
  test('signs stay behind their own letter', () =>
    expect(shapes('م\u064Eح\u0650د\u064C')).toBe('FEAA 064C FEA4 0650 FEE3 064E'));
  test('lam-alef forms through a sign', () => {
    expect(shapes('ل\u064Eا')).toBe('FEFB 064E');
    expect(shapes('أهل\u064Bا')).toBe('FEFC 064B FEEB FE83');
    const [block] = convert('ل\u064Eأ\u064F').lines[0].clusters;
    expect(block).toMatchObject({ ligature: true, lamMarks: '\u064E', alefMarks: '\u064F', marks: '\u064E\u064F' });
  });
  test('superscript alef does not break the join', () => expect(shapes('ه\u0670ذا')).toBe('FE8D FEAC FEEB 0670'));
  test('left out on request, with the superscript alef, but hamza signs stay', () => {
    expect(out('م\u064Fح\u064Eم\u0651\u064Eد\u064C ه\u0670ذا', { tashkeel: false })).toBe(out('محمد هذا'));
    expect(shapes('ا\u0654\u064Eب', { tashkeel: false })).toBe('FE8F FE83');
  });
  test('alef with a separate hamza is the letter أ, also with a vowel between them', () => {
    expect(out('ا\u0654ب')).toBe(out('أب'));
    expect(shapes('ا\u064E\u0654')).toBe('FE83 064E');
  });
  test('ۂ has no shape of its own, so it is written as ہ with its sign', () => expect(shapes('ۂ')).toBe('FBA6 0654'));
  test('a sign with no letter survives', () => expect(shapes('\u064E')).toBe('064E'));
});

describe('marks that face a side', () => {
  test('guillemets and brackets turn round', () => {
    expect(shapes('«نعم»')).toBe('00AB FEE2 FECC FEE7 00BB');
    expect(shapes('[(ب)]')).toBe('005B 0028 FE8F 0029 005D');
    expect(shapes('ب ‹ب› ≤ ب')).toBe('FE8F 0020 2265 0020 2039 FE8F 203A 0020 FE8F');
  });
  test('brackets around English inside Arabic', () => expect(out('نسخة (Beta) الآن')).toBe(`${out('الآن')} (Beta) ${out('نسخة')}`));
});

describe('digits', () => {
  test('stay exactly as typed', () => {
    for (const digits of ['12345', '١٢٣٤٥', '۱۲۳۴۵']) expect(out(`العدد ${digits}`).startsWith(digits)).toBe(true);
  });
  test('change only on request, and the source text does not', () => {
    expect(out('١٢٣ ب ۴۵', { digits: 'western' })).toBe(`45 ${out('ب')} 123`);
    expect(out('123 ب ۴۵', { digits: 'arabic' })).toBe(`٤٥ ${out('ب')} ١٢٣`);
    expect(convert('ب ۴۵', { digits: 'western' }).lines[0].clusters.map((c) => c.src).join('')).toBe('ب ۴۵');
  });
});

describe('numbers with signs', () => {
  const inside = (sign: string, options?: ConvertOptions) => out(`ب ${sign} ت`, options).slice(2, -2);
  test.each(['25%', '-5', '+5', '$25', '25€', '3.5', '1,250.75', '-12.5%', '2026-12-30', '30/12/2026', '10:30', '18+', '#1', '25°C',
    '70×50', '1920x1080', '10–15', '03-123456', '+961 3 123 456', '+961 (3) 123456', '03 123 456'])('%s stays as typed', (number) => {
    expect(inside(number)).toBe(number);
  });
  test('the strict Unicode order is there on request', () => {
    expect(inside('25%', { signs: 'unicode' })).toBe('%25');
    expect(inside('-5', { signs: 'unicode' })).toBe('5-');
    expect(inside('2026-12-30', { signs: 'unicode' })).toBe('30-12-2026');
  });
  test('Arabic digits keep the Arabic order: the percent sign is on the left', () => expect(inside('٢٥٪')).toBe('٪٢٥'));
  test('separate numbers still read from the right', () => {
    expect(inside('2025 2026')).toBe('2026 2025');
    expect(inside('03 2026')).toBe('2026 03');
    expect(inside('01 02 03 04')).toBe('04 03 02 01');
  });
  test('a hyphen after a word is not a minus sign', () => expect(out('كوفيد-19')).toBe(`19-${out('كوفيد')}`));
  test('the same as the Arabic number formats in CLDR', () => {
    // CLDR puts hidden direction marks in its result; the visible text after them must match ours.
    const visible = (text: string) => text.replace(/[\u200E\u200F\u061C]/g, '');
    const percent = new Intl.NumberFormat('ar-LB-u-nu-latn', { style: 'percent' }).format(0.25);
    expect(out(`ب ${percent}`, { signs: 'unicode' })).toBe(out(`ب ${visible(percent)}`));
    const minus = new Intl.NumberFormat('ar-LB-u-nu-latn').format(-5);
    expect(out(`ب ${minus}`, { signs: 'unicode' })).toBe(out(`ب ${visible(minus)}`));
    const arabic = new Intl.NumberFormat('ar-EG-u-nu-arab', { style: 'percent' }).format(0.25);
    expect(out(`ب ${arabic}`, { signs: 'unicode' })).toBe(out(`ب ${visible(arabic)}`));
  });
});

describe('mixed text and lines', () => {
  test('English inside Arabic', () =>
    expect(out('خصم 25% على iPhone 15')).toBe(`iPhone 15 ${out('على')} 25% ${out('خصم')}`));
  test('Arabic inside English', () =>
    expect(out('The word سلام عليكم means hello.', { direction: 'ltr' })).toBe(`The word ${out('سلام عليكم')} means hello.`));
  test('a line with nothing Arabic is not touched', () => {
    for (const line of ['Hello, (world)!', 'Save 25%!', '']) expect(out(line)).toBe(line);
  });
  test('lines keep their order, whatever the line ending', () => {
    const lines = ['واحد', 'اثنان', '', 'ثلاثة'];
    for (const end of ['\n', '\r\n', '\r', '\u0003', '\u2028']) expect(out(lines.join(end))).toBe(lines.map((line) => out(line)).join('\n'));
  });
  test('cut lines are ordered one by one, and no typed character is lost', () => {
    const typed = 'واحد اثنان  ثلاثة أربعة ';
    const { output, lines } = convert(typed, { breakAt: 11 });
    expect(output).toBe(`${out('واحد اثنان')}\n${out('ثلاثة أربعة ')}`);
    expect(lines.map((line) => line.clusters.map((c) => c.src).join('') + line.dropped).join('')).toBe(typed);
    expect(lines.map((line) => line.paragraph)).toEqual([0, 0]);
  });
  test('a word longer than the limit is not cut', () => expect(convert('مستشفياتهم في', { breakAt: 3 }).lines).toHaveLength(2));
  test('emoji stay whole', () => {
    for (const emoji of ['👨‍👩‍👧', '❤️', '🇱🇧', '👍🏽', '1️⃣']) expect(out(`عائلة ${emoji} هنا`)).toBe(`${out('هنا')} ${emoji} ${out('عائلة')}`);
  });
  test('broken input does not stop it', () => {
    for (const text of ['\uD800', 'ب\uDC00ب', '\u200D', '\u200F', '\u202E', 'ب\u202Eabc', '\0', '\u2067ب']) expect(() => out(text)).not.toThrow();
  });
});

describe('what the page is told', () => {
  test('letters without ready-made shapes', () => {
    expect(convert('کوردی: گەڕان').missing).toEqual(['ە']);
    expect(convert('بڕ ڵێ').missing).toEqual(['ڕ', 'ڵ', 'ێ']);
    expect(convert('ںب').missing).toEqual(['ں']);
    expect(convert('مرحبا ڕ ء').missing).toEqual([]);
  });
  test('counts', () => expect(convert('سلام بـ').stats).toEqual({ letters: 5, joins: 2, ligatures: 1 }));
  test('order can be asked for a changed row', () => {
    const [line] = convert('ab سلام').lines;
    expect(visualOrder(line.clusters, line.baseLevel)).toEqual(line.order);
  });
  test('clusters join back to the typed text', () => {
    const typed = '\u200Fم\u200D\u200Cن ل\u064Eا \u200E👨‍👩‍👧\u200Dب ا\u0654 ۂ ۱۲\u200D';
    const { lines } = convert(typed, { tashkeel: false, digits: 'western' });
    expect(lines[0].clusters.map((c) => c.src).join('')).toBe(typed);
  });
  test('unchanged paragraphs are the same objects', () => {
    const first = convert('سطر\nآخر').lines[1].clusters;
    expect(convert('سطر جديد\nأول\nآخر').lines[2].clusters).toBe(first);
  });
});

test.each(['01 ', '1.', '(', 'ب\u202B', 'ل\u200D', '()', '\u064E', '👨\u200D', '+961 3 '])('a very long row of %j does not hang', (piece) => {
  const start = performance.now();
  convert(piece.repeat(50_000 / piece.length));
  expect(performance.now() - start).toBeLessThan(2000);
});

test('50,000 letters convert quickly', () => {
  const sentence = 'مُحَمَّدٌ كتب 25% من (النص) في Beirut اليوم. ';
  const text = sentence.repeat(Math.ceil(50_000 / sentence.length));
  convert(text);
  const start = performance.now();
  convert(`${text}ب`);
  const time = performance.now() - start;
  console.log(`one paragraph of ${text.length} characters: ${time.toFixed(0)} ms`);
  expect(time).toBeLessThan(1000);
});
