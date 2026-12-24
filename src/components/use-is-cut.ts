"use client";

import { useEffect, useRef, useState } from "react";

/** Whether some of `text` is cut off in the element that has the `ref`. That changes with the width of the page. */
export function useIsCut<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  const [isCut, setIsCut] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const sizes = new ResizeObserver(() => setIsCut(box.scrollHeight > box.clientHeight + 1));
    // It answers at once too, so also when only the text is new.
    sizes.observe(box);
    return () => sizes.disconnect();
  }, [text]);
  return { ref, isCut };
}
