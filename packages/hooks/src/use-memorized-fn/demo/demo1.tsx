import { useState } from "react";
import { usePersistFn } from "../index.js";
export default function PersistDemo() {
  const [count, set] = useState(0);
  const add = usePersistFn(() => set(count + 1));
  return (
    <button
      className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
      onClick={add}
    >
      Increment · {count}
    </button>
  );
}
