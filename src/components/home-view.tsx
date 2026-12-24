"use client";

import { Head } from "./head";
import { HomeDid } from "./home-did";
import { HomeNeeds } from "./home-needs";
import { HomeNumbers } from "./home-numbers";
import { HomeServices } from "./home-services";

/**
 * The look in the morning and in the evening, with no press at all: what needs
 * Dan, how the shops are doing, and whether Dan itself is well. Nothing is done
 * here: every row and every number leads to its place. Each card asks for its
 * own answers, so one that fails leaves the others standing.
 */
export function HomeView() {
  return (
    <div className="stack">
      <Head title="Home" />
      <div className="home">
        <div className="home-needs">
          <HomeNeeds />
        </div>
        <div className="home-numbers">
          <HomeNumbers />
          <HomeServices />
        </div>
        <div className="home-did">
          <HomeDid />
        </div>
      </div>
    </div>
  );
}
