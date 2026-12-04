import { t } from "@common/i18n";
import { OptionsPage } from "@views/options";
import { mountPage } from "../mount";

mountPage(<OptionsPage />, {
  class: "mx-auto min-h-screen max-w-4xl px-4 py-8 sm:py-10",
  title: () => `One dictionary ${t("settings.title")}`,
});
