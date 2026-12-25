import { READS_PEOPLE } from "./providers";
import { shopAndDomain, type NamedSubject } from "./subject";

/*
 * Questions that are ready to be asked (RK, 24 Dec 2026, DAN-281). Each only
 * looks things up. They name what they are about by its id, never by a name
 * that somebody typed.
 */

export type ReadyQuestion = { label: string; text: string };

const asked = (label: string): ReadyQuestion => ({ label, text: label });

/** With nothing open. */
export const OPENERS: readonly ReadyQuestion[] = [
  asked("What needs me today?"),
  asked("Which shops cannot take orders right now, and why?"),
  asked("Which shops have gone quiet? Compare the last 7 days with the last 30."),
  asked("What did we change this week?"),
];

/** In both languages of the shops, as Dan writes to them. */
const IN_BOTH =
  "Write it twice, 120 words at most each: in plain British English, and in formal written Traditional Chinese (書面語), with 店舖 for shop.";

const checkShop = (id: string): ReadyQuestion => ({
  label: "Check this shop",
  text: `Check the shop with id ${id}. Only look things up. Do not change anything.

Look up: get_shop for its plan, status, payments and addresses. shop_now for whether it takes orders and what is missing. shop_usage for its orders, sales, last order and last sign-in. recent_orders, the last 20. list_domains, if it has a domain of its own.

Answer under these headings:

- **In short:** can customers order, and how is the shop doing.
- **What stands in the way:** each point with the fact behind it, and who can put it right: the owner, us or somebody else. If nothing does, say so, and say what cannot be seen from here.
- **How it is doing:** the last 7 days against the last 30, and anything odd in the latest orders.
- **What to tell the owner:** two or three short sentences, ready to read out on the phone.
- **Next step:** one clear step for us, and why. "Nothing to do" is a good answer.`,
});

const writeToOwner = (id: string): ReadyQuestion => ({
  label: "Write to its owner",
  text: `Draft a short message to the owner of the shop with id ${id} about the one thing they should do next. Look up get_shop, shop_now and shop_usage first. Do not change anything.

${IN_BOTH} Promise nothing and name no price.`,
});

const lookAtRequest = (id: string): ReadyQuestion => ({
  label: "Look at this request",
  text: `Look at the person with id ${id}, who asked to join Dan. Only look things up. Do not change anything.

Look up: get_person for what they told us, when, and where they are now. list_shops, for a shop of the same name that is already with us.

Answer under these headings:

- **In short:** what kind of shop it is, and what they want.
- **What they told us:** a table of question and answer. Write "Not said" where they left it out.
- **Does Dan fit:** what they ask for that Dan does today, and what it does not do.
- **Questions to ask:** four at most, worded so they can be sent as they are.
- **Next step:** invite, ask first or leave it, and why.`,
});

const draftReply = (id: string): ReadyQuestion => ({
  label: "Draft a reply",
  text: `Draft a short reply to the person with id ${id}. Look up get_person first. Do not change anything.

Thank them, answer what they asked, and ask at most two things we still need to know. ${IN_BOTH} Promise no date and no price.`,
});

const lookAtDomain = (shop: string, domain: string): ReadyQuestion => ({
  label: "What is it waiting for?",
  text: `Look into the domain ${domain} of the shop with id ${shop}. Only look things up. Do not change anything.

Look up: list_domains for its state, the record it needs and what the last check found. get_shop for the shop's plan and other addresses.

Answer under these headings:

- **In short:** what it waits for, and who has to act: the owner, their domain company or us.
- **What is there now:** the record it needs, beside what the last check found.
- **What to tell the owner:** two or three short sentences with the exact record, ready to send.
- **Next step:** one clear step for us. We add a domain in Vercel before we connect it.`,
});

/** What can be asked about what is open, the one that is asked most first. */
export function questionsFor({ kind, id, isDemo }: Omit<NamedSubject, "name">): ReadyQuestion[] {
  switch (kind) {
    case "shop":
      return isDemo ? [checkShop(id)] : [checkShop(id), writeToOwner(id)];
    case "person":
      // Until then it would only be told that it cannot look this up.
      return READS_PEOPLE ? [lookAtRequest(id), draftReply(id)] : [];
    case "domain": {
      const { shop, domain } = shopAndDomain(id);
      return [lookAtDomain(shop, domain)];
    }
  }
}
