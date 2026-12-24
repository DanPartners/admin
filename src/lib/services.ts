import type { Service, Terms } from "./api";
import { listed, shortDay, type Mark } from "./format";

/*
 * Whether Dan itself is well, as far as the cloud can say. It asks its own
 * database. For the others it only knows whether they are set up, so the words
 * never say that Stripe or Google works.
 */

const DATABASE = "Database";
const FEE = "Dan's fee";
/** Left out while it is not set up: that is no fault. */
const OPTIONAL = new Set(["Uber Direct"]);

/** All of it in one sentence, with a colour for what needs a look. */
export function servicesWords(services: Service[]): Mark {
  const down = services.filter((service) => service.state === "down").map((service) => service.name);
  if (down.length > 0) return { text: `${listed(down)} ${down.length === 1 ? "does" : "do"} not answer.`, tone: "bad" };
  const missing = services.filter((service) => service.state === "off" && !OPTIONAL.has(service.name));
  const notSetUp = missing.filter((service) => service.name !== FEE).map((service) => service.name);
  const faults = [
    notSetUp.length > 0 ? `Not set up: ${listed(notSetUp)}. Add ${notSetUp.length === 1 ? "its" : "their"} keys to the cloud's settings.` : "",
    missing.length > notSetUp.length ? "Dan's fee could not be read from Stripe, so no shop is offered a deal. If that stays, check the fee in Stripe." : "",
  ].filter(Boolean);
  if (faults.length > 0) return { text: faults.join(" "), tone: "warn" };
  const setUp = services.filter((service) => service.state === "ok" && service.name !== DATABASE).map((service) => service.name);
  return { text: ["The database answers.", setUp.length > 0 ? `${listed(setUp)} ${setUp.length === 1 ? "is" : "are"} set up.` : ""].filter(Boolean).join(" "), tone: "ok" };
}

/** One service's state in a word or two, for the list behind the sentence. */
export function serviceMark(service: Service): Mark {
  if (service.state === "down") return { text: "Does not answer", tone: "bad" };
  if (service.state === "ok") return { text: service.name === DATABASE ? "Answers" : "Set up", tone: "ok" };
  return { text: service.name === FEE ? "Not read" : "Not set up", tone: OPTIONAL.has(service.name) ? "none" : "warn" };
}

/** Dan's terms in one line. With none in force no owner can accept a deal, so no shop can start taking cards. */
export function termsWords(terms: Terms | null, now: number = Date.now()): Mark {
  return terms ? { text: `Terms ${terms.version} are in force since ${shortDay(terms.publishedAt, now)}.`, tone: "none" } : { text: "No terms are in force: no shop can start taking cards. Publish them in Terms.", tone: "warn" };
}
