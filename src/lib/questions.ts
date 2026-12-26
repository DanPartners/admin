import type { Question } from "./answers";
import { getActivity, getAiKeys, getBusiness, getDemoShops, getDomainRequests, getMainAddress, getOpenOrders, getProviderKeys, getRecentOrders, getServices, getShop, getShopNow, getShops, getTerms, getUsage, getUsages, getWaitlist } from "./api";

/*
 * Everything the pages ask the cloud. Each is one object, so that every page
 * that needs it shares one answer (src/lib/answers.ts).
 */

export const WAITLIST: Question<Awaited<ReturnType<typeof getWaitlist>>> = { key: "waitlist", ask: getWaitlist };
export const DOMAINS: Question<Awaited<ReturnType<typeof getDomainRequests>>> = { key: "domains", ask: getDomainRequests };
/** The shops without their figures, which are `USAGES`: they need every shop's own database and take longer. */
export const SHOPS: Question<Awaited<ReturnType<typeof getShops>>> = { key: "shops", ask: getShops };
export const USAGES: Question<Awaited<ReturnType<typeof getUsages>>> = { key: "usages", ask: getUsages };
export const DEMOS: Question<Awaited<ReturnType<typeof getDemoShops>>> = { key: "demos", ask: getDemoShops };
export const SERVICES: Question<Awaited<ReturnType<typeof getServices>>> = { key: "services", ask: getServices };
export const TERMS: Question<Awaited<ReturnType<typeof getTerms>>> = { key: "terms", ask: getTerms };
export const ACTIVITY: Question<Awaited<ReturnType<typeof getActivity>>> = { key: "activity", ask: getActivity };
export const AI_KEYS: Question<Awaited<ReturnType<typeof getAiKeys>>> = { key: "ai-keys", ask: getAiKeys };
export const PROVIDER_KEYS: Question<Awaited<ReturnType<typeof getProviderKeys>>> = { key: "provider-keys", ask: getProviderKeys };

/** The same question for each shop, made once for each. */
function eachShop<T>(name: string, ask: (token: string, shop: string) => Promise<T>): (shop: string) => Question<T> {
  const made = new Map<string, Question<T>>();
  return (shop) => {
    const known = made.get(shop) ?? { key: `${name}/${shop}`, ask: (token: string) => ask(token, shop) };
    made.set(shop, known);
    return known;
  };
}

/** One shop, by its address name or id. */
export const shopOf = eachShop("shop", getShop);
/** The address its QR codes carry now: for the question that moves it to Dan Basic (DAN-258). */
export const mainAddressOf = eachShop("main-address", getMainAddress);
/** Its orders that are still open: for the questions that suspend or remove it (DAN-211, text 64). */
export const openOrdersOf = eachShop("open-orders", getOpenOrders);
/** What only the running shop can say: never for a suspended one (`askNow` in src/lib/shop.ts). */
export const nowOf = eachShop("now", getShopNow);
export const usageOf = eachShop("usage", getUsage);
/** Who runs it (DAN-312). A demo has nobody to name. */
export const businessOf = eachShop("business", getBusiness);
/** Its latest orders: 20 to begin with, and 100 when Dan asks for more. */
export const ordersOf = eachShop("orders", (token, shop) => getRecentOrders(token, shop, 20));
export const moreOrdersOf = eachShop("more-orders", (token, shop) => getRecentOrders(token, shop, 100));
