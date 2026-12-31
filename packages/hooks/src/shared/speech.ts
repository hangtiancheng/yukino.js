import { useEffect, useMemo, useState } from "react";

export type SpeechRecognitionOptions = {
  readonly continuous?: boolean;
  readonly interimResults?: boolean;
  readonly lang?: string;
  readonly maxAlternatives?: number;
};

type SpeechRecognitionResultLike = {
  readonly transcript: string;
};

type SpeechRecognitionEventLike = {
  readonly results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>>;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionConstructor() {
  if (typeof window === "undefined") return undefined;
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function hasSpeechRecognition() {
  return (
    typeof window !== "undefined" && Boolean(getSpeechRecognitionConstructor())
  );
}

// https://github.com/hangtiancheng/fe260228
export function useSpeechToText(options: SpeechRecognitionOptions = {}) {
  const [active, setActive] = useState<SpeechRecognitionLike | null>(null);
  const recognition = useMemo(() => {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) return null;
    const instance = new Recognition();
    instance.lang = options.lang ?? "en-US";
    instance.continuous = options.continuous ?? true;
    instance.interimResults = options.interimResults ?? false;
    instance.maxAlternatives = options.maxAlternatives ?? 1;
    return instance;
  }, [
    options.continuous,
    options.interimResults,
    options.lang,
    options.maxAlternatives,
  ]);

  useEffect(
    () => () => {
      if (recognition) {
        recognition.onresult = null;
        recognition.onend = null;
        recognition.stop();
      }
    },
    [recognition],
  );
  const start = (onText: (text: string) => void) => {
    if (!recognition) return;
    setActive(recognition);
    recognition.onend = () => {
      setActive(null);
    };
    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join("");
      onText(text);
    };
    try {
      recognition.start();
    } catch {
      setActive(null);
    }
  };

  const stop = () => {
    if (!recognition) return;
    setActive(null);
    recognition.stop();
  };

  return {
    isRecording: !!recognition && active === recognition,
    isSupported: Boolean(recognition),
    start,
    stop,
  };
}
