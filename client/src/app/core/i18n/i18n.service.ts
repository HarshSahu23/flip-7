import { Injectable, computed, effect, signal } from '@angular/core';
import {
  DEFAULT_LOCALE,
  LanguageOption,
  LocaleCode,
  SUPPORTED_LANGUAGES,
  TranslationKey,
  getLanguageOption,
  isSupportedLocale,
  normalizeLocale,
  translate,
} from './translations';

const STORAGE_KEY = 'flip7.locale';

@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly languages: readonly LanguageOption[] = SUPPORTED_LANGUAGES;
  readonly locale = signal<LocaleCode>(this.readInitialLocale());
  readonly currentLanguage = computed<LanguageOption>(() =>
    getLanguageOption(this.locale())
  );

  constructor() {
    effect(() => {
      const current = this.locale();
      this.persistLocale(current);
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.lang = current;
      }
    });
  }

  setLocale(next: LocaleCode | string): void {
    const normalized = normalizeLocale(next);
    this.locale.set(normalized);
  }

  t(key: TranslationKey, params?: Record<string, string | number>): string {
    return translate(this.locale(), key, params);
  }

  private readInitialLocale(): LocaleCode {
    try {
      const saved =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem(STORAGE_KEY)
          : null;
      if (saved && isSupportedLocale(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors in SSR or restricted environments
    }
    return DEFAULT_LOCALE;
  }

  private persistLocale(value: LocaleCode): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, value);
      }
    } catch {
      // Ignore storage access errors
    }
  }
}
