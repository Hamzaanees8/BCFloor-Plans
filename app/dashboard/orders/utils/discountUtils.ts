import type { Discount } from "../components/Confirmation";
import type { SelectedService } from "../components/Services";
import type { ServiceDiscountInfo } from "../components/ConfirmationCard";
import type { Packages } from "../../services/page";

export interface ResolvedServiceDiscount extends ServiceDiscountInfo {
  discountType?: "code" | "quantity";
  discountUuid?: string;
}

/**
 * Checks whether a code or quantity discount applies to the given service UUID.
 * Empty/missing `services` list means the discount applies to all services.
 */
export function isServiceEligibleForDiscount(
  discount: Pick<Discount, "services"> | null | undefined,
  serviceUuid?: string,
): boolean {
  if (!discount) return false;
  if (!discount.services || discount.services.length === 0) return true;
  if (!serviceUuid) return false;
  return discount.services.some((s) => s.uuid === serviceUuid);
}

/**
 * Returns the highest-percentage eligible code or quantity discount for a service.
 */
export function getBestEligibleCodeOrQuantityDiscount(
  appliedCodeDiscount: Discount | null,
  appliedQuantityDiscounts: Discount[],
  serviceUuid?: string,
): Discount | null {
  const candidates: Discount[] = [];
  if (isServiceEligibleForDiscount(appliedCodeDiscount, serviceUuid)) {
    candidates.push(appliedCodeDiscount!);
  }
  candidates.push(
    ...appliedQuantityDiscounts.filter((d) =>
      isServiceEligibleForDiscount(d, serviceUuid),
    ),
  );
  return candidates.reduce<Discount | null>((best, curr) => {
    const currPercent = parseFloat(curr.percentage ?? "0");
    const bestPercent = best ? parseFloat(best.percentage ?? "0") : 0;
    return currPercent > bestPercent ? curr : best;
  }, null);
}

/**
 * Computes active quantity discounts that meet status, expiry, and minimum quantity requirements.
 */
export function computeValidQuantityDiscounts(
  discounts: Discount[],
  selectedServices: SelectedService[],
): Discount[] {
  const now = new Date();
  return discounts.filter((discount) => {
    if (discount.type !== "quantity") return false;
    if (!discount.status) return false;

    const expiry = discount.expiry_date ? new Date(discount.expiry_date) : null;
    if (expiry && expiry.getTime() < now.getTime()) return false;

    const eligibleCount = selectedServices.filter((sel) =>
      isServiceEligibleForDiscount(discount, sel.uuid),
    ).length;

    const requiredQty = Number(discount.quantity) || 0;
    return eligibleCount >= requiredQty;
  });
}

export interface ResolveServiceDiscountParams {
  service: SelectedService;
  originalPrice: number;
  totalOriginalPrice: number;
  activePackage: Packages | null;
  eligiblePackageTotal: number;
  isServiceInPackage: boolean;
  agentDiscount: any | null;
  appliedCodeDiscount: Discount | null;
  appliedQuantityDiscounts: Discount[];
}

/**
 * Resolves the single best discount (Agent >= Package >= Code/Quantity) for a service line item.
 */
export function resolveServiceDiscountForItem({
  service,
  originalPrice,
  totalOriginalPrice,
  activePackage,
  eligiblePackageTotal,
  isServiceInPackage,
  agentDiscount,
  appliedCodeDiscount,
  appliedQuantityDiscounts,
}: ResolveServiceDiscountParams): ResolvedServiceDiscount {
  if (originalPrice <= 0 || service.payment_status?.toUpperCase() === "PAID") {
    return {
      type: "none",
      name: "",
      rateText: "",
      savings: 0,
      originalPrice,
      netPrice: originalPrice,
    };
  }

  // 1. Candidate Package
  let pkgSavings = 0;
  let pkgRateText = "";
  if (
    activePackage &&
    (Number(activePackage.discount) || 0) > 0 &&
    isServiceInPackage
  ) {
    if (activePackage.discount_type === "dollar") {
      const totalDollarDisc = Math.min(
        eligiblePackageTotal,
        Number(activePackage.discount) || 0,
      );
      pkgSavings =
        eligiblePackageTotal > 0
          ? (originalPrice / eligiblePackageTotal) * totalDollarDisc
          : 0;
      pkgRateText = `$${activePackage.discount} OFF`;
    } else {
      const pct = Number(activePackage.discount) || 0;
      pkgSavings = (originalPrice * pct) / 100;
      pkgRateText = `${pct}% OFF`;
    }
  }

  // 2. Candidate Agent
  let agentSavings = 0;
  let agentRateText = "";
  if (agentDiscount && Boolean(agentDiscount.is_active ?? true)) {
    let isExpired = false;
    if (agentDiscount.expiry_date) {
      const now = new Date();
      const exp = new Date(agentDiscount.expiry_date);
      exp.setHours(23, 59, 59, 999);
      if (exp.getTime() < now.getTime()) isExpired = true;
    }
    const minSpend = Number(agentDiscount.minimum_spend || 0);
    const isSpendMet = minSpend <= 0 || totalOriginalPrice >= minSpend;

    if (!isExpired && isSpendMet) {
      const amt = Number(agentDiscount.amount) || 0;
      const isPct =
        agentDiscount.is_percentage === 1 ||
        agentDiscount.is_percentage === true;
      if (isPct) {
        agentSavings = (originalPrice * amt) / 100;
        agentRateText = `${amt}% OFF`;
      } else {
        agentSavings =
          totalOriginalPrice > 0
            ? (originalPrice / totalOriginalPrice) * amt
            : 0;
        agentRateText = `$${amt} OFF`;
      }
    }
  }

  // 3. Candidate Code / Quantity
  let codeSavings = 0;
  let codeRateText = "";
  let matchedDiscountName = "";
  let matchedDiscountType: "code" | "quantity" | undefined;
  let matchedDiscountUuid: string | undefined;

  const bestMatched = getBestEligibleCodeOrQuantityDiscount(
    appliedCodeDiscount,
    appliedQuantityDiscounts,
    service.uuid,
  );
  if (bestMatched) {
    const parsedPercent = parseFloat(bestMatched.percentage ?? "0");
    const discountedPrice =
      originalPrice * Math.max(0, (100 - parsedPercent) / 100);
    if (discountedPrice < originalPrice) {
      codeSavings = originalPrice - discountedPrice;
      codeRateText = bestMatched.percentage
        ? `${bestMatched.percentage}% OFF`
        : "Discount";
      matchedDiscountName =
        bestMatched.name ||
        bestMatched.code_key ||
        (bestMatched.type === "quantity"
          ? "Quantity Discount"
          : "Coupon Discount");
      matchedDiscountType = bestMatched.type;
      matchedDiscountUuid = bestMatched.uuid;
    }
  }

  // Line-Item Max Comparison with tie-breaker: Agent >= Package >= Code/Quantity
  const maxVal = Math.max(pkgSavings, agentSavings, codeSavings);
  if (maxVal <= 0.001) {
    return {
      type: "none",
      name: "",
      rateText: "",
      savings: 0,
      originalPrice,
      netPrice: originalPrice,
    };
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  if (agentSavings >= maxVal) {
    return {
      type: "agent",
      name: agentDiscount?.name || "Agent Discount",
      rateText: agentRateText,
      savings: round2(agentSavings),
      originalPrice,
      netPrice: Math.max(0, round2(originalPrice - agentSavings)),
    };
  }
  if (pkgSavings >= maxVal) {
    return {
      type: "package",
      name: activePackage?.name || "Package Discount",
      rateText: pkgRateText,
      savings: round2(pkgSavings),
      originalPrice,
      netPrice: Math.max(0, round2(originalPrice - pkgSavings)),
    };
  }
  return {
    type: "code",
    name: matchedDiscountName || "Coupon Discount",
    rateText: codeRateText,
    savings: round2(codeSavings),
    originalPrice,
    netPrice: Math.max(0, round2(originalPrice - codeSavings)),
    discountType: matchedDiscountType,
    discountUuid: matchedDiscountUuid,
  };
}
