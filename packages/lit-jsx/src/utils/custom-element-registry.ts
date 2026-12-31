// A cancelled navigation must not invalidate registrations for the current document.
const customElementRegistry = new WeakMap<object, string>();

export default customElementRegistry;
