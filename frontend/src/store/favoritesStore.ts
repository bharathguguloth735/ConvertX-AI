// ConvertXAI — Favorites Zustand Store with LocalStorage Persistence
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface FavoritesState {
  favoriteIds: string[];
  addFavorite: (toolId: string) => void;
  removeFavorite: (toolId: string) => void;
  toggleFavorite: (toolId: string) => void;
  isFavorite: (toolId: string) => boolean;
  clearFavorites: () => void;
}

const DEFAULT_FAVORITES = [
  'pdf-merge',
  'pdf-compress',
  'word-to-pdf',
  'image-convert',
  'pdf-edit',
  'batch-converter',
];

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      favoriteIds: DEFAULT_FAVORITES,

      addFavorite: (toolId: string) =>
        set((state) => ({
          favoriteIds: state.favoriteIds.includes(toolId)
            ? state.favoriteIds
            : [...state.favoriteIds, toolId],
        })),

      removeFavorite: (toolId: string) =>
        set((state) => ({
          favoriteIds: state.favoriteIds.filter((id) => id !== toolId),
        })),

      toggleFavorite: (toolId: string) => {
        const { favoriteIds } = get();
        if (favoriteIds.includes(toolId)) {
          set({ favoriteIds: favoriteIds.filter((id) => id !== toolId) });
        } else {
          set({ favoriteIds: [...favoriteIds, toolId] });
        }
      },

      isFavorite: (toolId: string) => get().favoriteIds.includes(toolId),

      clearFavorites: () => set({ favoriteIds: [] }),
    }),
    {
      name: 'convertxai-favorites',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
