type Action = () => void;

export function runAll(actions: Iterable<Action>): void {
  runSafely((attempt) => {
    for (const action of actions) attempt(action);
  });
}

export function runSafely(run: (attempt: (action: Action) => void) => void): void {
  const errors: unknown[] = [];
  run((action) => {
    try {
      action();
    } catch (error) {
      errors.push(error);
    }
  });
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors);
}
