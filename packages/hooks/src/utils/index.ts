export const isObject = (val: unknown): val is Record<PropertyKey, unknown> => {
  return val !== null && typeof val === "object";
};

export const isFunction = (
  val: unknown,
): val is (...args: never[]) => unknown => {
  return typeof val === "function";
};

export const isString = (val: unknown): val is string => {
  return typeof val === "string";
};

export const isBoolean = (val: unknown): val is boolean => {
  return typeof val === "boolean";
};

export const isNumber = (val: unknown): val is number => {
  return typeof val === "number" && !Number.isNaN(val);
};

export const isUndefined = (val: unknown): val is undefined => {
  return typeof val === "undefined";
};

export const isNonNullable = <T>(val: T): val is NonNullable<T> => {
  return val !== null && val !== undefined;
};

export const isThenable = <T>(val: unknown): val is PromiseLike<T> => {
  return (
    (isObject(val) || isFunction(val)) && "then" in val && isFunction(val.then)
  );
};
