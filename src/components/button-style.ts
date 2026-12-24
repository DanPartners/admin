/*
 * The buttons: the dashboard's look (src/components/button-style.ts there, since
 * DAN-227) in the sizes of Slashie's admin. Plain, with no "use client", so a
 * server component (the not-found page) can call buttonClass too.
 */

/**
 * How a button looks: 12px corners, and a fill only for the buttons that
 * should draw the eye.
 *
 * - `accent`: the next step (Invite, Connect, a question's own yes). The seal's red, filled.
 * - `ink`: a strong action that is not the main one. Filled.
 * - `neutral`: every other action. The card's surface with a drawn edge.
 * - `danger`: the yes to something that stops or takes away. Filled, and only
 *   inside a question: what opens that question is neutral, or in a menu
 *   (DAN-226).
 *
 * A mouse gets 36px to press and a finger 44, in each of them: `md` for words,
 * `sm` for words in a row or a card (32px under a mouse), `icon` for a circle
 * that holds only a picture.
 */
export type ButtonTone = "accent" | "ink" | "neutral" | "danger";
export type ButtonSize = "md" | "sm" | "icon";

const BUTTON_TONES: Record<ButtonTone, string> = {
  accent: "border-transparent bg-accent text-on-accent hover:bg-accent-deep active:bg-accent-deep",
  ink: "border-transparent bg-ink text-paper hover:bg-ink-hover active:bg-ink-hover",
  neutral: "border-edge bg-paper-raised text-ink hover:border-edge-strong hover:bg-paper-raised-tint active:bg-control",
  danger: "border-transparent bg-bad text-on-status hover:bg-bad-deep active:bg-bad-deep",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  md: "min-h-control min-w-control rounded-control px-3.5 py-[5px] text-sm",
  sm: "min-h-8 rounded-control px-3 py-1 text-label any-pointer-coarse:min-h-control",
  icon: "size-control shrink-0 rounded-full px-0",
};

export function buttonClass(tone: ButtonTone = "neutral", size: ButtonSize = "md"): string {
  return `inline-flex cursor-pointer items-center justify-center gap-2 border text-center leading-tight font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:active:scale-100 ${BUTTON_TONES[tone]} ${BUTTON_SIZES[size]}`;
}
