import { cn } from "cn";
import { ChevronDown } from "lucide-preact";
import type { SelectHTMLAttributes } from "preact";
import { fieldControlClass } from "./input";

type SelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "class" | "className" | "role" | "multiple" | "size"
> & {
  class?: string;
};

export function Select({ class: className, ...props }: SelectProps) {
  return (
    <div class="relative w-full">
      <select
        {...props}
        class={cn(fieldControlClass, "cursor-pointer appearance-none pr-9", className)}
      />
      <ChevronDown
        aria-hidden="true"
        class="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </div>
  );
}
