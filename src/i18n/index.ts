import en from './en.json' with { type: 'json' };
import yo from './yo.json' with { type: 'json' };
import ig from './ig.json' with { type: 'json' };
import ha from './ha.json' with { type: 'json' };
import pcm from './pcm.json' with { type: 'json' };

export type LanguageCode = 'en' | 'yo' | 'ig' | 'ha' | 'pcm';
export type TranslationKey = keyof typeof en;

const translations: Record<LanguageCode, Record<string, string>> = {
  en,
  yo,
  ig,
  ha,
  pcm,
};

const SUPPORTED_LANGUAGES: ReadonlySet<LanguageCode> = new Set<LanguageCode>([
  'en',
  'yo',
  'ig',
  'ha',
  'pcm',
]);

/**
 * Check if a language code is supported.
 */
export function isSupportedLanguage(lang: string): lang is LanguageCode {
  return (SUPPORTED_LANGUAGES as ReadonlySet<string>).has(lang);
}

/**
 * Get a translated string for the given language and key.
 * Falls back to English if the language or key is not found.
 *
 * @param lang - Language code (en, yo, ig, ha, pcm)
 * @param key - Translation key (e.g., "error.processing", "missingInfo.destination")
 * @param params - Optional interpolation parameters (e.g., { name: "Lagos" })
 */
export function t(
  lang: string,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const code: LanguageCode = isSupportedLanguage(lang) ? lang : 'en';
  let value = translations[code][key] ?? translations.en[key] ?? key;

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }

  return value;
}

/**
 * Get all supported language codes.
 */
export function getSupportedLanguages(): LanguageCode[] {
  return [...SUPPORTED_LANGUAGES];
}
