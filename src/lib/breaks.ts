/**
 * A text in the pieces between which a line may break, besides at its spaces:
 * after a dot, an @ or a slash inside an address or an email, so that a long one
 * is not cut in the middle of a word. Never inside a number: £1.00 stays whole.
 */
export function piecesOf(text: string): string[] {
  return text.split(/(?<=[^\s.][.@/])(?<!\d\.(?=\d))(?=[^\s./])/);
}
