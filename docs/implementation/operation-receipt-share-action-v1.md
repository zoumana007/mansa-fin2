# Shared private receipt PDF action

Activity and operation-history receipt actions now use one hook and one per-view
action controller. Their layout and native private downloader are unchanged.
Activity's existing text-sharing fallback is retained.

The controller locks synchronously before loading native modules. It snapshots
the session and receipt identity before awaiting anything, refuses unauthenticated
or inactive calls, checks lifecycle again before downloading and releases its
lock on success or failure. Locks and credentials are never stored globally.

Native loader/download exceptions become a fixed result, not a UI message or log.
This removes the previous raw native-error display from Activity receipts.
The hook uses localized messages and avoids state updates after unmount.

`opened` means only that the native sharing operation returned, not that the user
saved or sent a file. A native download already running cannot be cancelled by
leaving the screen; completion feedback is suppressed after unmount instead.

Executable tests use injected deferred native loaders/downloaders to cover
same-frame duplicate calls, closure before/during a download, loader/download
failure, retry, request mutation and independent view locks. Wiring contracts
remain separate from these behavioral tests. Real native save/share still needs
device verification; no simulator was started for this refactor.

No dependency, route, permission, monetary calculation, PDF bytes or business
workflow changes. The previously documented Expo dependency alert remains open.
