import { Heart, Search } from 'lucide-react';

interface HeaderNavProps {
  solid: boolean;
  viewMode: 'gallery' | 'list' | 'page';
  savedCount: number;
  onGoGallery: () => void;
  onGoList: () => void;
  onOpenInfo: (topic: 'Info' | 'Help') => void;
  onOpenSearch: () => void;
  onOpenSaved: () => void;
}

export function HeaderNav({
  solid,
  viewMode,
  savedCount,
  onGoGallery,
  onGoList,
  onOpenInfo,
  onOpenSearch,
  onOpenSaved,
}: HeaderNavProps) {
  const animDelay = (idx: number) => ({ animationDelay: `${250 + (5 + idx) * 60}ms` });

  return (
    <header className={`nav${solid ? ' solid' : ''}`}>
      <button
        type="button"
        className="nav-logo nav-item-anim"
        style={animDelay(0)}
        onClick={onGoGallery}
      >
        Lanterns
      </button>

      <nav className="nav-links" aria-label="Asosiy menyu">
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={animDelay(1)}
          aria-current={viewMode === 'gallery' ? 'page' : undefined}
          onClick={onGoGallery}
        >
          Galereya
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={animDelay(2)}
          aria-current={viewMode === 'list' ? 'page' : undefined}
          onClick={onGoList}
        >
          Roʻyxat (200)
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={animDelay(3)}
          onClick={() => onOpenInfo('Info')}
        >
          Haqida
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={animDelay(4)}
          onClick={() => onOpenInfo('Help')}
        >
          Yordam
        </button>
      </nav>

      <div className="nav-right">
        <button
          type="button"
          className="search-pill nav-item-anim"
          style={animDelay(5)}
          onClick={onOpenSearch}
          aria-label="Shaxsni qidirish"
        >
          <Search className="search-pill-icon" strokeWidth={1.6} aria-hidden="true" />
          <span>Qidiruv…</span>
          <kbd className="search-kbd">⌘K</kbd>
        </button>

        <button
          type="button"
          className="nav-icon-btn nav-bag-mobile nav-item-anim"
          style={animDelay(6)}
          onClick={onOpenSaved}
          aria-label={`Saqlangan shaxslar (${savedCount})`}
        >
          <Heart
            strokeWidth={1.6}
            fill={savedCount > 0 ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          {savedCount > 0 && <span className="bag-badge">{savedCount}</span>}
        </button>
      </div>
    </header>
  );
}
