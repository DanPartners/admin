"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { listed } from "@/lib/format";
import { SERVICES, TERMS } from "@/lib/questions";
import { serviceMark, servicesWords, termsWords } from "@/lib/services";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { StateWord } from "./state-word";
import { Folded } from "./ui";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

/**
 * Whether Dan itself is well, in one sentence that says no more than the cloud
 * knows. A press opens every line of its answer. The terms stand here too:
 * with none in force, no shop can start taking cards.
 */
export function HomeServices() {
  const services = useAnswer(SERVICES);
  const terms = useAnswer(TERMS);
  const now = useNow();
  const termsMark = terms.data === undefined ? null : termsWords(terms.data, now);
  const failed = [
    { ...services, name: "services" },
    { ...terms, name: "terms" },
  ].filter((one) => one.problem);
  return (
    <Card title="Services" testId="services">
      {failed.length > 0 ? (
        <LoadError busy={failed.some((one) => one.busy)} onRetry={() => failed.forEach((one) => one.reload())}>
          The {listed(failed.map((one) => one.name))} could not be read{failed.every((one) => one.data !== undefined) ? " again" : ""}. {failed[0].problem}
        </LoadError>
      ) : null}
      {services.data ? (
        <Folded summary={<StateWord mark={servicesWords(services.data)} />} open={services.data.some((service) => service.state === "down")}>
          <ul className="small-list">
            {services.data.map((service) => (
              <li key={service.name} data-testid="service" data-service={service.name} data-state={service.state}>
                <span>{service.name}</span>
                <span className="small-end">
                  <StateWord mark={serviceMark(service)} />
                </span>
                <span className="small-about">{service.detail}</span>
              </li>
            ))}
          </ul>
        </Folded>
      ) : services.problem ? null : (
        <Bones rows={2} />
      )}
      {termsMark ? (
        <Link href="/terms" prefetch={false} className="home-more home-terms" data-testid="terms-in-force">
          <StateWord mark={termsMark} />
          <ChevronRight size={16} aria-hidden />
        </Link>
      ) : terms.problem ? null : (
        <Bones rows={1} />
      )}
    </Card>
  );
}
