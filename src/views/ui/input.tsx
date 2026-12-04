import { cn } from "cn";
import type { ComponentProps } from "preact";

export const fieldControlClass = cn(
  "border-input bg-background text-foreground placeholder:text-muted-foreground hover:border-foreground/40 focus-visible:border-primary focus-visible:ring-primary/20 block h-10 w-full rounded-xl border px-3.5 py-1.5 text-sm transition-[border-color,box-shadow,background-color] outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-45",
);

type InputProps = ComponentProps<"input"> & {
  class?: string;
  className?: never;
  appearance?: "field" | "bare";
};

export function Input({ class: className, appearance = "field", ...props }: InputProps) {
  return (
    <input
      {...props}
      class={cn(
        appearance === "field"
          ? fieldControlClass
          : "text-foreground placeholder:text-muted-foreground w-full border-none bg-transparent text-sm shadow-none outline-none hover:border-transparent focus-visible:border-transparent focus-visible:shadow-none",
        className,
      )}
    />
  );
}
