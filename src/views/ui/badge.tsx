import { cn } from "cn";
import type { ComponentChildren } from "preact";

interface BadgeProps {
  children: ComponentChildren;
  class?: string;
}

export function Badge({ children, class: className }: BadgeProps) {
  return (
    <span
      class={cn(
        "bg-surface-high/70 text-muted-foreground inline-flex items-center rounded-full px-2.5 py-0.5 font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}
