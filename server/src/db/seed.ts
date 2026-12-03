import {
  BUILT_IN_CATEGORY_TARGET_COUNT,
  SPORTS_ATHLETE_SENTINEL_ID,
  SPORTS_LEGACY_SENTINEL_ID,
  buildBuiltInCatalog,
} from './catalogData.ts';
import type { IRepository } from './repository.ts';

const BUILT_IN_CATEGORY_IDS = new Set([
  'cat-tarihi-liderler',
  'cat-doga-yirticilar',
  'cat-antik-mitoloji',
  'cat-dunya-sehirleri',
  'cat-dunya-mutfagi',
  'cat-spor-arenasi',
  'cat-klasik-edebiyat',
  'cat-tarihi-icatlar',
  'cat-meslekler',
  'cat-uzay-kozmos',
]);

export { BUILT_IN_CATEGORY_TARGET_COUNT, buildBuiltInCatalog };

export async function seedDatabaseIfEmpty(repo: IRepository): Promise<void> {
  const existing = await repo.listCategories();

  if (existing.length === 0) {
    const { categories, characters } = buildBuiltInCatalog();
    await repo.seedBuiltInCatalog(categories, characters);
    return;
  }

  const sportsEntry = existing.find((cat) => cat.id === 'cat-spor-arenasi');
  let catalog: ReturnType<typeof buildBuiltInCatalog> | null = null;

  if (sportsEntry) {
    const [hasLegacySportsCard, hasAthleteSentinel] = await Promise.all([
      repo.getCharacterById(SPORTS_LEGACY_SENTINEL_ID),
      repo.getCharacterById(SPORTS_ATHLETE_SENTINEL_ID),
    ]);

    if (
      hasLegacySportsCard !== null ||
      hasAthleteSentinel === null ||
      (sportsEntry.characterCount ?? 0) < BUILT_IN_CATEGORY_TARGET_COUNT
    ) {
      catalog = buildBuiltInCatalog();
      const sportsCategory = catalog.categories.find(
        (cat) => cat.id === 'cat-spor-arenasi'
      );
      if (sportsCategory) {
        const sportsCharacters = catalog.characters.filter(
          (ch) => ch.categoryId === 'cat-spor-arenasi'
        );
        await repo.replaceBuiltInCategoryPool(
          sportsCategory,
          'char-spor-arenasi-',
          sportsCharacters
        );
      }
    }
  }

  const needsOtherUpgrade = existing.some(
    (cat) =>
      cat.id !== 'cat-spor-arenasi' &&
      BUILT_IN_CATEGORY_IDS.has(cat.id) &&
      (cat.characterCount ?? 0) < BUILT_IN_CATEGORY_TARGET_COUNT
  );

  if (!needsOtherUpgrade) {
    return;
  }

  const resolved = catalog ?? buildBuiltInCatalog();
  await repo.seedBuiltInCatalog(resolved.categories, resolved.characters);
}
