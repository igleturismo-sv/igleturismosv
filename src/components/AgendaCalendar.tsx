import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Trash2, X } from 'lucide-react';
import {
  createScheduledTripAdmin,
  deleteScheduledTripAdmin,
  updateScheduledTripAdmin,
} from '../services/firestoreService';
import type { ScheduledTrip, ScheduledTripInput, ScheduledTripStatus, Tour } from '../types';

interface AgendaCalendarProps {
  trips: ScheduledTrip[];
  tours: Tour[];
  onRefresh: () => Promise<void>;
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const STATUS_LABELS: Record<ScheduledTripStatus, string> = {
  scheduled: 'Programada',
  confirmed: 'Confirmada',
  completed: 'Realizada',
  cancelled: 'Cancelada',
};

function toDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function AgendaCalendar({ trips, tours, onRefresh }: AgendaCalendarProps) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [selectedTourId, setSelectedTourId] = useState('custom_route');
  const [tourTitle, setTourTitle] = useState('');
  const [tripDate, setTripDate] = useState(
    toDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  const [departureTime, setDepartureTime] = useState('06:00 AM');
  const [departurePoint, setDeparturePoint] = useState('Plaza Salvador del Mundo / Santa Tecla');
  const [capacity, setCapacity] = useState(24);
  const [status, setStatus] = useState<ScheduledTripStatus>('scheduled');
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, dateKey: toDateKey(viewYear, viewMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const tripsByDate = useMemo(() => {
    const map = new Map<string, ScheduledTrip[]>();
    for (const trip of trips) {
      const existing = map.get(trip.date) || [];
      existing.push(trip);
      map.set(trip.date, existing);
    }
    return map;
  }, [trips]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const openAddForDate = (dateKey: string) => {
    setEditingTripId(null);
    setTripDate(dateKey);
    const firstTour = tours[0];
    if (firstTour) {
      setSelectedTourId(firstTour.id);
      setTourTitle(firstTour.title);
      setDeparturePoint(firstTour.departurePoint);
      setCapacity(firstTour.maxCapacity);
    } else {
      setSelectedTourId('custom_route');
      setTourTitle('');
      setDeparturePoint('Plaza Salvador del Mundo / Santa Tecla');
      setCapacity(24);
    }
    setDepartureTime('06:00 AM');
    setStatus('scheduled');
    setNotes('');
    setIsPublic(true);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditTrip = (trip: ScheduledTrip) => {
    setEditingTripId(trip.id);
    setSelectedTourId(trip.tourId);
    setTourTitle(trip.tourTitle);
    setTripDate(trip.date);
    setDepartureTime(trip.departureTime);
    setDeparturePoint(trip.departurePoint);
    setCapacity(trip.capacity);
    setStatus(trip.status);
    setNotes(trip.notes);
    setIsPublic(trip.isPublic);
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleTourChoice = (tourId: string) => {
    setSelectedTourId(tourId);
    const found = tours.find((t) => t.id === tourId);
    if (found) {
      setTourTitle(found.title);
      setDeparturePoint(found.departurePoint);
      setCapacity(found.maxCapacity);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const payload: ScheduledTripInput = {
        tourId: selectedTourId || 'custom_route',
        tourTitle,
        date: tripDate,
        departureTime,
        departurePoint,
        capacity,
        status,
        notes,
        isPublic,
      };
      if (editingTripId) {
        await updateScheduledTripAdmin(editingTripId, payload);
      } else {
        await createScheduledTripAdmin(payload);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la fecha.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTrip = async (tripId: string) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteScheduledTripAdmin(tripId);
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo quitar la ruta.');
    } finally {
      setSaving(false);
    }
  };

  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className="divide-y divide-slate-200">
      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Agenda Mensual de Rutas Turísticas
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Haz clic en cualquier día para agregar una salida o en un viaje existente para editarlo
            o quitarlo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Mes anterior"
              className="p-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-4 py-1.5 text-sm font-semibold text-slate-900 min-w-[155px] text-center">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Mes siguiente"
              className="p-2 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openAddForDate(todayKey)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-cyan-800 text-white text-xs font-semibold rounded-lg hover:bg-cyan-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Programar ruta</span>
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="p-4">
        <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-lg overflow-hidden">
          {WEEKDAYS.map((dayName) => (
            <div
              key={dayName}
              className="bg-slate-50 border-r border-b border-slate-200 py-2 px-2 text-center text-xs font-semibold text-slate-600"
            >
              {dayName}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.dateKey) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[104px] bg-slate-50/50 border-r border-b border-slate-200"
                />
              );
            }

            const dayTrips = tripsByDate.get(cell.dateKey) || [];
            const isToday = cell.dateKey === todayKey;

            return (
              <div
                key={cell.dateKey}
                className={`min-h-[104px] p-2 border-r border-b border-slate-200 flex flex-col gap-1.5 transition-colors ${
                  isToday ? 'bg-cyan-50/40' : 'bg-white hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isToday ? 'font-bold text-cyan-800' : 'font-medium text-slate-700'
                    }`}
                  >
                    {cell.day}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAddForDate(cell.dateKey!)}
                    title={`Agregar ruta el ${cell.dateKey}`}
                    className="w-6 h-6 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {dayTrips.map((trip) => (
                    <button
                      key={trip.id}
                      type="button"
                      onClick={() => openEditTrip(trip)}
                      className={`w-full text-left px-2 py-1 rounded text-[11px] leading-tight border transition-colors cursor-pointer ${
                        trip.status === 'cancelled'
                          ? 'bg-rose-50 border-rose-200 text-rose-800 line-through'
                          : trip.status === 'confirmed'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : trip.status === 'completed'
                              ? 'bg-slate-100 border-slate-200 text-slate-700'
                              : 'bg-cyan-50 border-cyan-200 text-cyan-950'
                      }`}
                    >
                      <span className="font-semibold block truncate">{trip.tourTitle}</span>
                      <span className="font-mono text-[10px] opacity-80 block">
                        {trip.departureTime} · {trip.capacity} cupos
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming List below calendar for fast overview */}
      <div className="p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Salidas programadas del mes ({MONTH_NAMES[viewMonth]})
        </h3>
        {trips.filter((t) =>
          t.date.startsWith(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`),
        ).length === 0 ? (
          <p className="text-xs text-slate-500">
            No hay rutas agendadas para este mes todavía. Haz clic en cualquier día para programar
            una salida.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
            {trips
              .filter((t) =>
                t.date.startsWith(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`),
              )
              .map((trip) => (
                <div
                  key={trip.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">{trip.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {trip.departureTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{STATUS_LABELS[trip.status]}</span>
                    </div>
                    <p className="font-semibold text-slate-900 mt-0.5 truncate">{trip.tourTitle}</p>
                    <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {trip.departurePoint}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditTrip(trip)}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Editar / Quitar
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-cyan-800" />
                <h3 className="text-lg font-semibold text-slate-900">
                  {editingTripId ? 'Editar ruta agendada' : 'Agregar ruta a la Agenda'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Seleccionar ruta del catálogo
                </label>
                <select
                  value={selectedTourId}
                  onChange={(e) => handleTourChoice(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {tours.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} (${t.priceUsd.toFixed(2)})
                    </option>
                  ))}
                  <option value="custom_route">Ruta personalizada / privada</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre de la ruta a efectuar
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={tourTitle}
                  onChange={(e) => setTourTitle(e.target.value)}
                  placeholder="Ej. Volcán Ilamatepec y Coatepeque"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    required
                    value={tripDate}
                    onChange={(e) => setTripDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hora de salida
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    placeholder="06:00 AM"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cupo asignado
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={200}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ScheduledTripStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="scheduled">Programada</option>
                    <option value="confirmed">Confirmada</option>
                    <option value="completed">Realizada</option>
                    <option value="cancelled">Cancelada</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Punto de encuentro
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={departurePoint}
                  onChange={(e) => setDeparturePoint(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notas operativas (guía, motorista, unidad)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                />
                <span>Visible en próximas salidas para visitantes</span>
              </label>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                {editingTripId ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleRemoveTrip(editingTripId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Quitar de la agenda</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold bg-cyan-800 text-white rounded-lg hover:bg-cyan-900 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Guardando...' : editingTripId ? 'Guardar cambios' : 'Agregar ruta'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
