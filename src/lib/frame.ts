/**
 * Where the frame changes shape, for the one thing the code has to know too:
 * under this width the menu is a bar at the foot, and what opens over a page
 * comes from the foot of the screen. The styles use the same width
 * (src/app/frame.css, src/app/layers.css), so change them together.
 */
export const PHONE = "(width < 40em)";

/** From this width Ask AI stands beside the page. Under it, it lies over the page (DAN-281). */
export const BESIDE = "(width >= 72em)";

/** A mouse or a trackpad: a field can get the focus by itself, and no keyboard comes up over the page. */
export const MOUSE = "(hover: hover) and (pointer: fine)";
