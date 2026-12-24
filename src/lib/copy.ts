import { notices } from "./notices";

/**
 * Copies from a menu. That closes on the press, so what came of it is said over
 * the foot of the page. When the browser does not let it be copied, the words
 * themselves are there, to be marked and copied by hand.
 */
export async function copyAndSay(value: string, said: string) {
  try {
    await navigator.clipboard.writeText(value);
    notices.say(said);
  } catch {
    notices.say(`This browser did not let it be copied. It is ${value}`, { tone: "bad" });
  }
}
