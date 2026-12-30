import { ar } from './ar';
import { en } from './en';
import type { Labels, Language, Words } from './words';

const KEY = 'arabic-converter.language';
const ALL: Record<Language, Words> = { en, ar };

const isLanguage = (value: unknown): value is Language => value === 'en' || value === 'ar';
const isLabel = (key: string | undefined): key is keyof Labels => !!key && key in en.labels;

export const wordsFor = (language: Language): Words => ALL[language];

/** The language chosen last time, otherwise the one the browser asks for. */
export function firstLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage is blocked: the browser's language decides.
  }
  return navigator.language.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

export function rememberLanguage(language: Language): void {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // Storage is full or blocked: the choice lasts for this visit.
  }
}

/** Put every fixed text of the page in one language, with its direction. */
export function translatePage(language: Language): void {
  const words = ALL[language];
  const root = document.documentElement;
  root.lang = language;
  root.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.title = words.title;
  document.querySelector('meta[name=description]')?.setAttribute('content', words.description);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) {
    if (isLabel(el.dataset['t'])) el.textContent = words.labels[el.dataset['t']];
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-n]')) {
    el.textContent = words.lettersPerLine(Number(el.dataset['n']));
  }
}
