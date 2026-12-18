import { zh, type TranslationDict, type TranslationKey } from './zh';
import { en } from './en';
import { de } from './de';

export type Language = 'zh' | 'en' | 'de';
export type { TranslationKey };

const DICTS: Record<Language, TranslationDict> = { zh, en, de };

let currentLanguage: Language = 'zh';
const listeners = new Set<(lang: Language) => void>();

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(lang: Language): void {
  if (!(lang in DICTS)) return;
  if (currentLanguage === lang) return;
  currentLanguage = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  document.title = t('app.title');
  applyDataI18n();
  for (const cb of listeners) {
    cb(lang);
  }
}

export function onLanguageChange(cb: (lang: Language) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function t(
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = DICTS[currentLanguage] ?? zh;
  let text = dict[key] ?? zh[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/** Updates all static DOM nodes marked with `data-i18n` or `data-i18n-title` */
export function applyDataI18n(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as TranslationKey | undefined;
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle as TranslationKey | undefined;
    if (key) el.title = t(key);
  });
}
