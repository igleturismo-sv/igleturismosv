import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Printer,
  RotateCcw,
  Ticket,
} from 'lucide-react';
import { cancelOwnReservation } from '../services/firestoreService';
import type { Reservation, ReservationStatus } from '../types';

interface MyReservationsViewProps {
  user: User | null;
  reservations: Reservation[];
  loading: boolean;
  onSignIn: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onBrowseTours: () => void;
}

const STATUS_DISPLAY: Record<
  ReservationStatus,
  { label: string; colorClass: string; icon: typeof CheckCircle2 }
> = {
  pending: { label: 'Pendiente', colorClass: 'text-amber-700', icon: Clock },
  paid: { label: 'Pagado', colorClass: 'text-cyan-800', icon: CreditCard },
  confirmed: { label: 'Confirmado', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  cancelled: { label: 'Cancelado', colorClass: 'text-rose-700', icon: Ban },
  refunded: { label: 'Reembolsado', colorClass: 'text-slate-600', icon: RotateCcw },
};

export function MyReservationsView({
  user,
  reservations,
  loading,
  onSignIn,
  onRefresh,
  onBrowseTours,
}: MyReservationsViewProps) {
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCancel = async (reservationId: string) => {
    setBusyId(reservationId);
    setErrorMsg('');
    try {
      await cancelOwnReservation(reservationId);
      setConfirmCancelId(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cancelar la reservación.',
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <section className="max-w-4xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <Ticket className="w-10 h-10 text-cyan-800 mx-auto" />
          <h2 className="text-2xl font-semibold text-slate-900">Mis Reservaciones</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Inicia sesión con tu cuenta de Google para ver tus boletos confirmados, descargar
            comprobantes de pago o gestionar tus próximas salidas.
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="px-5 py-2.5 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 transition-colors cursor-pointer"
          >
            Iniciar sesión con Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-12 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-800 mb-1">
            Historial de viajes · {user.email}
          </p>
          <h2 className="text-3xl font-semibold text-slate-900">Mis Reservaciones</h2>
        </div>
        <button
          type="button"
          onClick={onBrowseTours}
          className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Explorar más rutas
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="h-32 rounded-xl border border-slate-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : reservations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <Calendar className="w-9 h-9 text-slate-400 mx-auto" />
          <h3 className="text-lg font-semibold text-slate-900">
            Aún no tienes reservaciones registradas
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Elige una de nuestras rutas por el interior de El Salvador y reserva tu espacio en
            línea en minutos.
          </p>
          <button
            type="button"
            onClick={onBrowseTours}
            className="px-5 py-2.5 bg-cyan-800 text-white text-sm font-semibold rounded-lg hover:bg-cyan-900 transition-colors cursor-pointer"
          >
            Ver rutas disponibles
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {reservations.map((res) => {
            const statusMeta = STATUS_DISPLAY[res.status] || STATUS_DISPLAY.paid;
            const StatusIcon = statusMeta.icon;
            const canCancel = ['pending', 'paid', 'confirmed'].includes(res.status);

            return (
              <article
                key={res.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`inline-flex items-center gap-1 font-semibold ${statusMeta.colorClass}`}>
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{statusMeta.label}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{res.paymentReference}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Salida {res.tourDate}</span>
                  </div>

                  <h3 className="text-lg font-semibold text-slate-900 truncate">
                    {res.tourTitle}
                  </h3>

                  <p className="text-sm text-slate-600 tabular-nums">
                    Titular: {res.customerName} · {res.guests}{' '}
                    {res.guests === 1 ? 'viajero' : 'viajeros'} ·{' '}
                    {res.paymentMethod === 'cubo'
                      ? 'Cubo Pago (Link 3DS)'
                      : res.paymentMethod === 'card'
                        ? `Tarjeta **** ${res.cardLast4}`
                        : res.paymentMethod === 'transfer'
                          ? 'Pago por transferencia'
                          : 'Pago QR'}
                  </p>

                  {res.adminNotes && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      Nota del equipo: {res.adminNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end justify-between gap-3 shrink-0">
                  <span className="text-xl font-mono font-semibold text-slate-900 tabular-nums">
                    ${res.totalUsd.toFixed(2)} USD
                  </span>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Imprimir</span>
                    </button>

                    {canCancel && confirmCancelId !== res.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(res.id)}
                        className="px-3 py-1.5 text-xs font-medium border border-rose-200 text-rose-700 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}

                    {canCancel && confirmCancelId === res.id && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === res.id}
                          onClick={() => void handleCancel(res.id)}
                          className="px-3 py-1.5 text-xs font-semibold bg-rose-700 text-white rounded-lg hover:bg-rose-800 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {busyId === res.id ? 'Cancelando...' : 'Confirmar cancelación'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Mantener
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
