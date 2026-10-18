# Client: private Wallet statement PDF download

The existing **Mes documents** detail screen now offers the authenticated Wallet
PDF download for live, unissued Wallet statement captures. It reuses the private
PDF downloader and the operating system's existing save/share flow. Subscription
invoice downloads retain their previous route.

The client predicate is only a presentation filter (type, lifecycle and bounded
reference); it is not an authorization decision or proof of a valid snapshot.
The server continues to validate ownership, MFA, permissions, snapshot integrity
and lifecycle before returning any PDF bytes. An immediate download lock prevents
repeated taps from starting concurrent downloads on this screen.

The button explicitly says **copie privée PDF**. Its explanation identifies the
copy as unsigned, unarchived and not an official certificate. An unissued document
is labelled **Créé le**, never **Émis le** in the list. The backend `GENERATING`
state is preserved: downloading does not fabricate official issuance.

No new screen, generation form, provider, storage integration, migration or
production deployment is introduced. Statement creation still uses the existing
API; a Client generation journey and official archived issuance remain separate
work. No simulator/device save was exercised for this change.
