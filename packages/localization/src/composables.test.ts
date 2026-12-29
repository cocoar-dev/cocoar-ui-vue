import { describe, expect, it } from 'vitest';
import { createApp } from 'vue';
import { useI18n } from './composables';

describe('useI18n without the localization plugin', () => {
  const { t, tRef } = createApp({}).runWithContext(() => useI18n());

  it('puts the values into the fallback text', () => {
    expect(t('app.greeting', { name: 'Ada' }, 'Hello {name}')).toBe('Hello Ada');
    expect(tRef('app.greeting', { name: 'Ada' }, 'Hello {name}').value).toBe('Hello Ada');
  });

  it('returns the key without a fallback', () => {
    expect(t('app.greeting')).toBe('app.greeting');
  });
});
