import { sumMinor } from "../money";
import { feeDeductible, feeFor } from "../pricing";
import type { ClosingFee, SettlementLineItem, Transaction } from "../types";

export interface SettlementSummary {
  currency: string;
  buyer: { debits: number; credits: number; dueAtClosing: number; totalCost: number };
  seller: { grossProceeds: number; deductions: number; netProceeds: number };
  disbursements: { payee: string; description: string; amountMinor: number; category: string; itemId?: string }[];
  /** CloseLayer software fee, paid from a broker's commission line (does not change buyer cost or seller net). */
  closingFee: { feeMinor: number; fromDescription: string; brokerNetMinor: number; authorizedOrgName: string } | null;
  sources: number; uses: number;
  issues: string[];
}

/**
 * Compute an itemized closing statement and check that it balances.
 * This is a SIMULATED schedule: the platform never moves funds; a regulated
 * escrow partner would execute any disbursement under its own controls.
 */
export function computeSettlement(tx: Pick<Transaction, "priceMinor" | "depositMinor" | "currency">, items: SettlementLineItem[], fee: ClosingFee | null = null): SettlementSummary {
  const issues: string[] = [];
  for (const i of items) if (i.currency !== tx.currency) issues.push(`Line "${i.description}" is in ${i.currency}, expected ${tx.currency}.`);
  const b = items.filter((i) => i.party === "buyer");
  const s = items.filter((i) => i.party === "seller");
  const sum = (xs: SettlementLineItem[]) => sumMinor(xs.map((x) => x.amountMinor));

  const buyerDebits = sum(b.filter((i) => i.direction === "debit"));
  const buyerCredits = sum(b.filter((i) => i.direction === "credit"));
  const sellerCredits = sum(s.filter((i) => i.direction === "credit"));
  const sellerDebits = sum(s.filter((i) => i.direction === "debit"));

  const buyerPrice = sum(b.filter((i) => i.category === "purchase_price" && i.direction === "debit"));
  const sellerPrice = sum(s.filter((i) => i.category === "purchase_price" && i.direction === "credit"));
  const depositCredit = sum(b.filter((i) => i.category === "deposit_credit" && i.direction === "credit"));

  if (buyerPrice !== tx.priceMinor) issues.push("Buyer purchase-price debit does not equal the agreed price.");
  if (sellerPrice !== tx.priceMinor) issues.push("Seller purchase-price credit does not equal the agreed price.");
  if (depositCredit !== tx.depositMinor) issues.push("Deposit credit does not equal the agreed deposit.");

  const netProceeds = sellerCredits - sellerDebits;
  if (netProceeds < 0) issues.push("Seller deductions exceed gross proceeds.");

  // Sources: everything the buyer pays in total (deposit already held + balance due).
  const sources = buyerDebits;
  // Uses: seller gross + every buyer-side charge other than the price itself.
  const buyerCharges = sum(b.filter((i) => i.direction === "debit" && i.category !== "purchase_price"));
  const uses = sellerCredits + buyerCharges;
  if (sources !== uses) issues.push("Sources and uses of funds do not balance.");

  const disbursements: SettlementSummary["disbursements"] = [
    ...s.filter((i) => i.direction === "debit").map((i) => ({ payee: i.payeeLabel, description: i.description, amountMinor: i.amountMinor, category: i.category, itemId: i.id })),
    ...b.filter((i) => i.direction === "debit" && i.category !== "purchase_price").map((i) => ({ payee: i.payeeLabel, description: i.description, amountMinor: i.amountMinor, category: i.category, itemId: i.id })),
  ];
  // Pay-at-closing fee: split out of the consenting broker's commission disbursement.
  let closingFee: SettlementSummary["closingFee"] = null;
  if (!fee) {
    if (feeDeductible(tx.currency)) issues.push("A broker has not yet consented to the CloseLayer closing fee being paid from their commission.");
  } else {
    const source = items.find((i) => i.id === fee.itemId && i.category === "commission" && i.direction === "debit");
    const expected = feeDeductible(tx.currency) && tx.priceMinor > 0 ? feeFor(tx.priceMinor).feeMinor : null;
    if (!source) issues.push("The commission line the CloseLayer fee is paid from was removed; the broker must choose a commission line again.");
    else if (fee.feeMinor > source.amountMinor) issues.push("The CloseLayer fee exceeds the commission it is paid from.");
    if (expected !== null && fee.feeMinor !== expected) issues.push("The CloseLayer fee does not match the published fee for this price.");
    if (source && fee.feeMinor <= source.amountMinor) {
      const d = disbursements.find((x) => x.itemId === source.id);
      if (d) d.amountMinor -= fee.feeMinor;
      disbursements.push({ payee: "CloseLayer (software fee)", description: `Closing fee, paid from: ${source.description}`, amountMinor: fee.feeMinor, category: "closing_fee" });
      closingFee = { feeMinor: fee.feeMinor, fromDescription: source.description, brokerNetMinor: source.amountMinor - fee.feeMinor, authorizedOrgName: fee.authorizedOrgName };
    }
  }

  if (netProceeds > 0) disbursements.push({ payee: "Seller", description: "Net sale proceeds to seller", amountMinor: netProceeds, category: "net_proceeds" });
  const order = ["lien_discharge", "tax", "commission", "closing_fee", "legal_fees", "escrow_fee", "registry_fee", "survey_fee", "adjustment", "net_proceeds"];
  disbursements.sort((x, y) => order.indexOf(x.category) - order.indexOf(y.category));

  return {
    currency: tx.currency,
    buyer: { debits: buyerDebits, credits: buyerCredits, dueAtClosing: buyerDebits - buyerCredits, totalCost: buyerDebits },
    seller: { grossProceeds: sellerCredits, deductions: sellerDebits, netProceeds },
    disbursements, closingFee, sources, uses, issues,
  };
}
