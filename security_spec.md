# FikraLab Security Specification

## Data Invariants
1. User profiles (`/users/{userId}`) contain PII (email) and are readable only by the owner or a verified admin (`fikralab1337@gmail.com` or `/admins/{uid}`). Owner-written session fields (`lastPlatform`, `isOnline`, `lastSeenAt`, `loginCount`, `lastToolId`, `toolUsage`) are strictly bounded and type-checked, while `role` and `disabled` are immutable by non-admins.
2. Ordinary users cannot escalate `role` to `admin` or toggle `disabled` on their own profile.
3. Clients (`/clients/{clientId}`), reusable items (`/itemLibrary/{itemId}`), quotes (`/quotes/{quoteId}`), invoices (`/invoices/{invoiceId}`), and payments (`/payments/{paymentId}`) are strictly scoped to `ownerId == request.auth.uid` on get, list, create, update, and delete. Payments require `exists()` and matching `ownerId` on the parent `/invoices/{invoiceId}` document at creation time.
4. Quote and invoice arrays are strictly bounded (`items.size() <= 100`, `attachments.size() <= 3`).
5. Tool visibility catalog (`/tools/{toolId}`) is readable by authenticated users and writable only by verified admins.
6. All timestamps (`createdAt`, `updatedAt`) are enforced server-side against `request.time`.
7. Firebase Storage attachments are scoped to `users/{userId}/...` with a 10 MB cap per attachment and 5 MB image cap for branding logos.
8. Dynamic QR Codes (`/dynamicQrs/{qrId}`) allow public `get` ONLY for active single documents (`active == true`) without exposing owner PII, while `list`, `create`, `update`, and `delete` are strictly scoped to `ownerId == request.auth.uid` with bounded logo/field sizes (`fields.keys().size() <= 120`, `socialCustomLinks.size() <= 15`) and immutable `ownerId` and `createdAt`.
9. Factoring Deals (`/factoringDeals/{dealId}`) are strictly scoped to `ownerId == request.auth.uid` on get, list, create, update, and delete with server timestamp checks, immutable `ownerId` and `createdAt`, explicit `affectedKeys().hasOnly(...)`, bounded numeric ranges, and `sourceInvoiceIds.size() <= 20`.
10. System Maintenance Configuration (`/systemConfig/maintenance`) allows single-document `get` (non-PII global status), prohibits `list` and `delete`, and restricts `create` / `update` strictly to verified admins with bounded text lengths and server timestamps.
11. Authentication Access Gate (`isVerified()`): every authenticated Firestore and Storage read, query, and mutation requires `request.auth.token.email_verified == true` AND either official Google OAuth (`sign_in_provider == 'google.com'`) or an official `@gmail.com` address (`isGmailEmail()`). User creation additionally enforces `incoming().email.lower() == request.auth.token.email.lower()`.

## Adversarial Test Payloads ("Dirty Dozen")
1. Unverified email admin spoof (`email: fikralab1337@gmail.com`, `email_verified: false`).
2. Self-assigned admin role on `/users/{uid}` creation (`role: "admin"` by non-admin).
3. Privilege escalation update on `/users/{uid}` modifying `role` or `disabled`.
4. Shadow/ghost field injection (`isSuperUser: true`) on `/clients/{id}`, `/quotes/{id}`, `/factoringDeals/{id}`, or `/dynamicQrs/{id}`.
5. Cross-user client or factoring deal read (`get` on `/clients/{otherId}` or `/factoringDeals/{otherId}`).
6. Cross-user quote or dynamic QR `list` without `where('ownerId', '==', uid)`.
7. Ownership hijack (`ownerId: "victim-uid"`) during quote, factoring deal, or dynamic QR creation.
8. Immutable `ownerId` mutation during quote, factoring deal, or dynamic QR update.
9. Backdated `createdAt` or forged `updatedAt` not equal to `request.time`.
10. Oversized ID injection (`1500` chars) into document path ID.
11. Unbounded attachments array (`4` items > max `3`) in `/quotes/{id}`, oversized `sourceInvoiceIds` (`> 20`) in `/factoringDeals/{id}`, or oversized logo (`> 250KB`) in `/dynamicQrs/{id}`.
12. Ordinary user toggling tool visibility in `/tools/quote-builder`, unauthenticated user reading a paused (`active: false`) `/dynamicQrs/{id}`, or unverified / non-Gmail password user (`email_verified: false` or `sign_in_provider: 'password'` with `@outlook.com`) reading `/users/{uid}` or `/quotes`.

