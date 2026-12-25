import { useCallback, useEffect, useRef, useState } from 'react';
import { PEOPLE, prefersReducedMotion } from './data/people';
import { getInitials, getPortraitUrl } from './services/portraitService';
import { Gallery3D, type Gallery3DHandle, type PillState } from './components/Gallery3D';
import { HeaderNav } from './components/HeaderNav';
import { GalleryOverlay } from './components/GalleryOverlay';
import { PersonPage } from './components/PersonPage';
import { ListView } from './components/ListView';
import { UtilityModals, type ActiveModal } from './components/UtilityModals';

const STORAGE_SAVED_KEY = 'lanterns_saved_people_v1';

function readSavedIds(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const galleryRef = useRef<Gallery3DHandle | null>(null);
  const pageImageFrameRef = useRef<HTMLDivElement | null>(null);
  const detailsTimerRef = useRef<number | null>(null);
  const flyerRef = useRef<HTMLDivElement | null>(null);

  const [ready, setReady] = useState(false);
  const [viewMode, setViewMode] = useState<'gallery' | 'list' | 'page'>('gallery');
  const [focusedId, setFocusedId] = useState<number | null>(null);
  const [activePersonId, setActivePersonId] = useState<number>(0);
  const [lastPersonId, setLastPersonId] = useState<number>(0);

  const [detailsVisible, setDetailsVisible] = useState(false);
  const [hideImageForFlyer, setHideImageForFlyer] = useState(false);
  const [pill, setPill] = useState<PillState>({ visible: false, x: 0, y: 0 });
  const [modal, setModal] = useState<ActiveModal>(null);
  const [savedIds, setSavedIds] = useState<number[]>(() => readSavedIds());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  const clearTimers = useCallback(() => {
    if (detailsTimerRef.current !== null) {
      window.clearTimeout(detailsTimerRef.current);
      detailsTimerRef.current = null;
    }
  }, []);

  const launchFlyer = useCallback((personId: number, fromRect: DOMRect | null) => {
    const reduced = prefersReducedMotion();
    const targetEl = pageImageFrameRef.current;

    if (reduced || !fromRect || !targetEl || fromRect.width < 4 || fromRect.height < 4) {
      setHideImageForFlyer(false);
      return;
    }

    const toRect = targetEl.getBoundingClientRect();
    if (toRect.width < 4 || toRect.height < 4) {
      setHideImageForFlyer(false);
      return;
    }

    if (flyerRef.current) {
      flyerRef.current.remove();
      flyerRef.current = null;
    }

    const person = PEOPLE[personId] || PEOPLE[0];
    const cachedUrl = getPortraitUrl(person.id);

    const flyer = document.createElement('div');
    flyer.className = 'flyer';
    flyer.style.left = `${fromRect.left}px`;
    flyer.style.top = `${fromRect.top}px`;
    flyer.style.width = `${fromRect.width}px`;
    flyer.style.height = `${fromRect.height}px`;
    flyer.style.overflow = 'hidden';
    flyer.style.background = `radial-gradient(circle at 50% 36%, ${person.accent} 0%, #2b2530 58%, #16131a 100%)`;

    if (cachedUrl) {
      const img = document.createElement('img');
      img.src = cachedUrl;
      img.referrerPolicy = 'no-referrer';
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'cover';
      img.style.objectPosition = '50% 20%';
      flyer.appendChild(img);
    } else {
      flyer.style.display = 'flex';
      flyer.style.alignItems = 'center';
      flyer.style.justifyContent = 'center';
      flyer.style.fontFamily = 'var(--serif)';
      flyer.style.fontSize = '36px';
      flyer.style.color = 'rgba(242, 236, 226, 0.88)';
      flyer.textContent = getInitials(person.name);
    }

    document.body.appendChild(flyer);
    flyerRef.current = flyer;
    setHideImageForFlyer(true);

    const dx = toRect.left - fromRect.left;
    const dy = toRect.top - fromRect.top;
    const sx = toRect.width / fromRect.width;
    const sy = toRect.height / fromRect.height;

    const anim = flyer.animate(
      [
        { transform: 'translate(0px, 0px) scale(1, 1)' },
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      ],
      {
        duration: 300,
        easing: 'cubic-bezier(0.25, 0.75, 0.25, 1)',
        fill: 'forwards',
      },
    );

    const done = () => {
      setHideImageForFlyer(false);
      flyer.remove();
      if (flyerRef.current === flyer) flyerRef.current = null;
    };
    anim.onfinish = done;
    anim.oncancel = done;
  }, []);

  const openPersonPage = useCallback(
    (personId: number, fromRect: DOMRect | null) => {
      clearTimers();
      setPill({ visible: false, x: 0, y: 0 });
      setActivePersonId(personId);
      setLastPersonId(personId);
      setViewMode('page');

      if (prefersReducedMotion()) {
        setDetailsVisible(true);
        setHideImageForFlyer(false);
        return;
      }

      setDetailsVisible(false);
      requestAnimationFrame(() => {
        launchFlyer(personId, fromRect);
      });

      detailsTimerRef.current = window.setTimeout(() => {
        setDetailsVisible(true);
      }, 480);
    },
    [clearTimers, launchFlyer],
  );

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const handleFocusChange = useCallback((id: number | null) => {
    setFocusedId(id);
    if (id !== null) setLastPersonId(id);
  }, []);

  const handleGoGallery = useCallback(
    (focusTargetId?: number) => {
      clearTimers();
      setModal(null);
      setPill({ visible: false, x: 0, y: 0 });
      const wasOverlayOpen = viewMode !== 'gallery';
      setViewMode('gallery');
      if (wasOverlayOpen || typeof focusTargetId === 'number') {
        const target = typeof focusTargetId === 'number' ? focusTargetId : lastPersonId;
        galleryRef.current?.focusPerson(target);
      }
    },
    [clearTimers, lastPersonId, viewMode],
  );

  const handleGoList = useCallback(() => {
    clearTimers();
    setModal(null);
    setPill({ visible: false, x: 0, y: 0 });
    setViewMode('list');
  }, [clearTimers]);

  const handleToggleSave = useCallback((personId: number) => {
    setSavedIds((prev) =>
      prev.includes(personId) ? prev.filter((id) => id !== personId) : [...prev, personId],
    );
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal((prev) => (prev?.type === 'search' ? null : { type: 'search' }));
        return;
      }

      if (e.key === 'Escape') {
        if (modal) {
          setModal(null);
        } else if (viewMode === 'page') {
          handleGoGallery();
        } else if (viewMode === 'list') {
          handleGoGallery();
        } else if (focusedId !== null) {
          galleryRef.current?.stepBack();
        }
        return;
      }

      if (viewMode === 'gallery' && !modal) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          galleryRef.current?.step(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          galleryRef.current?.step(-1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedId, handleGoGallery, modal, viewMode]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const blocked = viewMode !== 'gallery' || modal !== null;

  return (
    <div className={ready ? 'intro-ready' : undefined}>
      <HeaderNav
        solid={viewMode !== 'gallery'}
        viewMode={viewMode}
        savedCount={savedIds.length}
        onGoGallery={() => handleGoGallery()}
        onGoList={handleGoList}
        onOpenInfo={(topic) => setModal({ type: 'info', topic })}
        onOpenSearch={() => setModal({ type: 'search' })}
        onOpenSaved={() => setModal({ type: 'saved' })}
      />

      <Gallery3D
        ref={galleryRef}
        blocked={blocked}
        onReady={handleReady}
        onFocusChange={handleFocusChange}
        onOpenPerson={openPersonPage}
        onPillChange={setPill}
      />

      <div id="veil" className={ready ? 'hidden-veil' : undefined} aria-hidden="true" />

      <GalleryOverlay
        hidden={viewMode !== 'gallery'}
        isFocused={focusedId !== null}
        activeView={viewMode === 'list' ? 'list' : 'gallery'}
        onPrev={() => galleryRef.current?.step(-1)}
        onNext={() => galleryRef.current?.step(1)}
        onSelectGallery={() => handleGoGallery()}
        onSelectList={handleGoList}
      />

      <div
        className={`hover-pill${pill.visible && viewMode === 'gallery' && !modal ? ' visible' : ''}`}
        style={{ left: `${pill.x}px`, top: `${pill.y}px` }}
        aria-hidden="true"
      >
        MAʼLUMOTNI OCHISH
      </div>

      <PersonPage
        open={viewMode === 'page'}
        personId={activePersonId}
        detailsVisible={detailsVisible}
        hideImageForFlyer={hideImageForFlyer}
        isSaved={savedIds.includes(activePersonId)}
        imageFrameRef={pageImageFrameRef}
        onToggleSave={handleToggleSave}
        onSelectPerson={openPersonPage}
        onBackToGallery={(id) => handleGoGallery(id)}
      />

      <ListView open={viewMode === 'list'} onSelectPerson={openPersonPage} />

      <UtilityModals
        modal={modal}
        savedIds={savedIds}
        onClose={() => setModal(null)}
        onSelectPerson={(id) => openPersonPage(id, galleryRef.current?.getProjectedRect(id) ?? null)}
      />
    </div>
  );
}
