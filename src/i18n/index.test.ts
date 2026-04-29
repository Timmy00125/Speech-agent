import { describe, it, expect } from 'vitest';
import { t, isSupportedLanguage, getSupportedLanguages } from './index.js';

describe('i18n', () => {
  describe('t()', () => {
    it('returns English translation by default', () => {
      const result = t('en', 'error.processing');
      expect(result).toContain('apologize');
    });

    it('returns Yoruba translation', () => {
      const result = t('yo', 'error.processing');
      expect(result).toContain('Mo tọrọ gbà');
    });

    it('returns Igbo translation', () => {
      const result = t('ig', 'error.processing');
      expect(result).toContain('Ndo');
    });

    it('returns Hausa translation', () => {
      const result = t('ha', 'error.processing');
      expect(result).toContain('Yi hakuri');
    });

    it('returns Pidgin translation', () => {
      const result = t('pcm', 'error.processing');
      expect(result).toContain('wahala');
    });

    it('falls back to English for unsupported language', () => {
      const result = t('fr', 'error.processing');
      expect(result).toContain('apologize');
    });

    it('returns key if translation missing', () => {
      const result = t('en', 'nonexistent.key' as any);
      expect(result).toBe('nonexistent.key');
    });
  });

  describe('isSupportedLanguage()', () => {
    it('returns true for supported languages', () => {
      expect(isSupportedLanguage('en')).toBe(true);
      expect(isSupportedLanguage('yo')).toBe(true);
      expect(isSupportedLanguage('ig')).toBe(true);
      expect(isSupportedLanguage('ha')).toBe(true);
      expect(isSupportedLanguage('pcm')).toBe(true);
    });

    it('returns false for unsupported languages', () => {
      expect(isSupportedLanguage('fr')).toBe(false);
      expect(isSupportedLanguage('de')).toBe(false);
      expect(isSupportedLanguage('')).toBe(false);
    });
  });

  describe('getSupportedLanguages()', () => {
    it('returns all 5 supported languages', () => {
      const langs = getSupportedLanguages();
      expect(langs).toHaveLength(5);
      expect(langs).toContain('en');
      expect(langs).toContain('yo');
      expect(langs).toContain('ig');
      expect(langs).toContain('ha');
      expect(langs).toContain('pcm');
    });
  });

  describe('missingInfo translations', () => {
    it('has all missingInfo keys for each language', () => {
      const keys = [
        'missingInfo.prompt',
        'missingInfo.destination',
        'missingInfo.dates',
        'missingInfo.travelers',
        'missingInfo.budget',
      ] as const;
      const langs = ['en', 'yo', 'ig', 'ha', 'pcm'];

      for (const lang of langs) {
        for (const key of keys) {
          const result = t(lang, key);
          expect(result).not.toBe(key); // should not return the key itself
          expect(result.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('trip header translations', () => {
    it('has all trip keys for each language', () => {
      const keys = [
        'trip.title',
        'trip.day',
        'trip.activities',
        'trip.meals',
        'trip.budget',
        'trip.tips',
        'trip.highlights',
        'trip.flights',
        'trip.accommodation',
        'trip.totalBudget',
        'trip.packing',
        'trip.customs',
        'trip.emergency',
      ] as const;
      const langs = ['en', 'yo', 'ig', 'ha', 'pcm'];

      for (const lang of langs) {
        for (const key of keys) {
          const result = t(lang, key);
          expect(result).not.toBe(key);
          expect(result.length).toBeGreaterThan(0);
        }
      }
    });
  });
});
