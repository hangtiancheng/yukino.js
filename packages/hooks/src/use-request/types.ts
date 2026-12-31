export type Service<TData, TParams extends unknown[]> = (
  ...args: TParams
) => Promise<TData>;
export interface RequestState<T> {
  data: T | undefined;
  loading: boolean;
  error: unknown;
}
