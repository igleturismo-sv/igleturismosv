import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_STARTER_TOURS } from '../data/defaultTours';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_FUND_CONFIG,
  DEFAULT_SITE_CONFIG,
  type AdminRecord,
  type FundConfig,
  type GroupInquiry,
  type PaymentMethod,
  type Reservation,
  type ReservationStatus,
  type ScheduledTrip,
  type ScheduledTripInput,
  type SiteConfig,
  type Tour,
  type TourInput,
  type UserProfile,
} from '../types';

export const ROOT_ADMIN_EMAIL = 'igleturismo@gmail.com';

function sanitizeId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.slice(0, 128) || `id_${Date.now()}`;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.emailMax);
}

export function isRootAdminUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return normalizeEmail(user.email) === ROOT_ADMIN_EMAIL;
}

export function sanitizeTourInput(input: TourInput): TourInput {
  const maxCap = Math.max(1, Math.min(100, Math.floor(Number(input.maxCapacity) || 1)));
  const spots = Math.max(0, Math.min(maxCap, Math.floor(Number(input.spotsAvailable) || 0)));
  const price = Math.max(1, Math.min(5000, Number(Number(input.priceUsd).toFixed(2)) || 1));

  const highlights = input.highlights
    .map((h) => h.trim().slice(0, BLUEPRINT_LIMITS.itemTextMax))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.highlightsMaxItems);

  const includes = input.includes
    .map((inc) => inc.trim().slice(0, BLUEPRINT_LIMITS.itemTextMax))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.includesMaxItems);

  return {
    title: input.title.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
    subtitle: input.subtitle.trim().slice(0, BLUEPRINT_LIMITS.subtitleMax),
    region: input.region,
    department: input.department.trim().slice(0, BLUEPRINT_LIMITS.departmentMax),
    category: input.category,
    description: input.description.trim().slice(0, BLUEPRINT_LIMITS.descriptionMax),
    duration: input.duration.trim().slice(0, BLUEPRINT_LIMITS.durationMax),
    departurePoint: input.departurePoint.trim().slice(0, BLUEPRINT_LIMITS.departurePointMax),
    priceUsd: price,
    maxCapacity: maxCap,
    spotsAvailable: spots,
    nextDepartureDate: BLUEPRINT_LIMITS.datePattern.test(input.nextDepartureDate)
      ? input.nextDepartureDate
      : '2026-12-20',
    difficulty: input.difficulty,
    imageUrl: input.imageUrl.trim().slice(0, 300),
    highlights: highlights.length > 0 ? highlights : ['Recorrido guiado por el destino'],
    includes: includes.length > 0 ? includes : ['Transporte turístico y guía local'],
    isActive: Boolean(input.isActive),
    featured: Boolean(input.featured),
  };
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  const emailLower = normalizeEmail(user.email);
  if (emailLower === ROOT_ADMIN_EMAIL) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', emailLower));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function syncUserProfile(user: User): Promise<UserProfile | null> {
  if (!user.emailVerified) return null;
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profilePayload = {
      uid: user.uid,
      displayName: (user.displayName || 'Viajero Igle Turismo').trim().slice(0, 100),
      email: (user.email || 'viajero@igleturismo.sv').trim().slice(0, 120),
      phone: '',
      role: 'customer' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, profilePayload);
    return {
      uid: profilePayload.uid,
      displayName: profilePayload.displayName,
      email: profilePayload.email,
      phone: profilePayload.phone,
      role: profilePayload.role,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchActiveTours(): Promise<Tour[]> {
  const path = 'tours';
  try {
    const q = query(collection(db, path), where('isActive', '==', true), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tour, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllToursAdmin(): Promise<Tour[]> {
  const path = 'tours';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tour, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedStarterToursAdmin(): Promise<void> {
  const path = 'tours';
  try {
    const batch = writeBatch(db);
    for (const tour of DEFAULT_STARTER_TOURS) {
      const { id, ...rest } = tour;
      const sanitized = sanitizeTourInput(rest);
      const ref = doc(db, path, sanitizeId(id));
      batch.set(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createTourAdmin(input: TourInput): Promise<string> {
  const tourId = generateId('tour');
  const path = `tours/${tourId}`;
  try {
    const sanitized = sanitizeTourInput(input);
    await setDoc(doc(db, 'tours', tourId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tourId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTourAdmin(tourId: string, input: TourInput): Promise<void> {
  const cleanId = sanitizeId(tourId);
  const path = `tours/${cleanId}`;
  try {
    const sanitized = sanitizeTourInput(input);
    await updateDoc(doc(db, 'tours', cleanId), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTourAdmin(tourId: string): Promise<void> {
  const cleanId = sanitizeId(tourId);
  const path = `tours/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'tours', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createReservation(params: {
  userId: string;
  tourId: string;
  tourTitle: string;
  tourDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  guests: number;
  unitPriceUsd: number;
  totalUsd: number;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  cardLast4: string;
  specialRequests: string;
  initialStatus?: 'paid' | 'pending';
}): Promise<string> {
  const reservationId = generateId('res');
  const path = `reservations/${reservationId}`;
  const status: ReservationStatus =
    params.initialStatus === 'pending' &&
    (params.paymentMethod === 'transfer' || params.paymentMethod === 'cubo')
      ? 'pending'
      : 'paid';
  try {
    await setDoc(doc(db, 'reservations', reservationId), {
      userId: sanitizeId(params.userId),
      tourId: sanitizeId(params.tourId),
      tourTitle: params.tourTitle.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
      tourDate: params.tourDate,
      customerName: params.customerName.trim().slice(0, BLUEPRINT_LIMITS.customerNameMax),
      customerEmail: params.customerEmail.trim().slice(0, BLUEPRINT_LIMITS.emailMax),
      customerPhone: params.customerPhone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
      guests: Math.max(1, Math.min(20, Math.floor(params.guests))),
      unitPriceUsd: Number(params.unitPriceUsd),
      totalUsd: Number(params.totalUsd),
      paymentMethod: params.paymentMethod,
      paymentReference: params.paymentReference.trim().slice(0, 64),
      cardLast4: params.cardLast4.trim().slice(0, 4),
      status,
      specialRequests: params.specialRequests.trim().slice(0, BLUEPRINT_LIMITS.specialRequestsMax),
      adminNotes: '',
      whatsappContacted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reservationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserReservations(userId: string): Promise<Reservation[]> {
  const path = 'reservations';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reservation, 'id'>) }));
  } catch {
    try {
      const qFallback = query(collection(db, path), where('userId', '==', userId), limit(50));
      const snapshot = await getDocs(qFallback);
      const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reservation, 'id'>) }));
      return list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

export async function fetchAllReservationsAdmin(): Promise<Reservation[]> {
  const path = 'reservations';
  try {
    const q = query(collection(db, path), limit(150));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reservation, 'id'>) }));
    return list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cancelOwnReservation(reservationId: string): Promise<void> {
  const cleanId = sanitizeId(reservationId);
  const path = `reservations/${cleanId}`;
  try {
    await updateDoc(doc(db, 'reservations', cleanId), {
      status: 'cancelled' as ReservationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReservationAdmin(
  reservationId: string,
  status: ReservationStatus,
  adminNotes: string,
): Promise<void> {
  const cleanId = sanitizeId(reservationId);
  const path = `reservations/${cleanId}`;
  try {
    await updateDoc(doc(db, 'reservations', cleanId), {
      status,
      adminNotes: adminNotes.trim().slice(0, BLUEPRINT_LIMITS.adminNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markReservationContactedAdmin(
  reservationId: string,
  whatsappContacted = true,
): Promise<void> {
  const cleanId = sanitizeId(reservationId);
  const path = `reservations/${cleanId}`;
  try {
    await updateDoc(doc(db, 'reservations', cleanId), {
      whatsappContacted: Boolean(whatsappContacted),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReservationAdmin(reservationId: string): Promise<void> {
  const cleanId = sanitizeId(reservationId);
  const path = `reservations/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'reservations', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteClientReservationsAdmin(reservationIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(reservationIds.map((id) => sanitizeId(id)).filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const path = 'reservations';
  try {
    for (let i = 0; i < uniqueIds.length; i += 450) {
      const chunk = uniqueIds.slice(i, i + 450);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'reservations', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createGroupInquiry(params: {
  userId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  preferredRoute: string;
  groupSize: number;
  preferredDate: string;
  message: string;
}): Promise<string> {
  const inquiryId = generateId('inq');
  const path = `inquiries/${inquiryId}`;
  try {
    await setDoc(doc(db, 'inquiries', inquiryId), {
      userId: sanitizeId(params.userId),
      contactName: params.contactName.trim().slice(0, BLUEPRINT_LIMITS.customerNameMax),
      contactEmail: params.contactEmail.trim().slice(0, BLUEPRINT_LIMITS.emailMax),
      contactPhone: params.contactPhone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
      preferredRoute: params.preferredRoute.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
      groupSize: Math.max(2, Math.min(200, Math.floor(params.groupSize))),
      preferredDate: params.preferredDate,
      message: params.message.trim().slice(0, BLUEPRINT_LIMITS.inquiryMessageMax),
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inquiryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllInquiriesAdmin(): Promise<GroupInquiry[]> {
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupInquiry, 'id'>) }));
    return list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateInquiryStatusAdmin(
  inquiryId: string,
  status: 'new' | 'contacted' | 'closed',
): Promise<void> {
  const cleanId = sanitizeId(inquiryId);
  const path = `inquiries/${cleanId}`;
  try {
    await updateDoc(doc(db, 'inquiries', cleanId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminsList(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminEmail(params: {
  email: string;
  grantedByEmail: string;
}): Promise<void> {
  const cleanEmail = normalizeEmail(params.email);
  if (!BLUEPRINT_LIMITS.emailPattern.test(cleanEmail)) {
    throw new Error('Ingresa un correo electrónico válido en formato usuario@dominio.com.');
  }
  if (cleanEmail === ROOT_ADMIN_EMAIL) {
    throw new Error('igleturismo@gmail.com ya es el administrador principal.');
  }
  const path = `admins/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'admins', cleanEmail), {
      email: cleanEmail,
      grantedBy: normalizeEmail(params.grantedByEmail),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminEmail(email: string): Promise<void> {
  const cleanEmail = normalizeEmail(email);
  const path = `admins/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Agenda (Scheduled Trips) ---

export async function fetchScheduledTripsAdmin(): Promise<ScheduledTrip[]> {
  const path = 'scheduledTrips';
  try {
    const q = query(collection(db, path), limit(200));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ScheduledTrip, 'id'>),
    }));
    return list.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicScheduledTrips(): Promise<ScheduledTrip[]> {
  const path = 'scheduledTrips';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(60));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ScheduledTrip, 'id'>),
    }));
    return list.sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

export async function createScheduledTripAdmin(input: ScheduledTripInput): Promise<string> {
  const tripId = generateId('trip');
  const path = `scheduledTrips/${tripId}`;
  try {
    await setDoc(doc(db, 'scheduledTrips', tripId), {
      tourId: sanitizeId(input.tourId || 'custom_route'),
      tourTitle: input.tourTitle.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
      date: input.date,
      departureTime: input.departureTime.trim().slice(0, 20),
      departurePoint: input.departurePoint.trim().slice(0, BLUEPRINT_LIMITS.departurePointMax),
      capacity: Math.max(1, Math.min(200, Math.floor(Number(input.capacity) || 20))),
      status: input.status,
      notes: input.notes.trim().slice(0, 400),
      isPublic: Boolean(input.isPublic),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tripId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateScheduledTripAdmin(
  tripId: string,
  input: ScheduledTripInput,
): Promise<void> {
  const cleanId = sanitizeId(tripId);
  const path = `scheduledTrips/${cleanId}`;
  try {
    await updateDoc(doc(db, 'scheduledTrips', cleanId), {
      tourId: sanitizeId(input.tourId || 'custom_route'),
      tourTitle: input.tourTitle.trim().slice(0, BLUEPRINT_LIMITS.titleMax),
      date: input.date,
      departureTime: input.departureTime.trim().slice(0, 20),
      departurePoint: input.departurePoint.trim().slice(0, BLUEPRINT_LIMITS.departurePointMax),
      capacity: Math.max(1, Math.min(200, Math.floor(Number(input.capacity) || 20))),
      status: input.status,
      notes: input.notes.trim().slice(0, 400),
      isPublic: Boolean(input.isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteScheduledTripAdmin(tripId: string): Promise<void> {
  const cleanId = sanitizeId(tripId);
  const path = `scheduledTrips/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'scheduledTrips', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Fondo General ---

export async function fetchFundConfigAdmin(): Promise<FundConfig> {
  const path = 'fundConfig/general';
  try {
    const snap = await getDoc(doc(db, 'fundConfig', 'general'));
    if (snap.exists()) {
      return snap.data() as FundConfig;
    }
    return DEFAULT_FUND_CONFIG;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFundConfigAdmin(config: FundConfig): Promise<void> {
  const sum =
    Number(config.transportPct) +
    Number(config.viaticosPct) +
    Number(config.danielAnayaPct) +
    Number(config.kevinHernandezPct) +
    Number(config.ahorroGeneralPct);
  if (Math.abs(sum - 100) > 0.01) {
    throw new Error('La suma de los porcentajes debe ser exactamente 100%.');
  }
  const path = 'fundConfig/general';
  try {
    await setDoc(doc(db, 'fundConfig', 'general'), {
      transportPct: Number(config.transportPct),
      viaticosPct: Number(config.viaticosPct),
      danielAnayaPct: Number(config.danielAnayaPct),
      kevinHernandezPct: Number(config.kevinHernandezPct),
      ahorroGeneralPct: Number(config.ahorroGeneralPct),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Web Pública Editable ---

export async function fetchPublicSiteConfig(): Promise<SiteConfig> {
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'public'));
    if (snap.exists()) {
      return { ...DEFAULT_SITE_CONFIG, ...(snap.data() as Partial<SiteConfig>) };
    }
    return DEFAULT_SITE_CONFIG;
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

export async function savePublicSiteConfigAdmin(config: SiteConfig): Promise<void> {
  const path = 'siteConfig/public';
  const cleanThemeId = (config.themeId || 'default')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .slice(0, 40) || 'default';
  try {
    await setDoc(doc(db, 'siteConfig', 'public'), {
      heroKicker: config.heroKicker.trim().slice(0, 100),
      heroTitle: config.heroTitle.trim().slice(0, 160),
      heroSubtitle: config.heroSubtitle.trim().slice(0, 320),
      heroCtaLabel: config.heroCtaLabel.trim().slice(0, 50),
      heroImageUrl: config.heroImageUrl.trim().slice(0, 300),
      themeId: cleanThemeId,
      announcementEnabled: Boolean(config.announcementEnabled),
      announcementText: config.announcementText.trim().slice(0, 200),
      contactPhone: config.contactPhone.trim().slice(0, 30),
      contactEmail: config.contactEmail.trim().slice(0, 120),
      youtubeUrl: config.youtubeUrl.trim().slice(0, 240),
      facebookUrl: config.facebookUrl.trim().slice(0, 240),
      footerTagline: config.footerTagline.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
