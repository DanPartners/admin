/*
 * The dashboard's buttons (src/components/button-style.ts there), here since
 * DAN-227. Plain, with no "use client", so a server component (the not-found
 * page) can call buttonClass too.
 */

/**
 * How a button looks: 12px corners, and a fill only for the buttons that
 * should draw the eye.
 *
 * - `accent`: the next step (Invite, Connect, a dialog's own action). The seal's red, filled.
 * - `ink`: a strong action that is not the main one. Filled.
 * - `neutral`: every other action. The card's surface with a drawn edge.
 * - `danger`: the last press of something that takes away. Filled, and only
 *   inside a dialog: what opens that dialog is neutral, or in a More menu
 *   (DAN-226).
 *
 * Every size is a full 44px tap: `md` for words, `sm` for words in a tight
 * row, `icon` for a circle holding only a picture.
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
  md: "min-h-control min-w-control rounded-control px-4.5 py-2 text-base",
  sm: "min-h-control min-w-control rounded-control px-3.5 py-2 text-sm",
  icon: "size-control shrink-0 rounded-full px-0",
};

export function buttonClass(tone: ButtonTone = "neutral", size: ButtonSize = "md"): string {
  return `inline-flex cursor-pointer items-center justify-center gap-2 border text-center leading-tight font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${BUTTON_TONES[tone]} ${BUTTON_SIZES[size]}`;
}
