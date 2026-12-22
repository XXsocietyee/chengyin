# Consent versions per client

The iPhone app and the WeChat mini-program use the same documents, `privacy_policy` and
`user_service_agreement`, but each client can show its own text version. The app will show its own,
newer privacy text. The mini-program keeps the version it has built in.

## The two settings

| Setting | Meaning |
|---|---|
| `compliance.doc-versions.<doc>` | The default version. A request with no `docVersion` uses it. |
| `compliance.accepted-versions.<doc>` | More versions that are also valid. The delivered value is empty. Only `privacy_policy` and `user_service_agreement` may be listed here. Any other document stops the server at startup. |

Example (not delivered):

```yaml
compliance:
  doc-versions:
    privacy_policy: v2.1
  accepted-versions:
    privacy_policy: [v2.2]
```

## Rules

**`POST /api/compliance/consents`**, optional body field `docVersion` = the version of the text the client really showed.

- Missing or empty: the server stores the default version, as before. The live mini-program sends nothing.
- The default version or an accepted version: the server stores and answers exactly this version.
- Anything else: the request is refused with `data.reason = DOC_VERSION_UNKNOWN`, and nothing is stored.
- The same `requestId` sent twice gives back the original receipt. If the same `requestId` comes with a different version, the server refuses it.
- Other documents (payment, withdrawal, sign-up data sharing, voice, photo and the rest) ignore `docVersion` and behave as before.

**`POST /api/compliance/consents/latest`**, same optional `docVersion`. An unknown version is refused the same way.

1. If the newest row is a `REVOKE`, the server returns it, whatever its version. A withdrawal counts for the account in both clients.
2. Otherwise the server returns the newest `AGREE` of the requested version (missing = default) that comes after the last withdrawal.
3. If there is none, the server returns the newest row, as before. The client sees another version and asks again.

If no accepted versions are configured for the document, the server reads exactly as it did before (newest row).

**Server checks** (roam location upload, presence, roam share and the other roam geometry writes) pass when the newest roam-location row
is an `AGREE` of the default version or of an accepted version. They stop at a newer `REVOKE`. The
`expectedRequestId` compare-and-set on location consent is unchanged: it still compares with the newest row.

A person who agreed to v2.1 in the mini-program and v2.2 in the app is asked in neither client.

## What the app has to send

- Send `docVersion` with the version the app showed, on every `consents` and `consents/latest` call for
  `privacy_policy` and `user_service_agreement`.
- Compare the `docVersion` in the answer with the app's own version. If they differ, or `eventType` is `REVOKE`, ask the user.
- For a location `AGREE`, send `expectedRequestId` = `requestId` of the row from your last `latest` call, as the mini-program does.
  A `409` means the state changed: read `latest` again and ask the user again.
- On `DOC_VERSION_UNKNOWN`, the server does not know the app's version yet. Do not show consent as saved.

## Release order

1. Deploy the server with the new version in `accepted-versions`, for example `privacy_policy: [v2.2]`. Leave `doc-versions` as it is.
   Nothing changes for the mini-program.
2. Release the app that sends `docVersion: v2.2`.

To undo: remove the app version from `accepted-versions`, or release the server without this change. Rows that are already stored stay.
Roam checks then refuse an account whose newest location row is an app-version `AGREE`, until the person agrees again in a client whose version is valid.
