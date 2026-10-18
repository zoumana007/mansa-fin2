# Client statement generation in Mes documents

The existing FinancialDocuments screen mounts a compact request panel using the
existing GlassPanel, ActionButton, ContentState and native DateField components.
No other space, navigation structure, branding or global design tokens change.

The panel requests a private activity statement for the session's principal
payment wallet. Two native calendars select explicit UTC civil-day boundaries;
the end date is excluded and the current synchronous 366-day bound applies.
The calendar's hidden time-of-day is not sent as a financial boundary. UTC is
labelled explicitly, not claimed to implement account-country timezone policy.

On mount, only SecureStore recovery runs: no automatic POST, background replay or
download. A saved pending period is displayed exactly and can be retried with its
same persistent key. A saved confirmation offers PDF download directly. A new
request requires explicit acknowledgement of the confirmed reference. Invalid
periods are rejected before the form freezes them.

The request mechanism from previous lots now has an actual screen caller. The
server still requires ownership, MFA and statement permissions; this change grants
none automatically. The PDF button uses the existing private authenticated native
save/share flow. The list can be refreshed with its existing Actualiser button.

Session changes and component unmount invalidate stale asynchronous UI updates.
A synchronous ref lock prevents repeated button presses while a request, download
or acknowledgement runs. No successful official issuance or archived artifact is
fabricated: every generated document remains explicitly a private copy.

Verification includes controller recovery tests, calendar/policy tests, structural
screen wiring assertions, the full Client Node suite, TypeScript and targeted
ESLint. Structural assertions are not a native UI rendering test. No simulator,
device save, visual approval or production deployment was performed in this lot.

Still separate: visual validation, account-timezone presets, multi-wallet chooser,
provider/storage/signature integration for official issuance, large asynchronous
exports and the existing pending-request retention/logout policy.
