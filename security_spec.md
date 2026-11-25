# iTask Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Workspace Master Gate**: Every task, project, comment, activity, notification, and reminder belongs to a valid `/workspaces/{workspaceId}` and requires active membership at `/workspaces/{workspaceId}/members/{uid}`. Membership revocation synchronously revokes sub-resource access.
2. **PII Isolation**: User email addresses and private preferences reside strictly in `/users/{userId}/private/{docId}` readable only by the owner (`request.auth.uid == userId`) or a verified admin. Public profiles at `/users/{userId}` contain zero PII.
3. **Identity & Creator Integrity**: On document creation, `ownerId`, `createdBy`, `authorId`, `actorId`, `senderUid`, and `userId` must equal `request.auth.uid`. Users cannot forge authorship or self-assign global admin status.
4. **Temporal & Immutability Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on updates. `updatedAt` must equal `request.time` on updates. `createdBy` and `workspaceId` are immutable.
5. **Terminal State Locking**: Once a task reaches `Cancelled`, only a workspace admin or the task creator can reopen it; regular assignees cannot mutate cancelled tasks.
6. **Bounded Payloads & Strict Schemas**: Every string has an explicit `.size()` ceiling matching `firebase-blueprint.json`; every array (`memberUids`, `subtasks`, `attachments`, `reminders`, `mentions`) has a strict `.size() <= MAX` bound and element-type check; shadow keys are rejected by `hasOnly()`.
7. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` directly against `request.auth.uid` with zero `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Operation | Expected Result |
|---|---|---|---|---|
| 1 | Shadow Field Injection | `/workspaces/ws1/tasks/t1` | Create task with extra `isAdmin: true` ghost key | `PERMISSION_DENIED` |
| 2 | Identity Spoofing | `/workspaces/ws1/tasks/t1` | Create task with `createdBy: "victim_uid"` while signed in as `attacker_uid` | `PERMISSION_DENIED` |
| 3 | Unverified Admin Email Spoof | `/users/victim/private/profile` | Read with `email: "ingrain.mumbai@gmail.com"`, `email_verified: false` | `PERMISSION_DENIED` |
| 4 | PII Cross-User Read | `/users/victim/private/profile` | Authenticated non-owner reads another user's private profile | `PERMISSION_DENIED` |
| 5 | Path ID Poisoning | `/workspaces/ws1/tasks/<200-char-invalid-id!>` | Create/Get with invalid characters or >128 char document ID | `PERMISSION_DENIED` |
| 6 | Resource Exhaustion (1MB Title) | `/workspaces/ws1/tasks/t1` | Create task with 10,000-character `title` (>200 maxLength) | `PERMISSION_DENIED` |
| 7 | Client Timestamp Forgery | `/workspaces/ws1/tasks/t1` | Create task with backdated `createdAt` != `request.time` | `PERMISSION_DENIED` |
| 8 | Privilege Escalation on Member Role | `/workspaces/ws1/members/attacker` | Non-admin updates own `role` from `"member"` to `"admin"` | `PERMISSION_DENIED` |
| 9 | Value Poisoning on Whitelisted Key | `/workspaces/ws1/tasks/t1` | Assignee updates `status` to `12345` (number) or `"HackedStatus"` | `PERMISSION_DENIED` |
| 10 | Immutable Field Tampering | `/workspaces/ws1/tasks/t1` | Update task changing `createdBy` or `workspaceId` | `PERMISSION_DENIED` |
| 11 | Orphaned Sub-resource Write | `/workspaces/nonexistent/tasks/t1` | Create task under non-existent workspace | `PERMISSION_DENIED` |
| 12 | Activity Log Tampering | `/workspaces/ws1/tasks/t1/activities/a1` | Update or delete an immutable activity audit record | `PERMISSION_DENIED` |
