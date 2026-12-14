import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CheckCircle2,
  Landmark,
  MapPin,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { createReservation } from '../services/firestoreService';
import type { PaymentAuthorizationResult, Tour } from '../types';
import { TourImage } from './TourImage';

interface BookingCheckoutModalProps {
  tour: Tour | null;
  user: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onPublishStarterCatalog?: () => Promise<void>;
  onBookingCompleted: (reservationId: string) => void;
}

export function BookingCheckoutModal({
  tour,
  user,
  isAdmin,
  onClose,
  onSignIn,
  onPublishStarterCatalog,
  onBookingCompleted,
}: BookingCheckoutModalProps) {
  const [tourDate, setTourDate] = useState('');
  const [guests, setGuests] = useState(2);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [publishingCatalog, setPublishingCatalog] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedReceipt, setConfirmedReceipt] = useState<{
    reservationId: string;
    authResult: PaymentAuthorizationResult;
    tourTitle: string;
    tourDate: string;
    guests: number;
    customerName: string;
    isPendingFollowUp: boolean;
  } | null>(null);

  useEffect(() => {
    if (!tour) return;
    setTourDate(tour.nextDepartureDate);
    setGuests(Math.min(2, Math.max(1, tour.spotsAvailable || 1)));
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setSpecialRequests('');
    setConfirmedReceipt(null);
    setErrorMessage('');
  }, [tour]);

  if (!tour) return null;

  const maxGuestsAllowed = Math.min(20, Math.max(1, tour.spotsAvailable || tour.maxCapacity));
  const totalUsd = Number((tour.priceUsd * guests).toFixed(2));

  const handlePublishCatalogAndContinue = async () => {
    if (!onPublishStarterCatalog) return;
    setPublishingCatalog(true);
    setErrorMessage('');
    try {
      await onPublishStarterCatalog();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible publicar el catálogo inicial.',
      );
    } finally {
      setPublishingCatalog(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!user) {
      setErrorMessage('Inicia sesión con tu cuenta de Google para registrar tu reservación.');
      void onSignIn();
      return;
    }

    if (tour.isPreviewOnly) {
      setErrorMessage(
        'Esta ruta aún no ha sido publicada en la base de datos por el administrador.',
      );
      return;
    }

    if (tour.spotsAvailable < guests) {
      setErrorMessage(`Solo quedan ${tour.spotsAvailable} cupos disponibles para esta salida.`);
      return;
    }

    setSubmitting(true);
    try {
      const cleanName = customerName.trim();
      const cleanEmail = customerEmail.trim();
      const cleanPhone = customerPhone.trim();
      if (cleanName.length < 2) {
        throw new Error('Ingresa el nombre completo del titular.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Ingresa un correo electrónico válido.');
      }
      if (cleanPhone.length < 7) {
        throw new Error('Ingresa un número de teléfono o WhatsApp válido.');
      }

      const randSuffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const paymentReference = `RES-${Date.now().toString(36).toUpperCase()}-${randSuffix}`;

      const reservationId = await createReservation({
        userId: user.uid,
        tourId: tour.id,
        tourTitle: tour.title,
        tourDate,
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        guests,
        unitPriceUsd: tour.priceUsd,
        totalUsd,
        paymentMethod: 'transfer',
        paymentReference,
        cardLast4: '',
        specialRequests,
        initialStatus: 'pending',
      });

      setConfirmedReceipt({
        reservationId,
        authResult: {
          authorized: true,
          paymentReference,
          paymentMethod: 'transfer',
          cardLast4: '',
          paymentChannelLabel: 'Pago por transferencia (Seguimiento IgleTurismo)',
          totalUsd,
          currency: 'USD',
          authorizedAt: new Date().toISOString(),
        },
        tourTitle: tour.title,
        tourDate,
        guests,
        customerName: cleanName,
        isPendingFollowUp: true,
      });
      onBookingCompleted(reservationId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Ocurrió un error al registrar tu reservación.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl my-auto">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-800 truncate">
              {tour.region} · {tour.department} · {tour.duration}
            </p>
            <h2
              id="booking-modal-title"
              className="text-xl font-semibold text-slate-900 truncate"
            >
              {tour.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="w-10 h-10 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedReceipt ? (
          <div className="p-8 md:p-10 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 text-emerald-700 mb-3">
              <CheckCircle2 className="w-7 h-7 shrink-0" />
              <span className="text-sm font-semibold">
                {confirmedReceipt.isPendingFollowUp
                  ? 'Reservación registrada para seguimiento'
                  : 'Pago autorizado y reservación confirmada'}
              </span>
            </div>
            <h3 className="text-2xl font-semibold text-slate-900 mb-2">
              Comprobante de Reservación
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              {confirmedReceipt.isPendingFollowUp
                ? `Tu solicitud fue registrada correctamente. En breve te contactará personal de IgleTurismo para enviarte el link de pago e información relacionada a la excursión (abordaje en ${tour.departurePoint}).`
                : `Tu espacio ha sido reservado con éxito. Conserva tu código de autorización para el abordaje en ${tour.departurePoint}.`}
            </p>

            <div className="border border-slate-200 rounded-xl bg-slate-50 p-6 space-y-4 mb-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">
                    {confirmedReceipt.isPendingFollowUp
                      ? 'Código de reservación'
                      : 'Referencia de pago'}
                  </span>
                  <span className="text-base font-mono font-semibold text-slate-900">
                    {confirmedReceipt.authResult.paymentReference}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500 block">
                    {confirmedReceipt.isPendingFollowUp ? 'Total de la excursión' : 'Total pagado'}
                  </span>
                  <span className="text-xl font-mono font-semibold text-cyan-800 tabular-nums">
                    ${confirmedReceipt.authResult.totalUsd.toFixed(2)} USD
                  </span>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Ruta turística</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {confirmedReceipt.tourTitle}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Titular de reserva</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {confirmedReceipt.customerName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Fecha de salida</dt>
                  <dd className="font-mono text-slate-900 mt-0.5">{confirmedReceipt.tourDate}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Viajeros</dt>
                  <dd className="font-medium text-slate-900 mt-0.5 tabular-nums">
                    {confirmedReceipt.guests}{' '}
                    {confirmedReceipt.guests === 1 ? 'persona' : 'personas'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Método de pago</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {confirmedReceipt.authResult.paymentChannelLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">ID interno</dt>
                  <dd className="font-mono text-xs text-slate-700 mt-0.5">
                    {confirmedReceipt.reservationId}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir comprobante</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-cyan-800 text-white rounded-lg text-sm font-semibold hover:bg-cyan-900 transition-colors cursor-pointer"
              >
                Finalizar y ver mis reservas
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Column: Tour Editorial Details */}
            <div className="lg:col-span-5 p-6 md:p-8 border-b lg:border-b-0 lg:border-r border-slate-200 space-y-6 bg-slate-50/60">
              <div className="aspect-4/3 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <TourImage
                  src={tour.imageUrl}
                  alt={tour.title}
                  title={tour.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div>
                <p className="text-sm text-slate-700 leading-relaxed">{tour.description}</p>
              </div>

              <div className="space-y-2.5 text-sm border-t border-slate-200 pt-5">
                <div className="flex items-start gap-2.5 text-slate-700">
                  <MapPin className="w-4 h-4 text-cyan-800 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-medium text-slate-900">Punto de abordaje:</strong>{' '}
                    {tour.departurePoint}
                  </span>
                </div>
                <div className="flex items-start gap-2.5 text-slate-700">
                  <Calendar className="w-4 h-4 text-cyan-800 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-medium text-slate-900">Próxima salida:</strong>{' '}
                    <span className="font-mono">{tour.nextDepartureDate}</span>
                  </span>
                </div>
                <div className="flex items-start gap-2.5 text-slate-700">
                  <Users className="w-4 h-4 text-cyan-800 shrink-0 mt-0.5" />
                  <span className="tabular-nums">
                    <strong className="font-medium text-slate-900">Disponibilidad:</strong>{' '}
                    {tour.spotsAvailable} cupos disponibles de {tour.maxCapacity}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                  Atractivos destacados
                </h4>
                <ul className="space-y-1.5 text-sm text-slate-600">
                  {tour.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="text-cyan-700 font-bold" aria-hidden="true">
                        ·
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                  El tour incluye
                </h4>
                <ul className="space-y-1.5 text-sm text-slate-600">
                  {tour.includes.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Column: Booking & Payment Gateway */}
            <form onSubmit={handleSubmit} className="lg:col-span-7 p-6 md:p-8 space-y-6">
              {tour.isPreviewOnly && (
                <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm space-y-2">
                  <p className="font-medium">
                    Catálogo pendiente de publicación en la base de datos.
                  </p>
                  {isAdmin && onPublishStarterCatalog ? (
                    <button
                      type="button"
                      onClick={handlePublishCatalogAndContinue}
                      disabled={publishingCatalog}
                      className="px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {publishingCatalog
                        ? 'Publicando rutas...'
                        : 'Publicar catálogo inicial en Firebase ahora'}
                    </button>
                  ) : (
                    <p className="text-xs text-amber-800">
                      El administrador debe activar las rutas en el panel para habilitar pagos en
                      línea.
                    </p>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">
                  01. Datos de tu reservación
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="res-date"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Fecha de salida
                    </label>
                    <input
                      id="res-date"
                      type="date"
                      required
                      value={tourDate}
                      onChange={(e) => setTourDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1.5">
                      Cantidad de viajeros
                    </span>
                    <div className="flex items-center justify-between border border-slate-300 rounded-lg px-2 py-1">
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.max(1, g - 1))}
                        aria-label="Reducir viajeros"
                        className="w-9 h-9 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-semibold tabular-nums text-slate-900">
                        {guests} {guests === 1 ? 'persona' : 'personas'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.min(maxGuestsAllowed, g + 1))}
                        aria-label="Aumentar viajeros"
                        className="w-9 h-9 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="res-name"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Nombre completo
                    </label>
                    <input
                      id="res-name"
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Ej. Ana Sofía Morales"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="res-phone"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Teléfono / WhatsApp
                    </label>
                    <input
                      id="res-phone"
                      type="tel"
                      required
                      maxLength={25}
                      placeholder="Ej. +503 7000 0000"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="res-email"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Correo electrónico para comprobante
                    </label>
                    <input
                      id="res-email"
                      type="email"
                      required
                      maxLength={120}
                      placeholder="Ej. correo@ejemplo.com"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="res-notes"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Notas o punto de abordaje preferido (opcional)
                    </label>
                    <input
                      id="res-notes"
                      type="text"
                      maxLength={500}
                      placeholder="Ej. Abordaje en Santa Tecla, preferencia vegetariana..."
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-lg font-semibold text-slate-900">
                    02. Pago por transferencia
                  </h3>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-800">
                    <Landmark className="w-3.5 h-3.5" />
                    <span>Seguimiento personalizado</span>
                  </span>
                </div>

                <div className="space-y-2 p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-sm font-semibold text-slate-900">
                    Pago por transferencia
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Presiona el botón <strong>Hacer Reservación</strong> y en breve le contactará
                    personal de IgleTurismo para enviarle el link de pago e información relacionada
                    a la excursión.
                  </p>
                </div>

                {!user && (
                  <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Inicia sesión con tu cuenta de Google para registrar tu reservación y darle
                      seguimiento en Mis Reservas.
                    </p>
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Continuar con Google</span>
                    </button>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-sm"
                >
                  {errorMessage}
                </div>
              )}

              {/* Totals & Primary Reservation Action */}
              <div className="border-t border-slate-200 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500 block tabular-nums">
                    ${tour.priceUsd.toFixed(2)} USD × {guests}{' '}
                    {guests === 1 ? 'viajero' : 'viajeros'}
                  </span>
                  <span className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">
                    ${totalUsd.toFixed(2)} USD
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || Boolean(tour.isPreviewOnly)}
                  className="px-6 py-3 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? 'Registrando reservación...' : 'Hacer Reservación'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
