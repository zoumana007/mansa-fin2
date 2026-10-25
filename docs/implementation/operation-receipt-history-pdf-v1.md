# Receipt PDF access from operation histories

The existing payment receipt detail and transfer receipt detail now offer the
same private PDF save/share flow already available from Activity. No new screen,
receipt issuance, provider, permission or business transition is introduced.

A shared button passes the authenticated session, receipt UUID and explicit
PAYMENT/TRANSFER kind to the existing private downloader. It loads native modules
only after a user tap, locks synchronous duplicate taps, disables itself while
busy and avoids state updates after unmount. Receipt-keyed instances isolate
feedback when the selected receipt changes. Errors remain generic and local;
the original receipt detail and retry remain available.

The OS share sheet offers the destinations installed on the device. Opening it
does not prove the user saved a file. Leaving a screen cannot cancel a native
download already started; no unsupported cancellation guarantee is made.
Only issued receipt details expose this action; it never creates a PDF for a
pending operation or routes a public verification link to the private API.

Source-contract tests check wiring and lifecycle guards; existing runtime tests
check destination validation, downloaded bytes and failure cleanup. Native
iOS/Android save/share remains a device verification, not covered by those tests.
