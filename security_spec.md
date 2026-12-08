# Security Specification — Lost & Found Detective

## 1. Data Invariants
- A `users/{uid}` document can only be created by the verified authenticated user (`request.auth.uid == userId`) with non-privileged initial role `student` or `staff` (never self-assigned `admin`).
- A `lostReports/{reportId}` document must have `ownerUid == request.auth.uid`, valid category enum, bounded title/description lengths, and server timestamp `createdAt == request.time`.
- A `foundItems/{itemId}` public listing must never contain `hiddenAttributes` or sensitive IDs/PII. Hidden attributes live strictly in `foundItems/{itemId}/private/{secretId}` (or server-only store), unreadable by non-admin clients.
- `matches/{matchId}` can only be read by the involved `claimantUid`, `finderUid`, or an `admin`.
- `notifications/{notificationId}` can only be read or marked read by `toUid == request.auth.uid` (cannot mutate `toUid`, `type`, `message`, or `createdAt`).
- Terminal states (`returned`, `closed`, `handed_over`) cannot be reverted by non-admin users.

## 2. Adversarial Payloads (Dirty Dozen)
1. Unauthenticated read on `/lostReports/r1` -> `PERMISSION_DENIED`
2. Unverified email user attempting create on `/lostReports/r1` -> `PERMISSION_DENIED`
3. User A creating `/users/userA` with `role: "admin"` -> `PERMISSION_DENIED`
4. User A updating `/users/userA` to escalate `role: "admin"` -> `PERMISSION_DENIED`
5. User A reading User B's `/users/userB` PII -> `PERMISSION_DENIED`
6. Shadow field injection `{ ...validLostReport, isVerified: true }` -> `PERMISSION_DENIED`
7. Identity spoofing `{ ...validLostReport, ownerUid: "victimUid" }` -> `PERMISSION_DENIED`
8. Oversized ID poisoning `/lostReports/<1500-char-id>` -> `PERMISSION_DENIED`
9. Reading `/foundItems/f1/private/secrets` as non-admin claimant -> `PERMISSION_DENIED`
10. Unscoped `list` query on `/notifications` for another user's UID -> `PERMISSION_DENIED`
11. Mutating `message` or `toUid` on `/notifications/n1` while marking `read: true` -> `PERMISSION_DENIED`
12. Reopening a closed `/lostReports/r1` (`status: "closed"` -> `"open"`) as non-admin -> `PERMISSION_DENIED`
