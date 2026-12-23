import React from 'react';
import type { PageView } from '../App';

/**
 * Top nav — institutional structure:
 * Drop 01 | Secondary Exchange | Optical Protocol | B2B Staging | Private Vault
 * plus the accent "Order Custom Art" action.
 */
interface NavigationProps {
  onResetAll: () => void;
  onSelectPage: (page: PageView) => void;
  currentView: PageView;
  onSelectCustomArt: () => void;
  isActiveCustomArt?: boolean;
}

const NAV_ITEMS: { page: PageView; label: string }[] = [
  { page: 'gallery', label: 'Drop 01' },
  { page: 'secondary_exchange', label: 'Secondary Exchange' },
  { page: 'optical_protocol', label: 'Optical Protocol' },
  { page: 'b2b_staging', label: 'B2B Staging' },
  { page: 'private_vault', label: 'Private Vault' },
];

/** Desktop navigation links for drops and placeholder collections. */
export default function Navigation({
  onResetAll,
  onSelectPage,
  currentView,
  onSelectCustomArt,
  isActiveCustomArt = false,
}: NavigationProps) {
  return (
    <nav className="hidden md:flex gap-8 text-sm font-medium uppercase tracking-widest relative">
      {NAV_ITEMS.map((item) => {
        const isActive = currentView === item.page;
        return (
          <div key={item.page} className="relative flex items-center h-full">
            <button
              onClick={() => (item.page === 'gallery' ? onResetAll() : onSelectPage(item.page))}
              className={`flex items-center gap-1 transition-colors pb-1 border-b-2 ${isActive ? 'border-theme-text text-theme-text font-bold' : 'border-transparent text-theme-text/60 hover:text-theme-accent'}`}
            >
              {item.label}
            </button>
          </div>
        );
      })}
      <div className="relative flex items-center h-full">
        <button
          onClick={onSelectCustomArt}
          className={`flex items-center gap-1 transition-colors pb-1 border-b-2 font-bold ${isActiveCustomArt ? 'border-theme-text text-theme-text' : 'border-transparent text-theme-accent hover:text-theme-text'}`}
        >
          Order Custom Art
        </button>
      </div>
    </nav>
  );
}
