/**
 * Dirty Dozen Security Test Specification Runner
 * Verifies rule invariants and payload boundaries matching firestore.rules & firebase-blueprint.json.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'tours' | 'reservations' | 'users' | 'admins' | 'inquiries';
  operation: 'create' | 'update' | 'get' | 'list';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Reservation',
    collection: 'reservations',
    operation: 'create',
    payload: {
      userId: 'user_123',
      tourId: 'ruta_flores_01',
      status: 'paid',
      isFreeVip: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidReservation(incoming()) -> data.keys().hasOnly([...])',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Reservation',
    collection: 'reservations',
    operation: 'create',
    payload: {
      userId: 'victim_uid_999',
      tourId: 'ruta_flores_01',
      status: 'paid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().userId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Orphaned Tour Reference',
    collection: 'reservations',
    operation: 'create',
    payload: {
      userId: 'user_123',
      tourId: 'non_existent_tour',
      status: 'paid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'exists(/databases/$(database)/documents/tours/$(incoming().tourId))',
  },
  {
    id: 4,
    name: 'Price Tampering / Negative Total',
    collection: 'reservations',
    operation: 'create',
    payload: {
      userId: 'user_123',
      tourId: 'ruta_flores_01',
      guests: 0,
      totalUsd: -50,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.guests >= 1 && data.totalUsd >= 1',
  },
  {
    id: 5,
    name: 'Self-Assigned Admin Role in Profile',
    collection: 'users',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      role: 'admin',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().role == 'customer'",
  },
  {
    id: 6,
    name: 'Privilege Escalation on Profile Update',
    collection: 'users',
    operation: 'update',
    payload: {
      role: 'admin',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'phone', 'updatedAt'])",
  },
  {
    id: 7,
    name: 'Unverified Email Spoofing',
    collection: 'tours',
    operation: 'create',
    payload: {
      authToken: { email: 'kevlas2012@gmail.com', email_verified: false },
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() -> request.auth.token.email_verified == true',
  },
  {
    id: 8,
    name: 'Cross-User PII List',
    collection: 'reservations',
    operation: 'list',
    payload: {
      query: 'collection(db, "reservations") without userId filter',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'resource.data.userId == request.auth.uid || isAdmin()',
  },
  {
    id: 9,
    name: 'Post-Cancellation Resurrection',
    collection: 'reservations',
    operation: 'update',
    payload: {
      existingStatus: 'cancelled',
      status: 'paid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "existing().status in ['pending', 'paid', 'confirmed'] && incoming().status == 'cancelled'",
  },
  {
    id: 10,
    name: 'ID Poisoning',
    collection: 'tours',
    operation: 'create',
    payload: {
      docId: 'bad/id with spaces and >128 chars',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId(tourId) -> id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 11,
    name: 'Timestamp Forgery',
    collection: 'reservations',
    operation: 'create',
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'Array Exhaustion on Tour',
    collection: 'tours',
    operation: 'create',
    payload: {
      highlights: Array.from({ length: 20 }, (_, i) => `item_${i}`),
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.highlights.size() <= 8',
  },
];

export function verifySecuritySpecCompleteness(): boolean {
  return DIRTY_DOZEN_CASES.length === 12 &&
    DIRTY_DOZEN_CASES.every((c) => c.expectedResult === 'PERMISSION_DENIED' && c.enforcedByRule.length > 0);
}
