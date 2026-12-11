import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityFeed } from '../src/components/activity-feed';
import '../src/components/activity-feed';
import { queryClient } from '../src/data';
import { loadLocale, setBundles, toBundle, trans } from '../src/l10n';
import { mount, settle } from './helpers/fixture';

// Fluent wraps placeables in invisible bidi isolation marks.
const plain = (s: string) => s.replace(/[⁨⁩]/g, '');

const EN = toBundle(
  'en-US',
  'hello = Hello\ncount = { $n } items\nonly-en = English only',
);
const FR = toBundle('fr', 'hello = Bonjour\ncount = { $n } éléments');

afterEach(() => loadLocale('en-US'));

describe('trans', () => {
  it('looks messages up in the active locale', () => {
    expect(trans('activity-feed-empty')).toBe('No activity yet.');
    expect(
      plain(
        trans('activity-feed-result-count', { from: 1, to: 10, total: 42 }),
      ),
    ).toBe('Results 1-10 of 42');
  });

  it('formats a message with arguments', () => {
    setBundles([EN]);
    expect(plain(trans('count', { n: 3 }))).toBe('3 items');
  });

  it('formats numbers using the bundle locale', () => {
    setBundles([toBundle('de', 'n = { $n }')]);
    expect(plain(trans('n', { n: 1234.5 }))).toBe('1.234,5');
  });

  it('falls back to the next bundle for untranslated messages', () => {
    setBundles([FR, EN]);
    expect(trans('hello')).toBe('Bonjour');
    expect(trans('only-en')).toBe('English only');
  });

  it('returns the id and warns when no bundle has the message', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setBundles([EN]);
    expect(trans('nope')).toBe('nope');
    expect(warn).toHaveBeenCalled();
  });
});

describe('trans before the locale has loaded', () => {
  it('throws until loadLocale settles', async () => {
    vi.resetModules();
    const fresh = await import('../src/l10n');
    expect(() => fresh.trans('activity-feed-empty')).toThrow(
      /before any locales loaded/,
    );
    await fresh.loadLocale('en-US');
    expect(fresh.trans('activity-feed-empty')).toBe('No activity yet.');
  });
});

describe('loadLocale', () => {
  it('falls back to English for a locale with no translations shipped', async () => {
    await loadLocale('xx');
    expect(trans('activity-feed-empty')).toBe('No activity yet.');
  });
});

describe('a localized component', () => {
  async function emptyFeedText() {
    queryClient.setQueryData(['activity', 'ad-blocker', null, 1], {
      items: [],
      total: 0,
    });
    const el = await mount<ActivityFeed>('activity-feed', {
      slug: 'ad-blocker',
      page: 1,
    });
    await settle(el);
    return el.shadowRoot?.querySelector('.empty')?.textContent;
  }

  it('renders in English by default', async () => {
    expect(await emptyFeedText()).toContain('No activity yet.');
  });

  it('renders in the locale that was loaded', async () => {
    const en = toBundle('en-US', 'activity-feed-empty = No activity yet.');
    const fr = toBundle('fr', 'activity-feed-empty = Aucune activité.');
    setBundles([fr, en]);
    expect(await emptyFeedText()).toContain('Aucune activité.');
  });
});
