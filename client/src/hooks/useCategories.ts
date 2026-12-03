import { useCallback, useEffect, useState } from 'react';
import type { Category, Character } from '@suaron/shared';
import { api } from '../lib/api.ts';

export const CHARACTER_PAGE_SIZE = 36;

export function useCategories(
  onNotify?: (kind: 'success' | 'error' | 'info', msg: string) => void
) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [totalCharacters, setTotalCharacters] = useState(0);
  const [selectedCategoryId, setSelectedCategoryIdState] = useState<string>('');
  const [characterPage, setCharacterPage] = useState(1);
  const [characterSearch, setCharacterSearchState] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingCharacters, setLoadingCharacters] = useState(false);

  const setSelectedCategoryId = useCallback((id: string) => {
    setSelectedCategoryIdState(id);
    setCharacterPage(1);
  }, []);

  const setCharacterSearch = useCallback((query: string) => {
    setCharacterSearchState(query);
    setCharacterPage(1);
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(characterSearch);
    }, 200);
    return () => clearTimeout(handle);
  }, [characterSearch]);

  const refreshCategories = useCallback(async () => {
    setLoadingCategories(true);
    try {
      const list = await api.listCategories();
      setCategories(list);
      setSelectedCategoryIdState((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (err) {
      onNotify?.(
        'error',
        err instanceof Error ? err.message : 'Kategoriler yüklenemedi.'
      );
    } finally {
      setLoadingCategories(false);
    }
  }, [onNotify]);

  const refreshCharacters = useCallback(
    async (categoryId?: string, query?: string, pageOverride?: number) => {
      const targetId = categoryId ?? selectedCategoryId;
      const targetQuery = query !== undefined ? query : debouncedSearch;
      const targetPage = pageOverride ?? characterPage;

      if (!targetId) {
        setCharacters([]);
        setTotalCharacters(0);
        return;
      }

      setLoadingCharacters(true);
      try {
        const result = await api.listCharactersPage(targetId, targetQuery, {
          limit: CHARACTER_PAGE_SIZE,
          offset: Math.max(0, (targetPage - 1) * CHARACTER_PAGE_SIZE),
        });
        setCharacters(result.characters);
        setTotalCharacters(result.total);
      } catch (err) {
        onNotify?.(
          'error',
          err instanceof Error ? err.message : 'Karakterler yüklenemedi.'
        );
      } finally {
        setLoadingCharacters(false);
      }
    },
    [selectedCategoryId, debouncedSearch, characterPage, onNotify]
  );

  useEffect(() => {
    void refreshCategories();
  }, [refreshCategories]);

  useEffect(() => {
    if (selectedCategoryId) {
      void refreshCharacters(selectedCategoryId, debouncedSearch, characterPage);
    }
  }, [selectedCategoryId, debouncedSearch, characterPage, refreshCharacters]);

  return {
    categories,
    characters,
    totalCharacters,
    selectedCategoryId,
    setSelectedCategoryId,
    characterPage,
    setCharacterPage,
    pageSize: CHARACTER_PAGE_SIZE,
    characterSearch,
    setCharacterSearch,
    loadingCategories,
    loadingCharacters,
    refreshCategories,
    refreshCharacters,
  };
}
