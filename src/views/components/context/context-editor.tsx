import { t } from "@common/i18n";
import { Editor } from "../editor";

interface ContextEditorProps {
  value: string;
  onChanged: (value: string) => void;
  class?: string;
}

export function ContextEditor({ value, onChanged, class: className }: ContextEditorProps) {
  return (
    <Editor
      value={value}
      ariaLabel={t("context.label")}
      class={className}
      placeholder={t("context.placeholder")}
      onChanged={onChanged}
    />
  );
}
