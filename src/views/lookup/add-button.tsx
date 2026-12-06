import { errorMessage } from "@common/error";
import { t } from "@common/i18n";
import { IconButton } from "@views/ui/button";
import { BookmarkPlus, Check, Plus, X } from "lucide-preact";
import { useState } from "preact/hooks";

type AddButtonState =
  | { status: "idle" | "loading" | "success" }
  | { status: "error"; message: string };

export type AddButtonMode = "add" | "append" | "saved";

interface AddButtonProps {
  onAdd: () => void | Promise<void>;
  mode?: AddButtonMode;
  disabled?: boolean;
}

export function AddButton({ onAdd, mode = "add", disabled }: AddButtonProps) {
  const [state, setState] = useState<AddButtonState>({ status: "idle" });
  const isSaved = mode === "saved" && state.status === "idle";
  const isDone = isSaved || state.status === "success";
  const blocked = disabled || isDone || state.status === "loading";

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();
    if (blocked) return;

    setState({ status: "loading" });
    void Promise.resolve()
      .then(onAdd)
      .then(
        () => setState({ status: "success" }),
        (error: unknown) => setState({ status: "error", message: errorMessage(error) }),
      );
  };

  const visualState = isSaved ? "saved" : state.status === "idle" ? mode : state.status;
  const Icon = isDone
    ? Check
    : state.status === "error"
      ? X
      : mode === "append"
        ? BookmarkPlus
        : Plus;

  const label =
    state.status === "error"
      ? t("anki.addFailed", { error: state.message })
      : state.status === "success"
        ? mode === "append"
          ? t("anki.contextAppended")
          : t("anki.added")
        : state.status === "loading"
          ? t("anki.adding")
          : isSaved
            ? t("anki.memoryInAnki")
            : mode === "append"
              ? t("anki.appendContext")
              : t("anki.add");

  return (
    <div class="flex shrink-0 flex-col items-end gap-1">
      <IconButton
        label={label}
        data-state={visualState}
        loading={state.status === "loading"}
        disabled={blocked}
        class="text-muted-foreground/80 hover:bg-foreground/8 hover:text-foreground data-[state=append]:bg-primary-container/75 data-[state=append]:text-primary-container-foreground data-[state=append]:ring-primary/15 data-[state=append]:hover:bg-primary-container data-[state=saved]:bg-success/12 data-[state=saved]:text-success data-[state=saved]:ring-success/20 data-[state=error]:bg-destructive/14 data-[state=error]:text-destructive data-[state=error]:ring-destructive/25 data-[state=success]:bg-success/16 data-[state=success]:text-success data-[state=success]:ring-success/25 data-[state=success]:motion-safe:animate-pop active:scale-90 data-[state=append]:ring-1 data-[state=append]:ring-inset data-[state=error]:ring-1 data-[state=error]:ring-inset data-[state=saved]:cursor-default data-[state=saved]:opacity-100 data-[state=saved]:ring-1 data-[state=saved]:ring-inset data-[state=success]:cursor-default data-[state=success]:opacity-100 data-[state=success]:ring-1 data-[state=success]:ring-inset"
        onClick={handleClick}
      >
        <Icon class={isDone ? "size-4 stroke-[2.25]" : "size-4 stroke-[1.9]"} />
      </IconButton>
      {state.status === "error" && (
        <p role="alert" class="text-destructive max-w-48 text-right text-xs">
          {state.message}
        </p>
      )}
    </div>
  );
}
