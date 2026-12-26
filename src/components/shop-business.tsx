import type { Known } from "@/lib/answers";
import type { Business } from "@/lib/api";
import { businessRows } from "@/lib/business";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { Row, Under, WithCopy } from "./shop-about";

/**
 * Who runs the shop (DAN-312): the business that Dan's terms bind and that its
 * customers buy from, with where to write to it. Its owner fills it in, and
 * nobody at Dan can change it.
 */
export function ShopBusiness({ business }: { business: Known<Business | null> & { reload: () => void } }) {
  return (
    <Card title="Who runs it" testId="shop-business">
      {business.problem ? (
        <LoadError busy={business.busy} onRetry={business.reload}>
          Who runs it could not be read{business.data ? " again" : ""}. {business.problem}
        </LoadError>
      ) : null}
      {business.data ? (
        <dl className="lines">
          {businessRows(business.data).map(({ name, says, under, copy }) => (
            <Row key={name} name={name}>
              {copy ? <WithCopy value={says} what={copy} /> : says}
              {under ? <Under>{under}</Under> : null}
            </Row>
          ))}
        </dl>
      ) : business.data === null ? (
        <p className="card-none">Its owner has not said yet. The dashboard asks for it on Orders, and has it in Settings, Shop.</p>
      ) : business.problem ? null : (
        <Bones rows={4} />
      )}
    </Card>
  );
}
