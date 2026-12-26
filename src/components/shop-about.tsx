import Link from "next/link";
import type { ReactNode, Ref } from "react";
import type { Activity, DomainRequest, OneShop } from "@/lib/api";
import { planSince, type Part } from "@/lib/can-order";
import { planWords, when } from "@/lib/format";
import { domainItems, domainMark, inboxPath, isDans } from "@/lib/inbox";
import { bare, ownAddressWorks } from "@/lib/shop";
import type { Usage } from "@/lib/usage";
import { useAdmin } from "./admin-context";
import { switchOwnAddress } from "./asks";
import { Breaks } from "./breaks";
import { Card } from "./card";
import { CopyButton } from "./copy-button";
import { LoadError } from "./load-error";
import { Switch } from "./ui";

/** What the shop is called where, on which plan it is, and which addresses lead to it. */
export function ShopAbout({
  ref,
  shop,
  usage,
  activity,
  domains,
}: {
  ref: Ref<HTMLElement>;
  shop: OneShop;
  usage: Part<Usage>;
  activity: Part<Activity[]>;
  domains: Part<DomainRequest[]> & { busy: boolean; reload: () => void };
}) {
  const { actions } = useAdmin();
  const isDemo = shop.status === "demo";
  const suspended = shop.status === "closed" ? "Off, because you suspended it" : null;
  const moved = activity.data && planSince(shop, activity.data);
  const signedIn = usage.data?.lastSignInAt;
  return (
    <Card title="Shop" ref={ref} testId="shop-details">
      <dl className="lines">
        {shop.ownerEmail ? (
          <Row name="Owner">
            <WithCopy value={shop.ownerEmail} what="the owner's email" />
          </Row>
        ) : null}
        {shop.addressName ? (
          <Row name="Address name">
            <WithCopy value={shop.addressName} what="the address name">
              <span className="font-mono">{shop.addressName}</span>
            </WithCopy>
          </Row>
        ) : null}
        <Row name="Id">
          <WithCopy value={shop.id} what="the id">
            <span className="font-mono" data-testid="shop-id">
              {shop.id}
            </span>
          </WithCopy>
        </Row>
        <Row name="Own address" testId="shop-own-address">
          {isDemo ? (
            <span className="own-address">
              <span>
                <Breaks text={bare(shop.subdomainAddress)} />
              </span>
              <Switch on={shop.subdomain} label={`${shop.name} at ${bare(shop.subdomainAddress)}`} onClick={() => actions.ask(switchOwnAddress(shop))} testId="demo-own-address-switch" />
            </span>
          ) : shop.subdomain ? (
            <>
              <Breaks text={bare(shop.subdomainAddress)} />
              <Under>{suspended ?? (ownAddressWorks(shop) ? "Works" : "Off, because it is on Dan Basic")}</Under>
            </>
          ) : (
            "Not switched on"
          )}
        </Row>
        {shop.domains.map((domain) => (
          <Row key={domain} name="Own domain" testId="shop-domain" domain={domain}>
            <Breaks text={domain} />
            <Under>{suspended ?? (shop.plan === "PRO" || isDemo ? "Connected" : "Off, because it is on Dan Basic")}</Under>
          </Row>
        ))}
        {domainItems(domains.data ?? []).map((item) => {
          const { request, code } = item;
          if (request.shop !== shop.id || shop.domains.includes(request.domain)) return null;
          const mark = domainMark(request).text;
          return (
            <Row key={code} name="Own domain" testId="domain-request" domain={request.domain}>
              <Breaks text={request.domain} />
              <Under testId="domain-status">
                {request.status === "refused" ? (
                  mark
                ) : (
                  <Link className="inline-link" href={inboxPath({ tab: "domains", show: isDans(item) ? "waiting" : "theirs", open: code })} prefetch={false}>
                    {mark}
                  </Link>
                )}
              </Under>
              {request.reason ? <Under testId="domain-reason">{request.reason}</Under> : null}
            </Row>
          );
        })}
        <Row name="Plan">
          {planWords(shop.plan)}
          {moved ? <Under>since {when(moved)}</Under> : null}
        </Row>
        {isDemo ? null : <Row name="Signed in">{usage.data ? (signedIn ? `since ${when(signedIn)}` : "Nobody") : usage.problem ? "-" : <span className="bone" aria-hidden />}</Row>}
        <Row name={shop.test || isDemo ? "Made" : "Joined"}>{when(shop.createdAt)}</Row>
      </dl>
      {domains.problem ? (
        <LoadError busy={domains.busy} onRetry={domains.reload}>
          Domains on their way could not be read. {domains.problem}
        </LoadError>
      ) : null}
    </Card>
  );
}

/** One fact: its name, and what it says. */
export function Row({ name, testId, domain, children }: { name: string; testId?: string; domain?: string; children: ReactNode }) {
  return (
    <div data-testid={testId} data-domain={domain}>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A value with Copy as an icon after its last word. That word keeps the room for it (src/app/record.css), so the icon is never alone on a line. */
export function WithCopy({ value, what, children }: { value: string; /** For a screen reader: "the id". */ what: string; children?: ReactNode }) {
  return (
    <>
      <span className="with-copy">{children ?? <Breaks text={value} />}</span>
      <CopyButton bare value={value} what={what} />
    </>
  );
}

/** A second line of the same fact. */
export function Under({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <span className="line-under" data-testid={testId}>
      {children}
    </span>
  );
}
