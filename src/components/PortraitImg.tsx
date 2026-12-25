import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { PersonItem } from '../data/peopleTypes';
import {
  getInitials,
  getPortraitFallbackUrl,
  getPortraitUrl,
} from '../services/portraitService';

interface PortraitImgProps {
  person: PersonItem;
  className?: string;
  priority?: number;
  eager?: boolean;
}

export const PortraitImg = forwardRef<HTMLDivElement, PortraitImgProps>(function PortraitImg(
  { person, className = '', eager = false },
  forwardedRef,
) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const primaryUrl = getPortraitUrl(person.id);
  const [src, setSrc] = useState<string>(primaryUrl);
  const [triedAlt, setTriedAlt] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useImperativeHandle(forwardedRef, () => localRef.current as HTMLDivElement, []);

  useEffect(() => {
    setSrc(getPortraitUrl(person.id));
    setTriedAlt(false);
    setFailed(false);
    setLoaded(false);
  }, [person.id]);

  const handleError = () => {
    if (!triedAlt) {
      const alt = getPortraitFallbackUrl(src);
      if (alt) {
        setTriedAlt(true);
        setSrc(alt);
        return;
      }
    }
    setFailed(true);
  };

  const initials = getInitials(person.name);

  return (
    <div
      ref={localRef}
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        background: `radial-gradient(circle at 50% 36%, ${person.accent} 0%, #2b2530 58%, #16131a 100%)`,
      }}
      role="img"
      aria-label={person.name}
    >
      {/* Monogram backdrop shown briefly while image decodes or if offline */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '10%',
          opacity: !failed && loaded ? 0 : 1,
          transition: 'opacity 0.25s ease',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '6%',
            border: '1px solid rgba(242, 236, 226, 0.2)',
            pointerEvents: 'none',
          }}
        />
        <span
          style={{
            fontFamily: 'var(--serif)',
            fontWeight: 500,
            fontSize: 'clamp(22px, 3vw, 44px)',
            color: 'rgba(242, 236, 226, 0.88)',
            letterSpacing: '0.02em',
            lineHeight: 1,
          }}
        >
          {initials}
        </span>
        <span
          style={{
            marginTop: 8,
            fontFamily: 'var(--mono)',
            fontSize: 11,
            color: 'rgba(242, 236, 226, 0.62)',
            textAlign: 'center',
            whiteSpace: 'nowrap',
          }}
        >
          {person.years}
        </span>
      </div>

      {src && !failed && (
        <img
          src={src}
          alt={person.name}
          referrerPolicy="no-referrer"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 18%',
            opacity: loaded ? 1 : 0,
            transition: 'opacity 0.3s ease',
          }}
        />
      )}

      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse at 50% 42%, transparent 48%, rgba(18,14,20,0.34) 100%)',
        }}
      />
    </div>
  );
});
