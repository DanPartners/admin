"use client";

import { usePathname, useRouter } from "next/navigation";
import { PROVIDER_KEYS_PATH } from "@/lib/nav";
import type { TabsProps } from "./tabs";

const KINDS = [
  { value: PROVIDER_KEYS_PATH, label: "Ask AI" },
  { value: "/ai-keys", label: "Outside assistants" },
];

/** AI keys are of two kinds, a tab each with an address of its own (DAN-281): ours at AI providers, and those that let an assistant in here. */
export function useKeyTabs(): TabsProps<string> {
  const router = useRouter();
  const pathname = usePathname();
  return {
    label: "Which keys",
    value: pathname,
    options: KINDS,
    onChoose: (path) => {
      if (path !== pathname) router.push(path);
    },
    testId: "key-kinds",
  };
}
