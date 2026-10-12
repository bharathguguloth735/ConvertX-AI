import { describe, it, expect, beforeEach } from 'vitest';
import { useFavoritesStore } from '../favoritesStore';

describe('FavoritesStore', () => {
  beforeEach(() => {
    // Reset store to default state before each test
    useFavoritesStore.setState({
      favoriteIds: ['pdf-merge', 'pdf-compress', 'word-to-pdf', 'image-convert', 'pdf-edit', 'batch-converter'],
    });
  });

  it('should initialize with default favorites', () => {
    const { favoriteIds } = useFavoritesStore.getState();
    expect(favoriteIds).toContain('pdf-merge');
    expect(favoriteIds).toContain('pdf-compress');
    expect(favoriteIds).toContain('batch-converter');
    expect(favoriteIds.length).toBe(6);
  });

  it('should add a new favorite without duplicates', () => {
    const { addFavorite } = useFavoritesStore.getState();

    addFavorite('video-compress');
    expect(useFavoritesStore.getState().favoriteIds).toContain('video-compress');

    // Adding same tool again should not duplicate
    const lengthBefore = useFavoritesStore.getState().favoriteIds.length;
    addFavorite('video-compress');
    expect(useFavoritesStore.getState().favoriteIds.length).toBe(lengthBefore);
  });

  it('should remove a favorite', () => {
    const { removeFavorite } = useFavoritesStore.getState();

    removeFavorite('pdf-merge');
    expect(useFavoritesStore.getState().favoriteIds).not.toContain('pdf-merge');
  });

  it('should toggle favorites on and off', () => {
    const { toggleFavorite } = useFavoritesStore.getState();

    // Toggle OFF an existing favorite
    toggleFavorite('pdf-compress');
    expect(useFavoritesStore.getState().favoriteIds).not.toContain('pdf-compress');

    // Toggle ON again
    toggleFavorite('pdf-compress');
    expect(useFavoritesStore.getState().favoriteIds).toContain('pdf-compress');
  });

  it('should correctly report isFavorite status', () => {
    const { isFavorite } = useFavoritesStore.getState();

    expect(isFavorite('pdf-merge')).toBe(true);
    expect(isFavorite('nonexistent-tool')).toBe(false);
  });

  it('should clear all favorites', () => {
    const { clearFavorites } = useFavoritesStore.getState();

    clearFavorites();
    expect(useFavoritesStore.getState().favoriteIds).toHaveLength(0);
  });

  it('should handle removing a non-existent favorite gracefully', () => {
    const { removeFavorite } = useFavoritesStore.getState();
    const lengthBefore = useFavoritesStore.getState().favoriteIds.length;

    removeFavorite('does-not-exist');
    expect(useFavoritesStore.getState().favoriteIds.length).toBe(lengthBefore);
  });
});
