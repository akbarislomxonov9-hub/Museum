import { useMemo, useState } from 'react';
import { CATEGORIES, PEOPLE, type LifeStatus, type PersonCategory } from '../data/people';
import { PortraitImg } from './PortraitImg';

interface ListViewProps {
  open: boolean;
  onSelectPerson: (personId: number, sourceRect: DOMRect | null) => void;
}

export function ListView({ open, onSelectPerson }: ListViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | PersonCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LifeStatus>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PEOPLE.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.knownFor.toLowerCase().includes(q) ||
        p.howFamous.toLowerCase().includes(q) ||
        p.years.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory, statusFilter]);

  return (
    <section
      id="list"
      className={open ? 'open' : undefined}
      aria-hidden={!open}
      aria-label="Mashhurlar roʻyxati — 200 ta shaxs"
    >
      <div className="list-header">
        <div>
          <h2 className="list-heading">MASHHURLAR ZALI — {filtered.length} TA SHAXS</h2>
          <p className="list-submeta">
            Tarixiy va hozir hayot 200 ta mashhur inson · Rasm va toʻliq maʼlumot
          </p>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ism, davlat yoki soha boʻyicha qidiring…"
          className="list-search-input"
          aria-label="Roʻyxatdan qidirish"
        />
      </div>

      <div className="list-filters">
        <div className="chip-row" role="group" aria-label="Holati">
          <button
            type="button"
            className={`opt-chip${statusFilter === 'all' ? ' selected' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            Hammasi ({PEOPLE.length})
          </button>
          <button
            type="button"
            className={`opt-chip${statusFilter === 'living' ? ' selected' : ''}`}
            onClick={() => setStatusFilter('living')}
          >
            Hozir hayot ({PEOPLE.filter((p) => p.status === 'living').length})
          </button>
          <button
            type="button"
            className={`opt-chip${statusFilter === 'historical' ? ' selected' : ''}`}
            onClick={() => setStatusFilter('historical')}
          >
            Tarixiy ({PEOPLE.filter((p) => p.status === 'historical').length})
          </button>
        </div>

        <div className="chip-row" role="group" aria-label="Yoʻnalishlar">
          <button
            type="button"
            className={`opt-chip${selectedCategory === 'all' ? ' selected' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            Barcha yoʻnalishlar
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`opt-chip${selectedCategory === cat ? ' selected' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-60)', marginTop: 40 }}>
          HECH QANDAY NATIJA TOPILMADI.
        </p>
      ) : (
        <div className="list-grid">
          {filtered.map((person) => (
            <button
              key={person.id}
              type="button"
              className="print-card"
              onClick={(e) => {
                const imgEl = e.currentTarget.querySelector('.print-card-img');
                const rect = imgEl ? imgEl.getBoundingClientRect() : null;
                onSelectPerson(person.id, rect);
              }}
            >
              <PortraitImg
                person={person}
                className="print-card-img"
                priority={10 + person.id}
              />
              <span className="print-card-title">{person.name}</span>
              <span className="print-card-artist">{person.knownFor}</span>
              <span className="print-card-price">
                #{String(person.id + 1).padStart(3, '0')} · {person.years}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
