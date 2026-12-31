import { useState } from "react";
import useLatest from "../index.js";
import { useInterval } from "../../shared/time.js";
export default function LatestDemo() {
  const [value, set] = useState(0);
  const latest = useLatest(value);
  const [running, toggle] = useState(true);
  useInterval(() => set(latest.current + 1), running ? 1000 : null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      Count <strong className="font-mono text-2xl text-primary">{value}</strong>
      <button
        className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
        onClick={() => toggle(!running)}
      >
        {running ? "Pause" : "Resume"}
      </button>
    </div>
  );
}
