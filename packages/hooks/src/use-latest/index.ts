import { useRef, type RefObject } from "react";

// https://github.com/hangtiancheng/yukino.js
function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef<T>(value);
  ref.current = value;
  return ref;
}

export default useLatest;
