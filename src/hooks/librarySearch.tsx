import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { LibraryItemType } from '@/lib/library/types';

export type LibrarySearchValue = {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchTag: string | null;
  selectTag: (tag: string) => void;
  clearSearchTag: () => void;
  searchType: LibraryItemType | null;
  selectCardType: (type: LibraryItemType, label: string) => void;
};
type SearchActions = Pick<
  LibrarySearchValue,
  'setSearchQuery' | 'selectTag' | 'clearSearchTag' | 'selectCardType'
>;
const SearchContext = createContext<LibrarySearchValue | null>(null);
const SearchActionsContext = createContext<SearchActions | null>(null);

export function LibrarySearchProvider({
  children,
  sourceKey,
}: React.PropsWithChildren<{ sourceKey: string }>) {
  const [searchQuery, setSearchQueryState] = useState('');
  const [searchTag, setSearchTag] = useState<string | null>(null);
  const [searchType, setSearchType] = useState<LibraryItemType | null>(null);
  const setSearchQuery = useCallback((query: string) => {
    setSearchType(null);
    setSearchQueryState(query);
  }, []);
  const selectTag = useCallback((tag: string) => {
    setSearchType(null);
    setSearchQueryState('');
    setSearchTag(tag);
  }, []);
  const clearSearchTag = useCallback(() => setSearchTag(null), []);
  const selectCardType = useCallback((type: LibraryItemType, label: string) => {
    setSearchTag(null);
    setSearchType(type);
    setSearchQueryState(label);
  }, []);
  const [previousSource, setPreviousSource] = useState(sourceKey);
  if (previousSource !== sourceKey) {
    setPreviousSource(sourceKey);
    setSearchQueryState('');
    setSearchTag(null);
    setSearchType(null);
  }
  const actions = useMemo(
    () => ({ setSearchQuery, selectTag, clearSearchTag, selectCardType }),
    [setSearchQuery, selectTag, clearSearchTag, selectCardType]
  );
  const value = useMemo(
    () => ({ ...actions, searchQuery, searchTag, searchType }),
    [actions, searchQuery, searchTag, searchType]
  );
  return (
    <SearchActionsContext.Provider value={actions}>
      <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
    </SearchActionsContext.Provider>
  );
}

export function useLibrarySearch(): LibrarySearchValue {
  const value = useContext(SearchContext);
  if (!value) throw new Error('useLibrarySearch must be used within a LibraryProvider');
  return value;
}
export function useLibrarySearchActions(): SearchActions {
  const value = useContext(SearchActionsContext);
  if (!value) throw new Error('useLibrarySearchActions must be used within a LibraryProvider');
  return value;
}
