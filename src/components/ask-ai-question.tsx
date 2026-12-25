"use client";

import { Sparkles } from "lucide-react";
import type { Assistant } from "@/lib/ai/assistant";
import type { ReadyQuestion } from "@/lib/ai/questions";
import type { MenuAction } from "./action-menu";
import { useAskAi } from "./ask-ai";
import { Button, type ButtonSize } from "./ui";

/** A question that is ready, on the page it is about. One press opens Ask AI on a new chat that begins with it. */
export function AskAiQuestion({ question, size }: { question: ReadyQuestion; size?: ButtonSize }) {
  const { begin } = useAskAi();
  return (
    <Button size={size} className="ask-ready-one" onClick={() => void begin(question)} data-testid="ready-question">
      <Sparkles size={16} aria-hidden />
      {question.label}
    </Button>
  );
}

/** The same in a menu with three dots, in a group of its own. */
export function askActions({ begin }: Pick<Assistant, "begin">, questions: readonly ReadyQuestion[]): MenuAction[] {
  return questions.map((question, index) => ({ label: question.label, icon: Sparkles, apart: index === 0, onChoose: () => void begin(question) }));
}
