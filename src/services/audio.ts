import { t } from "@common/i18n";
import type { Pronunciation } from "@common/lookup";
import type { IAudioService } from "@common/services";

export class AudioService implements IAudioService {
  private currentAudio?: HTMLAudioElement;

  constructor(private readonly createAudioElement: () => HTMLAudioElement) {}

  canPlay({ audioUrl }: Pronunciation) {
    return Boolean(audioUrl);
  }

  async play({ audioUrl }: Pronunciation) {
    if (!audioUrl) throw new Error(t("errors.audio"));
    this.currentAudio?.pause();

    const audio = this.createAudioElement();
    audio.src = audioUrl;
    this.currentAudio = audio;
    await audio.play();
  }
}
