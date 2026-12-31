import { useState } from "react";
import useCreation from "../index.js";
import useUpdate from "../../use-update/index.js";
export default function CreationDemo() {
  const [key, set] = useState(1);
  const render = useUpdate();
  const id = useCreation(() => Math.random().toString(36).slice(2, 9), [key]);
  return (
    <div className="space-y-2">
      <p>
        Dependency {key} · Cached value{" "}
        <code className="text-primary">{id}</code>
      </p>
      <p>Current render {Math.random().toString(36).slice(2, 9)}</p>
      <div className="flex flex-wrap gap-2">
        <button
          className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
          onClick={render}
        >
          Render again
        </button>
        <button
          className="btn bg-secondary/10 btn-ghost text-secondary hover:bg-secondary/15 active:bg-secondary/20"
          onClick={() => set(key + 1)}
        >
          Change dependency
        </button>
      </div>
    </div>
  );
}
