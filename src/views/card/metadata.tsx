import type { Metadata } from "@common/lookup";
import { Badge } from "@views/ui/badge";
import { cn } from "cn";
import { Star } from "lucide-preact";

const FREQUENCY_STAR_COUNT = 5;

interface WordMetadataProps {
  metadata: Metadata;
  class?: string;
}

export function WordMetadata({ metadata, class: className }: WordMetadataProps) {
  const tags = metadata.tags ?? [];
  const frequency = metadata.frequency ?? 0;
  if (tags.length === 0 && frequency === 0) return null;

  return (
    <div class={cn("flex flex-wrap items-center gap-x-1.5 gap-y-1", className)}>
      {frequency > 0 && (
        <div class="flex shrink-0 items-center gap-0.5">
          {Array.from({ length: FREQUENCY_STAR_COUNT }, (_, index) => (
            <Star
              key={index}
              class={cn(
                "size-3",
                index < frequency ? "text-warning fill-current" : "text-muted-foreground/30",
              )}
            />
          ))}
        </div>
      )}
      {tags.map((tag, index) => (
        <Badge
          key={`${tag}-${index}`}
          class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-tight font-normal"
        >
          {tag}
        </Badge>
      ))}
    </div>
  );
}
