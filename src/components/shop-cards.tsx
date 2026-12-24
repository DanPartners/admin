import type { Ref } from "react";
import type { OneShop, Shop } from "@/lib/api";
import { sameDeal } from "@/lib/can-order";
import { dealText } from "@/lib/format";
import { useAdmin } from "./admin-context";
import { resetSquareOf, resetStripeOf, resetUberOf } from "./asks";
import { Card } from "./card";
import { Button } from "./ui";

/**
 * How the shop takes cards and what it pays Dan for it. Each reset stands beside
 * the account it lets go of. A demo has none of this: it takes no real money.
 */
export function ShopCards({
  ref,
  shop,
  hasUber,
  onOwnDeal,
}: {
  ref: Ref<HTMLElement>;
  shop: OneShop;
  /** Its own Uber Direct account is connected, which only the running shop can say. */
  hasUber: boolean;
  onOwnDeal: () => void;
}) {
  const { actions } = useAdmin();
  const { cards } = shop;
  const square = squareWords(cards);
  return (
    <Card title="Cards and deal" ref={ref} testId="cards">
      <dl className="lines">
        <div data-testid="stripe-state">
          <dt>Stripe</dt>
          <dd>
            {cards.stripeReady ? "Connected and ready" : cards.stripeConnected ? "Connected, but Stripe still needs details" : "Not connected"}
            {cards.stripeConnected ? <Reset what="Stripe" testId="reset-stripe" onClick={() => actions.ask(resetStripeOf(shop))} /> : null}
          </dd>
        </div>
        {square ? (
          <div data-testid="square-state">
            <dt>Square</dt>
            <dd>
              {square}
              {cards.squareConnected ? <Reset what="Square" testId="reset-square" onClick={() => actions.ask(resetSquareOf(shop))} /> : null}
            </dd>
          </div>
        ) : null}
        {hasUber ? (
          <div data-testid="uber-state">
            <dt>Uber Direct</dt>
            <dd>
              Connected
              <Reset what="Uber Direct" testId="reset-uber" onClick={() => actions.ask(resetUberOf(shop))} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Terms accepted</dt>
          <dd>{cards.termsAccepted ?? "None yet"}</dd>
        </div>
        <div>
          <dt>Deal in force</dt>
          <dd>{cards.acceptedDeal ? dealText(cards.acceptedDeal) : "None accepted yet"}</dd>
        </div>
        <div>
          <dt>Its own deal</dt>
          <dd>
            {cards.ownDeal ? dealText(cards.ownDeal) : "None: the standard one"}
            {cards.ownDeal ? <span className="line-under">{sameDeal(cards.ownDeal, cards.acceptedDeal) ? "Accepted" : "Waits for the owner's yes"}</span> : null}
          </dd>
        </div>
      </dl>
      <div className="card-foot">
        <Button onClick={onOwnDeal} data-testid="own-deal-open">
          Set its own deal
        </Button>
      </div>
    </Card>
  );
}

function Reset({ what, testId, onClick }: { what: string; testId: string; onClick: () => void }) {
  return (
    <button type="button" className="link-button" onClick={onClick} data-testid={testId}>
      Reset<span className="sr-only"> {what}</span>
    </button>
  );
}

/** Only for a shop that has something to do with Square: null for the others. */
function squareWords(cards: Shop["cards"]): string | null {
  if (cards.till !== "square") return cards.squareConnected ? "Connected, but it is not its till: cards go through Stripe" : null;
  if (cards.squareReady) return "Connected and ready: cards go here, not to Stripe";
  if (!cards.squareConnected) return "Chosen as its till, but not connected";
  return cards.acceptedDeal ? "Connected, but no location is picked yet" : "Connected, but the deal is not accepted yet";
}
