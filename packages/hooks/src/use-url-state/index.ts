import { useMemo, useState, type SetStateAction } from "react";
import queryString, {
  type ParseOptions,
  type StringifyOptions,
} from "query-string";
import { useLocation, useNavigate } from "react-router";
import { useLocation as useLegacyLocation, useHistory } from "react-router-v5";
import useMemoizedFn from "../use-memorized-fn/index.js";

export interface UrlStateOptions {
  navigateMode?: "push" | "replace";
  parseOptions?: ParseOptions;
  stringifyOptions?: StringifyOptions;
  version?: "v5" | "latest";
}

// https://github.com/hangtiancheng/yukino.js
function useModernRouter() {
  const location = useLocation();
  const navigate = useNavigate();
  return {
    location,
    write(search: string, replace: boolean) {
      void navigate(
        { pathname: location.pathname, hash: location.hash, search },
        { replace, state: location.state },
      );
    },
  };
}

// https://github.com/hangtiancheng/yukino.js
function useLegacyRouter() {
  const location = useLegacyLocation();
  const history = useHistory();
  return {
    location,
    write(search: string, replace: boolean) {
      history[replace ? "replace" : "push"](
        { pathname: location.pathname, hash: location.hash, search },
        location.state,
      );
    },
  };
}
type UrlState = Record<string, unknown>;

// https://github.com/hangtiancheng/yukino.js
export default function useUrlState<S extends UrlState = UrlState>(
  initial?: S | (() => S),
  options: UrlStateOptions = {},
) {
  type State = Partial<Record<keyof S, unknown>>;
  const [defaults] = useState(() =>
    typeof initial === "function" ? initial() : initial,
  );
  const [useRouter] = useState(() =>
    options.version === "v5" ? useLegacyRouter : useModernRouter,
  );
  const {
    location: { search },
    write,
  } = useRouter();
  const { parseOptions, stringifyOptions, navigateMode } = options;
  const query = useMemo(
    () => queryString.parse(search, parseOptions),
    [search, parseOptions],
  );
  const state = useMemo(
    () => ({ ...defaults, ...query }) as State,
    [defaults, query],
  );
  const set = useMemoizedFn(
    (
      action: SetStateAction<State>,
      { clearState = false }: { clearState?: boolean } = {},
    ) => {
      const next = typeof action === "function" ? action(state) : action;
      const value = queryString.stringify(
        clearState ? next : { ...query, ...next },
        stringifyOptions,
      );
      write(value ? "?" + value : "", navigateMode === "replace");
    },
  );
  return [state, set] as const;
}
