import type { ReactNode } from "react";
import type { OneShop, ShopNow } from "@/lib/api";
import { takingOrders, type Part } from "@/lib/can-order";
import { ago, dayOrClock, planWords, type Mark } from "@/lib/format";
import { cardsOf } from "@/lib/shop";
import { periodOf, type Usage } from "@/lib/usage";
import { Figure } from "./figure";
import { StateWord } from "./state-word";

/** The parts of a shop's page that something else on it leads to. */
export type ShopPlace = "answer" | "orders" | "sales" | "cards" | "about";

const CARDS_TONES = { on: "ok", unfinished: "warn", none: "none" } as const;

/**
 * The six facts to know while the owner is on the phone, always in the same
 * places, each leading to its part of the page. What is not read yet is empty
 * and what could not be read says so: neither is ever shown as No or as 0.
 */
export function ShopFacts({ shop, now, usage, clock, onGo }: { shop: OneShop | undefined; now: Part<ShopNow>; usage: Part<Usage>; clock: number; onGo: (place: ShopPlace) => void }) {
  const isDemo = shop?.status === "demo";
  const taking = shop && takingOrders(shop, now, clock);
  const cards = shop && cardsOf(shop.cards);
  /** From its orders and sign-ins, which are read apart from the shop. */
  const used = (say: (usage: Usage) => ReactNode) => (usage.data ? say(usage.data) : <Figure value={usage.problem ? null : undefined} />);

  return (
    <dl className="strip">
      <Fact name="Taking orders" onGo={() => onGo("answer")}>
        <State mark={taking?.mark} testId="shop-taking-orders" />
        {taking?.since ? <Since at={taking.since} /> : null}
      </Fact>
      {isDemo ? (
        <Fact name="Own address" onGo={() => onGo("about")}>
          <StateWord mark={shop.subdomain ? { text: "On", tone: "ok" } : { text: "Off", tone: "none" }} />
        </Fact>
      ) : (
        <Fact name="Cards" onGo={() => onGo("cards")}>
          <State mark={cards && { text: cards.text, tone: CARDS_TONES[cards.state] }} testId="shop-cards" />
        </Fact>
      )}
      <Fact name="Last order" onGo={() => onGo("orders")}>
        {used(({ lastOrderAt }) => (lastOrderAt ? ago(lastOrderAt, clock) : isDemo ? "None in 2 hours" : "None yet"))}
      </Fact>
      {/* A demo's orders go after two hours. */}
      <Fact name={isDemo ? "Orders, last 2 hours" : "Orders today"} onGo={() => onGo("sales")}>
        {used((read) => (
          <Figure value={periodOf(read, "today").orders} />
        ))}
      </Fact>
      {isDemo ? (
        // Anybody can look round its dashboard, and is signed in there for 12 hours.
        <Fact name="Last visitor" onGo={() => onGo("about")}>
          {used(({ lastSignInAt }) => (lastSignInAt ? ago(lastSignInAt, clock) : "None in 12 hours"))}
        </Fact>
      ) : (
        <Fact name="Last sign-in" onGo={() => onGo("about")}>
          {used(({ lastSignInAt }) =>
            lastSignInAt ? (
              <>
                Signed in
                <Since at={dayOrClock(lastSignInAt, clock)} />
              </>
            ) : (
              "Nobody is signed in"
            ),
          )}
        </Fact>
      )}
      <Fact name="Plan" onGo={() => onGo("about")}>
        {shop ? <span data-testid="shop-plan">{planWords(shop.plan)}</span> : <Figure value={undefined} />}
      </Fact>
    </dl>
  );
}

/** A name and what it says. All of its part can be pressed. */
function Fact({ name, onGo, children }: { name: string; onGo: () => void; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <button type="button" onClick={onGo}>
          <span className="sr-only">{name}: </span>
          {children}
        </button>
      </dd>
    </div>
  );
}

function Since({ at }: { at: string }) {
  return (
    <>
      {" "}
      <span className="strip-since">since {at}</span>
    </>
  );
}

function State({ mark, testId }: { mark: Mark | undefined; testId: string }) {
  return mark ? <StateWord mark={mark} testId={testId} /> : <Figure value={undefined} />;
}
