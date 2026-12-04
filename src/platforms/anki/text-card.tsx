import type { TextEntry } from "@common/lookup";
import { Context } from "@views/card/context";
import { CardHeader } from "@views/card/header";
import { MarkdownContent } from "@views/ui/markdown";
import { CardLayout } from "./card-layout";

export function TextCardFront({ text, context }: Pick<TextEntry, "text"> & { context?: string }) {
  return (
    <CardLayout side="front">
      <CardHeader title={text} source="AI" multiline class="mb-4 justify-center" />
      <Context text={text} context={context} class="mt-3.5" />
    </CardLayout>
  );
}

export function TextCardBack({ explanation }: Pick<TextEntry, "explanation">) {
  return (
    <CardLayout side="back">
      <MarkdownContent
        source={explanation}
        class="text-foreground py-1.5 text-[0.95rem] leading-relaxed wrap-break-word whitespace-pre-wrap"
      />
    </CardLayout>
  );
}
