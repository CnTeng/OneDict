import { t } from "@common/i18n";
import { MarkdownContent } from "@views/ui/markdown";
import { cn } from "cn";

interface ContextProps {
  context?: string;
  text?: string;
  class?: string;
}

export function Context({ context, text, class: className }: ContextProps) {
  const value = context?.trim();
  if (!value || (text !== undefined && [text.trim(), `**${text.trim()}**`].includes(value)))
    return null;

  return (
    <div class={cn("text-left", className)}>
      <div class="text-muted-foreground mb-1.5 ml-1 text-[0.68rem] font-bold tracking-[0.14em] uppercase">
        {t("context.title")}
      </div>
      <div class="bg-secondary text-foreground rounded-2xl px-4 py-3 text-[0.9rem] leading-relaxed whitespace-pre-wrap">
        <MarkdownContent source={value} />
      </div>
    </div>
  );
}
