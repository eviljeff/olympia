import {
  FluentBundle,
  FluentResource,
  type FluentVariable,
} from '@fluent/bundle';
import { negotiateLanguages } from '@fluent/langneg';
import { DEFAULT_LOCALE, LOCALE } from './base';
import sourceFtl from './l10n/en-US/main.ftl?raw';

// Every other locale is fetched on demand; the source locale is bundled so
// strings are always available (and are the fallback for missing translations).
const loaders = import.meta.glob<string>(
  ['./l10n/*/main.ftl', '!./l10n/en-US/main.ftl'],
  { query: '?raw', import: 'default' },
);

export function toBundle(locale: string, source: string): FluentBundle {
  const bundle = new FluentBundle(locale);
  bundle.addResource(new FluentResource(source));
  return bundle;
}

const sourceBundle = toBundle(DEFAULT_LOCALE, sourceFtl);

let bundles: FluentBundle[] = [];

export function setBundles(next: FluentBundle[]) {
  bundles = next;
}

// This must complete before anything renders (main.ts awaits it)
export async function loadLocale(requested: string = LOCALE) {
  const available = new Map(
    Object.keys(loaders).map((path) => [path.split('/')[2], path]),
  );
  const locales = negotiateLanguages(
    [requested],
    [DEFAULT_LOCALE, ...available.keys()],
    { defaultLocale: DEFAULT_LOCALE },
  );
  try {
    setBundles(
      await Promise.all(
        locales.map(async (locale) => {
          const path = available.get(locale);
          return path ? toBundle(locale, await loaders[path]()) : sourceBundle;
        }),
      ),
    );
  } catch (error) {
    // A failed fetch shouldn't stop the app booting; stay on English.
    console.error(`Couldn't load locale ${requested}`, error);
    setBundles([sourceBundle]);
  }
}

// Look up a message by id, e.g. trans('activity-feed-empty').
export function trans(
  id: string,
  args?: Record<string, FluentVariable>,
): string {
  if (bundles.length === 0) {
    throw new Error(
      `trans('${id}') was called before any locales loaded. Call it at render time, not at module scope.`,
    );
  }
  for (const bundle of bundles) {
    const message = bundle.getMessage(id);
    if (message?.value) {
      return bundle.formatPattern(message.value, args);
    }
  }
  console.warn(`Missing l10n message: ${id}`);
  return id;
}
