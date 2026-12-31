import type * as hooks from "../index.js";
type Name = Extract<keyof typeof hooks, `use${string}`>;
export const catalog = {
  useDebouncedValue: [
    "Timing",
    "Wait until typing stops for the selected delay before updating the result.",
    "const result = useDebouncedValue(value, 500)",
  ],
  useElapsedSeconds: [
    "Timing",
    "Count whole seconds since a timestamp in milliseconds.",
    "const seconds = useElapsedSeconds(startedAt)",
  ],
  useInterval: [
    "Timing",
    "Run the latest callback at a fixed interval. Pass null to pause.",
    "useInterval(() => setCount(n => n + 1), 1000)",
  ],
  useTimeout: [
    "Timing",
    "Run a callback once after a delay and clear the timer on unmount.",
    "useTimeout(() => setOpen(false), 2000)",
  ],
  useCreation: [
    "State & refs",
    "Create an object once and rebuild it only when its dependencies change.",
    "const client = useCreation(() => createClient(id), [id])",
  ],
  useLatest: [
    "State & refs",
    "Read the latest value from a delayed callback.",
    "const latest = useLatest(value)\nconst read = () => latest.current",
  ],
  useMemoizedFn: [
    "State & refs",
    "Keep the same function reference while reading the latest state.",
    "const increment = useMemoizedFn(() => setCount(count + 1))",
  ],
  useUpdate: [
    "State & refs",
    "Trigger a render without managing a separate counter.",
    "const update = useUpdate()",
  ],
  useInputDraft: [
    "State & refs",
    "Keep an input draft in a ref and restore it on remount.",
    "const [text, edit] = useInputDraft('', draftRef)",
  ],
  useConnectedStore: [
    "State & refs",
    "Create a store once and manage its connection for the component’s lifetime.",
    "const store = useConnectedStore(() => new Store())",
  ],
  useRequiredContext: [
    "State & refs",
    "Read a context and report a missing provider.",
    "const user = useRequiredContext(UserContext)",
  ],
  useSubscription: [
    "State & refs",
    "Listen for values from an external source and unsubscribe on cleanup.",
    "const state = useSubscription(subscribe, initial)",
  ],
  useConfirmation: [
    "State & refs",
    "Wait for a confirmation dialog to resolve the user’s choice.",
    "const { confirm, confirmation } = useConfirmation()\nconst ask = () => confirm({ title: 'Continue?', message: 'Save changes' })",
  ],
  useSlashMatches: [
    "State & refs",
    "Filter slash commands by a name or alias prefix.",
    "const matches = useSlashMatches('/h', [{ name: 'help' }])",
  ],
  useRequest: [
    "Async tasks",
    "Run a request on demand. Only the latest call updates the displayed result.",
    "const { run, data, loading, error } = useRequest(fetchUser)",
  ],
  useTask: [
    "Async tasks",
    "Abort the previous task when dependencies change or the component unmounts.",
    "const error = useTask(async signal => {\n  await fetch(url, { signal })\n}, [url])",
  ],
  useMonitor: [
    "Async tasks",
    "Poll after the previous request settles. Pass null to pause.",
    "const { status, error } = useMonitor(loadStatus, 2000)",
  ],
  useAbortSignal: [
    "Async tasks",
    "Get a signal that aborts when the component unmounts.",
    "const signal = useAbortSignal()",
  ],
  usePageSignal: [
    "Async tasks",
    "Read the current cancellation signal from a page event handler.",
    "const getSignal = usePageSignal()\nconst load = () => fetch(url, { signal: getSignal() })",
  ],
  useFollowUpQueue: [
    "Async tasks",
    "Send queued messages in order. A failure pauses the queue and retains the message.",
    "const queue = useFollowUpQueue({ blocked, send, onError })",
  ],
  useNotificationWakeup: [
    "Async tasks",
    "Check for pending notifications without overlapping work.",
    "useNotificationWakeup({ blocked, hasPending, run, onError })",
  ],
  useUpdateNotice: [
    "Async tasks",
    "Check for a new release and let the user dismiss the notice.",
    "const { noticeVersion, dismissNotice } = useUpdateNotice(check)",
  ],
  useMarkdown: [
    "Async tasks",
    "Render Markdown asynchronously when the text changes and discard stale results.",
    "const { html, error } = useMarkdown(text, renderMarkdown)",
  ],
  useWebSocket: [
    "Async tasks",
    "Close the old WebSocket when the server address changes.",
    "const { send, readyState } = useWebSocket(url, onMessage)",
  ],
  useTheme: [
    "Browser",
    "Save a theme preference and resolve the system color scheme.",
    "const { theme, resolvedTheme, changeTheme } = useTheme()",
  ],
  useMediaQuery: [
    "Browser",
    "Subscribe to a media query and react when its result changes.",
    "const wide = useMediaQuery('(min-width: 960px)')",
  ],
  useIsMobile: [
    "Browser",
    "Check whether the viewport is narrower than 48rem.",
    "const mobile = useIsMobile()",
  ],
  useIsTouch: [
    "Browser",
    "Check whether the primary pointer has limited precision.",
    "const touch = useIsTouch()",
  ],
  useLocalStorage: [
    "Browser",
    "Store JSON locally and synchronize changes across tabs.",
    "const [name, setName] = useLocalStorage('name', '')",
  ],
  useCookie: [
    "Browser",
    "Read, update or remove a cookie at the site root.",
    "const [value, set, remove] = useCookie('lang', 'en')",
  ],
  useHistory: [
    "Browser",
    "Track the current URL and navigate using the History API.",
    "const [url, push, replace] = useHistory()",
  ],
  useUrlState: [
    "Browser",
    "Synchronize query parameters inside a React Router provider.",
    "const [query, setQuery] = useUrlState({ page: '1' })",
  ],
  useWindowMessage: [
    "Browser",
    "Filter window messages by origin, source and a type guard.",
    "useWindowMessage(origin, isValidMessage, receive, source)",
  ],
  useVisualViewport: [
    "Layout & motion",
    "Measure the visible viewport and the space above and below it.",
    "const { height, top, bottom } = useVisualViewport()",
  ],
  useWindowedRows: [
    "Layout & motion",
    "Calculate visible rows and spacer heights for a fixed-height list.",
    "const { scrollRef, items, paddingTop, paddingBottom } =\n  useWindowedRows(10000, 36)",
  ],
  useAutoScroll: [
    "Layout & motion",
    "Follow new content until the reader scrolls away from the bottom.",
    "const { scrollRef, contentRef, atBottom } = useAutoScroll(id)",
  ],
  useExposure: [
    "Layout & motion",
    "Run a callback when an element reaches a visibility threshold.",
    "const ref = useExposure(onVisible, 0.5)",
  ],
  useResize: [
    "Layout & motion",
    "Observe element dimensions with a callback ref.",
    "const ref = useResize(rect => setWidth(rect.width))",
  ],
  useReveal: [
    "Layout & motion",
    "Animate a panel or chart bars while respecting reduced motion.",
    "const ref = useReveal<HTMLDivElement>('panel')",
  ],
  usePanel: [
    "Layout & motion",
    "Select a panel and animate transitions between views.",
    "const { panel, active, select } = usePanel<string>('overview')",
  ],
  useStyled: [
    "Layout & motion",
    "Create a scoped class for trusted dynamic styles.",
    "const { className } = useStyled('title', { color: 'teal' })",
  ],
  useTerminalDimensions: [
    "Layout & motion",
    "Track the size of a terminal output stream.",
    "const { columns, rows } = useTerminalDimensions(process.stdout)",
  ],
  useAvailableRows: [
    "Layout & motion",
    "Calculate how many terminal rows remain after reserving space for the cursor and controls.",
    "const rows = useAvailableRows(process.stdout, 2)",
  ],
  useObjectUrl: [
    "Files & media",
    "Create a file preview URL and release it on replacement or unmount.",
    "const [file, url, select] = useObjectUrl()",
  ],
  useBase64str: [
    "Files & media",
    "Read a Blob as a Base64 data URL.",
    "const { base64str, error } = useBase64str(file)",
  ],
  useAttachedStream: [
    "Files & media",
    "Attach a stream to a media element and retry blocked playback.",
    "const { props, blocked, resume } = useAttachedStream(stream)",
  ],
  useFileUpload: [
    "Files & media",
    "Connect a file input to validation and an asynchronous upload function.",
    "const { fileInputRef, handleFileUpload } = useFileUpload(upload)",
  ],
  useImageUploads: [
    "Files & media",
    "Upload images sequentially and abort removed jobs.",
    "const { images, add, setImages } = useImageUploads(uploadImage)",
  ],
  useSpeechToText: [
    "Files & media",
    "Transcribe speech in browsers that support the Web Speech API.",
    "const { start, stop, isRecording } = useSpeechToText({ lang: 'en-US' })",
  ],
  useMemorizedFn: [
    "Aliases",
    "Legacy spelling of useMemoizedFn. Prefer useMemoizedFn in new code.",
    "const save = useMemorizedFn(() => submit(value))",
  ],
  usePersistFn: [
    "Aliases",
    "Compatibility alias for useMemoizedFn with the same stable reference.",
    "const save = usePersistFn(() => submit(value))",
  ],
} as const satisfies Record<Name, readonly [string, string, string]>;
export const names = Object.keys(catalog) as Name[];
export type { Name };
