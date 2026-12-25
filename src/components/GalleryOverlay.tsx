import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { SMALL_SCREEN_QUERY } from '../data/people';

interface GalleryOverlayProps {
  hidden: boolean;
  isFocused: boolean;
  activeView: 'gallery' | 'list';
  onPrev: () => void;
  onNext: () => void;
  onSelectGallery: () => void;
  onSelectList: () => void;
}

export function GalleryOverlay({
  hidden,
  isFocused,
  activeView,
  onPrev,
  onNext,
  onSelectGallery,
  onSelectList,
}: GalleryOverlayProps) {
  const headlineRef = useRef<HTMLHeadingElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [linkLeftPx, setLinkLeftPx] = useState<number | null>(null);

  const measureLinkPosition = useCallback(() => {
    const h1 = headlineRef.current;
    const row = rowRef.current;
    if (!h1 || !row) return;
    if (window.matchMedia(SMALL_SCREEN_QUERY).matches) {
      setLinkLeftPx(null);
      return;
    }
    const h1Rect = h1.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const u = Math.min(window.innerWidth / 1440, window.innerHeight / 900);
    setLinkLeftPx(h1Rect.right - rowRect.left + 26 * u);
  }, []);

  useLayoutEffect(() => {
    measureLinkPosition();
  }, [measureLinkPosition, hidden]);

  useEffect(() => {
    window.addEventListener('resize', measureLinkPosition);
    const fonts = document.fonts;
    if (fonts?.ready) {
      fonts.ready.then(measureLinkPosition);
    }
    return () => {
      window.removeEventListener('resize', measureLinkPosition);
    };
  }, [measureLinkPosition]);

  const hintLine1 = isFocused
    ? 'Maʼlumotni ochish uchun portretni bosing'
    : 'Aylantiring yoki sudrab yuring';
  const hintLine2 = isFocused
    ? 'Ortga qaytish uchun Esc yoki boʻsh joyni bosing'
    : 'Yaqinroq koʻrish uchun suratni bosing';

  const delay = (idx: number) => ({ animationDelay: `${250 + idx * 60}ms` });

  return (
    <div className={`gui${hidden ? ' is-hidden' : ''}`} aria-hidden={hidden}>
      <div className="arrows gui-interactive">
        <button
          type="button"
          className="arrow-btn"
          onClick={onPrev}
          aria-label="Oldingi portret"
        >
          <ArrowLeft strokeWidth={1.6} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="arrow-btn"
          onClick={onNext}
          aria-label="Keyingi portret"
        >
          <ArrowRight strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      <div className="hint" aria-live="polite">
        <span className="mask-line">
          <span className="mask-inner" style={delay(0)}>
            {hintLine1}
          </span>
        </span>
        <span className="mask-line">
          <span className="mask-inner" style={delay(1)}>
            {hintLine2}
          </span>
        </span>
      </div>

      <div className="mode-toggle gui-interactive" role="group" aria-label="Koʻrinish rejimi">
        <button
          type="button"
          className={`mode-btn${activeView === 'gallery' ? ' active' : ''}`}
          aria-pressed={activeView === 'gallery'}
          onClick={onSelectGallery}
        >
          GALEREYA
        </button>
        <button
          type="button"
          className={`mode-btn${activeView === 'list' ? ' active' : ''}`}
          aria-pressed={activeView === 'list'}
          onClick={onSelectList}
        >
          ROʻYXAT
        </button>
      </div>

      <div className="caption">
        <div className="kicker">
          <span className="mask-line">
            <span className="mask-inner" style={delay(2)}>
              SIZ SAYR QILYAPSIZ · 200 TA SHAXS
            </span>
          </span>
        </div>

        <div className="headline-row" ref={rowRef}>
          <span className="mask-line">
            <span className="mask-inner" style={delay(3)}>
              <h1 className="headline" ref={headlineRef}>
                MASHHURLAR ZALI
              </h1>
            </span>
          </span>

          <button
            type="button"
            className="enter-link gui-interactive"
            style={linkLeftPx !== null ? { left: `${linkLeftPx}px` } : undefined}
            onClick={onSelectList}
          >
            <span className="mask-line">
              <span className="mask-inner" style={delay(4)}>
                BARCHA 200 SHAXS →
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
