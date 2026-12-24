import { Fragment } from "react";
import { piecesOf } from "@/lib/breaks";

/** A text whose addresses, emails and domains go on the next line after a dot, and not anywhere. Nothing is added to what is copied. */
export function Breaks({ text }: { text: string }) {
  return piecesOf(text).map((piece, index) => (
    <Fragment key={index}>
      {index > 0 ? <wbr /> : null}
      {piece}
    </Fragment>
  ));
}
