# Security Specification — Igle Turismo

## 1. Data Invariants
1. **Root Admin & Delegated Admin Emails**: Only `igleturismo@gmail.com` (`email_verified == true`) holds root admin status and may authorize or revoke additional admin emails in `/admins/{adminEmail}`. Authorized admin emails receive full operational access to tours, agenda, reservations, fund config, and public site config.
2. **Tour Integrity**: Only verified administrators (`isAdmin()`) may create, edit, or delete documents in `/tours/{tourId}`. Public visitors may only read active tours (`isActive == true`).
3. **Reservation Ownership & Parent Verification**: `/reservations/{reservationId}` requires an existing active parent tour, binds `userId == request.auth.uid`, verifies `unitPriceUsd` and `totalUsd`, and isolates PII reads/lists strictly to the owner or admin.
4. **General Fund Protection**: `/fundConfig/{configId}` contains partner distribution percentages (Transporte, Viáticos, Daniel Anaya, Kevin Hernández, Ahorro General) and is strictly readable and writable only by `isAdmin()`, enforcing sum == 100%.
5. **Public Website Config**: `/siteConfig/public` is readable by visitors to render public copy and images, and writable strictly by `isAdmin()`.
6. **Agenda / Scheduled Trips**: `/scheduledTrips/{tripId}` allows admins full CRUD and restricts public reads only to `isPublic == true`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Reservation**: Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Reservation**: Rejected by `incoming().userId == request.auth.uid`.
3. **Orphaned Tour Reference**: Rejected by `exists(/databases/$(database)/documents/tours/$(incoming().tourId))`.
4. **Price Tampering / Negative Total**: Rejected by `unitPriceUsd == tour.priceUsd && totalUsd >= unitPriceUsd * guests - 0.01`.
5. **Non-Root Admin Attempting to Grant Admin Access**: Rejected by `isRootAdmin()` on `/admins/{adminEmail}` create/delete.
6. **Privilege Escalation on Profile Update**: Rejected by `affectedKeys().hasOnly(['displayName', 'phone', 'updatedAt'])`.
7. **Unverified Email Spoofing**: Rejected by `request.auth.token.email_verified == true`.
8. **Cross-User PII List**: Rejected by `resource.data.userId == request.auth.uid || isAdmin()`.
9. **Post-Cancellation Resurrection**: Rejected by `existing().status in ['pending', 'paid', 'confirmed']`.
10. **Fund Distribution Sum Tampering (!= 100%)**: Rejected by `transportPct + viaticosPct + danielAnayaPct + kevinHernandezPct + ahorroGeneralPct == 100`.
11. **Timestamp Forgery**: Rejected by `incoming().createdAt == request.time`.
12. **Public Visitor Attempting Site Config Tampering**: Rejected by `isAdmin()` on `/siteConfig/{configId}` writes.
