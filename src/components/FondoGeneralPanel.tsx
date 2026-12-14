import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, PieChart, Save } from 'lucide-react';
import { saveFundConfigAdmin } from '../services/firestoreService';
import type { FundConfig } from '../types';

interface FondoGeneralPanelProps {
  fundConfig: FundConfig;
  totalRevenueUsd: number;
  todayRevenueUsd: number;
  onSaved: () => Promise<void>;
}

const FUND_PARTITIONS: Array<{
  key: keyof Omit<FundConfig, 'updatedAt'>;
  label: string;
  description: string;
  barClass: string;
}> = [
  {
    key: 'transportPct',
    label: 'Costos de transporte',
    description: 'Combustible, renta/mantenimiento de unidades y peajes de ruta',
    barClass: 'bg-cyan-700',
  },
  {
    key: 'viaticosPct',
    label: 'Viáticos',
    description: 'Alimentación, entradas a parques y logística en campo',
    barClass: 'bg-amber-600',
  },
  {
    key: 'danielAnayaPct',
    label: 'Socio Daniel Anaya',
    description: 'Participación operativa y dirección de rutas',
    barClass: 'bg-slate-800',
  },
  {
    key: 'kevinHernandezPct',
    label: 'Socio Kevin Hernández',
    description: 'Participación operativa, comercial y tecnología',
    barClass: 'bg-emerald-700',
  },
  {
    key: 'ahorroGeneralPct',
    label: 'Ahorro general',
    description: 'Reserva estratégica para contingencias y crecimiento',
    barClass: 'bg-indigo-700',
  },
];

export function FondoGeneralPanel({
  fundConfig,
  totalRevenueUsd,
  todayRevenueUsd,
  onSaved,
}: FondoGeneralPanelProps) {
  const [draft, setDraft] = useState<FundConfig>(fundConfig);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setDraft(fundConfig);
  }, [fundConfig]);

  const totalPct =
    Number(draft.transportPct || 0) +
    Number(draft.viaticosPct || 0) +
    Number(draft.danielAnayaPct || 0) +
    Number(draft.kevinHernandezPct || 0) +
    Number(draft.ahorroGeneralPct || 0);

  const isExactHundred = Math.abs(totalPct - 100) < 0.01;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedNotice(false);
    if (!isExactHundred) {
      setErrorMsg(`La suma actual es ${totalPct.toFixed(1)}%. Debe ser exactamente 100%.`);
      return;
    }
    setSaving(true);
    try {
      await saveFundConfigAdmin(draft);
      setSavedNotice(true);
      await onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el fondo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="divide-y divide-slate-200">
      <div className="p-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-cyan-800 mb-1">
            <PieChart className="w-4 h-4" />
            <span className="text-xs font-semibold">Distribución Financiera</span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900">Fondo General de Igle Turismo</h2>
          <p className="text-xs text-slate-600 mt-1">
            Visualiza cómo se distribuyen los ingresos totales y del día entre costos, socios y
            ahorro.
          </p>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right">
            <span className="text-xs text-slate-500 block">Ingresos del día</span>
            <span className="text-lg font-mono font-semibold text-emerald-700 tabular-nums">
              ${todayRevenueUsd.toFixed(2)} USD
            </span>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-500 block">Fondo total acumulado</span>
            <span className="text-2xl font-mono font-semibold text-slate-900 tabular-nums">
              ${totalRevenueUsd.toFixed(2)} USD
            </span>
          </div>
        </div>
      </div>

      {/* Visual Horizontal Proportion Bar */}
      <div className="p-6 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium">Proporción actual de distribución</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isExactHundred ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            Total asignado: {totalPct.toFixed(1)}%
          </span>
        </div>
        <div className="h-4 w-full rounded-full bg-slate-100 overflow-hidden flex border border-slate-200">
          {FUND_PARTITIONS.map((item) => {
            const pct = Math.max(0, Number(draft[item.key] || 0));
            return (
              <div
                key={item.key}
                style={{ width: `${Math.min(100, pct)}%` }}
                title={`${item.label}: ${pct}%`}
                className={`${item.barClass} h-full transition-all`}
              />
            );
          })}
        </div>
      </div>

      {/* Distribution Breakdown Table & Interactive Editor */}
      <form onSubmit={handleSave} className="p-6 space-y-5">
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs"
          >
            {errorMsg}
          </div>
        )}

        {savedNotice && (
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Porcentajes de distribución del Fondo General guardados correctamente.</span>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Rubro / Beneficiario</th>
                <th className="py-3 px-4 w-36 text-right">Porcentaje (%)</th>
                <th className="py-3 px-4 text-right">Asignación Hoy</th>
                <th className="py-3 px-4 text-right">Asignación Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {FUND_PARTITIONS.map((item) => {
                const pct = Number(draft[item.key] || 0);
                const todayAmount = (todayRevenueUsd * pct) / 100;
                const totalAmount = (totalRevenueUsd * pct) / 100;

                return (
                  <tr key={item.key} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-3 h-3 rounded-xs shrink-0 ${item.barClass}`} />
                        <div>
                          <p className="font-semibold text-slate-900">{item.label}</p>
                          <p className="text-xs text-slate-500">{item.description}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={draft[item.key]}
                          onChange={(e) => {
                            setSavedNotice(false);
                            setDraft({ ...draft, [item.key]: Number(e.target.value) });
                          }}
                          className="w-20 px-2.5 py-1.5 text-right text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-700 tabular-nums"
                        />
                        <span className="text-xs font-mono text-slate-500">%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      ${todayAmount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      ${totalAmount.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Ajusta los porcentajes cuando cambie la estructura operativa; la suma debe ser 100%.
          </p>
          <button
            type="submit"
            disabled={saving || !isExactHundred}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-800 text-white text-xs font-semibold rounded-lg hover:bg-cyan-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Guardando...' : 'Guardar distribución del Fondo'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
