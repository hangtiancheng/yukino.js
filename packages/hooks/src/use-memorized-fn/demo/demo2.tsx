import { useState } from "react";
import useMemoizedFn from "../index.js";
export default function MemoDemo() {
  const [count, set] = useState(0);
  const add = useMemoizedFn(() => set(count + 1));
  const [original] = useState(() => add);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
        onClick={add}
      >
        Increment · {count}
      </button>
      Reference {original === add ? "unchanged" : "changed"}
    </div>
  );
}
