/**
 * Numbers with signs inside Arabic.
 *
 * Unicode treats 0-9 after an Arabic letter as part of the Arabic, so browsers show a typed "25%" as "%25",
 * "-5" as "5-", and "2026-12-30" as "30-12-2026". Designers type a price or a date the way it must look,
 * and Unicode's own locale data (CLDR) writes Arabic percentages with 0-9 as "25%". So a number written with 0-9
 * keeps its signs and order. Numbers written with ٠-٩ follow the Unicode order, where ٪ goes on the left.
 *
 * UAX #9 allows this as a higher-level protocol (HL3).
 */
const SIGN_BEFORE = String.raw`[+\-\u2212±~≈#<>≤≥]?\p{Sc}?`;
const SIGN_AFTER = String.raw`(?:[%‰]|°[CF]?|\p{Sc}|[+](?![\p{L}\p{N}]))?`;
const DIGITS = String.raw`[0-9]+(?:[.,:/\-\u2010-\u2013×x*][0-9]+)*`;
const NUMBER = String.raw`${SIGN_BEFORE}${DIGITS}${SIGN_AFTER}`;
/** Phone numbers written in groups: an international code or a leading zero, then groups of digits. */
const PHONE = String.raw`(?:\+[0-9]{1,3}|\(?0[0-9]{1,3}\)?)(?:[ \u00A0\-]\(?[0-9]{1,8}\)?){1,6}`;
const WRITTEN_NUMBER = new RegExp(String.raw`(?<![\p{L}\p{N}\p{M}])(?:${PHONE}|${NUMBER})(?![\p{N}])|${DIGITS}${SIGN_AFTER}`, 'gu');

/** E.164 allows 15 digits. A row of short numbers, such as "01 02 03 04", is a list and not a phone number. */
function isPhone(text: string): boolean {
  const digits = text.replace(/[^0-9]/g, '').length;
  return digits >= 7 && digits <= 15 && /[0-9]{3}/.test(text);
}

/** Puts every sign of a number on the level of its digits, so the whole number reads as it was typed. */
export function keepNumbersWhole(text: string, levels: Uint8Array): void {
  WRITTEN_NUMBER.lastIndex = 0;
  for (let match = WRITTEN_NUMBER.exec(text); match; match = WRITTEN_NUMBER.exec(text)) {
    const [found] = match;
    const from = match.index;
    if (/[ \u00A0]/.test(found) && !isPhone(found)) {
      // Separate numbers, such as "03 2026": take only the first and look again after it.
      WRITTEN_NUMBER.lastIndex = from + found.search(/[ \u00A0]/);
      continue;
    }
    levels.fill(levels[from + found.search(/[0-9]/)], from, from + found.length);
  }
}
