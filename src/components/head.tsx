import type { ReactNode, Ref } from "react";
import { AskAiButton } from "./ask-ai-button";
import { BackLink, type Back } from "./back-link";
import { Breaks } from "./breaks";
import { SearchButton } from "./quick-search";
import { Tabs, type TabsProps } from "./tabs";

/**
 * The top of every page: its name, its tabs, and what can be done with all of
 * it. On a phone it stays in view and has Search and Ask AI at its end, as the
 * menu that has them elsewhere is not there (DAN-227, DAN-281).
 */
export function Head<T extends string>({
  title,
  titleRef,
  back,
  tabs,
  actions,
  children,
}: {
  title: string;
  /** For a page that has to know whether all of the title is seen (`useIsCut`). */
  titleRef?: Ref<HTMLHeadingElement>;
  /** For what was opened from a list: where Back goes, and its name. */
  back?: Back;
  /** Beside the title where there is room for them, else on a row of their own. */
  tabs?: Omit<TabsProps<T>, "className">;
  /** The page's own button: in words (`not-on-phone`), and round (`on-phone`). */
  actions?: ReactNode;
  /** What the page is for, in a sentence or two. */
  children?: ReactNode;
}) {
  return (
    <>
      <header className={back ? "head is-record" : "head"}>
        {back ? <BackLink {...back} /> : null}
        <h1 ref={titleRef}>
          <Breaks text={title} />
        </h1>
        {tabs ? <Tabs {...tabs} className="in-head" /> : null}
        {actions}
        <div className="head-tools">
          <SearchButton compact />
          <AskAiButton compact />
        </div>
      </header>
      {tabs ? <Tabs {...tabs} className="under-head is-full" /> : null}
      {children ? <div className="lead">{children}</div> : null}
    </>
  );
}
