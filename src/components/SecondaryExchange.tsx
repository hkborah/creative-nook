import { useEffect, useState } from 'react';
import { logger } from '../lib/logger';
import { secondaryApi } from '../lib/secondary';
import type { SecondaryLot } from './secondary/types';
import SecondaryHero from './secondary/SecondaryHero';
import SecondaryPillars from './secondary/SecondaryPillars';
import SecondaryProcess from './secondary/SecondaryProcess';
import SecondaryBuyers from './secondary/SecondaryBuyers';
import SecondaryBidding from './secondary/SecondaryBidding';
import SecondaryConsignCta from './secondary/SecondaryConsignCta';
import SecondaryLots from './secondary/SecondaryLots';
import SecondaryMyActivity from './secondary/SecondaryMyActivity';
import SecondaryPanel from './secondary/SecondaryPanel';
import SecondaryLedger from './secondary/SecondaryLedger';
import SecondaryCosts from './secondary/SecondaryCosts';
import SecondaryDisclaimers from './secondary/SecondaryDisclaimers';
import SecondaryFaq from './secondary/SecondaryFaq';
import SecondaryClosing from './secondary/SecondaryClosing';
import SecondaryLotModal from './secondary/SecondaryLotModal';
import SecondarySubmissionModal from './secondary/SecondarySubmissionModal';
import SecondaryCheckoutModal from './secondary/SecondaryCheckoutModal';

interface SecondaryExchangeProps {
  onExploreArtwork?: () => void;
  isLoggedIn?: boolean;
  getToken?: () => Promise<string | null>;
  onRequestLogin?: () => void;
}

/** Public Secondary Exchange page — the auction marketplace for verified resale works. */
export default function SecondaryExchange({
  onExploreArtwork,
  isLoggedIn = false,
  getToken,
  onRequestLogin,
}: SecondaryExchangeProps = {}) {
  const [lots, setLots] = useState<SecondaryLot[]>([]);
  const [lotsState, setLotsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedLot, setSelectedLot] = useState<SecondaryLot | null>(null);
  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [lotModalKey, setLotModalKey] = useState(0);
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [submissionKey, setSubmissionKey] = useState(0);
  const [checkoutLot, setCheckoutLot] = useState<SecondaryLot | null>(null);
  const [checkoutKey, setCheckoutKey] = useState(0);
  const [activityKey, setActivityKey] = useState(0);

  const getTokenSafe = getToken ?? (async () => null);

  useEffect(() => {
    let cancelled = false;
    secondaryApi
      .listLots()
      .then((data) => {
        if (cancelled) return;
        setLots(Array.isArray(data?.lots) ? data.lots : []);
        setLotsState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        logger.error('Failed to load secondary lots', err);
        setLotsState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryLots = () => {
    setLotsState('loading');
    setReloadKey((k) => k + 1);
  };

  const openLot = (lot: SecondaryLot) => {
    setSelectedLot(lot);
    setLotModalKey((k) => k + 1);
    setLotModalOpen(true);
  };

  const openLotById = (lotId: number) => {
    secondaryApi
      .lot(lotId)
      .then((data) => {
        setSelectedLot(data.lot);
        setLotModalKey((k) => k + 1);
        setLotModalOpen(true);
      })
      .catch((err) => logger.error('Failed to open lot', err));
  };

  const handleSendIn = () => {
    if (!isLoggedIn) {
      onRequestLogin?.();
      return;
    }
    setSubmissionKey((k) => k + 1);
    setSubmissionOpen(true);
  };

  const handleCheckout = (lot: SecondaryLot) => {
    setLotModalOpen(false);
    setCheckoutKey((k) => k + 1);
    setCheckoutLot(lot);
  };

  const handleCheckoutById = (lotId: number) => {
    secondaryApi
      .lot(lotId)
      .then((data) => {
        setCheckoutKey((k) => k + 1);
        setCheckoutLot(data.lot);
      })
      .catch((err) => logger.error('Failed to open checkout', err));
  };

  const refreshAfterBid = () => {
    retryLots();
    setActivityKey((k) => k + 1);
  };

  const premiumBps = lots[0]?.buyerPremiumBps ?? 1250;
  const commissionBps = lots[0]?.sellerCommissionBps ?? 1000;
  const exampleBase = lots[0]?.basePricePaise ?? 120_000_000;
  const contactHref =
    'mailto:support@creativenook.com?subject=' + encodeURIComponent('Secondary Exchange enquiry');

  return (
    <div className="animate-fade-in">
      <SecondaryHero
        premiumBps={premiumBps}
        commissionBps={commissionBps}
        lotsCount={lotsState === 'ready' ? lots.length : '—'}
      />
      <SecondaryPillars />
      <SecondaryProcess />
      <SecondaryBuyers />
      <SecondaryBidding />
      <SecondaryConsignCta
        isLoggedIn={isLoggedIn}
        contactHref={contactHref}
        onSendIn={handleSendIn}
        onRequestLogin={onRequestLogin}
      />
      <SecondaryLots
        lots={lots}
        lotsState={lotsState}
        contactHref={contactHref}
        onRetry={retryLots}
        onOpenLot={openLot}
      />
      <SecondaryMyActivity
        isLoggedIn={isLoggedIn}
        getToken={getTokenSafe}
        refreshKey={activityKey}
        onOpenLot={openLotById}
        onSendIn={handleSendIn}
        onCheckoutLot={handleCheckoutById}
      />
      <SecondaryPanel />
      <SecondaryLedger />
      <SecondaryCosts
        premiumBps={premiumBps}
        commissionBps={commissionBps}
        exampleBase={exampleBase}
      />
      <SecondaryDisclaimers />
      <SecondaryFaq />
      <SecondaryClosing contactHref={contactHref} onExploreArtwork={onExploreArtwork} />

      <SecondaryLotModal
        key={lotModalKey}
        lot={selectedLot}
        isOpen={lotModalOpen}
        onClose={() => setLotModalOpen(false)}
        isLoggedIn={isLoggedIn}
        getToken={getTokenSafe}
        onRequestLogin={onRequestLogin}
        onBidPlaced={refreshAfterBid}
        onCheckout={handleCheckout}
      />
      <SecondarySubmissionModal
        key={submissionKey}
        isOpen={submissionOpen}
        onClose={() => setSubmissionOpen(false)}
        getToken={getTokenSafe}
        onSubmitted={() => setActivityKey((k) => k + 1)}
      />
      <SecondaryCheckoutModal
        key={checkoutKey}
        lot={checkoutLot}
        isOpen={checkoutLot !== null}
        onClose={() => setCheckoutLot(null)}
        getToken={getTokenSafe}
        onPaid={() => {
          retryLots();
          setActivityKey((k) => k + 1);
        }}
      />
    </div>
  );
}
