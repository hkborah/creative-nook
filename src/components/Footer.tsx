import React from 'react';
import { ArrowUpRight } from 'lucide-react';

const InstagramIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
  </svg>
);

const TwitterIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"></path>
  </svg>
);

const FacebookIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
  </svg>
);

interface FooterProps {
  onPrivacyClick?: () => void;
}

/** Site footer with navigation and privacy policy link. */
export default function Footer({ onPrivacyClick }: FooterProps = {}) {
  return (
    <footer className="w-full bg-theme-bg border-t border-theme-border mt-24">
      <div className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 md:gap-8">
          {/* Brand Column */}
          <div className="col-span-1 md:col-span-1 space-y-6">
            <div className="flex items-center gap-3 font-display font-semibold text-2xl tracking-tight">
              <img
                src="/creativenooklogo.svg"
                alt="Creative Nook Logo"
                className="h-8 w-8 object-contain rounded-sm"
              />
              Creative Nook
            </div>
            <p className="text-sm opacity-70 leading-relaxed max-w-xs">
              Discover one-of-a-kind pieces from independent artists around the globe. Curated for
              spaces that tell a story.
            </p>
            <div className="flex items-center gap-4 pt-2">
              <a
                href="#"
                className="opacity-60 hover:opacity-100 hover:text-theme-accent transition-all"
              >
                <InstagramIcon size={20} />
              </a>
              <a
                href="#"
                className="opacity-60 hover:opacity-100 hover:text-theme-accent transition-all"
              >
                <TwitterIcon size={20} />
              </a>
              <a
                href="#"
                className="opacity-60 hover:opacity-100 hover:text-theme-accent transition-all"
              >
                <FacebookIcon size={20} />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-6">
            <h3 className="font-display font-medium text-lg">Explore</h3>
            <ul className="space-y-4 text-sm opacity-70">
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Original Paintings
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Fine Art Prints
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Sculptures
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Digital Artworks
                </a>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div className="space-y-6">
            <h3 className="font-display font-medium text-lg">Support</h3>
            <ul className="space-y-4 text-sm opacity-70">
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Shipping & Returns
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Authenticity Guarantee
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Artist Onboarding
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-theme-accent hover:opacity-100 transition-colors">
                  Contact Us
                </a>
              </li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="space-y-6">
            <h3 className="font-display font-medium text-lg">Join the Nook</h3>
            <p className="text-sm opacity-70">
              Subscribe to get notified about new artists, exclusive collections, and gallery
              events.
            </p>
            <form className="flex gap-2" onSubmit={(e) => e.preventDefault()}>
              <input
                type="email"
                placeholder="Email address"
                className="bg-theme-card border border-theme-border px-4 py-2 text-sm w-full focus:outline-none focus:border-theme-accent transition-colors"
              />
              <button
                type="submit"
                className="bg-theme-text text-theme-bg px-4 py-2 hover:opacity-80 transition-opacity"
              >
                <ArrowUpRight size={20} />
              </button>
            </form>
          </div>
        </div>

        <div className="border-t border-theme-border mt-16 pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs opacity-50">
          <p>&copy; {new Date().getFullYear()} Creative Nook. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button
              onClick={(e) => {
                e.preventDefault();
                if (onPrivacyClick) onPrivacyClick();
              }}
              className="hover:text-theme-accent transition-colors"
            >
              Privacy Policy
            </button>
            <a href="#" className="hover:text-theme-accent transition-colors">
              Terms of Service
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
