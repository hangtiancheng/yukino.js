// @vitest-environment node
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import {
  useTheme,
  useMediaQuery,
  useHistory,
  useSpeechToText,
  useVisualViewport,
} from "../src/index.js";

it("renders browser hooks on the server with deterministic defaults", () => {
  function Page() {
    const { resolvedTheme } = useTheme();
    const matches = useMediaQuery("(min-width: 900px)");
    const [url] = useHistory();
    const { isSupported } = useSpeechToText();
    const { height } = useVisualViewport();
    return (
      <span>
        {[resolvedTheme, matches, url, isSupported, height].join("/")}
      </span>
    );
  }
  expect(renderToString(<Page />)).toBe("<span>light/false//false/0</span>");
});
