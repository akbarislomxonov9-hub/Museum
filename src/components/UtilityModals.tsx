import { useMemo, useState } from 'react';
import { PEOPLE } from '../data/people';
import { PortraitImg } from './PortraitImg';

export type ActiveModal =
  | null
  | { type: 'search' }
  | { type: 'saved' }
  | { type: 'info'; topic: 'Info' | 'Help' };

interface UtilityModalsProps {
  modal: ActiveModal;
  savedIds: number[];
  onClose: () => void;
  onSelectPerson: (personId: number) => void;
}

const INFO_COPY: Record<'Info' | 'Help', { title: string; body: string }> = {
  Info: {
    title: 'MASHHURLAR ZALI HAQIDA',
    body: 'Bu 3D galereyada jahon tarixida va zamonamizda chuqur iz qoldirgan 400 ta mashhur shaxs jamlangan: Markaziy Osiyo allomalari, olimlar, texnologiya yetakchilari, davlat arboblari, faylasuflar, adiblar, rassomlar, bastakorlar, kino ustalari va sport afsonalari. Har bir portret ustiga bosib, ularning qanday mashhur boʻlgani, yutuqlari va qiziqarli faktlarini oʻqishingiz mumkin.',
  },
  Help: {
    title: 'FOYDALANISH QOʻLLANMASI',
    body: 'Sichqoncha gʻildiragini aylantirib, ekranni sudrab yoki klaviatura strelkalari (← →) yordamida egri zal boʻylab sayr qiling. Portret ustiga bir marta bossangiz kamera unga yaqinlashadi, ikkinchi marta bossangiz toʻliq tarjimai hol ochiladi. Qidiruv uchun ⌘K (Ctrl+K) tugmasini bosing.',
  },
};

export function UtilityModals({
  modal,
  savedIds,
  onClose,
  onSelectPerson,
}: UtilityModalsProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PEOPLE.slice(0, 24);
    return PEOPLE.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.knownFor.toLowerCase().includes(q) ||
        p.howFamous.toLowerCase().includes(q) ||
        p.years.toLowerCase().includes(q),
    ).slice(0, 40);
  }, [query]);

  if (!modal) return null;

  return (
    <div className="overlay-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="overlay-modal" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--cond)',
              fontSize: 24,
              fontWeight: 600,
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
            }}
          >
            {modal.type === 'search'
              ? '400 SHAXS ORASIDAN QIDIRUV'
              : modal.type === 'saved'
                ? 'SAQLANGAN SHAXSLAR'
                : INFO_COPY[modal.topic].title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Oynani yopish"
            style={{ fontFamily: 'var(--mono)', fontSize: 22, width: 32, height: 32 }}
          >
            ×
          </button>
        </div>

        {modal.type === 'search' && (
          <>
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ism, davlat, kasb yoki yil yozing…"
              style={{
                width: '100%',
                background: 'rgba(20, 17, 26, 0.55)',
                border: '1px solid var(--ink-35)',
                color: 'var(--ink)',
                padding: '10px 12px',
                fontFamily: 'var(--serif)',
                fontSize: 15,
                marginBottom: 16,
                outline: 'none',
              }}
            />
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filtered.length === 0 ? (
                <p
                  style={{
                    fontFamily: 'var(--mono)',
                    fontSize: 11,
                    color: 'var(--ink-60)',
                    margin: '18px 0',
                  }}
                >
                  “{query}” boʻyicha natija topilmadi.
                </p>
              ) : (
                filtered.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPerson(p.id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      textAlign: 'left',
                      padding: 6,
                      borderBottom: '1px solid var(--ink-15)',
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        aspectRatio: '3 / 4',
                        flexShrink: 0,
                        boxShadow: '0 0 0 2px #B8893E',
                      }}
                    >
                      <PortraitImg person={p} eager priority={5} className="w-full h-full" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 15 }}>
                        {p.name}
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--serif)',
                          fontStyle: 'italic',
                          fontSize: 13,
                          color: 'var(--ink-60)',
                        }}
                      >
                        {p.knownFor} · {p.country}
                      </div>
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--mono)',
                        fontSize: 11,
                        color: 'var(--ink-60)',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.years}
                    </div>
                  </button>
                ))
              )}
            </div>
          </>
        )}

        {modal.type === 'saved' && (
          <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {savedIds.length === 0 ? (
              <p
                style={{
                  fontFamily: 'var(--serif)',
                  fontSize: 15,
                  color: 'var(--ink-60)',
                  lineHeight: 1.55,
                  margin: 0,
                }}
              >
                Hali hech kimni saqlamagansiz. Xohlagan shaxs sahifasini ochib, «Saqlash» tugmasini bosing.
              </p>
            ) : (
              savedIds.map((id) => {
                const p = PEOPLE[id];
                if (!p) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPerson(p.id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      textAlign: 'left',
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--ink-15)',
                    }}
                  >
                    <div
                      style={{
                        width: 46,
                        aspectRatio: '3 / 4',
                        flexShrink: 0,
                        boxShadow: '0 0 0 2px #B8893E',
                      }}
                    >
                      <PortraitImg person={p} eager priority={5} className="w-full h-full" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 15 }}>
                        {p.name}
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--serif)',
                          fontStyle: 'italic',
                          fontSize: 13,
                          color: 'var(--ink-60)',
                        }}
                      >
                        {p.knownFor}
                      </div>
                    </div>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-60)' }}>
                      {p.years}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {modal.type === 'info' && (
          <p
            style={{
              fontFamily: 'var(--serif)',
              fontSize: 15,
              lineHeight: 1.6,
              color: 'var(--ink-60)',
              margin: 0,
            }}
          >
            {INFO_COPY[modal.topic].body}
          </p>
        )}
      </div>
    </div>
  );
}
