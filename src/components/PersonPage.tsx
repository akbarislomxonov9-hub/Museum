import { useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Compass } from 'lucide-react';
import { PEOPLE } from '../data/people';
import { PortraitImg } from './PortraitImg';

interface PersonPageProps {
  open: boolean;
  personId: number;
  detailsVisible: boolean;
  hideImageForFlyer: boolean;
  isSaved: boolean;
  imageFrameRef: React.RefObject<HTMLDivElement | null>;
  onToggleSave: (personId: number) => void;
  onSelectPerson: (personId: number, sourceRect: DOMRect | null) => void;
  onBackToGallery: (personId: number) => void;
}

export function PersonPage({
  open,
  personId,
  detailsVisible,
  hideImageForFlyer,
  isSaved,
  imageFrameRef,
  onToggleSave,
  onSelectPerson,
  onBackToGallery,
}: PersonPageProps) {
  const scrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [personId]);

  const person = PEOPLE[personId] || PEOPLE[0];
  const prevId = (person.id - 1 + PEOPLE.length) % PEOPLE.length;
  const nextId = (person.id + 1) % PEOPLE.length;

  const related = useMemo(() => {
    const sameCat = PEOPLE.filter((p) => p.category === person.category && p.id !== person.id);
    const chosen: typeof PEOPLE = [];
    const startIdx = person.id % Math.max(1, sameCat.length);
    for (let i = 0; i < Math.min(4, sameCat.length); i++) {
      chosen.push(sameCat[(startIdx + i) % sameCat.length]);
    }
    return chosen;
  }, [person.category, person.id]);

  const detailsCls = detailsVisible ? 'details-visible' : 'details-hidden';
  const numLabel = `${String(person.id + 1).padStart(3, '0')} / ${PEOPLE.length}`;

  return (
    <section
      id="page"
      ref={scrollRef}
      className={open ? 'open' : undefined}
      aria-hidden={!open}
      aria-label={person.name}
    >
      <div className="page-inner">
        <div className="page-left">
          <div
            ref={imageFrameRef}
            className={`page-image-frame${hideImageForFlyer ? ' hidden-for-flyer' : ''}`}
          >
            <PortraitImg person={person} eager priority={0} className="w-full h-full" />
          </div>

          <div className={`page-meta-row ${detailsCls}`}>
            <span>{numLabel}</span>
            <span>{person.status === 'living' ? 'Hozir hayot' : 'Tarixiy shaxs'}</span>
            <button
              type="button"
              className="page-meta-btn"
              onClick={() => onToggleSave(person.id)}
              aria-label={isSaved ? 'Saqlangandan olib tashlash' : 'Saqlash'}
              aria-pressed={isSaved}
            >
              <Bookmark
                strokeWidth={1.6}
                fill={isSaved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span>{isSaved ? 'Saqlangan' : 'Saqlash'}</span>
            </button>
          </div>
        </div>

        <div className={`page-right ${detailsCls}`}>
          <div
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 'max(11px, calc(10.5 * var(--w)))',
              letterSpacing: '0.1em',
              color: 'var(--chip-on)',
              textTransform: 'uppercase',
              marginBottom: 'calc(10 * var(--w))',
            }}
          >
            {person.category} · {person.country}
          </div>

          <h2 className="page-title">{person.name}</h2>
          <p className="page-artist">
            {person.knownFor} — {person.years}
          </p>

          <div className="bio-sections">
            <article className="bio-block">
              <h3 className="bio-heading">Qanday mashhur boʻlgan?</h3>
              <p className="bio-text">{person.howFamous}</p>
            </article>

            <article className="bio-block">
              <h3 className="bio-heading">Asosiy yutuqlari va merosi</h3>
              <p className="bio-text">{person.achievements}</p>
            </article>

            <article className="bio-block">
              <h3 className="bio-heading">Diqqatga sazovor fakt</h3>
              <p className="bio-text">{person.fact}</p>
            </article>
          </div>

          <div className="buy-row" style={{ marginTop: 'calc(32 * var(--w))', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="add-bag-btn"
              style={{ flex: '1 1 200px', gap: 'calc(8 * var(--w))' }}
              onClick={() => onBackToGallery(person.id)}
            >
              <Compass style={{ width: 17, height: 17 }} strokeWidth={1.8} aria-hidden="true" />
              <span>3D ZALDA KOʻRISH</span>
            </button>

            <a
              className="opt-chip"
              style={{ minHeight: 'max(42px, calc(50 * var(--w)))', padding: '0 calc(20 * var(--w))' }}
              href={`https://en.wikipedia.org/wiki/${encodeURIComponent(person.wikiTitle.replace(/ /g, '_'))}`}
              target="_blank"
              rel="noreferrer"
            >
              WIKIPEDIA ↗
            </a>
          </div>

          <div className="person-nav-row">
            <button
              type="button"
              className="person-nav-btn"
              onClick={() => onSelectPerson(prevId, null)}
            >
              <ArrowLeft style={{ width: 15, height: 15 }} strokeWidth={1.6} aria-hidden="true" />
              <span>{PEOPLE[prevId].name}</span>
            </button>
            <button
              type="button"
              className="person-nav-btn"
              onClick={() => onSelectPerson(nextId, null)}
            >
              <span>{PEOPLE[nextId].name}</span>
              <ArrowRight style={{ width: 15, height: 15 }} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className={`collection-band ${detailsCls}`}>
        <h3 className="collection-heading">SHU YOʻNALISHDAGI BOSHQA SHAXSLAR</h3>
        <div className="collection-row">
          {related.map((card) => (
            <button
              key={card.id}
              type="button"
              className="print-card"
              onClick={(e) => {
                const imgEl = e.currentTarget.querySelector('.print-card-img');
                const rect = imgEl ? imgEl.getBoundingClientRect() : null;
                onSelectPerson(card.id, rect);
              }}
            >
              <PortraitImg person={card} className="print-card-img" priority={20} />
              <span className="print-card-title">{card.name}</span>
              <span className="print-card-artist">{card.knownFor}</span>
              <span className="print-card-price">{card.years}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
