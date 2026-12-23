import { useModalA11y } from '../lib/use-modal-a11y';
import React from 'react';
import { X } from 'lucide-react';

interface LegalTermsModalProps {
  type: 'buyer' | 'seller' | 'vendor';
  onClose: () => void;
}

/** Terms of Service / Seller Agreement modal. */
export default function LegalTermsModal({ type, onClose }: LegalTermsModalProps) {
  const dialogRef = useModalA11y<HTMLDivElement>(true, onClose);
  let title = '';
  let content = null;

  if (type === 'buyer') {
    title = 'Terms of Service (Buyer Agreement)';
    content = (
      <div className="space-y-4 text-xs text-gray-700 leading-relaxed font-sans">
        <p className="font-bold uppercase tracking-widest text-sm mb-4">
          CREATIVE NOOK TERMS OF SERVICE
        </p>
        <p>Last Updated: {new Date().toLocaleDateString()}</p>

        <p className="font-bold mt-4">1. Nature and Acceptance</p>
        <p>
          These Terms of Service ("Terms") constitute a legal agreement between you ("User,"
          "Buyer," "You") and Creative Nook ("Platform," "We," "Us," "Our"). By accessing, browsing,
          or using the Platform, you indicate your agreement with all terms and conditions herein.
        </p>
        <p>
          These Terms are published in compliance with Rule 3(1) of the Information Technology
          (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.
        </p>

        <p className="font-bold mt-4">2. User Eligibility</p>
        <p>
          The Platform is available only to persons who can form legally binding contracts under the
          Indian Contract Act, 1872. You must be at least 18 years of age to register and transact
          on the Platform. If you are under 18, you may use the Platform only with the involvement
          of a parent or guardian.
        </p>

        <p className="font-bold mt-4">3. Account Registration</p>
        <p>
          You agree to: Provide accurate, current, and complete information during registration;
          Maintain and promptly update your account information; Maintain the security of your
          password and accept all risks of unauthorized access; Notify us immediately of any breach
          of security or unauthorized use of your account.
        </p>

        <p className="font-bold mt-4">4. Orders and Payment</p>
        <p>
          4.1 Order Placement: All orders placed through the Platform constitute an offer to
          purchase. We reserve the right to accept or reject any order at our sole discretion.
        </p>
        <p>
          4.2 Pricing: All prices are in Indian Rupees (₹) and are inclusive/exclusive of applicable
          taxes as displayed. Prices are subject to change without prior notice.
        </p>
        <p>
          4.3 Payment: Payments shall be processed through our third-party payment aggregator. You
          agree to comply with the terms of the payment aggregator. We are not liable for any issues
          arising from third-party payment processing.
        </p>
        <p>
          4.4 Cancellation: You may cancel an order before it is dispatched. Post-dispatch
          cancellations are subject to our Returns Policy.
        </p>

        <p className="font-bold mt-4">5. Delivery and Shipping</p>
        <p>
          Delivery timelines are estimates and not guaranteed. Title and risk of loss pass to you
          upon delivery to the shipping address provided. We are not liable for delays caused by
          third-party logistics providers or force majeure events.
        </p>

        <p className="font-bold mt-4">6. Returns and Refunds</p>
        <p>
          Returns are governed by our Returns Policy, available on the Platform. Refunds shall be
          processed through the original payment method within [7] business days of approved return.
        </p>

        <p className="font-bold mt-4">7. User Conduct and Prohibited Activities</p>
        <p>
          You agree NOT to: Violate any applicable laws or regulations; Infringe upon the
          intellectual property rights of others; Upload or transmit viruses, malware, or harmful
          code; Engage in fraudulent, deceptive, or misleading activities; Harass, abuse, or harm
          another person; Reverse-engineer, scrape, or extract data from the Platform; Use the
          Platform for any unlawful or unauthorized purpose.
        </p>

        <p className="font-bold mt-4">8. Intellectual Property</p>
        <p>
          All content on the Platform, including text, graphics, logos, images, and software, is the
          property of Creative Nook or its licensors and is protected by Indian and international
          copyright laws.
        </p>
        <p>
          For user-generated content (including reviews and comments), you grant us a non-exclusive,
          worldwide, royalty-free license to host, display, and promote such content on the
          Platform.
        </p>

        <p className="font-bold mt-4">9. Reviews and Ratings</p>
        <p>
          You may submit reviews and ratings for products you have purchased. Reviews must be
          honest, accurate, and based on genuine experience. We reserve the right to moderate, edit,
          or remove reviews that violate these Terms.
        </p>

        <p className="font-bold mt-4">10. Limitation of Liability</p>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW: THE PLATFORM AND ALL PRODUCTS ARE PROVIDED "AS IS"
          WITHOUT WARRANTIES OF ANY KIND; WE ARE NOT LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
          OR CONSEQUENTIAL DAMAGES; OUR TOTAL LIABILITY SHALL NOT EXCEED THE AMOUNT PAID BY YOU FOR
          THE SPECIFIC PRODUCT GIVING RISE TO THE CLAIM.
        </p>

        <p className="font-bold mt-4">11. Indemnification</p>
        <p>
          You agree to indemnify, defend, and hold harmless Creative Nook and its officers,
          directors, employees, and agents from any claims, damages, losses, or expenses arising
          from your breach of these Terms, your use of the Platform, or your violation of any law.
        </p>

        <p className="font-bold mt-4">12. Termination</p>
        <p>
          We reserve the right to suspend or terminate your account and access to the Platform,
          without prior notice, for any reason, including violation of these Terms.
        </p>

        <p className="font-bold mt-4">13. Governing Law and Dispute Resolution</p>
        <p>
          13.1 These Terms shall be governed by and construed in accordance with the laws of India.
        </p>
        <p>
          13.2 Any dispute arising out of or relating to these Terms shall first be attempted to be
          resolved through amicable negotiation. If not resolved within 30 days, the dispute shall
          be referred to arbitration in accordance with the Arbitration and Conciliation Act, 1996.
          The arbitration shall be conducted in Punjab, India, and the language of arbitration shall
          be English.
        </p>
        <p>
          13.3 The courts of Punjab shall have exclusive jurisdiction over any matters not subject
          to arbitration.
        </p>

        <p className="font-bold mt-4">14. Privacy and Data Protection</p>
        <p>
          Your use of the Platform is also governed by our Privacy Policy, which is incorporated
          into these Terms by reference. We collect, store, and process your personal data in
          accordance with the Information Technology Act, 2000, and the Digital Personal Data
          Protection Act, 2023, as applicable.
        </p>

        <p className="font-bold mt-4">15. Force Majeure</p>
        <p>
          We shall not be liable for any failure to perform our obligations under these Terms if
          such failure is caused by events beyond our reasonable control, including but not limited
          to acts of God, war, terrorism, strikes, government actions, or natural disasters.
        </p>

        <p className="font-bold mt-4">16. Amendments</p>
        <p>
          We reserve the right to update these Terms at any time. Material changes will be
          communicated to you via email or through the Platform. Your continued use of the Platform
          following any changes constitutes your acceptance of the revised Terms.
        </p>

        <p className="font-bold mt-4">17. Entire Agreement</p>
        <p>
          These Terms, together with our Privacy Policy and Returns Policy, constitute the entire
          agreement between you and Creative Nook, superseding any prior agreements.
        </p>
      </div>
    );
  } else if (type === 'seller') {
    title = 'Seller Agreement';
    content = (
      <div className="space-y-4 text-xs text-gray-700 leading-relaxed font-sans">
        <p className="font-bold uppercase tracking-widest text-sm mb-4">
          CREATIVE NOOK SELLER AGREEMENT
        </p>
        <p>Last Updated: {new Date().toLocaleDateString()}</p>

        <p className="font-bold mt-4">1. Parties and Purpose</p>
        <p>
          This Seller Agreement ("Agreement") is entered into between: Creative Nook ("Platform,"
          "We," "Us," "Our"), a company registered under the Companies Act, 2013, and You ("Seller,"
          "Artist," "Vendor," "You"), the individual or entity registering to list and sell products
          on the Creative Nook Platform.
        </p>

        <p className="font-bold mt-4">2. Definitions</p>
        <p>
          "Platform" means the Creative Nook website, mobile application, and all related services.
          "Products" means artworks, crafts, sculptures, and other creative goods listed for sale on
          the Platform. "Buyer" means any customer purchasing Products through the Platform.
          "Commission" means the percentage of the sale price retained by the Platform. "Certificate
          of Authenticity (COA)" means the document certifying the authenticity of a Product, issued
          and signed by the artist.
        </p>

        <p className="font-bold mt-4">3. Seller Eligibility</p>
        <p>
          3.1 You represent and warrant that: You are at least 18 years of age; You have the legal
          capacity and authority to enter into this Agreement; All information provided during
          registration is true, accurate, and complete; You have a valid PAN and GSTIN (if
          applicable).
        </p>
        <p>
          3.2 We reserve the right to verify your identity and eligibility and to refuse
          registration at our sole discretion.
        </p>

        <p className="font-bold mt-4">4. Listing Products</p>
        <p>
          4.1 Product Information: You agree to provide accurate and complete information for each
          Product listed, including: Title and description; High-quality images; Price in INR;
          Medium and dimensions; Year of creation; Shipping weight and dimensions. The Certificate
          of Authenticity (COA) is issued by you as the artist; print it, sign it by hand and
          include it with the Product when dispatching to the Buyer.
        </p>
        <p>
          4.2 Accuracy: You are solely responsible for the accuracy of all Product information.
          Misrepresentation or omission of material facts is a breach of this Agreement.
        </p>
        <p>
          4.3 Prohibited Listings: You shall not list: Counterfeit or infringing Products; Products
          that violate any law or regulation; Products that are obscene, defamatory, or harmful.
        </p>

        <p className="font-bold mt-4">5. Pricing and Fees</p>
        <p>
          5.1 Pricing: You shall set the price for each Product. Prices are inclusive of all
          applicable taxes unless stated otherwise.
        </p>
        <p>
          5.2 Commission: You agree to pay the Platform a commission on each successful sale. The
          commission rate shall be 30% of the sale price (exclusive of taxes and shipping).
          Commission rates are subject to change.
        </p>
        <p>
          5.3 Tax Deduction: We shall deduct applicable taxes (including 1% TDS and 1% TCS) as
          required by law and provide you with appropriate tax certificates.
        </p>

        <p className="font-bold mt-4">6. Payments and Settlement</p>
        <p>
          6.1 Settlement Cycle: Payments shall be settled subject to the following conditions: Buyer
          payment must be cleared; Products must be shipped and delivery confirmed; Return period
          must have elapsed.
        </p>
        <p>
          6.2 Holding Period: We reserve the right to hold payments for up to 15 days after delivery
          confirmation to account for returns, disputes, and chargebacks.
        </p>
        <p>
          6.3 Payout: Payments shall be made to the bank account provided by you during
          registration.
        </p>

        <p className="font-bold mt-4">7. Order Fulfillment</p>
        <p>7.1 Acceptance: You shall accept or reject an order within 48 hours.</p>
        <p>
          7.2 Dispatch: You shall dispatch Products within 3 business days of order confirmation.
        </p>
        <p>7.3 Packaging: You shall package Products securely to prevent damage during transit.</p>
        <p>7.4 Tracking: You shall provide a valid tracking number for each shipment.</p>

        <p className="font-bold mt-4">8. Shipping and Delivery</p>
        <p>
          8.1 Shipping Methods: You shall use the shipping partners specified by the Platform (e.g.
          Shiprocket).
        </p>
        <p>
          8.3 Risk of Loss: Title and risk of loss pass to the Buyer upon delivery. You are
          responsible for Products until delivery confirmation.
        </p>

        <p className="font-bold mt-4">9. Returns, Refunds, and Chargebacks</p>
        <p>9.1 Returns Policy: Returns shall be governed by the Platform's Returns Policy.</p>
        <p>
          9.3 Refund Liability: If a return is approved, you shall bear the refund liability,
          including the Product price and any shipping costs.
        </p>
        <p>
          9.4 Chargebacks: If a Buyer initiates a chargeback and the dispute is decided in favor of
          the Buyer, you shall bear the full liability.
        </p>
        <p>
          9.5 Inspection: Returned Products shall be inspected upon receipt. Refunds shall be
          processed only after inspection confirms the Product is in original condition.
        </p>

        <p className="font-bold mt-4">10. Product Authenticity and Quality</p>
        <p>
          10.1 Authenticity: You warrant and guarantee that all Products listed are authentic,
          original works created by you or legally acquired. You shall generate, print, sign by hand
          and include a Certificate of Authenticity (COA) with each Product at dispatch.
        </p>
        <p>
          10.2 Role of the Platform: Creative Nook (Jnaanavis Consultancy Private Limited) acts only
          as an e-commerce entity and sales intermediary. It does not acquire title to any Product,
          is neither the legal owner nor the creator of artworks, and does not verify or guarantee
          authenticity. The COA is the artist's own statement, issued and signed by the artist as
          issuer and signatory; the artist is solely responsible for the COA and the authenticity
          statement. Creative Nook provides listing and transaction data only as administrative
          convenience.
        </p>
        <p>
          10.3 Counterfeits: Listing counterfeit or infringing Products is a material breach of this
          Agreement and will result in immediate termination and legal action.
        </p>

        <p className="font-bold mt-4">11. Intellectual Property</p>
        <p>
          11.1 Your IP: You retain all intellectual property rights in your Products. By listing on
          the Platform, you grant us a non-exclusive, royalty-free license to display, promote, and
          market your Products.
        </p>
        <p>11.2 Platform IP: All Platform content is the exclusive property of Creative Nook.</p>

        <p className="font-bold mt-4">12. Seller Conduct</p>
        <p>
          You agree to conduct yourself professionally, respond promptly to Buyer inquiries, and not
          engage in deceptive practices or manipulate reviews.
        </p>

        <p className="font-bold mt-4">15. Confidentiality</p>
        <p>
          You agree to keep confidential all non-public information received from the Platform. This
          obligation survives termination.
        </p>

        <p className="font-bold mt-4">16. Termination</p>
        <p>
          We may terminate this Agreement immediately for breach of terms, illegal activities, or
          poor performance. Upon termination, all pending orders must be fulfilled.
        </p>

        <p className="font-bold mt-4">17. Limitation of Liability</p>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW: THE PLATFORM IS PROVIDED "AS IS" AND WE MAKE NO
          WARRANTIES REGARDING PLATFORM AVAILABILITY. WE SHALL NOT BE LIABLE FOR ANY INDIRECT
          DAMAGES.
        </p>

        <p className="font-bold mt-4">18. Governing Law and Dispute Resolution</p>
        <p>
          This Agreement shall be governed by the laws of India. Disputes shall be referred to
          arbitration in accordance with the Arbitration and Conciliation Act, 1996, in Punjab,
          India. The courts of Punjab shall have exclusive jurisdiction.
        </p>
      </div>
    );
  } else {
    title = 'Vendor/Supplier Agreement';
    content = (
      <div className="space-y-4 text-xs text-gray-700 leading-relaxed font-sans">
        <p className="font-bold uppercase tracking-widest text-sm mb-4">
          CREATIVE NOOK VENDOR AGREEMENT
        </p>
        <p>Last Updated: {new Date().toLocaleDateString()}</p>

        <p className="font-bold mt-4">1. Parties and Purpose</p>
        <p>
          This Vendor Agreement ("Agreement") is entered into between: Creative Nook ("Platform,"
          "We," "Us," "Our"), and You ("Vendor," "Supplier," "You"), the individual or entity
          providing goods, materials, or services to the Platform.
        </p>

        <p className="font-bold mt-4">2. Scope of Services</p>
        <p>
          You agree to provide the goods/services (framing services, packaging materials, logistics,
          printing, etc.) as detailed in your Vendor Application and subsequent service orders.
        </p>

        <p className="font-bold mt-4">3. Term</p>
        <p>
          3.1 This Agreement shall commence on the Effective Date and continue for a period of 12
          months ("Initial Term").
        </p>
        <p>
          3.2 Thereafter, this Agreement shall automatically renew for successive periods of 12
          months unless terminated by either party with 30 days' written notice.
        </p>

        <p className="font-bold mt-4">4. Obligations of Vendor</p>
        <p>
          4.1 Quality: You shall provide goods/services that meet the specifications, quality
          standards, and timelines agreed upon.
        </p>
        <p>
          4.2 Compliance: You shall comply with all applicable laws, regulations, and industry
          standards, including GST laws, Legal Metrology Act, and Shops and Establishments Act.
        </p>
        <p>4.3 Licenses: You shall maintain all necessary licenses, permits, and registrations.</p>
        <p>
          4.4 Delivery: You shall deliver goods/services within the timelines specified in the
          Purchase Order or Service Agreement.
        </p>

        <p className="font-bold mt-4">5. Obligations of the Platform</p>
        <p>
          5.1 Payment: We shall pay you for goods/services provided in accordance with the payment
          terms specified in Section 6.
        </p>

        <p className="font-bold mt-4">6. Pricing and Payment</p>
        <p>
          6.1 Pricing: Prices shall be as agreed in the Purchase Order or Service Agreement and
          shall remain fixed for the term unless otherwise agreed.
        </p>
        <p>
          6.2 Invoicing: You shall submit invoices in the format specified by us, including all
          required details (GSTIN, HSN/SAC codes, tax breakup).
        </p>
        <p>
          6.3 Payment Terms: We shall make payments within 30 days of receipt of a valid invoice and
          acceptance of goods/services.
        </p>

        <p className="font-bold mt-4">7. Intellectual Property</p>
        <p>7.1 Your IP: You retain ownership of your intellectual property.</p>
        <p>
          7.2 Our IP: All intellectual property created or developed by us shall be our exclusive
          property.
        </p>
        <p>
          7.3 Confidentiality: You shall not disclose any confidential information received from us.
        </p>

        <p className="font-bold mt-4">8. Indemnification and Liability</p>
        <p>
          8.1 Indemnification: You agree to indemnify and hold us harmless from any claims, damages,
          or losses arising from defective goods/services or infringement of third-party IP.
        </p>

        <p className="font-bold mt-4">9. Insurance</p>
        <p>
          You shall maintain adequate insurance coverage, including public liability and product
          liability insurance, and provide proof upon request.
        </p>

        <p className="font-bold mt-4">10. Termination</p>
        <p>
          Either party may terminate this Agreement for convenience with 30 days' written notice. We
          may terminate immediately for breach, illegal activities, or insolvency.
        </p>

        <p className="font-bold mt-4">11. Governing Law and Dispute Resolution</p>
        <p>
          This Agreement shall be governed by the laws of India. Disputes shall first be attempted
          to be resolved through negotiation. If not resolved within 30 days, disputes shall be
          referred to arbitration in accordance with the Arbitration and Conciliation Act, 1996, in
          Punjab, India. The courts of Punjab shall have exclusive jurisdiction.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
    >
      <div className="bg-white border border-gray-200 w-full max-w-3xl relative shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-gray-200 p-6 bg-gray-50 shrink-0">
          <h2 className="font-bold text-sm uppercase tracking-widest">{title}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-black">
            <X size={20} />
          </button>
        </div>

        <div className="p-8 overflow-y-auto flex-1">{content}</div>

        <div className="border-t border-gray-200 p-4 bg-gray-50 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="bg-black text-white px-6 py-2 text-xs font-bold uppercase tracking-widest hover:bg-gray-800 transition-colors"
          >
            Close Document
          </button>
        </div>
      </div>
    </div>
  );
}
