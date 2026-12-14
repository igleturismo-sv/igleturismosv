import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Facebook,
  Lock,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { BookingCheckoutModal } from './components/BookingCheckoutModal';
import { LoginModal } from './components/LoginModal';
import { MyReservationsView } from './components/MyReservationsView';
import { TourImage } from './components/TourImage';
import { DEFAULT_STARTER_TOURS } from './data/defaultTours';
import { resolveSeasonalTheme } from './data/seasonalThemes';
import { auth, googleProvider } from './firebase';
import {
  checkIsAdmin,
  createGroupInquiry,
  fetchActiveTours,
  fetchPublicScheduledTrips,
  fetchPublicSiteConfig,
  fetchUserReservations,
  ROOT_ADMIN_EMAIL,
  seedStarterToursAdmin,
  syncUserProfile,
} from './services/firestoreService';
import {
  DEFAULT_SITE_CONFIG,
  type Reservation,
  type ScheduledTrip,
  type SiteConfig,
  type Tour,
  type TourRegion,
} from './types';

type ActiveView = 'storefront' | 'reservations' | 'admin';

const REGION_TABS: Array<'Todas' | TourRegion> = [
  'Todas',
  'Occidente',
  'Zona Central',
  'Zona Paracentral',
  'Zona Norte',
  'Oriente',
];

export default function App() {
  const [view, setView] = useState<ActiveView>('storefront');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Two-profile login modal state
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [firestoreTours, setFirestoreTours] = useState<Tour[]>([]);
  const [toursLoading, setToursLoading] = useState(true);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [upcomingAgenda, setUpcomingAgenda] = useState<ScheduledTrip[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reservationsLoading, setReservationsLoading] = useState(false);

  // Storefront filters
  const [selectedRegion, setSelectedRegion] = useState<'Todas' | TourRegion>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');

  // Booking modal
  const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
  const [cuboReturnRef, setCuboReturnRef] = useState<string>('');

  // Group inquiry form
  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqRoute, setInqRoute] = useState('');
  const [inqGroupSize, setInqGroupSize] = useState('');
  const [inqDate, setInqDate] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqSent, setInqSent] = useState(false);
  const [inqError, setInqError] = useState('');

  const loadTours = useCallback(async () => {
    setToursLoading(true);
    try {
      const [list, agenda] = await Promise.all([
        fetchActiveTours(),
        fetchPublicScheduledTrips(),
      ]);
      setFirestoreTours(list);
      setUpcomingAgenda(agenda);
    } catch (err) {
      console.error('Error loading tours:', err);
    } finally {
      setToursLoading(false);
    }
  }, []);

  const loadSiteConfig = useCallback(async () => {
    const cfg = await fetchPublicSiteConfig();
    setSiteConfig(cfg);
  }, []);

  const loadUserReservations = useCallback(async (uid: string) => {
    setReservationsLoading(true);
    try {
      const list = await fetchUserReservations(uid);
      setReservations(list);
    } catch (err) {
      console.error('Error loading reservations:', err);
    } finally {
      setReservationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTours();
    void loadSiteConfig();

    const params = new URLSearchParams(window.location.search);
    if (params.get('cubo_return') === '1') {
      const ref = (params.get('ref') || '').trim();
      if (ref) {
        setCuboReturnRef(ref);
      }
      setView('reservations');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [loadTours, loadSiteConfig]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        const [adminStatus] = await Promise.all([
          checkIsAdmin(firebaseUser),
          syncUserProfile(firebaseUser),
          loadUserReservations(firebaseUser.uid),
        ]);
        setIsAdmin(adminStatus);
      } else {
        setIsAdmin(false);
        setReservations([]);
      }
    });
    return unsubscribe;
  }, [loadUserReservations]);

  const openLoginModal = () => {
    setLoginError('');
    setLoginModalOpen(true);
  };

  const handleSelectProfileSignIn = async (profile: 'turista' | 'admin') => {
    setSigningIn(true);
    setLoginError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (profile === 'admin') {
        const authorized = await checkIsAdmin(cred.user);
        if (!authorized) {
          const attemptedEmail = cred.user.email || 'esta cuenta';
          await signOut(auth);
          setLoginError(
            `La cuenta ${attemptedEmail} no tiene permisos de administración. Solo ${ROOT_ADMIN_EMAIL} y correos autorizados pueden acceder al panel.`,
          );
          return;
        }
        setIsAdmin(true);
        setLoginModalOpen(false);
        setSelectedTour(null);
        setView('admin');
      } else {
        setLoginModalOpen(false);
        if (view === 'admin') {
          setView('storefront');
        }
      }
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'No se pudo completar el inicio de sesión.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleTuristaSignInDirect = async () => {
    openLoginModal();
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      if (view === 'admin') {
        setView('storefront');
      }
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handlePublishStarterCatalog = async () => {
    await seedStarterToursAdmin();
    await loadTours();
    setSelectedTour((prev) => {
      if (!prev) return null;
      return { ...prev, isPreviewOnly: false };
    });
  };

  const displayTours: Tour[] = useMemo(() => {
    if (firestoreTours.length > 0) {
      return firestoreTours;
    }
    return DEFAULT_STARTER_TOURS.map((t) => ({
      ...t,
      isPreviewOnly: true,
    }));
  }, [firestoreTours]);

  const filteredTours = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = displayTours.filter((tour) => {
      if (selectedRegion !== 'Todas' && tour.region !== selectedRegion) return false;
      if (!q) return true;
      return (
        tour.title.toLowerCase().includes(q) ||
        tour.subtitle.toLowerCase().includes(q) ||
        tour.department.toLowerCase().includes(q) ||
        tour.category.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceUsd - b.priceUsd;
      if (sortBy === 'price_desc') return b.priceUsd - a.priceUsd;
      return Number(b.featured) - Number(a.featured);
    });
  }, [displayTours, selectedRegion, searchQuery, sortBy]);

  const navigateToSection = (sectionId: string) => {
    setView('storefront');
    setMobileMenuOpen(false);
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      el?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setInqError('');
    setInqSent(false);
    if (!user) {
      setInqError('Inicia sesión con tu perfil Turista para enviar tu solicitud de cotización.');
      return;
    }
    const parsedGroupSize = Number(inqGroupSize);
    if (!Number.isFinite(parsedGroupSize) || parsedGroupSize < 2 || parsedGroupSize > 200) {
      setInqError('Ingresa una cantidad aproximada entre 2 y 200 personas.');
      return;
    }
    setInqSubmitting(true);
    try {
      await createGroupInquiry({
        userId: user.uid,
        contactName: inqName,
        contactEmail: inqEmail,
        contactPhone: inqPhone,
        preferredRoute: inqRoute,
        groupSize: Math.floor(parsedGroupSize),
        preferredDate: inqDate,
        message: inqMessage,
      });
      setInqSent(true);
      setInqName('');
      setInqEmail('');
      setInqPhone('');
      setInqRoute('');
      setInqGroupSize('');
      setInqDate('');
      setInqMessage('');
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'No fue posible enviar la solicitud.');
    } finally {
      setInqSubmitting(false);
    }
  };

  const activePublicAgenda = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return upcomingAgenda
      .filter((t) => t.date >= today && t.status !== 'cancelled' && t.status !== 'completed')
      .slice(0, 4);
  }, [upcomingAgenda]);

  const visitorTheme = useMemo(
    () =>
      view === 'admin'
        ? resolveSeasonalTheme('default')
        : resolveSeasonalTheme(siteConfig.themeId),
    [view, siteConfig.themeId],
  );

  return (
    <div
      className={`min-h-screen flex flex-col text-slate-900 transition-colors duration-300 ${visitorTheme.pageBgClass}`}
    >
      {/* Top Bar Contract: 3 exact zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Lockup */}
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              setView('storefront');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/Logo_Igle_Turismo_55173637.jfif"
              alt="Logo Igle Turismo"
              className="h-9 w-auto rounded-md object-contain shrink-0"
            />
            <span className="font-display">Igle Turismo</span>
          </a>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => navigateToSection('rutas')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'storefront' ? 'text-slate-900' : ''
              }`}
            >
              Rutas
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('como-reservar')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Experiencia
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('grupos')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Grupos
            </button>
            <button
              type="button"
              onClick={() => {
                setView('reservations');
                setMobileMenuOpen(false);
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'reservations' ? `${visitorTheme.accentTextClass} font-semibold` : ''
              }`}
            >
              Mis Reservas
            </button>
            <button
              type="button"
              onClick={() => {
                setView('admin');
                setMobileMenuOpen(false);
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'admin' ? `${visitorTheme.accentTextClass} font-semibold` : ''
              }`}
            >
              Administración
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">...</span>
            ) : user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="px-4 py-2 text-xs font-medium text-slate-800 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cerrar Sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={openLoginModal}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${visitorTheme.primaryBtnClass}`}
              >
                Iniciar Sesión
              </button>
            )}

            <button
              type="button"
              aria-label="Abrir menú"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium text-slate-700">
            <button
              type="button"
              onClick={() => navigateToSection('rutas')}
              className="text-left py-2"
            >
              Rutas Turísticas
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('como-reservar')}
              className="text-left py-2"
            >
              Experiencia y Reservas
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('grupos')}
              className="text-left py-2"
            >
              Grupos Privados
            </button>
            <button
              type="button"
              onClick={() => {
                setView('reservations');
                setMobileMenuOpen(false);
              }}
              className={`text-left py-2 ${visitorTheme.accentTextClass}`}
            >
              Mis Reservas
            </button>
            <button
              type="button"
              onClick={() => {
                setView('admin');
                setMobileMenuOpen(false);
              }}
              className="text-left py-2 text-slate-900"
            >
              Panel de Administración
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {view === 'admin' ? (
          <AdminDashboard
            user={user}
            isAdmin={isAdmin}
            onOpenLoginModal={openLoginModal}
            onToursMutated={loadTours}
            onSiteConfigMutated={loadSiteConfig}
            onBackToStorefront={() => setView('storefront')}
          />
        ) : view === 'reservations' ? (
          <>
            {cuboReturnRef && (
              <div className="max-w-6xl mx-auto px-6 pt-6">
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-sm flex items-center justify-between gap-4">
                  <span>
                    Regresaste de Cubo Pago con la referencia{' '}
                    <strong className="font-mono">{cuboReturnRef}</strong>. Tu reservación quedó
                    registrada y se confirmará en cuanto Cubo valide el pago.
                  </span>
                  <button
                    type="button"
                    onClick={() => setCuboReturnRef('')}
                    aria-label="Cerrar aviso"
                    className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            <MyReservationsView
              user={user}
              reservations={reservations}
              loading={reservationsLoading}
              onSignIn={handleTuristaSignInDirect}
              onRefresh={async () => {
                if (user) await loadUserReservations(user.uid);
              }}
              onBrowseTours={() => navigateToSection('rutas')}
            />
          </>
        ) : (
          <>
            {/* Hero Section (Editable via Admin Panel) */}
            <section id="inicio" className="max-w-7xl mx-auto px-6 pt-8 pb-10">
              {siteConfig.announcementEnabled && siteConfig.announcementText && (
                <div
                  className={`mb-4 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium ${visitorTheme.announcementClass}`}
                >
                  {siteConfig.announcementText}
                </div>
              )}

              <div
                className={`relative rounded-2xl overflow-hidden border bg-slate-900 ${visitorTheme.cardBorderClass}`}
              >
                <div className="aspect-16/9 max-h-[540px] w-full">
                  <TourImage
                    src={siteConfig.heroImageUrl}
                    alt={siteConfig.heroTitle}
                    title="Igle Turismo El Salvador"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />

                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 md:p-14 max-w-3xl">
                  <p className={`text-xs sm:text-sm font-medium mb-3 ${visitorTheme.heroKickerClass}`}>
                    {siteConfig.heroKicker}
                  </p>
                  <h1
                    className="text-white font-semibold tracking-tight leading-[1.08] mb-4"
                    style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                  >
                    {siteConfig.heroTitle}
                  </h1>
                  <p className="text-slate-200 text-sm sm:text-base max-w-xl leading-relaxed mb-6">
                    {siteConfig.heroSubtitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToSection('rutas')}
                    className={`inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${visitorTheme.heroCtaClass}`}
                  >
                    <span>{siteConfig.heroCtaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4-Column Trust & Value Bar Below Hero */}
              <div
                className={`mt-6 border rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 ${visitorTheme.sectionBandClass} ${visitorTheme.cardBorderClass}`}
              >
                <div className="p-5">
                  <p className="text-sm font-semibold text-slate-900">5 Regiones del País</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Occidente, Centro, Paracentral, Norte y Oriente
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-sm font-semibold text-slate-900">Pago Seguro En Línea</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Tarjeta Visa/Mastercard, transferencia o QR
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-sm font-semibold text-slate-900">Comprobante Inmediato</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Código de reserva digital verificado al instante
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-sm font-semibold text-slate-900">Atención Directa</p>
                  <p className="text-xs text-slate-600 mt-1 font-mono">
                    {siteConfig.contactPhone} · @igleturismo2920
                  </p>
                </div>
              </div>

              {/* Public Upcoming Scheduled Trips from Agenda (if published) */}
              {activePublicAgenda.length > 0 && (
                <div
                  className={`mt-6 bg-white border rounded-xl p-5 ${visitorTheme.cardBorderClass}`}
                >
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <h2 className="text-base font-semibold text-slate-900">
                      Próximas salidas agendadas
                    </h2>
                    <span className="text-xs text-slate-500">Calendario actualizado</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {activePublicAgenda.map((trip) => (
                      <div
                        key={trip.id}
                        className={`p-3.5 rounded-lg border ${visitorTheme.sectionBandClass} ${visitorTheme.cardBorderClass}`}
                      >
                        <p className={`text-xs font-mono font-semibold ${visitorTheme.accentTextClass}`}>
                          {trip.date} · {trip.departureTime}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-1 truncate">
                          {trip.tourTitle}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {trip.departurePoint}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Tour Catalog & Filter Section */}
            <section id="rutas" className="max-w-7xl mx-auto px-6 py-12 space-y-8">
              <div
                className={`flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-6 ${visitorTheme.cardBorderClass}`}
              >
                <div>
                  <p className={`text-xs font-medium mb-1 ${visitorTheme.accentTextClass}`}>
                    Catálogo de salidas programadas
                  </p>
                  <h2 className="text-3xl font-semibold text-slate-900">
                    Rutas Turísticas en El Salvador
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar destino o departamento..."
                      className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700 w-64"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')
                    }
                    aria-label="Ordenar rutas"
                    className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                  >
                    <option value="featured">Destacados</option>
                    <option value="price_asc">Menor precio</option>
                    <option value="price_desc">Mayor precio</option>
                  </select>
                </div>
              </div>

              {firestoreTours.length === 0 && !toursLoading && isAdmin && (
                <div className="p-4 rounded-xl border border-cyan-200 bg-cyan-50 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-cyan-950">
                    Estás viendo el catálogo de vista previa. Publica las 6 rutas iniciales en
                    Firestore para activar reservaciones inmediatas.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handlePublishStarterCatalog()}
                    className="px-4 py-2 bg-cyan-800 text-white text-xs font-semibold rounded-lg hover:bg-cyan-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Publicar catálogo inicial
                  </button>
                </div>
              )}

              {/* Region Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
                {REGION_TABS.map((region) => (
                  <button
                    key={region}
                    type="button"
                    onClick={() => setSelectedRegion(region)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedRegion === region
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {region}
                  </button>
                ))}
              </div>

              {toursLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredTours.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
                  <MapPin className="w-8 h-8 text-slate-400 mx-auto" />
                  <h3 className="text-lg font-semibold text-slate-900">
                    No encontramos rutas con esos filtros
                  </h3>
                  <p className="text-sm text-slate-600">
                    Prueba seleccionar otra región o limpiar el texto de búsqueda.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRegion('Todas');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
                  >
                    Mostrar todas las rutas
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredTours.map((tour) => (
                    <article
                      key={tour.id}
                      className={`bg-white border rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors ${visitorTheme.cardBorderClass}`}
                    >
                      <div className="aspect-4/3 bg-slate-100 overflow-hidden">
                        <TourImage
                          src={tour.imageUrl}
                          alt={tour.title}
                          title={tour.title}
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                        />
                      </div>

                      <div className="p-6 flex-1 flex flex-col">
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                          <span className={`font-medium ${visitorTheme.accentTextClass}`}>
                            {tour.region}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{tour.department}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tour.duration}</span>
                        </div>

                        <h3 className="text-lg font-semibold text-slate-900 leading-snug mb-2">
                          {tour.title}
                        </h3>

                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-2 mb-5">
                          {tour.subtitle}
                        </p>

                        <div className="mt-auto pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                          <div>
                            <span className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                              ${tour.priceUsd.toFixed(2)}
                            </span>
                            <span className="text-xs text-slate-500 ml-1">USD / persona</span>
                            <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                              Salida {tour.nextDepartureDate} · {tour.spotsAvailable} cupos
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedTour(tour)}
                            className={`px-4 py-2.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${visitorTheme.primaryBtnClass}`}
                          >
                            Reservar
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Booking Experience & Testimonials Section */}
            <section
              id="como-reservar"
              className={`border-y py-16 transition-colors duration-300 ${visitorTheme.sectionBandClass} ${visitorTheme.cardBorderClass}`}
            >
              <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <div className="lg:col-span-6 space-y-6">
                  <div>
                    <p className={`text-xs font-medium mb-1 ${visitorTheme.accentTextClass}`}>
                      Proceso simple y transparente
                    </p>
                    <h2 className="text-3xl font-semibold text-slate-900">
                      Cómo funciona tu reservación en línea
                    </h2>
                  </div>

                  <div className="space-y-6 pt-2">
                    <div className="border-b border-slate-200 pb-5">
                      <h3 className="text-base font-semibold text-slate-900">
                        01. Selecciona destino, fecha y cantidad de viajeros
                      </h3>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                        Consulta itinerario completo, punto de abordaje y cupos reales antes de
                        confirmar tu viaje.
                      </p>
                    </div>
                    <div className="border-b border-slate-200 pb-5">
                      <h3 className="text-base font-semibold text-slate-900">
                        02. Registra tu reservación para pago por transferencia
                      </h3>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                        Presiona Hacer Reservación y en breve personal de IgleTurismo te enviará tu
                        enlace de pago y los detalles de la excursión.
                      </p>
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        03. Recibe tu código de abordaje digital al instante
                      </h3>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                        Descarga o imprime tu comprobante y gestiona tus reservaciones en cualquier
                        momento desde tu perfil.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <p className="text-xs font-medium text-slate-500">
                    Experiencias verificadas de viajeros salvadoreños
                  </p>
                  <blockquote className="p-6 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <p className="text-sm text-slate-700 leading-relaxed">
                      “Reservamos 12 espacios para nuestro grupo juvenil hacia el Volcán Ilamatepec y
                      Lago de Coatepeque. El pago en línea nos dio comprobante inmediato y la
                      puntualidad del guía superó nuestras expectativas.”
                    </p>
                    <footer className="text-xs text-slate-500">
                      <strong className="text-slate-900 font-semibold">
                        Gabriela Beatriz Ramírez
                      </strong>{' '}
                      · Coordinadora de Grupo Familiar, Santa Tecla
                    </footer>
                  </blockquote>

                  <blockquote className="p-6 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                    <p className="text-sm text-slate-700 leading-relaxed">
                      “Conocimos Suchitoto y el Lago Suchitlán sin preocuparnos por transporte ni
                      entradas. Todo quedó confirmado desde el sitio web en menos de cinco minutos.”
                    </p>
                    <footer className="text-xs text-slate-500">
                      <strong className="text-slate-900 font-semibold">
                        Carlos Eduardo Mendoza
                      </strong>{' '}
                      · Viajero frecuente, San Salvador
                    </footer>
                  </blockquote>
                </div>
              </div>
            </section>

            {/* Custom Group & Church Inquiries + Social Channels */}
            <section
              id="grupos"
              className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10"
            >
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p className={`text-xs font-medium mb-1 ${visitorTheme.accentTextClass}`}>
                    Excursiones a la medida
                  </p>
                  <h2 className="text-3xl font-semibold text-slate-900">
                    Viajes privados para iglesias, familias y grupos
                  </h2>
                  <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                    Organizamos transporte dedicado, alimentación y acompañamiento para retiros,
                    convivios y excursiones educativas en cualquier departamento de El Salvador.
                  </p>
                </div>

                {/* Official Social Media Showcase */}
                <div className={`bg-white border rounded-xl p-6 space-y-4 ${visitorTheme.cardBorderClass}`}>
                  <h3 className="text-base font-semibold text-slate-900">
                    Sigue nuestras rutas en redes sociales
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Mira reseñas en video de nuestros viajes pasados y entérate de nuevas fechas de
                    salida cada semana.
                  </p>
                  <div className="space-y-2.5">
                    <a
                      href={siteConfig.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
                    >
                      <span className="flex items-center gap-3">
                        <Youtube className="w-5 h-5 text-rose-600 shrink-0" />
                        <span>
                          <span className="text-sm font-semibold text-slate-900 block">
                            YouTube · @igleturismo2920
                          </span>
                          <span className="text-xs text-slate-500">
                            Videos de destinos y recorridos en El Salvador
                          </span>
                        </span>
                      </span>
                      <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                    </a>

                    <a
                      href={siteConfig.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
                    >
                      <span className="flex items-center gap-3">
                        <Facebook className="w-5 h-5 text-blue-600 shrink-0" />
                        <span>
                          <span className="text-sm font-semibold text-slate-900 block">
                            Facebook · Igle Turismo
                          </span>
                          <span className="text-xs text-slate-500">
                            Galería de viajeros y próximas salidas
                          </span>
                        </span>
                      </span>
                      <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                    </a>
                  </div>
                </div>
              </div>

              <div className={`lg:col-span-7 bg-white border rounded-2xl p-6 sm:p-8 ${visitorTheme.cardBorderClass}`}>
                <h3 className="text-xl font-semibold text-slate-900 mb-2">
                  Solicitar cotización para grupo
                </h3>
                <p className="text-sm text-slate-600 mb-6">
                  Indícanos el destino de tu interés y nuestro equipo te responderá con una
                  propuesta detallada.
                </p>

                {inqSent && (
                  <div className="mb-5 p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>
                      Solicitud registrada correctamente. Nuestro equipo se pondrá en contacto
                      contigo pronto.
                    </span>
                  </div>
                )}

                {inqError && (
                  <div
                    role="alert"
                    className="mb-5 p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm"
                  >
                    {inqError}
                  </div>
                )}

                <form onSubmit={handleInquirySubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nombre de contacto
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={inqName}
                        onChange={(e) => setInqName(e.target.value)}
                        placeholder="Ej. Pastor Roberto Flores"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Teléfono / WhatsApp
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={25}
                        value={inqPhone}
                        onChange={(e) => setInqPhone(e.target.value)}
                        placeholder="Ej. +503 7000 0000"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Correo electrónico
                      </label>
                      <input
                        type="email"
                        required
                        maxLength={120}
                        value={inqEmail}
                        onChange={(e) => setInqEmail(e.target.value)}
                        placeholder="Ej. grupo@ejemplo.com"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Ruta o destino deseado
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={inqRoute}
                        onChange={(e) => setInqRoute(e.target.value)}
                        placeholder="Ej. Ruta de las Flores / Occidente"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Cantidad aproximada de personas
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          required
                          min={2}
                          max={200}
                          value={inqGroupSize}
                          onChange={(e) => setInqGroupSize(e.target.value)}
                          placeholder="Ej. 25"
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fecha tentativa
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="date"
                          required
                          value={inqDate}
                          onChange={(e) => setInqDate(e.target.value)}
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Detalles del viaje o necesidades especiales
                    </label>
                    <textarea
                      required
                      minLength={5}
                      maxLength={800}
                      rows={3}
                      value={inqMessage}
                      onChange={(e) => setInqMessage(e.target.value)}
                      placeholder="Ej. Ciudad de salida, horario ideal o si requieren refrigerio..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  {!user ? (
                    <button
                      type="button"
                      onClick={openLoginModal}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Iniciar sesión para enviar solicitud</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={inqSubmitting}
                      className={`px-6 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${visitorTheme.primaryBtnClass}`}
                    >
                      {inqSubmitting ? 'Enviando solicitud...' : 'Enviar solicitud de grupo'}
                    </button>
                  )}
                </form>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className={`bg-white border-t no-print ${visitorTheme.cardBorderClass}`}>
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Logo_Igle_Turismo_55173637.jfif"
              alt="Igle Turismo"
              className="h-9 w-auto rounded-md object-contain"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">Igle Turismo El Salvador</p>
              <p className="text-xs text-slate-500">{siteConfig.footerTagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600">
            <span className="font-mono text-slate-500">{siteConfig.contactEmail}</span>
            <button
              type="button"
              onClick={() => navigateToSection('rutas')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Rutas
            </button>
            <button
              type="button"
              onClick={() => setView('reservations')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Mis Reservas
            </button>
            <button
              type="button"
              onClick={() => setView('admin')}
              className="hover:text-slate-900 cursor-pointer inline-flex items-center gap-1"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Administración</span>
            </button>
            <a
              href={siteConfig.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900 inline-flex items-center gap-1"
            >
              <Youtube className="w-3.5 h-3.5 text-rose-600" />
              <span>@igleturismo2920</span>
            </a>
            <a
              href={siteConfig.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900 inline-flex items-center gap-1"
            >
              <Facebook className="w-3.5 h-3.5 text-blue-600" />
              <span>Facebook</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Tour Detail + Payment Checkout Modal */}
      <BookingCheckoutModal
        tour={selectedTour}
        user={user}
        isAdmin={isAdmin}
        onClose={() => setSelectedTour(null)}
        onSignIn={handleTuristaSignInDirect}
        onPublishStarterCatalog={handlePublishStarterCatalog}
        onBookingCompleted={() => {
          if (user) {
            void loadUserReservations(user.uid);
          }
          setView('reservations');
        }}
      />

      {/* Two-Profile Login Selector Modal (rendered above booking modal) */}
      <LoginModal
        open={loginModalOpen}
        signingIn={signingIn}
        errorMessage={loginError}
        onClose={() => setLoginModalOpen(false)}
        onSelectProfile={handleSelectProfileSignIn}
      />
    </div>
  );
}
