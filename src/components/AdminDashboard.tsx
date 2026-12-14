import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Palette,
  PieChart,
  Plus,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AVAILABLE_TOUR_IMAGES } from '../data/defaultTours';
import {
  getMonthThemeId,
  resolveSeasonalTheme,
  SEASONAL_THEMES,
  type SeasonalThemeId,
} from '../data/seasonalThemes';
import {
  addAdminEmail,
  createTourAdmin,
  deleteClientReservationsAdmin,
  deleteReservationAdmin,
  deleteTourAdmin,
  fetchAdminsList,
  fetchAllInquiriesAdmin,
  fetchAllReservationsAdmin,
  fetchAllToursAdmin,
  fetchFundConfigAdmin,
  fetchPublicSiteConfig,
  fetchScheduledTripsAdmin,
  isRootAdminUser,
  markReservationContactedAdmin,
  removeAdminEmail,
  ROOT_ADMIN_EMAIL,
  savePublicSiteConfigAdmin,
  seedStarterToursAdmin,
  updateInquiryStatusAdmin,
  updateReservationAdmin,
  updateTourAdmin,
} from '../services/firestoreService';
import {
  DEFAULT_FUND_CONFIG,
  DEFAULT_SITE_CONFIG,
  type AdminRecord,
  type FundConfig,
  type GroupInquiry,
  type InquiryStatus,
  type Reservation,
  type ReservationStatus,
  type ScheduledTrip,
  type SiteConfig,
  type Tour,
  type TourCategory,
  type TourDifficulty,
  type TourInput,
  type TourRegion,
} from '../types';
import { AgendaCalendar } from './AgendaCalendar';
import { FondoGeneralPanel } from './FondoGeneralPanel';
import { TourImage } from './TourImage';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  onOpenLoginModal: () => void;
  onToursMutated: () => Promise<void>;
  onSiteConfigMutated: () => Promise<void>;
  onBackToStorefront: () => void;
}

type AdminTab = 'resumen' | 'agenda' | 'reservaciones' | 'fondo' | 'web_publica' | 'admins';
type ReservationsSubTab = 'reservas' | 'clientes' | 'grupos';
type WebPublicSubTab = 'portada' | 'rutas';

function buildWhatsAppFollowUpUrl(reservation: Reservation): string | null {
  const rawDigits = reservation.customerPhone.replace(/\D/g, '');
  if (rawDigits.length < 7) return null;

  let normalizedDigits = rawDigits.startsWith('00') ? rawDigits.slice(2) : rawDigits;
  if (normalizedDigits.length === 8) {
    normalizedDigits = `503${normalizedDigits}`;
  }

  const travelersLabel = reservation.guests === 1 ? 'viajero' : 'viajeros';
  const text = `Hola ${reservation.customerName}, te saludamos de IgleTurismo por tu reservación (${reservation.paymentReference}) para "${reservation.tourTitle}" el ${reservation.tourDate} (${reservation.guests} ${travelersLabel}, total $${reservation.totalUsd.toFixed(2)} USD). En breve te compartimos el link de pago e información relacionada a la excursión.`;
  return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(text)}`;
}

const EMPTY_TOUR_FORM: TourInput = {
  title: '',
  subtitle: '',
  region: 'Occidente',
  department: 'Santa Ana',
  category: 'Volcanes y Lagos',
  description: '',
  duration: 'Full Day (10 horas)',
  departurePoint: 'Plaza Salvador del Mundo / Santa Tecla',
  priceUsd: 35,
  maxCapacity: 24,
  spotsAvailable: 24,
  nextDepartureDate: '2026-12-27',
  difficulty: 'Moderada',
  imageUrl: AVAILABLE_TOUR_IMAGES[0].url,
  highlights: [
    'Recorrido guiado por miradores principales',
    'Tiempo libre para fotografía y gastronomía',
  ],
  includes: ['Transporte turístico con A/C', 'Guía certificado de Igle Turismo'],
  isActive: true,
  featured: false,
};

const REGIONS: TourRegion[] = [
  'Occidente',
  'Zona Central',
  'Zona Paracentral',
  'Zona Norte',
  'Oriente',
];

const CATEGORIES: TourCategory[] = [
  'Volcanes y Lagos',
  'Pueblos y Café',
  'Cultura e Historia',
  'Montaña y Clima Fresco',
  'Cascadas y Aventura',
  'Ecoturismo',
];

const DIFFICULTIES: TourDifficulty[] = ['Fácil', 'Moderada', 'Exigente'];

const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
};

const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  new: 'Nueva',
  contacted: 'Contactada',
  closed: 'Cerrada',
};

function getLocalTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getReservationDateString(res: Reservation): string {
  if (res.createdAt && typeof res.createdAt.toDate === 'function') {
    const dt = res.createdAt.toDate();
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return '';
}

export function AdminDashboard({
  user,
  isAdmin,
  onOpenLoginModal,
  onToursMutated,
  onSiteConfigMutated,
  onBackToStorefront,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('resumen');
  const [resSubTab, setResSubTab] = useState<ReservationsSubTab>('reservas');
  const [webSubTab, setWebSubTab] = useState<WebPublicSubTab>('portada');

  const [tours, setTours] = useState<Tour[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [inquiries, setInquiries] = useState<GroupInquiry[]>([]);
  const [scheduledTrips, setScheduledTrips] = useState<ScheduledTrip[]>([]);
  const [fundConfig, setFundConfig] = useState<FundConfig>(DEFAULT_FUND_CONFIG);
  const [siteConfigDraft, setSiteConfigDraft] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Tours filter & editor state
  const [tourSearch, setTourSearch] = useState('');
  const [tourStatusFilter, setTourStatusFilter] = useState<'all' | 'active' | 'hidden'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTourId, setEditingTourId] = useState<string | null>(null);
  const [tourForm, setTourForm] = useState<TourInput>(EMPTY_TOUR_FORM);
  const [highlightsText, setHighlightsText] = useState('');
  const [includesText, setIncludesText] = useState('');
  const [savingTour, setSavingTour] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Reservations filter & editor
  const [resSearch, setResSearch] = useState('');
  const [resStatusFilter, setResStatusFilter] = useState<'all' | ReservationStatus>('all');
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [resEditStatus, setResEditStatus] = useState<ReservationStatus>('confirmed');
  const [resEditNotes, setResEditNotes] = useState('');
  const [savingRes, setSavingRes] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | {
        kind: 'client';
        name: string;
        email: string;
        bookingsCount: number;
        paidTotalUsd: number;
        reservationIds: string[];
      }
    | {
        kind: 'reservation';
        reservation: Reservation;
        paidTotalUsd: number;
      }
    | null
  >(null);
  const [deletingRecord, setDeletingRecord] = useState(false);

  // Site editor state
  const [savingSite, setSavingSite] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);

  // Admin add form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  const isRootAdmin = isRootAdminUser(user);
  const todayStr = getLocalTodayString();

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [toursData, resData, inqData, tripsData, fundData, siteData, adminsData] =
        await Promise.all([
          fetchAllToursAdmin(),
          fetchAllReservationsAdmin(),
          fetchAllInquiriesAdmin(),
          fetchScheduledTripsAdmin(),
          fetchFundConfigAdmin(),
          fetchPublicSiteConfig(),
          fetchAdminsList(),
        ]);
      setTours(toursData);
      setReservations(resData);
      setInquiries(inqData);
      setScheduledTrips(tripsData);
      setFundConfig(fundData);
      setSiteConfigDraft(siteData);
      setAdmins(adminsData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al cargar datos del panel.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin, loadAdminData]);

  const metrics = useMemo(() => {
    const validPaid = reservations.filter(
      (r) => r.status === 'paid' || r.status === 'confirmed',
    );
    const totalRevenue = validPaid.reduce((acc, r) => acc + (r.totalUsd || 0), 0);
    const todayRevenue = validPaid
      .filter((r) => getReservationDateString(r) === todayStr)
      .reduce((acc, r) => acc + (r.totalUsd || 0), 0);

    const uniqueCustomerEmails = new Set(
      reservations.map((r) => r.customerEmail.trim().toLowerCase()).filter(Boolean),
    );

    const upcomingTrips = scheduledTrips.filter(
      (t) => t.date >= todayStr && t.status !== 'cancelled' && t.status !== 'completed',
    );

    const upcomingActiveTours = tours.filter(
      (t) => t.isActive && t.nextDepartureDate >= todayStr,
    );

    return {
      totalRevenue,
      todayRevenue,
      paidBookingsCount: validPaid.length,
      uniqueCustomersCount: uniqueCustomerEmails.size,
      upcomingTrips,
      upcomingActiveTours,
      activeToursCount: tours.filter((t) => t.isActive).length,
    };
  }, [reservations, scheduledTrips, tours, todayStr]);

  const customerDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        email: string;
        phone: string;
        bookingsCount: number;
        totalSpentUsd: number;
        lastTourTitle: string;
        lastTourDate: string;
        reservationIds: string[];
      }
    >();

    for (const r of reservations) {
      const key = r.customerEmail.trim().toLowerCase() || r.userId || r.id;
      const existing = map.get(key);
      const isPaid = r.status === 'paid' || r.status === 'confirmed';
      if (!existing) {
        map.set(key, {
          key,
          name: r.customerName,
          email: r.customerEmail,
          phone: r.customerPhone,
          bookingsCount: 1,
          totalSpentUsd: isPaid ? r.totalUsd : 0,
          lastTourTitle: r.tourTitle,
          lastTourDate: r.tourDate,
          reservationIds: [r.id],
        });
      } else {
        existing.bookingsCount += 1;
        existing.reservationIds.push(r.id);
        if (isPaid) {
          existing.totalSpentUsd += r.totalUsd;
        }
      }
    }
    return Array.from(map.values());
  }, [reservations]);

  const filteredTours = useMemo(() => {
    const q = tourSearch.trim().toLowerCase();
    return tours.filter((t) => {
      if (tourStatusFilter === 'active' && !t.isActive) return false;
      if (tourStatusFilter === 'hidden' && t.isActive) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.region.toLowerCase().includes(q)
      );
    });
  }, [tours, tourSearch, tourStatusFilter]);

  const filteredReservations = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    return reservations.filter((r) => {
      if (resStatusFilter !== 'all' && r.status !== resStatusFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        r.paymentReference.toLowerCase().includes(q) ||
        r.tourTitle.toLowerCase().includes(q)
      );
    });
  }, [reservations, resSearch, resStatusFilter]);

  const openCreateTour = () => {
    setEditingTourId(null);
    setTourForm(EMPTY_TOUR_FORM);
    setHighlightsText(EMPTY_TOUR_FORM.highlights.join('\n'));
    setIncludesText(EMPTY_TOUR_FORM.includes.join('\n'));
    setEditorOpen(true);
  };

  const openEditTour = (tour: Tour) => {
    setEditingTourId(tour.id);
    setTourForm({
      title: tour.title,
      subtitle: tour.subtitle,
      region: tour.region,
      department: tour.department,
      category: tour.category,
      description: tour.description,
      duration: tour.duration,
      departurePoint: tour.departurePoint,
      priceUsd: tour.priceUsd,
      maxCapacity: tour.maxCapacity,
      spotsAvailable: tour.spotsAvailable,
      nextDepartureDate: tour.nextDepartureDate,
      difficulty: tour.difficulty,
      imageUrl: tour.imageUrl,
      highlights: tour.highlights,
      includes: tour.includes,
      isActive: tour.isActive,
      featured: tour.featured,
    });
    setHighlightsText(tour.highlights.join('\n'));
    setIncludesText(tour.includes.join('\n'));
    setEditorOpen(true);
  };

  const handleSaveTour = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTour(true);
    setErrorMsg('');
    setActionNotice('');
    try {
      const parsedHighlights = highlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const parsedIncludes = includesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const payload: TourInput = {
        ...tourForm,
        highlights: parsedHighlights.length > 0 ? parsedHighlights : ['Recorrido guiado'],
        includes: parsedIncludes.length > 0 ? parsedIncludes : ['Transporte y guía local'],
      };

      if (editingTourId) {
        await updateTourAdmin(editingTourId, payload);
        setActionNotice('Ruta turística actualizada correctamente.');
      } else {
        await createTourAdmin(payload);
        setActionNotice('Nueva ruta turística creada y publicada en la web pública.');
      }
      setEditorOpen(false);
      await loadAdminData();
      await onToursMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la ruta.');
    } finally {
      setSavingTour(false);
    }
  };

  const handleToggleActive = async (tour: Tour) => {
    setErrorMsg('');
    try {
      await updateTourAdmin(tour.id, {
        ...tour,
        isActive: !tour.isActive,
      });
      await loadAdminData();
      await onToursMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cambiar el estado del tour.');
    }
  };

  const handleDeleteTour = async (tourId: string) => {
    setErrorMsg('');
    try {
      await deleteTourAdmin(tourId);
      setConfirmDeleteId(null);
      setActionNotice('Ruta turística eliminada.');
      await loadAdminData();
      await onToursMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar la ruta.');
    }
  };

  const handleSeedStarterTours = async () => {
    setSeeding(true);
    setErrorMsg('');
    try {
      await seedStarterToursAdmin();
      setActionNotice('Las 6 rutas iniciales de El Salvador se publicaron en la web pública.');
      await loadAdminData();
      await onToursMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron cargar las rutas iniciales.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveReservationStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReservation) return;
    setSavingRes(true);
    setErrorMsg('');
    try {
      await updateReservationAdmin(editingReservation.id, resEditStatus, resEditNotes);
      setEditingReservation(null);
      setActionNotice('Estado de reservación actualizado.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar la reservación.');
    } finally {
      setSavingRes(false);
    }
  };

  const handleMarkReservationContacted = async (reservation: Reservation) => {
    if (reservation.whatsappContacted) return;
    setReservations((prev) =>
      prev.map((item) =>
        item.id === reservation.id ? { ...item, whatsappContacted: true } : item,
      ),
    );
    try {
      await markReservationContactedAdmin(reservation.id, true);
    } catch (err) {
      setReservations((prev) =>
        prev.map((item) =>
          item.id === reservation.id ? { ...item, whatsappContacted: false } : item,
        ),
      );
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el estado de contacto en la base de datos.',
      );
    }
  };

  const handleConfirmDeleteTarget = async () => {
    if (!deleteTarget) return;
    setDeletingRecord(true);
    setErrorMsg('');
    setActionNotice('');
    try {
      if (deleteTarget.kind === 'client') {
        await deleteClientReservationsAdmin(deleteTarget.reservationIds);
        setActionNotice(
          `Cliente ${deleteTarget.name} eliminado junto con ${deleteTarget.bookingsCount} ${
            deleteTarget.bookingsCount === 1 ? 'reservación' : 'reservaciones'
          } y $${deleteTarget.paidTotalUsd.toFixed(2)} USD descontados de los ingresos.`,
        );
      } else {
        await deleteReservationAdmin(deleteTarget.reservation.id);
        setActionNotice(
          `Reservación ${deleteTarget.reservation.paymentReference} eliminada${
            deleteTarget.paidTotalUsd > 0
              ? ` ($${deleteTarget.paidTotalUsd.toFixed(2)} USD descontados de los ingresos)`
              : ''
          }.`,
        );
      }
      setDeleteTarget(null);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar el registro seleccionado.',
      );
    } finally {
      setDeletingRecord(false);
    }
  };

  const handleInquiryStatusChange = async (inquiryId: string, nextStatus: InquiryStatus) => {
    setErrorMsg('');
    try {
      await updateInquiryStatusAdmin(inquiryId, nextStatus);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar la cotización.');
    }
  };

  const handleSaveSiteConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    setErrorMsg('');
    setActionNotice('');
    try {
      await savePublicSiteConfigAdmin(siteConfigDraft);
      setActionNotice('La página web pública para visitantes ha sido actualizada.');
      await onSiteConfigMutated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo actualizar la configuración pública.',
      );
    } finally {
      setSavingSite(false);
    }
  };

  const activeSeasonalTheme = useMemo(
    () => resolveSeasonalTheme(siteConfigDraft.themeId),
    [siteConfigDraft.themeId],
  );

  const currentMonthThemeSpec = useMemo(() => {
    const autoId = getMonthThemeId(new Date().getMonth());
    return SEASONAL_THEMES.find((t) => t.id === autoId) || SEASONAL_THEMES[0];
  }, []);

  const handleSelectSeasonalTheme = async (themeId: SeasonalThemeId) => {
    const nextConfig: SiteConfig = { ...siteConfigDraft, themeId };
    setSiteConfigDraft(nextConfig);
    setSavingSite(true);
    setErrorMsg('');
    setActionNotice('');
    try {
      await savePublicSiteConfigAdmin(nextConfig);
      const resolved = resolveSeasonalTheme(themeId);
      setActionNotice(
        themeId === 'auto_mes'
          ? `Tema automático activado según el mes actual: ${resolved.name} (${resolved.monthLabel}).`
          : `Tema para visitantes actualizado a: ${resolved.name} (${resolved.monthLabel}).`,
      );
      await onSiteConfigMutated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo aplicar el tema de temporada.',
      );
    } finally {
      setSavingSite(false);
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;
    setSavingAdmin(true);
    setErrorMsg('');
    setActionNotice('');
    try {
      await addAdminEmail({
        email: newAdminEmail,
        grantedByEmail: user.email,
      });
      setNewAdminEmail('');
      setActionNotice('Nuevo correo autorizado para acceder a Administración.');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo autorizar el correo.');
    } finally {
      setSavingAdmin(false);
    }
  };

  if (!user) {
    return (
      <section className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <Lock className="w-10 h-10 text-slate-700 mx-auto" />
          <h2 className="text-2xl font-semibold text-slate-900">
            Panel de Administración — Igle Turismo
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Inicia sesión desde el perfil <strong>Administración</strong> con{' '}
            <span className="font-mono text-slate-900">{ROOT_ADMIN_EMAIL}</span> o un correo
            autorizado por la cuenta principal.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenLoginModal}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="px-4 py-2.5 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Volver a la web pública
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <Shield className="w-10 h-10 text-amber-700 mx-auto" />
          <h2 className="text-2xl font-semibold text-slate-900">
            Acceso exclusivo de Administración
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Has iniciado sesión como <strong className="text-slate-900">{user.email}</strong>. Solo{' '}
            <span className="font-mono text-slate-900">{ROOT_ADMIN_EMAIL}</span> y los correos
            autorizados desde esa sesión tienen acceso al panel de administración.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenLoginModal}
              className="px-4 py-2.5 border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cambiar de cuenta
            </button>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="px-5 py-2.5 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 transition-colors cursor-pointer"
            >
              Ir a Perfil Turista
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6">
        <div>
          <p className="text-xs text-slate-500">
            Igle Turismo / Administración ({user.email})
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-slate-900 mt-1">
            Panel Ejecutivo y Operativo
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {tours.length === 0 && (
            <button
              type="button"
              onClick={() => void handleSeedStarterTours()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 border border-cyan-700 text-cyan-800 text-sm font-medium rounded-lg hover:bg-cyan-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{seeding ? 'Publicando...' : 'Publicar 6 rutas iniciales'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateTour}
            className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva ruta turística</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm"
        >
          {errorMsg}
        </div>
      )}

      {actionNotice && (
        <div className="mb-6 p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            aria-label="Ocultar aviso"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Layout: Sidebar Menu + Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab('resumen')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'resumen'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Resumen Ejecutivo</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('agenda')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'agenda'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>Agenda</span>
            </span>
            <span className="font-mono text-xs tabular-nums">{scheduledTrips.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reservaciones')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'reservaciones'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Reservaciones y Clientes</span>
            </span>
            <span className="font-mono text-xs tabular-nums">{reservations.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fondo')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'fondo'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <PieChart className="w-4 h-4 shrink-0" />
              <span>Fondo General</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('web_publica')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'web_publica'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Globe className="w-4 h-4 shrink-0" />
              <span>Editar Web Pública</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('admins')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'admins'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Shield className="w-4 h-4 shrink-0" />
              <span>Accesos Admin</span>
            </span>
            <span className="font-mono text-xs tabular-nums">{admins.length + 1}</span>
          </button>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {/* 1. RESUMEN EJECUTIVO */}
          {activeTab === 'resumen' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <span className="text-xs text-slate-500 block">Ingresos del día</span>
                  <span className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1 block">
                    ${metrics.todayRevenue.toFixed(2)}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 mt-1 block">
                    Hoy {todayStr}
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <span className="text-xs text-slate-500 block">Ingresos totales</span>
                  <span className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1 block">
                    ${metrics.totalRevenue.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1 block tabular-nums">
                    {metrics.paidBookingsCount} reservas pagadas
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <span className="text-xs text-slate-500 block">Clientes con reserva</span>
                  <span className="text-2xl font-mono font-semibold text-slate-900 tabular-nums mt-1 block">
                    {metrics.uniqueCustomersCount}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Viajeros registrados
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <span className="text-xs text-slate-500 block">Próximos viajes</span>
                  <span className="text-2xl font-mono font-semibold text-cyan-800 tabular-nums mt-1 block">
                    {metrics.upcomingTrips.length + metrics.upcomingActiveTours.length}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Agenda y catálogo activo
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Clientes que han hecho reservaciones */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Clientes con reservaciones
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Últimas reservas confirmadas en línea
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reservaciones')}
                      className="text-xs font-semibold text-cyan-800 hover:underline cursor-pointer"
                    >
                      Ver todos
                    </button>
                  </div>

                  {loading ? (
                    <div className="p-5 space-y-2">
                      <div className="h-10 bg-slate-100 rounded animate-pulse" />
                      <div className="h-10 bg-slate-100 rounded animate-pulse" />
                    </div>
                  ) : reservations.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      Aún no se han registrado reservaciones de clientes.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {reservations.slice(0, 6).map((r) => (
                        <div
                          key={r.id}
                          className="p-4 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {r.customerName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {r.tourTitle} · {r.guests}{' '}
                              {r.guests === 1 ? 'viajero' : 'viajeros'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums block">
                              ${r.totalUsd.toFixed(2)}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {RESERVATION_STATUS_LABELS[r.status]}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Viajes turísticos próximos a realizar */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Viajes turísticos próximos a realizar
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Salidas agendadas y fechas activas
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('agenda')}
                      className="text-xs font-semibold text-cyan-800 hover:underline cursor-pointer"
                    >
                      Abrir Agenda
                    </button>
                  </div>

                  {metrics.upcomingTrips.length === 0 && metrics.upcomingActiveTours.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <p className="text-sm text-slate-500">
                        No hay salidas agendadas desde hoy ({todayStr}).
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('agenda')}
                        className="text-xs font-semibold text-cyan-800 hover:underline cursor-pointer"
                      >
                        Programar salida en Agenda
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {metrics.upcomingTrips.slice(0, 4).map((trip) => (
                        <div
                          key={trip.id}
                          className="p-4 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{trip.tourTitle}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {trip.departureTime} · {trip.departurePoint}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono text-xs font-semibold text-cyan-800 block">
                              {trip.date}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {trip.capacity} cupos
                            </span>
                          </div>
                        </div>
                      ))}

                      {metrics.upcomingActiveTours.slice(0, 4).map((tour) => (
                        <div
                          key={tour.id}
                          className="p-4 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{tour.title}</p>
                            <p className="text-xs text-slate-500 truncate">
                              Catálogo público · {tour.department}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono text-xs font-semibold text-slate-900 block">
                              {tour.nextDepartureDate}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {tour.spotsAvailable}/{tour.maxCapacity} disp.
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. AGENDA (CALENDARIO MENSUAL) */}
          {activeTab === 'agenda' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <AgendaCalendar trips={scheduledTrips} tours={tours} onRefresh={loadAdminData} />
            </div>
          )}

          {/* 3. RESERVACIONES Y CLIENTES */}
          {activeTab === 'reservaciones' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setResSubTab('reservas')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      resSubTab === 'reservas'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Reservaciones ({reservations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setResSubTab('clientes')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      resSubTab === 'clientes'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Clientes ({customerDirectory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setResSubTab('grupos')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      resSubTab === 'grupos'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Grupos Privados ({inquiries.length})
                  </button>
                </div>

                {resSubTab === 'reservas' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={resSearch}
                        onChange={(e) => setResSearch(e.target.value)}
                        placeholder="Buscar cliente o referencia..."
                        className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg w-56"
                      />
                    </div>
                    <select
                      value={resStatusFilter}
                      onChange={(e) =>
                        setResStatusFilter(e.target.value as 'all' | ReservationStatus)
                      }
                      className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="all">Todos los estados</option>
                      <option value="pending">Pendientes de seguimiento</option>
                      <option value="paid">Pagadas</option>
                      <option value="confirmed">Confirmadas</option>
                      <option value="cancelled">Canceladas</option>
                      <option value="refunded">Reembolsadas</option>
                    </select>
                  </div>
                )}
              </div>

              {resSubTab === 'reservas' && (
                <div>
                  {filteredReservations.length === 0 ? (
                    <div className="p-12 text-center space-y-2">
                      <Calendar className="w-9 h-9 text-slate-400 mx-auto" />
                      <h3 className="text-base font-semibold text-slate-900">
                        Sin reservaciones en esta vista
                      </h3>
                      <p className="text-sm text-slate-600">
                        Aquí aparecerán las reservas y pagos realizados por tus clientes en línea.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="py-3 px-4">Referencia</th>
                            <th className="py-3 px-4">Cliente</th>
                            <th className="py-3 px-4">Ruta y Fecha</th>
                            <th className="py-3 px-4 text-right">Viajeros</th>
                            <th className="py-3 px-4 text-right">Total</th>
                            <th className="py-3 px-4">Estado</th>
                            <th className="py-3 px-4 text-right">Gestionar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {filteredReservations.map((r) => {
                            const whatsappUrl = buildWhatsAppFollowUpUrl(r);
                            return (
                              <tr key={r.id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                                  {r.paymentReference}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-medium text-slate-900">{r.customerName}</p>
                                  <p className="text-xs text-slate-500">
                                    {r.customerEmail} · {r.customerPhone}
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <p className="text-slate-900 truncate max-w-[200px]">
                                    {r.tourTitle}
                                  </p>
                                  <p className="text-xs font-mono text-slate-500">{r.tourDate}</p>
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums">
                                  {r.guests}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                                  ${r.totalUsd.toFixed(2)}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-800">
                                  {RESERVATION_STATUS_LABELS[r.status]}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-2">
                                    {whatsappUrl ? (
                                      <a
                                        href={whatsappUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => void handleMarkReservationContacted(r)}
                                        title={
                                          r.whatsappContacted
                                            ? `Cliente ya contactado por WhatsApp (${r.customerPhone})`
                                            : `Contactar a ${r.customerName} por WhatsApp (${r.customerPhone})`
                                        }
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-white transition-colors whitespace-nowrap shrink-0 ${
                                          r.whatsappContacted
                                            ? 'bg-blue-600 hover:bg-blue-700'
                                            : 'bg-emerald-700 hover:bg-emerald-800'
                                        }`}
                                      >
                                        {r.whatsappContacted ? (
                                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        ) : (
                                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                        )}
                                        <span>
                                          {r.whatsappContacted ? 'CONTACTADO' : 'CONTACTAR'}
                                        </span>
                                      </a>
                                    ) : (
                                      <span
                                        title="Teléfono no válido para WhatsApp"
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-400 border border-slate-200 whitespace-nowrap shrink-0 cursor-not-allowed"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                        <span>CONTACTAR</span>
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingReservation(r);
                                        setResEditStatus(r.status);
                                        setResEditNotes(r.adminNotes || '');
                                      }}
                                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      Actualizar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteTarget({
                                          kind: 'reservation',
                                          reservation: r,
                                          paidTotalUsd:
                                            r.status === 'paid' || r.status === 'confirmed'
                                              ? r.totalUsd || 0
                                              : 0,
                                        })
                                      }
                                      title="Eliminar reservación y descontar pago"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-rose-200 rounded-lg text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                      <span>Eliminar</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {resSubTab === 'clientes' && (
                <div>
                  {customerDirectory.length === 0 ? (
                    <div className="p-12 text-center space-y-2">
                      <Users className="w-9 h-9 text-slate-400 mx-auto" />
                      <h3 className="text-base font-semibold text-slate-900">
                        Aún no hay clientes registrados con reservas
                      </h3>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="py-3 px-4">Cliente</th>
                            <th className="py-3 px-4">Correo</th>
                            <th className="py-3 px-4">Teléfono</th>
                            <th className="py-3 px-4 text-right">Reservas</th>
                            <th className="py-3 px-4 text-right">Total Pagado</th>
                            <th className="py-3 px-4 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {customerDirectory.map((c) => (
                            <tr key={c.key} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-medium text-slate-900">{c.name}</td>
                              <td className="py-3 px-4 text-slate-600">{c.email}</td>
                              <td className="py-3 px-4 font-mono text-xs text-slate-600">
                                {c.phone}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {c.bookingsCount}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                ${c.totalSpentUsd.toFixed(2)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'client',
                                      name: c.name,
                                      email: c.email,
                                      bookingsCount: c.bookingsCount,
                                      paidTotalUsd: c.totalSpentUsd,
                                      reservationIds: c.reservationIds,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-rose-200 rounded-lg text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Eliminar cliente</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {resSubTab === 'grupos' && (
                <div className="divide-y divide-slate-200">
                  {inquiries.length === 0 ? (
                    <div className="p-12 text-center text-sm text-slate-500">
                      Aún no hay solicitudes de grupos privados.
                    </div>
                  ) : (
                    inquiries.map((inq) => (
                      <div
                        key={inq.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-cyan-800">
                              {INQUIRY_STATUS_LABELS[inq.status]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {inq.groupSize} personas
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">Fecha: {inq.preferredDate}</span>
                          </div>
                          <h4 className="font-semibold text-slate-900">
                            {inq.preferredRoute} — {inq.contactName}
                          </h4>
                          <p className="text-xs text-slate-600">
                            {inq.contactEmail} · {inq.contactPhone}
                          </p>
                          <p className="text-sm text-slate-700 pt-1">{inq.message}</p>
                        </div>
                        <select
                          value={inq.status}
                          onChange={(e) =>
                            void handleInquiryStatusChange(
                              inq.id,
                              e.target.value as InquiryStatus,
                            )
                          }
                          className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white shrink-0"
                        >
                          <option value="new">Nueva</option>
                          <option value="contacted">Contactada</option>
                          <option value="closed">Cerrada</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. FONDO GENERAL */}
          {activeTab === 'fondo' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <FondoGeneralPanel
                fundConfig={fundConfig}
                totalRevenueUsd={metrics.totalRevenue}
                todayRevenueUsd={metrics.todayRevenue}
                onSaved={loadAdminData}
              />
            </div>
          )}

          {/* 5. EDITAR WEB PÚBLICA (Portada + Catálogo de Rutas) */}
          {activeTab === 'web_publica' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setWebSubTab('portada')}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      webSubTab === 'portada'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Textos y Portada de la Web
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebSubTab('rutas')}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      webSubTab === 'rutas'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Rutas del Catálogo Público ({tours.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onBackToStorefront}
                  className="text-xs font-semibold text-cyan-800 hover:underline cursor-pointer"
                >
                  Ver web pública como visitante →
                </button>
              </div>

              {webSubTab === 'portada' && (
                <form onSubmit={handleSaveSiteConfig} className="p-6 space-y-6">
                  {/* Seasonal Visitor Theme Switcher */}
                  <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="flex items-center gap-1 pt-0.5 shrink-0" aria-hidden="true">
                          {activeSeasonalTheme.swatches.map((hex, i) => (
                            <span
                              key={`${activeSeasonalTheme.id}-${i}`}
                              className="w-5 h-5 rounded-md border border-slate-300"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            Apariencia y colores de fondo para visitantes
                          </p>
                          <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                            {activeSeasonalTheme.name} ·{' '}
                            {siteConfigDraft.themeId === 'auto_mes'
                              ? `Automático (${activeSeasonalTheme.monthLabel})`
                              : activeSeasonalTheme.monthLabel}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {activeSeasonalTheme.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setThemePickerOpen((prev) => !prev)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Palette className="w-4 h-4" />
                        <span>
                          {themePickerOpen
                            ? 'Ocultar selector de temas'
                            : 'Cambiar tema para visitantes'}
                        </span>
                      </button>
                    </div>

                    {themePickerOpen && (
                      <div className="pt-4 border-t border-slate-200 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-slate-600">
                            Selecciona una festividad del mes para actualizar los colores y fondos
                            que ven los visitantes en la web pública:
                          </p>
                          <button
                            type="button"
                            disabled={savingSite}
                            onClick={() => void handleSelectSeasonalTheme('auto_mes')}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                              siteConfigDraft.themeId === 'auto_mes'
                                ? 'border-cyan-700 bg-cyan-50 text-cyan-900'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              Automático del mes ({currentMonthThemeSpec.monthLabel}:{' '}
                              {currentMonthThemeSpec.name})
                            </span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {SEASONAL_THEMES.map((theme) => {
                            const isSelected = siteConfigDraft.themeId === theme.id;
                            return (
                              <button
                                key={theme.id}
                                type="button"
                                disabled={savingSite}
                                onClick={() => void handleSelectSeasonalTheme(theme.id)}
                                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-50 ${
                                  isSelected
                                    ? 'border-cyan-700 bg-white ring-2 ring-cyan-700/20'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="text-xs font-semibold text-cyan-800">
                                    {theme.monthLabel}
                                  </span>
                                  <div className="flex items-center gap-1" aria-hidden="true">
                                    {theme.swatches.map((hex, idx) => (
                                      <span
                                        key={`${theme.id}-swatch-${idx}`}
                                        className="w-4 h-4 rounded-xs border border-slate-300"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-semibold text-slate-900">
                                    {theme.name}
                                  </p>
                                  {isSelected && (
                                    <CheckCircle2 className="w-4 h-4 text-cyan-700 shrink-0" />
                                  )}
                                </div>
                                <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                                  {theme.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Cintillo superior de portada
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={100}
                        value={siteConfigDraft.heroKicker}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, heroKicker: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Título principal de la web (Portada)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={5}
                        maxLength={160}
                        value={siteConfigDraft.heroTitle}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, heroTitle: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Descripción principal de bienvenida
                      </label>
                      <textarea
                        required
                        minLength={10}
                        maxLength={320}
                        rows={2}
                        value={siteConfigDraft.heroSubtitle}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, heroSubtitle: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Texto del botón principal
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={50}
                        value={siteConfigDraft.heroCtaLabel}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, heroCtaLabel: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Imagen de portada principal
                      </label>
                      <select
                        value={siteConfigDraft.heroImageUrl}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, heroImageUrl: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {AVAILABLE_TOUR_IMAGES.map((img) => (
                          <option key={img.url} value={img.url}>
                            {img.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                      <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={siteConfigDraft.announcementEnabled}
                          onChange={(e) =>
                            setSiteConfigDraft({
                              ...siteConfigDraft,
                              announcementEnabled: e.target.checked,
                            })
                          }
                        />
                        <span>Mostrar aviso destacado para visitantes sobre el catálogo</span>
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={siteConfigDraft.announcementText}
                        onChange={(e) =>
                          setSiteConfigDraft({
                            ...siteConfigDraft,
                            announcementText: e.target.value,
                          })
                        }
                        placeholder="Ej. Salidas confirmadas este domingo hacia Ruta de las Flores."
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Teléfono / WhatsApp visible
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={siteConfigDraft.contactPhone}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, contactPhone: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Correo de contacto público
                      </label>
                      <input
                        type="email"
                        maxLength={120}
                        value={siteConfigDraft.contactEmail}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, contactEmail: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Enlace de YouTube
                      </label>
                      <input
                        type="url"
                        maxLength={240}
                        value={siteConfigDraft.youtubeUrl}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, youtubeUrl: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Enlace de Facebook
                      </label>
                      <input
                        type="url"
                        maxLength={240}
                        value={siteConfigDraft.facebookUrl}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, facebookUrl: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Lema en el pie de página
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={siteConfigDraft.footerTagline}
                        onChange={(e) =>
                          setSiteConfigDraft({ ...siteConfigDraft, footerTagline: e.target.value })
                        }
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSite}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-800 text-white text-xs font-semibold rounded-lg hover:bg-cyan-900 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingSite ? 'Guardando...' : 'Actualizar web pública'}</span>
                    </button>
                  </div>
                </form>
              )}

              {webSubTab === 'rutas' && (
                <div>
                  <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tourSearch}
                        onChange={(e) => setTourSearch(e.target.value)}
                        placeholder="Buscar ruta o departamento..."
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {(['all', 'active', 'hidden'] as const).map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setTourStatusFilter(key)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                              tourStatusFilter === key
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600'
                            }`}
                          >
                            {key === 'all' ? 'Todas' : key === 'active' ? 'Activas' : 'Ocultas'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={openCreateTour}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-cyan-800 text-white text-xs font-semibold rounded-lg hover:bg-cyan-900 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Agregar ruta</span>
                      </button>
                    </div>
                  </div>

                  {filteredTours.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <Compass className="w-9 h-9 text-slate-400 mx-auto" />
                      <h3 className="text-base font-semibold text-slate-900">
                        No hay rutas en el catálogo
                      </h3>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => void handleSeedStarterTours()}
                          disabled={seeding}
                          className="px-4 py-2 border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          {seeding ? 'Publicando...' : 'Publicar 6 rutas iniciales'}
                        </button>
                        <button
                          type="button"
                          onClick={openCreateTour}
                          className="px-4 py-2 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 cursor-pointer"
                        >
                          Crear ruta nueva
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                            <th className="py-3 px-4">Ruta Turística</th>
                            <th className="py-3 px-4">Región</th>
                            <th className="py-3 px-4">Salida</th>
                            <th className="py-3 px-4 text-right">Precio</th>
                            <th className="py-3 px-4 text-right">Cupos</th>
                            <th className="py-3 px-4">Estado</th>
                            <th className="py-3 px-4 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {filteredTours.map((tour) => (
                            <tr key={tour.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-12 h-9 rounded-md overflow-hidden border border-slate-200 shrink-0">
                                    <TourImage
                                      src={tour.imageUrl}
                                      alt={tour.title}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-900 truncate max-w-[210px]">
                                      {tour.title}
                                    </p>
                                    <p className="text-xs text-slate-500 truncate max-w-[210px]">
                                      {tour.department} · {tour.duration}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                                {tour.region}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                                {tour.nextDepartureDate}
                              </td>
                              <td className="py-3 px-4 font-mono text-right text-slate-900 tabular-nums whitespace-nowrap">
                                ${tour.priceUsd.toFixed(2)}
                              </td>
                              <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums whitespace-nowrap">
                                {tour.spotsAvailable}/{tour.maxCapacity}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`text-xs font-medium ${
                                    tour.isActive ? 'text-emerald-700' : 'text-slate-500'
                                  }`}
                                >
                                  {tour.isActive ? 'Publicada' : 'Oculta'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleActive(tour)}
                                    title={tour.isActive ? 'Ocultar ruta' : 'Publicar ruta'}
                                    className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                  >
                                    {tour.isActive ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditTour(tour)}
                                    title="Editar ruta"
                                    className="p-2 text-slate-600 hover:text-cyan-800 hover:bg-slate-100 rounded-md cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  {confirmDeleteId === tour.id ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteTour(tour.id)}
                                      className="px-2 py-1 text-xs font-semibold bg-rose-700 text-white rounded-md hover:bg-rose-800 cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(tour.id)}
                                      title="Eliminar ruta"
                                      className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 6. ACCESOS ADMIN */}
          {activeTab === 'admins' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Correos Autorizados en Administración
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Únicamente el correo principal{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {ROOT_ADMIN_EMAIL}
                  </span>{' '}
                  puede agregar o revocar correos adicionales con permiso de administración.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                <div className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-mono font-semibold text-slate-900">
                      {ROOT_ADMIN_EMAIL}
                    </p>
                    <p className="text-xs text-slate-500">
                      Cuenta principal administradora (propietaria)
                    </p>
                  </div>
                  <span className="text-xs font-medium text-emerald-700">Principal</span>
                </div>

                {admins.map((adm) => (
                  <div key={adm.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-mono font-medium text-slate-900">{adm.email}</p>
                      <p className="text-xs text-slate-500">
                        Autorizado por {adm.grantedBy}
                      </p>
                    </div>
                    {isRootAdmin && (
                      <button
                        type="button"
                        onClick={() => void removeAdminEmail(adm.email).then(loadAdminData)}
                        className="text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                      >
                        Revocar acceso
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {isRootAdmin ? (
                <form
                  onSubmit={handleAddAdmin}
                  className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <UserPlus className="w-4 h-4 text-cyan-800" />
                    <span>Agregar correo autorizado desde igleturismo@gmail.com</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="email"
                      required
                      placeholder="correo.socio@gmail.com"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={savingAdmin}
                      className="px-5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {savingAdmin ? 'Autorizando...' : 'Autorizar correo'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
                  Has ingresado con un correo autorizado. Para agregar o quitar administradores
                  debes iniciar sesión con <span className="font-mono">{ROOT_ADMIN_EMAIL}</span>.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tour Create/Edit Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl my-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-slate-900">
                {editingTourId ? 'Editar ruta turística' : 'Nueva ruta turística'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTour} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre de la ruta
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={tourForm.title}
                    onChange={(e) => setTourForm({ ...tourForm, title: e.target.value })}
                    placeholder="Ej. Volcán de Conchagua y Golfo de Fonseca"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subtítulo breve
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={180}
                    value={tourForm.subtitle}
                    onChange={(e) => setTourForm({ ...tourForm, subtitle: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Región</label>
                  <select
                    value={tourForm.region}
                    onChange={(e) =>
                      setTourForm({ ...tourForm, region: e.target.value as TourRegion })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Departamento
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={tourForm.department}
                    onChange={(e) => setTourForm({ ...tourForm, department: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Categoría
                  </label>
                  <select
                    value={tourForm.category}
                    onChange={(e) =>
                      setTourForm({ ...tourForm, category: e.target.value as TourCategory })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Dificultad
                  </label>
                  <select
                    value={tourForm.difficulty}
                    onChange={(e) =>
                      setTourForm({ ...tourForm, difficulty: e.target.value as TourDifficulty })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Duración
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={tourForm.duration}
                    onChange={(e) => setTourForm({ ...tourForm, duration: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Próxima salida
                  </label>
                  <input
                    type="date"
                    required
                    value={tourForm.nextDepartureDate}
                    onChange={(e) =>
                      setTourForm({ ...tourForm, nextDepartureDate: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Punto de salida
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={tourForm.departurePoint}
                    onChange={(e) => setTourForm({ ...tourForm, departurePoint: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Precio por persona (USD)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={5000}
                    step="0.5"
                    value={tourForm.priceUsd}
                    onChange={(e) =>
                      setTourForm({ ...tourForm, priceUsd: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Cupo máximo
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={100}
                      value={tourForm.maxCapacity}
                      onChange={(e) =>
                        setTourForm({ ...tourForm, maxCapacity: Number(e.target.value) })
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Disponibles
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={tourForm.maxCapacity}
                      value={tourForm.spotsAvailable}
                      onChange={(e) =>
                        setTourForm({ ...tourForm, spotsAvailable: Number(e.target.value) })
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fotografía de portada
                  </label>
                  <select
                    value={tourForm.imageUrl}
                    onChange={(e) => setTourForm({ ...tourForm, imageUrl: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {AVAILABLE_TOUR_IMAGES.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Descripción completa
                  </label>
                  <textarea
                    required
                    minLength={20}
                    maxLength={1500}
                    rows={3}
                    value={tourForm.description}
                    onChange={(e) => setTourForm({ ...tourForm, description: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Puntos destacados (uno por línea)
                  </label>
                  <textarea
                    rows={3}
                    value={highlightsText}
                    onChange={(e) => setHighlightsText(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Qué incluye (uno por línea)
                  </label>
                  <textarea
                    rows={3}
                    value={includesText}
                    onChange={(e) => setIncludesText(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-6 pt-1">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tourForm.isActive}
                      onChange={(e) => setTourForm({ ...tourForm, isActive: e.target.checked })}
                    />
                    <span>Publicar en catálogo público</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tourForm.featured}
                      onChange={(e) => setTourForm({ ...tourForm, featured: e.target.checked })}
                    />
                    <span>Marcar como ruta destacada</span>
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTour}
                  className="px-5 py-2 text-sm font-semibold bg-cyan-800 text-white rounded-lg hover:bg-cyan-900 cursor-pointer disabled:opacity-50"
                >
                  {savingTour ? 'Guardando...' : editingTourId ? 'Guardar cambios' : 'Crear ruta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reservation Update Modal */}
      {editingReservation && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Gestionar Reservación</h3>
              <button
                type="button"
                onClick={() => setEditingReservation(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <p className="font-mono font-semibold text-slate-900">
                {editingReservation.paymentReference}
              </p>
              <p>
                {editingReservation.customerName} · {editingReservation.tourTitle}
              </p>
            </div>

            <form onSubmit={handleSaveReservationStatus} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                <select
                  value={resEditStatus}
                  onChange={(e) => setResEditStatus(e.target.value as ReservationStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="paid">Pagado</option>
                  <option value="confirmed">Confirmado</option>
                  <option value="cancelled">Cancelado</option>
                  <option value="refunded">Reembolsado</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notas operativas (visibles para el cliente)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={resEditNotes}
                  onChange={(e) => setResEditNotes(e.target.value)}
                  placeholder="Ej. Asiento asignado #4, salida puntual a las 6:00 AM."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingReservation(null)}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRes}
                  className="px-4 py-2 text-xs font-semibold bg-cyan-800 text-white rounded-lg hover:bg-cyan-900 cursor-pointer disabled:opacity-50"
                >
                  {savingRes ? 'Actualizando...' : 'Guardar estado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Client / Reservation Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-rose-700">
                <Trash2 className="w-5 h-5 shrink-0" />
                <h3 id="delete-confirm-title" className="text-lg font-semibold text-slate-900">
                  {deleteTarget.kind === 'client'
                    ? 'Eliminar cliente y sus pagos'
                    : 'Eliminar reservación'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingRecord}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteTarget.kind === 'client' ? (
              <div className="space-y-3 text-sm text-slate-600">
                <p>
                  ¿Estás seguro de eliminar a <strong className="text-slate-900">{deleteTarget.name}</strong>{' '}
                  ({deleteTarget.email})?
                </p>
                <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 text-xs space-y-1">
                  <p>
                    Se eliminarán{' '}
                    <strong>
                      {deleteTarget.bookingsCount}{' '}
                      {deleteTarget.bookingsCount === 1 ? 'reservación' : 'reservaciones'}
                    </strong>{' '}
                    de este cliente.
                  </p>
                  <p>
                    Se descontarán{' '}
                    <strong className="font-mono">${deleteTarget.paidTotalUsd.toFixed(2)} USD</strong>{' '}
                    de los ingresos totales, ingresos del día y Fondo General.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600">
                <p>
                  ¿Deseas eliminar la reservación{' '}
                  <strong className="font-mono text-slate-900">
                    {deleteTarget.reservation.paymentReference}
                  </strong>{' '}
                  de <strong className="text-slate-900">{deleteTarget.reservation.customerName}</strong>?
                </p>
                <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 text-xs space-y-1">
                  <p>
                    Ruta: <strong>{deleteTarget.reservation.tourTitle}</strong> (
                    {deleteTarget.reservation.tourDate})
                  </p>
                  <p>
                    Monto descontado de ingresos:{' '}
                    <strong className="font-mono">${deleteTarget.paidTotalUsd.toFixed(2)} USD</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingRecord}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteTarget()}
                disabled={deletingRecord}
                className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg hover:bg-rose-800 cursor-pointer disabled:opacity-50"
              >
                {deletingRecord ? 'Eliminando...' : 'Confirmar y eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
