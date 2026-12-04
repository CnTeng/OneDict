import { cn } from "cn";
import { CircleCheck, Info, TriangleAlert } from "lucide-preact";

export interface SettingsStatus {
  level: "success" | "error" | "info";
  message: string;
}

const statusClasses: Record<SettingsStatus["level"], string> = {
  success: cn(
    "bg-success/12 text-success border-[color:color-mix(in_srgb,var(--color-success)_45%,var(--color-border))]",
  ),
  error: cn(
    "bg-destructive/12 text-destructive border-[color:color-mix(in_srgb,var(--color-destructive)_45%,var(--color-border))]",
  ),
  info: cn(
    "bg-info/12 text-info border-[color:color-mix(in_srgb,var(--color-info)_45%,var(--color-border))]",
  ),
};

const statusIcons = {
  success: CircleCheck,
  error: TriangleAlert,
  info: Info,
};

export function SettingsNotice({ status }: { status?: SettingsStatus }) {
  if (!status) return null;
  const Icon = statusIcons[status.level];

  return (
    <div
      role={status.level === "error" ? "alert" : "status"}
      class={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        statusClasses[status.level],
      )}
    >
      <Icon class="mt-0.5 shrink-0" size={16} />
      <span>{status.message}</span>
    </div>
  );
}
