# Accounts, Workspace, and Device Approval

Read this reference when changing sign-in, workspace setup, approval, or revocation. [System overview](../ARCHITECTURE.md) · [Product permissions](../PRD.md#6-test-fields-and-permissions)

## Local accounts and sessions

Implemented in `server/Features/Identity/` and `web/src/features/account/`: local registration (username 3–32 letters, digits, `.`, `_`, `-`; password at least 8 characters; case-insensitive unique usernames), password sign-in, "Remember me", sign-out, and a per-account interface language. Passwords are stored only as ASP.NET Core `PasswordHasher` salted hashes in `local_account`. Sessions are cookie-authenticated (`stla-tdm.session`, `HttpOnly`, `SameSite=Strict`) and backed by a `session` table, so a session ends when it is signed out, revoked, or past its server-side lifetime (12 hours, or 30 days with "Remember me"), even if the browser keeps the cookie.

The Data Protection key ring is stored in `data/keys/` and protected with the current Windows user's DPAPI key, so a new package for the same user resumes a remembered session. State-changing `/api` requests must carry the antiforgery token (`X-CSRF-TOKEN`, obtained from `GET /api/session`) and, when an `Origin` header is present, match the local origin. Five consecutive failed sign-ins lock a username for five minutes. Team membership and device approval are checked through the roster described below. Verified on a local Windows build and in CI; AC01 is not accepted yet because it also requires a new-Windows-user and closed-and-reopened-program run on the release package.

## Shared-folder connection

Implemented in `server/Storage/SharedFolder/`, `server/Features/Workspace/`, and `web/src/features/workspace/`. After signing in, a user with no workspace is sent to setup, where they type the team folder as a full Windows path (UNC or drive letter). `SharedPathPolicy` validates it (full path, Windows naming rules on every segment via `WindowsNameRules`, not this computer's own data directory), then `SharedFolderProbe` proves the folder exists and that this Windows user can create, write, rename, and same-volume-move files under `<folder>\.stla-tdm\`; an unreachable folder and a missing write permission return `shared-disconnected` and `shared-permission-denied`, and nothing is saved.

The chosen path is stored in the `workspace` table. `SharedFolderMonitor` runs every check within the 10-second interactive budget (an overrunning check reports disconnected and its late result is dropped by generation), shares one in-flight check among callers, and a background service re-checks every 25–35 seconds. The app bar shows the state (connected, disconnected, read-only, checking, not set up); its dialog shows the path, last-checked and last-connected times, "Check now", and "Change folder". Any signed-in user can currently set the folder; restricting this to administrators arrives with the team roster. Verified on a local Windows build against a local folder and in CI; the company SMB share, permission matrix (AC16), and the IT-confirmed same-volume move are not verified yet.

## Team roster and device approval

Implemented in `server/Features/Team/` and `web/src/features/team/`. The approval roster is `<shared>\.stla-tdm\team\roster.json` (format version 1; members with roles, and device bindings of device ID, local account ID, Windows SID, computer name, and approval state); join requests are one file each in `team\requests\`. A "device" is one Windows user's STLA-TDM profile on one computer (`StorageContext.DeviceId`). The first person to connect a folder with no roster can create the team and becomes its administrator; the roster is created with an exclusive no-overwrite move, so only one creator wins and an existing or damaged roster is never replaced.

Other computers send a join request and wait; an administrator approves it (creating a member, or attaching the computer to an existing member, for example after a computer change), declines it, or later revokes the computer, and the last approved administrator computer cannot be revoked. Roster changes are read-modify-write under an exclusive `roster.lock` (retried for up to 3 s) and replaced atomically, so simultaneous approvals lose nothing. `GET /api/team` reports `noWorkspace`, `noTeam`, `unrequested`, `pending`, `approved`, `rejected`, `revoked`, or `unreachable`; team data endpoints require `approved`, and roster changes require an administrator who can reach the shared drive.

The last verified approval is cached in `team_cache`, so an approved computer keeps working offline (`offline: true`) and learns of a revocation at its next successful check; a computer that was never approved is never treated as approved offline. The Team page lists requests and members, and the app bar shows a Team entry to administrators. Whether a regular member can edit `roster.json` directly is decided by the share's NTFS permissions (AC16), not by the program; the program only offers roster changes to administrators. Verified on a local Windows build against a local folder acting as the share, with several simulated computers, and in CI; AC02 on the company shared drive with two real computers is not run yet.

## Company Shared-Drive Permissions and Deployment Prerequisites

IT confirms the company shared path used by the project. If APOGEE is the name of that path, connect through that shared directory. Standard Windows accounts should access it with integrated identity; the client does not store a separate shared account or write on behalf of users with elevated privileges. The security boundary is defined by the file server configuration; application roles and device approval govern normal client business operations.

| Area | Minimum access convention |
| --- | --- |
| Approval roster | Team clients can read; administrators can write. Devices pending approval need only the permissions required to apply. |
| Request directory | Applicants can submit their own requests; administrators can review and process them. |
| Project control directory, staging area, and published original files | Project members authorized by IT have the permissions needed to run publishing, takeover, and reads; the operations actually executable directly are determined by ACL acceptance results. |

Check the permission matrix with different Windows accounts and record the effective permissions. The current choice suits internal collaboration where approved team members may have shared write permission. If the organization requires that even users with shared write permission can modify official storage only through the program, a controlled-write deployment must be separately approved and then re-reviewed. Recovery drills use a separate test directory; permissions, publish versions, and original-file checksums are verified first, and only then is client publishing enabled.
