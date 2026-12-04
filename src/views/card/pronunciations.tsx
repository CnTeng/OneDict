import { t } from "@common/i18n";
import type { Pronunciation } from "@common/lookup";
import type { IAudioService } from "@common/services";
import { cn } from "cn";
import { Volume2 } from "lucide-preact";

interface WordPronunciationsProps {
  pronunciations: Pronunciation[];
  class?: string;
  audioService?: IAudioService;
}

export function WordPronunciations({
  pronunciations,
  class: className,
  audioService,
}: WordPronunciationsProps) {
  if (pronunciations.length === 0) return null;

  return (
    <div class={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", className)}>
      {pronunciations.map((pronunciation, index) => {
        const { type, text } = pronunciation;
        const playable = Boolean(audioService?.canPlay(pronunciation, index));
        const label = (
          <>
            {type && (
              <span class="text-muted-foreground/80 text-[11px] font-medium tracking-wide uppercase">
                {type}
              </span>
            )}
            {text && <span class="text-muted-foreground text-sm">{text}</span>}
          </>
        );

        if (!playable) {
          return (
            <span
              key={`${type ?? ""}-${text ?? ""}-${index}`}
              class="inline-flex items-center gap-1.5"
            >
              {label}
            </span>
          );
        }

        return (
          <button
            key={`${type ?? ""}-${text ?? ""}-${index}`}
            type="button"
            aria-label={type ? t("audio.playType", { type }) : t("audio.play")}
            title={type ? t("audio.playType", { type }) : t("audio.play")}
            class="group hover:bg-foreground/5 focus-visible:ring-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full py-0.5 pr-2 transition-[background-color,transform] outline-none focus-visible:ring-2 active:scale-95"
            onClick={(event) => {
              event.stopPropagation();
              void audioService?.play(pronunciation, index).catch((err: unknown) => {
                console.error("Failed to play pronunciation audio:", err);
              });
            }}
          >
            <span class="bg-primary-container/75 text-primary group-hover:bg-primary-container inline-flex size-6 shrink-0 items-center justify-center rounded-full transition-colors">
              <Volume2 class="size-3.5" />
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}
