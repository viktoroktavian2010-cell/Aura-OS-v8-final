/**
 * Aura's microphone. One recognizer for the whole app: starting a new session always
 * stops the previous one, so two screens can never listen at the same time.
 */
interface SpeechResultLike { isFinal?: boolean; 0: { transcript: string } }
interface SpeechEventLike { results: ArrayLike<SpeechResultLike>; resultIndex?: number }
interface RecognitionLike {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous?: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
}
type RecognitionConstructor = new () => RecognitionLike;

export interface AuraVoiceSession {
  locale: 'ru' | 'uk' | 'en';
  onTranscript: (text: string) => void;
  /** True if an interim transcript is already a complete command that is safe to run. */
  canRunEarly?: (text: string) => boolean;
  onError: (message: string) => void;
  /** Always called exactly once when the session is over (result, error or manual stop). */
  onEnd: () => void;
}

const getConstructor = (): RecognitionConstructor | undefined => {
  const browser = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
};

const explain = (code: string): string => {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'Доступ к микрофону запрещён. Разрешите микрофон для этого сайта в настройках браузера.';
  if (code === 'no-speech') return 'Не услышала голос. Нажмите на сферу и повторите команду.';
  if (code === 'audio-capture') return 'Микрофон не найден. Проверьте подключение.';
  if (code === 'network') return 'Нет связи с сервисом распознавания речи.';
  return `Ошибка распознавания речи: ${code}.`;
};

const EARLY_COMMAND_DELAY_MS = 300;

/** Recognition language: the app setting, or Ukrainian if it is the device's primary language. */
export const resolveVoiceLocale = (appLocale: 'ru' | 'en' | undefined): 'ru' | 'uk' | 'en' =>
  appLocale === 'en' ? 'en' : navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'ru';

class AuraVoiceInput {
  private instance: RecognitionLike | null = null;
  private finish: (() => void) | null = null;

  isSupported(): boolean { return typeof window !== 'undefined' && Boolean(getConstructor()); }
  isListening(): boolean { return this.instance !== null; }

  /** Starts one command-length listening session. Returns false if the browser has no Web Speech API. */
  async start(session: AuraVoiceSession): Promise<boolean> {
    const Constructor = getConstructor();
    if (!Constructor) { session.onError('Распознавание речи не поддерживается этим браузером. Используйте текстовый ввод в разделе «Голос».'); session.onEnd(); return false; }
    this.stop();

    let instance: RecognitionLike;
    try {
      instance = new Constructor();
    } catch {
      session.onError('Не удалось запустить распознавание речи. Используйте текстовый ввод или повторите попытку.');
      session.onEnd();
      return false;
    }
    instance.lang = session.locale === 'en' ? 'en-US' : session.locale === 'uk' ? 'uk-UA' : 'ru-RU';
    instance.interimResults = true; instance.maxAlternatives = 1; instance.continuous = false;
    let ended = false;
    let delivered = false;
    let earlyTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (ended) return;
      ended = true;
      clearTimeout(earlyTimer);
      if (this.instance === instance) { this.instance = null; this.finish = null; }
      window.dispatchEvent(new Event('aura:speech-end'));
      session.onEnd();
    };
    const deliver = (transcript: string) => {
      if (delivered) return;
      delivered = true;
      clearTimeout(earlyTimer);
      session.onTranscript(transcript);
    };
    instance.onresult = event => {
      const finals: string[] = [];
      const all: string[] = [];
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result?.[0]?.transcript?.trim();
        if (!text) continue;
        all.push(text);
        if (result.isFinal !== false) finals.push(text);
      }
      const transcript = all.join(' ').trim();
      if (!transcript || delivered) return;
      clearTimeout(earlyTimer);
      if (finals.length === all.length) { deliver(transcript); return; }
      // Safe commands run as soon as the interim text stops changing, without
      // waiting for the browser to detect the end of speech.
      if (session.canRunEarly?.(transcript)) {
        earlyTimer = setTimeout(() => { if (!ended) { deliver(transcript); this.stop(); } }, EARLY_COMMAND_DELAY_MS);
      }
    };
    instance.onerror = event => { if (event.error !== 'aborted' && !delivered) session.onError(explain(event.error)); finish(); };
    instance.onend = finish;
    this.instance = instance; this.finish = finish;

    try {
      // Start inside the click handler: a separate getUserMedia probe delayed the
      // recognizer and cut off the first words. Permission errors arrive in onerror.
      window.dispatchEvent(new Event('aura:speech-start'));
      instance.start();
      return true;
    } catch {
      session.onError('Микрофон недоступен. Проверьте подключение и разрешения.');
      finish();
      return false;
    }
  }

  stop(): void {
    const instance = this.instance; const finish = this.finish;
    if (!instance) return;
    try { instance.stop(); } catch { /* Already stopped. */ }
    finish?.();
  }
}

export const auraVoice = new AuraVoiceInput();
