# StreamFlix Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths default to `allow read, write: if false`.
2. **Verified Identity**: Write operations and private reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **Catalog Permanence & Admin Write Gate**: Only verified admins (`isAdmin()`) may create, update, or delete `/titles/{titleId}`, `/banners/{bannerId}`, `/discountCodes/{codeId}`, `/admins/{adminUid}`, and `/auditLogs/{logId}`. Published titles (`status == 'published'`) are readable; draft/archived titles require `isAdmin()`.
4. **PII Isolation**: `/users/{userId}` stores only non-PII public profile fields (`uid`, `displayName`, `language`). PII (`email`, `phone`, subscription status) lives exclusively in `/users/{userId}/private/{docId}` readable only by `isOwner(userId) || isAdmin()`.
5. **Identity Integrity & Immutability**: Document `uid`/`userId` on user records and support tickets must equal `request.auth.uid` on create and remain unchanged on update. `createdAt` and `updatedAt` are strictly validated against `request.time`.
6. **Terminal State Locking**: Once a `/supportTickets/{ticketId}` document reaches `status == 'resolved'`, non-admin users cannot mutate it (`|| isAdmin()` escape hatch preserved).
7. **Audit Log Immutability**: `/auditLogs/{logId}` allows admin creation only and forbids updates or deletes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Title**: Creating `/titles/t-bad` with extra ghost field `shadowAdmin: true` -> DENIED (`hasOnly` check).
2. **Oversized ID Poisoning**: Creating `/titles/AAAA...` (300 chars) or `/titles/bad$id` -> DENIED (`isValidId`).
3. **Unverified Email Spoof**: Request with `request.auth.token.email == 'biiroasadi804@gmail.com'` and `email_verified == false` -> DENIED (`isVerifiedEmail()`).
4. **Non-Admin Title Mutation**: Customer attempting `update` on `/titles/sf-101` (`isFree: true`) -> DENIED (`isAdmin()`).
5. **PII Cross-User Read**: Customer A attempting `get` on `/users/customerB/private/info` -> DENIED (`isOwner || isAdmin`).
6. **Self-Privilege Escalation**: Customer creating `/admins/{ownUid}` -> DENIED (`isAdmin()`).
7. **Client Timestamp Tampering**: Creating ticket with `createdAt` in the past instead of `request.time` -> DENIED (`incoming().createdAt == request.time`).
8. **Ticket Identity Spoofing**: Customer A creating `/supportTickets/tk-1` with `userId: 'customerB'` -> DENIED (`incoming().userId == request.auth.uid`).
9. **Terminal Ticket Reopening by User**: Non-admin updating resolved ticket back to `'open'` -> DENIED (`existing().status != 'resolved'`).
10. **Blanket Query Scraping**: Querying `/supportTickets` without owner/admin restriction -> DENIED (`allow list` evaluates `resource.data.userId == request.auth.uid`).
11. **Array Type/Size Poisoning**: Submitting `tags` array with > 20 items or non-string first element -> DENIED (`tags.size() > 0 && tags.size() <= 20 && tags[0] is string`).
12. **Audit Log Deletion/Edit**: Admin or customer attempting `delete` or `update` on `/auditLogs/log-1` -> DENIED (`allow update, delete: if false`).
