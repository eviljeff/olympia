import {
  FluentBundle,
  FluentResource,
  type FluentVariable,
} from '@fluent/bundle';
import { negotiateLanguages } from '@fluent/langneg';
import { DEFAULT_LOCALE, LOCALE } from './base';
import sourceFtl from './l10n-default.ftl?raw';

// Translations live in the addons-server-l10n checkout ./locale, which is symlink'd to
// ../locale (and mounted as /locale inside the pinguino container).
// The default locale is loaded from l10n-default.ftl.
const loaders = import.meta.glob<string>(
  ['../locale/*/pinguino/devhub.ftl', '!../locale/en_US/pinguino/devhub.ftl'],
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
    Object.keys(loaders).map((path) => [
      // dirs use _ rather than -
      path.split('/')[2].replace('_', '-'),
      path,
    ]),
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
