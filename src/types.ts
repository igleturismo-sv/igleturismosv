import type { Timestamp } from 'firebase/firestore';

export type TourRegion =
  | 'Occidente'
  | 'Zona Central'
  | 'Zona Paracentral'
  | 'Oriente'
  | 'Zona Norte';

export type TourCategory =
  | 'Volcanes y Lagos'
  | 'Pueblos y Café'
  | 'Cultura e Historia'
  | 'Montaña y Clima Fresco'
  | 'Cascadas y Aventura'
  | 'Ecoturismo';

export type TourDifficulty = 'Fácil' | 'Moderada' | 'Exigente';

export interface Tour {
  id: string;
  title: string;
  subtitle: string;
  region: TourRegion;
  department: string;
  category: TourCategory;
  description: string;
  duration: string;
  departurePoint: string;
  priceUsd: number;
  maxCapacity: number;
  spotsAvailable: number;
  nextDepartureDate: string;
  difficulty: TourDifficulty;
  imageUrl: string;
  highlights: string[];
  includes: string[];
  isActive: boolean;
  featured: boolean;
  isPreviewOnly?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TourInput = Omit<Tour, 'id' | 'createdAt' | 'updatedAt' | 'isPreviewOnly'>;

export type PaymentMethod = 'card' | 'transfer' | 'qr_pago' | 'cubo';

export type ReservationStatus = 'pending' | 'paid' | 'confirmed' | 'cancelled' | 'refunded';

export interface Reservation {
  id: string;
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
  status: ReservationStatus;
  specialRequests: string;
  adminNotes: string;
  whatsappContacted?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminRecord {
  id: string;
  email: string;
  grantedBy: string;
  createdAt?: Timestamp;
}

export type InquiryStatus = 'new' | 'contacted' | 'closed';

export interface GroupInquiry {
  id: string;
  userId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  preferredRoute: string;
  groupSize: number;
  preferredDate: string;
  message: string;
  status: InquiryStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ScheduledTripStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled';

export interface ScheduledTrip {
  id: string;
  tourId: string;
  tourTitle: string;
  date: string;
  departureTime: string;
  departurePoint: string;
  capacity: number;
  status: ScheduledTripStatus;
  notes: string;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ScheduledTripInput = Omit<ScheduledTrip, 'id' | 'createdAt' | 'updatedAt'>;

export interface FundConfig {
  transportPct: number;
  viaticosPct: number;
  danielAnayaPct: number;
  kevinHernandezPct: number;
  ahorroGeneralPct: number;
  updatedAt?: Timestamp;
}

export interface SiteConfig {
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaLabel: string;
  heroImageUrl: string;
  themeId: string;
  announcementEnabled: boolean;
  announcementText: string;
  contactPhone: string;
  contactEmail: string;
  youtubeUrl: string;
  facebookUrl: string;
  footerTagline: string;
  updatedAt?: Timestamp;
}

export interface PaymentAuthorizationResult {
  authorized: boolean;
  paymentReference: string;
  paymentMethod: PaymentMethod;
  cardLast4: string;
  paymentChannelLabel: string;
  totalUsd: number;
  currency: string;
  authorizedAt: string;
}

export const DEFAULT_FUND_CONFIG: FundConfig = {
  transportPct: 30,
  viaticosPct: 15,
  danielAnayaPct: 20,
  kevinHernandezPct: 20,
  ahorroGeneralPct: 15,
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  heroKicker: 'Turismo interno certificado · El Salvador',
  heroTitle: 'Descubre el interior de El Salvador y reserva tu ruta en línea',
  heroSubtitle:
    'Excursiones guiadas hacia volcanes, pueblos cafetaleros, lagos y cascadas con salida puntual, transporte cómodo y pasarela de pago segura.',
  heroCtaLabel: 'Explorar rutas disponibles',
  heroImageUrl: '/src/assets/images/hero_el_salvador_volcano_1796838880715.jpg',
  themeId: 'default',
  announcementEnabled: false,
  announcementText: 'Salidas confirmadas cada fin de semana desde San Salvador y Santa Tecla.',
  contactPhone: '+503 7000-2920',
  contactEmail: 'igleturismo@gmail.com',
  youtubeUrl: 'https://www.youtube.com/@igleturismo2920',
  facebookUrl: 'https://www.facebook.com/profile.php?id=100067622296170',
  footerTagline: 'Rutas turísticas seguras por los 14 departamentos · Pagos en línea',
};

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  emailPattern: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  titleMax: 120,
  subtitleMax: 180,
  departmentMax: 60,
  descriptionMax: 1500,
  durationMax: 60,
  departurePointMax: 140,
  highlightsMaxItems: 8,
  includesMaxItems: 10,
  itemTextMax: 100,
  customerNameMax: 100,
  emailMax: 120,
  phoneMax: 25,
  specialRequestsMax: 500,
  adminNotesMax: 500,
  inquiryMessageMax: 800,
} as const;
