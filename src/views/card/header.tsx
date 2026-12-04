import { Badge } from "@views/ui/badge";
import { cn } from "cn";

interface CardHeaderProps {
  title: string;
  source: string;
  multiline?: boolean;
  class?: string;
}

export function CardHeader({ title, source, multiline, class: className }: CardHeaderProps) {
  return (
    <div class={cn("flex flex-wrap items-baseline gap-2.5", className)}>
      <h2
        class={cn(
          "text-foreground min-w-0 text-[1.65rem] leading-tight font-bold tracking-tight wrap-break-word",
          multiline && "text-center whitespace-pre-wrap",
        )}
      >
        {title}
      </h2>
      <Badge class="text-[0.65rem] uppercase opacity-90">{source}</Badge>
    </div>
  );
}
