import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X } from 'lucide-react';
import FilterSidebar, { type CatalogFilters } from './FilterSidebar';

interface MobileFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  filters: CatalogFilters;
  setFilters: React.Dispatch<React.SetStateAction<CatalogFilters>>;
}

/** Mobile bottom-sheet version of the catalog filters. */
export default function MobileFilterDrawer({
  isOpen,
  onClose,
  filters,
  setFilters,
}: MobileFilterDrawerProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[100] lg:hidden flex flex-col justify-end"
    >
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-theme-bg w-full h-[85vh] rounded-t-2xl flex flex-col shadow-2xl animate-fade-in">
        <div className="flex items-center justify-between p-4 border-b border-theme-border">
          <h3 className="font-display text-xl">Filters</h3>
          <button onClick={onClose} className="p-2 bg-theme-card rounded-full">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <FilterSidebar filters={filters} setFilters={setFilters} className="w-full" />
        </div>
        <div className="p-4 border-t border-theme-border">
          <button
            onClick={onClose}
            className="w-full bg-theme-text text-theme-bg py-3 text-sm uppercase tracking-widest font-bold"
          >
            Show Results
          </button>
        </div>
      </div>
    </div>
  );
}
