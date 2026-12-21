// Stub for the `server-only` package — makes the guard a no-op in the
// Vitest environment. The real package throws when imported from a client
// bundle, but in tests we're always running in a Node/server-like context.
export {};
