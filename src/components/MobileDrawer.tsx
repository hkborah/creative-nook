import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X, Sun, Moon, LogOut, User, LayoutDashboard, Crown, Palette } from 'lucide-react';
import type { PageView } from '../App';

const NAV_ITEMS: { page: PageView; label: string }[] = [
  { page: 'gallery', label: 'Drop 01' },
  { page: 'secondary_exchange', label: 'Secondary Exchange' },
  { page: 'optical_protocol', label: 'Optical Protocol' },
  { page: 'b2b_staging', label: 'B2B Staging' },
  { page: 'private_vault', label: 'Private Vault' },
];

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  userRole: string;
  userEmail?: string | null;
  userName?: string | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  currentView: PageView;
  isActiveCustomArt: boolean;
  onResetAll: () => void;
  onSelectPage: (page: PageView) => void;
  onSelectCustomArt: () => void;
  onLogout: () => void;
  onLoginClick: () => void;
  onAdminClick: () => void;
  onStudioClick: () => void;
  onCollectionClick: () => void;
  onSellClick: () => void;
  onProfileClick?: () => void;
}

/** Mobile navigation drawer with profile, theme and role actions. */
export default function MobileDrawer({
  isOpen,
  onClose,
  isLoggedIn,
  userRole,
  userEmail,
  userName,
  theme,
  toggleTheme,
  currentView,
  isActiveCustomArt,
  onResetAll,
  onSelectPage,
  onSelectCustomArt,
  onLogout,
  onLoginClick,
  onAdminClick,
  onStudioClick,
  onCollectionClick,
  onSellClick,
  onProfileClick,
}: MobileDrawerProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm md:hidden animate-fade-in"
          onClick={onClose}
        />
      )}

      {/* Drawer */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`fixed top-0 left-0 bottom-0 w-4/5 max-w-sm bg-theme-card border-r border-theme-border shadow-2xl z-[101] flex flex-col md:hidden transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Header / Profile section */}
        <div className="p-6 border-b border-theme-border bg-theme-bg/50">
          <div className="flex items-center justify-between mb-6">
            <span className="font-display font-semibold text-xl">Menu</span>
            <button
              onClick={onClose}
              className="p-2 -mr-2 text-theme-text/70 hover:text-theme-text focus:outline-none"
            >
              <X size={24} />
            </button>
          </div>

          {isLoggedIn ? (
            <div className="flex flex-col gap-1">
              <div className="font-bold text-lg">{userName || 'User'}</div>
              <div className="text-xs opacity-70 mb-4">{userEmail}</div>

              <div className="flex flex-wrap gap-2">
                {onProfileClick && (
                  <button
                    onClick={() => {
                      onProfileClick();
                      onClose();
                    }}
                    className="flex items-center gap-1.5 bg-theme-accent text-white px-3 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest"
                  >
                    <User size={14} /> Profile
                  </button>
                )}
                {userRole === 'admin' && (
                  <button
                    onClick={() => {
                      onAdminClick();
                      onClose();
                    }}
                    className="flex items-center gap-1.5 bg-theme-text text-theme-bg px-3 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest"
                  >
                    <Crown size={14} /> Admin
                  </button>
                )}
                {userRole === 'buyer' && (
                  <>
                    <button
                      onClick={() => {
                        onCollectionClick();
                        onClose();
                      }}
                      className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest"
                    >
                      <LayoutDashboard size={14} /> My Collection
                    </button>
                    <button
                      onClick={() => {
                        onSellClick();
                        onClose();
                      }}
                      className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest"
                    >
                      <Palette size={14} /> Sell With Us
                    </button>
                  </>
                )}
                {userRole === 'seller' && (
                  <button
                    onClick={() => {
                      onStudioClick();
                      onClose();
                    }}
                    className="flex items-center gap-1.5 border border-theme-border px-3 py-1.5 rounded-sm text-xs font-bold uppercase tracking-widest"
                  >
                    <Palette size={14} /> My Studio
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                onLoginClick();
                onClose();
              }}
              className="flex items-center gap-2 bg-theme-text text-theme-bg px-4 py-2 rounded-sm text-sm font-bold uppercase tracking-widest"
            >
              <User size={16} /> Sign In
            </button>
          )}
        </div>

        {/* Scrollable Navigation Items */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.page}
              onClick={() => {
                if (item.page === 'gallery') onResetAll();
                else onSelectPage(item.page);
                onClose();
              }}
              className={`block text-left text-lg uppercase tracking-widest w-full pb-2 border-b ${currentView === item.page ? 'border-theme-text font-bold text-theme-text' : 'border-transparent text-theme-text/70'}`}
            >
              {item.label}
            </button>
          ))}

          <button
            onClick={() => {
              onSelectCustomArt();
              onClose();
            }}
            className={`block text-left text-lg uppercase tracking-widest w-full pt-6 border-t border-theme-border ${isActiveCustomArt ? 'text-theme-accent font-bold' : 'text-theme-text/80'}`}
          >
            Order Custom Art
          </button>
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-theme-border bg-theme-bg/50 flex items-center justify-between">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-2 text-sm uppercase tracking-widest opacity-70 hover:opacity-100"
          >
            {theme === 'light' ? (
              <>
                <Moon size={18} /> Dark Mode
              </>
            ) : (
              <>
                <Sun size={18} /> Light Mode
              </>
            )}
          </button>

          {isLoggedIn && (
            <button
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="flex items-center gap-2 text-sm uppercase tracking-widest text-red-500 hover:text-red-400"
            >
              <LogOut size={18} /> Logout
            </button>
          )}
        </div>
      </div>
    </>
  );
}
