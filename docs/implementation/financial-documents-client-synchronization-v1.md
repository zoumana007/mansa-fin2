# Client document synchronization

The existing documents list now refreshes after a request has been persistently
confirmed. A failed refresh keeps the previous list and exposes its error rather
than erasing the confirmed request or remounting its panel. Loading the list no
longer replaces the whole screen, avoiding form loss during a refresh.

Independent generation gates for list, detail and download errors ensure older
responses cannot replace a newer selection. Cleanup on session change or unmount
invalidates those gates; account/API scope changes remount the document content.
No access token is included in a component key. Detail reads also require the
returned document identifier to match the requested identifier.

These gates prevent stale UI commits, not HTTP execution or authorization. The
existing private download flow and all server access controls remain authoritative.
Native downloads already started are not cancelled by this change.

The React review focused on scoped state, callback stability and cleanup. No
visual redesign, native preview, official issuance, schema migration or production
deployment is introduced. Verification includes controlled out-of-order read
tests, independent channel invalidation and structural callback wiring checks;
the latter are not full native UI rendering tests.
