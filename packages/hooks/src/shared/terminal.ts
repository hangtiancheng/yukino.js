import { useCallback, useSyncExternalStore } from "react";

interface Terminal {
  columns: number;
  rows: number;
  on(event: "resize", listener: () => void): unknown;
  off(event: "resize", listener: () => void): unknown;
}

// https://github.com/hangtiancheng/yukino-code
export function useTerminalDimensions(output: Terminal) {
  const subscribe = useCallback(
    (notify: () => void) => {
      output.on("resize", notify);
      return () => {
        output.off("resize", notify);
      };
    },
    [output],
  );
  const dimensions = useSyncExternalStore(
    subscribe,
    () => [output.columns || 80, output.rows || 24].join(","),
    () => "80,24",
  );
  const [columns = 80, rows = 24] = dimensions.split(",").map(Number);
  return { columns, rows };
}

// https://github.com/hangtiancheng/yukino-code
export function useAvailableRows(output: Terminal, reserved = 0, top = 0) {
  const { rows } = useTerminalDimensions(output);
  return Math.max(0, rows - 1 - reserved - top);
}
