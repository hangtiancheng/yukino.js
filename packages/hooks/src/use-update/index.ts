import { useState } from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";

// https://github.com/hangtiancheng/yukino.js
const useUpdate = () => {
  const [, setState] = useState({});

  return useMemoizedFn(() => setState({}));
};

export default useUpdate;
