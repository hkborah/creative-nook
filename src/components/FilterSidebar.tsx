import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  AVAILABILITY_OPTIONS,
  FORMAT_FILTERS,
  MEDIUM_FILTERS,
  SCALE_BANDS,
  VALUATION_BANDS,
} from '../data/taxonomy';

/**
 * The 5 clean catalog controls:
 * Medium · Format · Valuation Band · Scale · Availability
 */
export interface CatalogFilters {
  medium: string | null; // tier id, or 'all'
  format: string | null; // panel format id
  valuation: string | null; // band id
  scale: string | null; // band id
  availability: string | null; // option id
}

export const initialCatalogFilters: CatalogFilters = {
  medium: null,
  format: null,
  valuation: null,
  scale: null,
  availability: null,
};

/** Resolve a human-readable label for a catalog filter option id. */
export function filterLabelFor(key: keyof CatalogFilters, id: string): string {
  if (key === 'medium') {
    if (id === 'all') return 'All Paintings';
    return MEDIUM_FILTERS.find((m) => m.id === id)?.label ?? id;
  }
  if (key === 'format') return FORMAT_FILTERS.find((f) => f.id === id)?.label ?? id;
  if (key === 'valuation') return VALUATION_BANDS.find((v) => v.id === id)?.label ?? id;
  if (key === 'scale') return SCALE_BANDS.find((s) => s.id === id)?.label ?? id;
  if (key === 'availability') return AVAILABILITY_OPTIONS.find((a) => a.id === id)?.label ?? id;
  return id;
}

interface FilterSidebarProps {
  filters: CatalogFilters;
  setFilters: React.Dispatch<React.SetStateAction<CatalogFilters>>;
  className?: string;
}

const Accordion = ({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-theme-border py-4">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex justify-between items-center text-sm font-semibold uppercase tracking-widest opacity-80 hover:opacity-100 transition-opacity"
      >
        {title}
        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {isOpen && <div className="mt-4 space-y-2">{children}</div>}
    </div>
  );
};

/** Catalog filter sidebar: medium, format, valuation band, scale and availability. */
export default function FilterSidebar({ filters, setFilters, className = '' }: FilterSidebarProps) {
  const handleRadio = (key: keyof CatalogFilters, value: string | null) => {
    setFilters((prev) => ({ ...prev, [key]: prev[key] === value ? null : value }));
  };

  const renderOptions = (key: keyof CatalogFilters, options: { id: string; label: string }[]) => {
    return options.map((opt) => (
      <label
        key={opt.id}
        className="flex items-center gap-2 text-sm cursor-pointer hover:text-theme-accent transition-colors"
      >
        <input
          type="radio"
          checked={filters[key] === opt.id}
          onChange={() => handleRadio(key, opt.id)}
          className="accent-theme-text"
        />
        <span>{opt.label}</span>
      </label>
    ));
  };

  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-display">Filters</h2>
        <button
          onClick={() => setFilters(initialCatalogFilters)}
          className="text-xs uppercase tracking-widest opacity-60 hover:opacity-100 transition-opacity"
        >
          Reset All
        </button>
      </div>

      <div className="space-y-1">
        <Accordion title="Medium" defaultOpen={true}>
          {renderOptions('medium', MEDIUM_FILTERS)}
        </Accordion>

        <Accordion title="Format" defaultOpen={true}>
          {renderOptions('format', FORMAT_FILTERS)}
        </Accordion>

        <Accordion title="Valuation Band" defaultOpen={true}>
          {renderOptions('valuation', VALUATION_BANDS)}
        </Accordion>

        <Accordion title="Scale" defaultOpen={true}>
          {renderOptions('scale', SCALE_BANDS)}
        </Accordion>

        <Accordion title="Availability" defaultOpen={true}>
          {renderOptions('availability', AVAILABILITY_OPTIONS)}
        </Accordion>
      </div>
    </div>
  );
}
