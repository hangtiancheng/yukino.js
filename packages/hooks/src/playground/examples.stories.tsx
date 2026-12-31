import { Debounce, Example } from "./examples.js";
export default { title: "Hooks/Playground" };
export const DebouncedValue = { render: () => <Debounce /> };
export const Request = { render: () => <Example name="useRequest" /> };
export const UrlState = { render: () => <Example name="useUrlState" /> };
