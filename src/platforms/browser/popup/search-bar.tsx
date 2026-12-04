import { t } from "@common/i18n";
import { IconButton } from "@views/ui/button";
import { Input } from "@views/ui/input";
import { Search, Settings } from "lucide-preact";
import { useEffect, useRef } from "preact/hooks";

interface SearchBarProps {
  onSearch: (text: string) => void;
  onOpenSettings: () => void;
}

export function SearchBar({ onSearch, onOpenSettings }: SearchBarProps) {
  const localInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => localInputRef.current?.focus(), []);

  return (
    <div class="w-full px-3 py-2">
      <form
        class="bg-secondary hover:bg-surface-high focus-within:bg-background focus-within:ring-primary/30 flex h-10 w-full items-center gap-1 rounded-full px-1.5 transition-[background-color,box-shadow] focus-within:shadow-sm focus-within:ring-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = localInputRef.current?.value.trim();
          if (!text) return;
          onSearch(text);
        }}
      >
        <span class="text-muted-foreground flex shrink-0 items-center justify-center pr-1 pl-2">
          <Search size={16} />
        </span>
        <Input
          ref={localInputRef}
          appearance="bare"
          required
          placeholder={t("search.placeholder")}
          autocomplete="off"
          class="min-w-0 flex-1 py-1.5"
        />
        <IconButton
          type="button"
          label={t("settings.title")}
          class="hover:bg-foreground/8 shrink-0 rounded-full"
          onClick={onOpenSettings}
        >
          <Settings size={16} />
        </IconButton>
      </form>
    </div>
  );
}
