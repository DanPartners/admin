/** One or two letters that stand for a person: "Ada Li" is AL, an email its first letter. */
export function initials(name: string): string {
  const words = name
    .split("@")[0]
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}
