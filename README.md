# Relay — Full Standalone Community Platform

Relay is a **fully interactive static HTML, CSS, and JavaScript build** of the supplied community-server specification. It runs without a framework, package manager, build step, or external CSS dependency, and is ready to upload to a GitHub repository.

> **Use the ZIP or place all five files together in one folder.** Do not open an attached source file from a document preview: `index.html` must sit beside `styles.css`, `script.js`, and `words.json`.

## Project files

| File | Role |
|---|---|
| `index.html` | Complete semantic interface: dashboard, discover, create, space chat, inbox, and moderation center. |
| `styles.css` | Self-contained responsive styling. It is linked directly as `./styles.css?v=full-20260811` and has no font framework or remote stylesheet dependency. |
| `script.js` | Complete browser-side data model, interactions, local persistence, filtering, escalation, requests, bans, channels, chat, inbox, and site-admin actions. |
| `words.json` | Supplied filtering list. The public-message filter loads all terms from this file. |
| `README.md` | Setup, feature coverage, and security boundary. |

## Run it correctly

The CSS will load when `index.html` and `styles.css` are in the same folder. The moderation list requires a web server because browsers intentionally block `fetch()` from a `file://` page.

```bash
cd server-space-standalone
python3 -m http.server 8000
```

Open `http://localhost:8000`. For GitHub Pages, upload the project files to the repository root, then choose **Settings → Pages → Deploy from a branch → / (root)**.

## What is fully functional in this static build

| Area | Included behavior |
|---|---|
| Local accounts | Four switchable local accounts model an owner, adult members, and under-18 members. Their data is persisted per browser. |
| Dashboard and discovery | Joined-space dashboard, search, access filters, public joins, private requests, friend-key entry, adult-only marker, banned state, and prohibited state. |
| Space creation | Name, description, topic, access type, join key, adult marker, and community rule. Created spaces open immediately and persist in `localStorage`. |
| Space management | Channels, chat, members, request acceptance/denial, ten-word minimum ban reason, ban revocation, and ownership controls. |
| Moderation | `words.json` masking, additional local anti-bullying checks, per-space message tags, owner-exemption audit records, minor timeouts, spam-wall detection, account warnings, escalating locks, and deletion state. |
| Site administration | Space prohibition/restoration, member notices, disabled joining/chatting during review, event log, and moderation counters. |
| Direct messages | Local direct-message sending with a lighter sensitive-language and anti-bullying filter. |
| Responsive UI | Desktop sidebar and mobile bottom navigation, with no CSS framework or build tool required. |

## Verified before delivery

The rebuilt CSS was loaded directly from the project folder and rendered successfully in the browser. The full build was also checked for JavaScript syntax and browser-console errors. I exercised discover navigation, a private request, normal space chat, filtering and masking using the supplied list, event-log persistence, owner-exemption records, moderation controls, and complete space creation. The test-created local content is stored in the browser used for verification, not embedded in the source files.

## The non-negotiable backend boundary

A static GitHub Pages website cannot securely provide cross-device multi-user data or enforce moderation against someone who edits browser code. The local build correctly implements the **complete user-facing flows and rule logic**, but the following production features require a secure server or managed backend:

| Production requirement | Why static files alone are insufficient |
|---|---|
| Google sign-in and account age | OAuth tokens and age claims must be verified server-side; a browser-only age flag is not trustworthy. |
| Unique usernames across the public site | `localStorage` only exists in one browser and cannot coordinate global uniqueness. |
| Persistent servers, membership, requests, bans, and inbox | Public data must live in a database shared by all accounts and devices. |
| Real-time chat and online counts | Requires a network service such as WebSockets or a managed real-time database. |
| Enforceable locks, bans, adult-space eligibility, and owner permissions | Client-side JavaScript can be modified, so security decisions must be checked on every server request. |
| Reliable moderation logs and account deletion | Records must be server-controlled, permissioned, and retained according to a defined policy. |

For a real public launch, keep this front end and add a backend before accepting users. Do not hard-code a privileged email address or moderation exemption in public JavaScript; assign owner and moderator roles in server-controlled data with an audit trail.

## Reset local testing data

Use **Moderation → Reset local data**. This clears only this browser's Relay state and restores the starter local accounts and spaces.
