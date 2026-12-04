import { cn } from "cn";
import { LoaderCircle } from "lucide-preact";
import type { ComponentProps } from "preact";

const buttonBaseClass = cn(
  "focus-visible:border-ring focus-visible:ring-ring inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border text-sm font-medium transition-[background-color,border-color,color,box-shadow,transform] outline-none focus-visible:ring-2 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
);

const buttonVariantClasses = {
  success: cn(
    "bg-primary-container text-primary-container-foreground border-transparent hover:brightness-95",
  ),
  destructive: cn(
    "border-destructive/30 bg-destructive/8 text-destructive hover:bg-destructive/16",
  ),
  outline: cn("border-border/80 bg-foreground/4 text-foreground hover:bg-foreground/10"),
  ghost: cn(
    "text-muted-foreground hover:bg-foreground/8 hover:text-foreground border-transparent bg-transparent",
  ),
};

type ButtonProps = Omit<ComponentProps<"button">, "class" | "className"> & {
  class?: string;
  label?: string;
  variant?: keyof typeof buttonVariantClasses;
  loading?: boolean;
  size?: "default" | "icon";
};

export function Button({
  children,
  class: className,
  label,
  variant = "outline",
  loading = false,
  disabled,
  size = "default",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      title={props.title ?? label}
      aria-label={props["aria-label"] ?? label}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      class={cn(
        buttonBaseClass,
        buttonVariantClasses[variant],
        "h-10 whitespace-nowrap",
        size === "icon" ? "w-10 p-0" : "px-4",
        loading && "relative text-transparent",
        className,
      )}
    >
      {loading && (
        <LoaderCircle
          class={cn(
            "absolute inset-0 m-auto size-4 animate-spin",
            variant === "success" ? "text-success" : "text-muted-foreground",
          )}
        />
      )}
      {children}
    </button>
  );
}

type IconButtonProps = Omit<ButtonProps, "size" | "variant" | "label"> & {
  label: string;
};

export function IconButton({ class: className, ...props }: IconButtonProps) {
  return <Button {...props} variant="ghost" size="icon" class={cn("size-8", className)} />;
}
