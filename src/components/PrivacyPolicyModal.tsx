import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  onClose: () => void;
}

/** Privacy policy modal. */
export default function PrivacyPolicyModal({ onClose }: PrivacyPolicyModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
    >
      <div className="bg-theme-card border border-theme-border w-full max-w-3xl max-h-[90vh] flex flex-col relative shadow-2xl rounded-sm">
        <div className="flex items-center justify-between p-6 border-b border-theme-border flex-shrink-0">
          <h2 className="font-display text-2xl font-semibold">Privacy Policy</h2>
          <button
            onClick={onClose}
            className="text-theme-text/70 hover:text-theme-text transition-colors p-2 -mr-2"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 font-sans text-sm opacity-90 space-y-6 leading-relaxed">
          <section>
            <p className="mb-4">
              <strong>Effective Date:</strong> {new Date().toLocaleDateString()}
            </p>
            <p>
              Welcome to Creative Nook. This Privacy Policy explains how we collect, use, disclose,
              and safeguard your information when you visit our website and use our services,
              including when you sign in using third-party services like Facebook (Meta) and Google.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">1. Information We Collect</h3>
            <p className="mb-2">
              We may collect information about you in a variety of ways. The information we may
              collect includes:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Personal Data:</strong> Personally identifiable information, such as your
                name, shipping address, email address, and telephone number, that you voluntarily
                give to us when registering.
              </li>
              <li>
                <strong>Third-Party Login Data:</strong> If you register or log in using third-party
                accounts like <strong>Facebook</strong> or Google, we collect the public information
                associated with those accounts. For Facebook, this includes your name, email
                address, and public profile picture. We only collect the data you explicitly grant
                us permission to access during the authentication process.
              </li>
              <li>
                <strong>Derivative Data:</strong> Information our servers automatically collect when
                you access the site, such as your IP address, browser type, and operating system.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">2. How We Use Your Information</h3>
            <p className="mb-2">
              Having accurate information about you permits us to provide you with a smooth,
              efficient, and customized experience. Specifically, we may use information collected
              about you to:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Create and manage your account.</li>
              <li>
                Process transactions and send related information, including order confirmations.
              </li>
              <li>
                Personalize your experience and deliver content and product offerings relevant to
                your interests.
              </li>
              <li>Respond to customer service requests and support needs.</li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">3. Disclosure of Your Information</h3>
            <p>
              We do not sell, trade, or rent your personal identification information to others. We
              may share generic aggregated demographic information not linked to any personal
              identification information regarding visitors and users with our business partners,
              trusted affiliates, and advertisers.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">
              4. Data Retention and Deletion (Meta/Facebook Compliance)
            </h3>
            <p className="mb-2">
              We retain your personal information for as long as your account is active or as needed
              to provide you services. You have the right to request the deletion of your data at
              any time.
            </p>
            <p className="mb-2">
              <strong>How to request data deletion:</strong>
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Via Email:</strong> You can request the deletion of your account and all
                associated data by sending an email to{' '}
                <a
                  href="mailto:support@creativenook.com"
                  className="text-theme-accent hover:underline"
                >
                  support@creativenook.com
                </a>{' '}
                with the subject line "Data Deletion Request".
              </li>
              <li>
                <strong>Via Facebook:</strong> If you logged in using Facebook and wish to remove
                our app's access and delete your data, you can go to your Facebook Account Settings
                &gt; Apps and Websites, select our app, and click "Remove". Doing so will revoke our
                access, and you can contact us to ensure historical data is purged.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">5. Security of Your Information</h3>
            <p>
              We use administrative, technical, and physical security measures to help protect your
              personal information. While we have taken reasonable steps to secure the personal
              information you provide to us, please be aware that despite our efforts, no security
              measures are perfect or impenetrable.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-lg mb-2">6. Contact Us</h3>
            <p>
              If you have questions or comments about this Privacy Policy, please contact us at:
            </p>
            <p className="mt-2">
              Email:{' '}
              <a
                href="mailto:support@creativenook.com"
                className="text-theme-accent hover:underline"
              >
                support@creativenook.com
              </a>
            </p>
          </section>
        </div>

        <div className="p-6 border-t border-theme-border flex-shrink-0 flex justify-end bg-theme-bg/50">
          <button
            onClick={onClose}
            className="bg-theme-text text-theme-bg px-6 py-2 uppercase tracking-widest font-bold text-xs hover:opacity-80 transition-opacity"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
