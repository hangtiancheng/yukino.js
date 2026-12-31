# useUrlState

Mount the component inside React Router 7. By default updates push a new entry.
Choose `navigateMode: "replace"` to update the current entry.

```tsx
const [query, setQuery] = useUrlState(
  { page: "1", tab: "overview" },
  { navigateMode: "replace" },
);

const next = () => setQuery((prev) => ({ page: Number(prev.page) + 1 }));
const reset = () => setQuery({}, { clearState: true });
```

Query values override defaults. Updates preserve unrelated parameters, the hash and history state.
Clearing the query restores defaults. Use `parseOptions` and `stringifyOptions` for query-string options.

For a v5 subtree, use a provider from the same `react-router-v5` alias
(`pnpm add react-router-v5@npm:react-router@5.3.4`) and pass `version: "v5"`.
The hook selects its provider on mount. Remount when switching router versions.
