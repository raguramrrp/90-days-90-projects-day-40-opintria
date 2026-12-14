export interface OfferEligibilityPrefs {
  includeCoupons: boolean;
  selectedBanks: string[];
}

export interface OfferRecord {
  listing_id: number;
  marketplace: string;
  seller: string;
  mrp: number;
  current_price: number;
  shipping: number;
  coupon_discount: number;
  offer_conditions?: Record<string, any>;
  effective_price: number;
  currency: string;
  availability: string;
  last_updated: string;
  [key: string]: any;
}

const KNOWN_BANKS = ["SBI", "Axis", "HDFC", "ICICI"];

export function extractBankTag(bankOfferText: string): string | null {
  const lower = bankOfferText.toLowerCase();
  const hit = KNOWN_BANKS.find((b) => lower.includes(b.toLowerCase()));
  return hit || null;
}

export function parseAmountOff(text: string): number {
  const m = text.match(/([\d,]+)\s*(?:off|discount|instant)/i);
  if (!m) return 0;
  const val = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(val) ? val : 0;
}

export function extractAvailableBanks(offers: OfferRecord[]): string[] {
  const found = new Set<string>();
  offers.forEach((o) => {
    const bankText = String(o.offer_conditions?.bank_offer || "");
    if (bankText) {
      const tag = extractBankTag(bankText);
      if (tag) found.add(tag);
    }
  });
  return Array.from(found);
}

/**
 * Computes a personalized checkout price strictly from real stored offer fields.
 * Restricted bank offers are only subtracted when the user selects that bank.
 */
export function computePersonalizedPrice(
  offer: OfferRecord,
  prefs: OfferEligibilityPrefs
): { price: number; appliedLabel: string | null } {
  const cond = offer.offer_conditions || {};
  const bankOfferText = String(cond.bank_offer || "");
  const bankTag = bankOfferText ? extractBankTag(bankOfferText) : null;

  let price = offer.current_price + (offer.shipping || 0);
  const appliedNotes: string[] = [];

  if (bankTag && offer.coupon_discount > 0) {
    // Coupon discount is tied to this bank card offer
    if (prefs.selectedBanks.includes(bankTag)) {
      price -= offer.coupon_discount;
      appliedNotes.push(`${bankTag} discount`);
    }
  } else {
    if (prefs.includeCoupons && offer.coupon_discount > 0) {
      price -= offer.coupon_discount;
      appliedNotes.push(cond.coupon ? `Coupon ${cond.coupon}` : "Coupon");
    }
    if (bankOfferText && bankTag && prefs.selectedBanks.includes(bankTag)) {
      const bankDiscount = parseAmountOff(bankOfferText);
      if (bankDiscount > 0) {
        price -= bankDiscount;
        appliedNotes.push(`${bankTag} bank offer`);
      }
    }
  }

  return {
    price: Math.max(0, Math.round(price * 100) / 100),
    appliedLabel: appliedNotes.length ? appliedNotes.join(" + ") : null,
  };
}
