import { useState, useRef, useEffect, type ChangeEvent } from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";
import useRequest from "../use-request/index.js";

// https://github.com/hangtiancheng/yukino-chat
export function useObjectUrl() {
  const [file, select] = useState<File | null>(null);
  const [preview, set] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!file) {
      set(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    set({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return [
    file,
    preview?.file === file ? preview.url : undefined,
    select,
  ] as const;
}

// https://github.com/hangtiancheng/yukino-chat
export function useAttachedStream<T extends HTMLMediaElement>(
  stream: MediaStream | null,
) {
  const ref = useRef<T>(null);
  const [blocked, set] = useState(false);
  const play = useMemoizedFn(() => {
    const el = ref.current;
    if (!el?.srcObject) return;
    void el.play().catch(() => {
      if (ref.current === el && el.srcObject === stream) set(true);
    });
  });
  useEffect(() => {
    const el = ref.current;
    set(false);
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return {
    props: {
      ref,
      autoPlay: true,
      onCanPlay: play,
      onPlaying: () => set(false),
    },
    blocked,
    resume: play,
  };
}

// https://github.com/hangtiancheng/yukino-chatbot
export function useFileUpload<T>(
  upload: (file: File) => Promise<T>,
  validate?: (file: File) => void,
) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const request = useRequest(async (file: File) => {
    validate?.(file);
    return upload(file);
  });
  const handleFileUpload = useMemoizedFn(
    (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const file = input.files?.[0];
      input.value = "";
      if (file) request.run(file);
    },
  );
  return {
    ...request,
    uploading: request.loading,
    fileInputRef,
    triggerFileUpload: () => fileInputRef.current?.click(),
    handleFileUpload,
  };
}

// https://github.com/hangtiancheng/h
export function useBase64str(file: Blob | null) {
  const [result, set] = useState<{
    file: Blob;
    data?: string;
    error?: DOMException | null;
  }>();
  useEffect(() => {
    if (!file) {
      set(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set({ file, data: String(reader.result) });
    reader.onerror = () => set({ file, error: reader.error });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  return {
    base64str: result?.file === file ? result.data : undefined,
    error: result?.file === file ? result.error : undefined,
  };
}

export interface ImageUpload<T> {
  file: File;
  state: "queued" | "done" | "failed";
  data?: T;
  error?: unknown;
}

// https://github.com/hangtiancheng/yukino-code
export function useImageUploads<T>(
  upload: (file: File, signal: AbortSignal) => Promise<T>,
  timeoutMs = 30000,
) {
  const [images, setImages] = useState<ImageUpload<T>[]>([]);
  const next = images.find((item) => item.state === "queued");
  const send = useMemoizedFn(upload);
  useEffect(() => {
    if (!next) return;
    const controller = new AbortController();
    const finish = (result: ImageUpload<T>) => {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      setImages((list) => list.map((item) => (item === next ? result : item)));
    };
    const timer = setTimeout(() => {
      finish({
        ...next,
        state: "failed",
        error: new Error("Upload timed out"),
      });
      controller.abort();
    }, timeoutMs);
    void (async () => send(next.file, controller.signal))().then(
      (data) => finish({ ...next, state: "done", data }),
      (error) => finish({ ...next, state: "failed", error }),
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [next, send, timeoutMs]);
  const add = useMemoizedFn((files: Iterable<File>) => {
    const items = Array.from(files).filter((file) =>
      file.type.startsWith("image/"),
    );
    setImages((list) => [
      ...list,
      ...items.map((file) => ({ file, state: "queued" as const })),
    ]);
  });
  return { images, setImages, add };
}
