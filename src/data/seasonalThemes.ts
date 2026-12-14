export type SeasonalThemeId =
  | 'default'
  | 'auto_mes'
  | 'enero_inicio_anio'
  | 'febrero_amor_amistad'
  | 'marzo_abril_semana_santa'
  | 'mayo_madres_flores'
  | 'junio_naturaleza'
  | 'julio_montania'
  | 'agosto_agostinas'
  | 'septiembre_independencia'
  | 'octubre_tradiciones'
  | 'noviembre_farolitos'
  | 'diciembre_navidad';

export interface SeasonalThemeSpec {
  id: Exclude<SeasonalThemeId, 'auto_mes'>;
  name: string;
  monthLabel: string;
  description: string;
  pageBgClass: string;
  sectionBandClass: string;
  cardBorderClass: string;
  accentTextClass: string;
  primaryBtnClass: string;
  heroCtaClass: string;
  heroKickerClass: string;
  announcementClass: string;
  swatches: [string, string, string];
}

export const SEASONAL_THEMES: SeasonalThemeSpec[] = [
  {
    id: 'default',
    name: 'Clásico Igle Turismo',
    monthLabel: 'Todo el año',
    description: 'Pizarra clara y turquesa volcánico equilibrado.',
    pageBgClass: 'bg-slate-50',
    sectionBandClass: 'bg-white',
    cardBorderClass: 'border-slate-200',
    accentTextClass: 'text-cyan-800',
    primaryBtnClass: 'bg-cyan-800 hover:bg-cyan-900 text-white',
    heroCtaClass: 'bg-cyan-600 hover:bg-cyan-500 text-white',
    heroKickerClass: 'text-cyan-200',
    announcementClass: 'border-cyan-200 bg-cyan-50 text-cyan-950',
    swatches: ['#F8FAFC', '#FFFFFF', '#155E75'],
  },
  {
    id: 'enero_inicio_anio',
    name: 'Inicio de Año',
    monthLabel: 'Enero',
    description: 'Marfil cálido y dorado luminoso para nuevos propósitos de viaje.',
    pageBgClass: 'bg-amber-50/40',
    sectionBandClass: 'bg-amber-50/60',
    cardBorderClass: 'border-amber-200/80',
    accentTextClass: 'text-amber-800',
    primaryBtnClass: 'bg-amber-700 hover:bg-amber-800 text-white',
    heroCtaClass: 'bg-amber-600 hover:bg-amber-500 text-white',
    heroKickerClass: 'text-amber-200',
    announcementClass: 'border-amber-200 bg-amber-50 text-amber-950',
    swatches: ['#FFFBEB', '#FFFFFF', '#B45309'],
  },
  {
    id: 'febrero_amor_amistad',
    name: 'Amor y Amistad',
    monthLabel: 'Febrero',
    description: 'Rosa suave y carmesí elegante para escapadas en pareja y amigos.',
    pageBgClass: 'bg-rose-50/45',
    sectionBandClass: 'bg-rose-50/70',
    cardBorderClass: 'border-rose-200/80',
    accentTextClass: 'text-rose-700',
    primaryBtnClass: 'bg-rose-700 hover:bg-rose-800 text-white',
    heroCtaClass: 'bg-rose-600 hover:bg-rose-500 text-white',
    heroKickerClass: 'text-rose-200',
    announcementClass: 'border-rose-200 bg-rose-50 text-rose-950',
    swatches: ['#FFF1F2', '#FFFFFF', '#BE123C'],
  },
  {
    id: 'marzo_abril_semana_santa',
    name: 'Vacaciones de Semana Santa',
    monthLabel: 'Marzo y Abril',
    description: 'Violeta solemne y arena soleada de temporada veraniega.',
    pageBgClass: 'bg-violet-50/40',
    sectionBandClass: 'bg-violet-50/60',
    cardBorderClass: 'border-violet-200/80',
    accentTextClass: 'text-violet-800',
    primaryBtnClass: 'bg-violet-800 hover:bg-violet-900 text-white',
    heroCtaClass: 'bg-violet-600 hover:bg-violet-500 text-white',
    heroKickerClass: 'text-violet-200',
    announcementClass: 'border-violet-200 bg-violet-50 text-violet-950',
    swatches: ['#F5F3FF', '#FFFFFF', '#5B21B6'],
  },
  {
    id: 'mayo_madres_flores',
    name: 'Mes de las Madres y Flores',
    monthLabel: 'Mayo',
    description: 'Tonos florales suaves y ciruela vibrante en homenaje familiar.',
    pageBgClass: 'bg-fuchsia-50/35',
    sectionBandClass: 'bg-fuchsia-50/55',
    cardBorderClass: 'border-fuchsia-200/80',
    accentTextClass: 'text-fuchsia-800',
    primaryBtnClass: 'bg-fuchsia-800 hover:bg-fuchsia-900 text-white',
    heroCtaClass: 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white',
    heroKickerClass: 'text-fuchsia-200',
    announcementClass: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-950',
    swatches: ['#FDF4FF', '#FFFFFF', '#86198F'],
  },
  {
    id: 'junio_naturaleza',
    name: 'Invierno Verde y Ecoturismo',
    monthLabel: 'Junio',
    description: 'Bosque húmedo, ríos vivos y frescura esmeralda.',
    pageBgClass: 'bg-emerald-50/45',
    sectionBandClass: 'bg-emerald-50/65',
    cardBorderClass: 'border-emerald-200/80',
    accentTextClass: 'text-emerald-800',
    primaryBtnClass: 'bg-emerald-800 hover:bg-emerald-900 text-white',
    heroCtaClass: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    heroKickerClass: 'text-emerald-200',
    announcementClass: 'border-emerald-200 bg-emerald-50 text-emerald-950',
    swatches: ['#ECFDF5', '#FFFFFF', '#065F46'],
  },
  {
    id: 'julio_montania',
    name: 'Temporada de Montaña',
    monthLabel: 'Julio',
    description: 'Cielo despejado y azul cordillera para rutas de altura.',
    pageBgClass: 'bg-sky-50/50',
    sectionBandClass: 'bg-sky-50/75',
    cardBorderClass: 'border-sky-200/80',
    accentTextClass: 'text-sky-800',
    primaryBtnClass: 'bg-sky-800 hover:bg-sky-900 text-white',
    heroCtaClass: 'bg-sky-600 hover:bg-sky-500 text-white',
    heroKickerClass: 'text-sky-200',
    announcementClass: 'border-sky-200 bg-sky-50 text-sky-950',
    swatches: ['#F0F9FF', '#FFFFFF', '#075985'],
  },
  {
    id: 'agosto_agostinas',
    name: 'Fiestas Agostinas',
    monthLabel: 'Agosto',
    description: 'Azul festivo y acentos vibrantes de vacaciones capitalinas.',
    pageBgClass: 'bg-indigo-50/45',
    sectionBandClass: 'bg-indigo-50/65',
    cardBorderClass: 'border-indigo-200/80',
    accentTextClass: 'text-indigo-800',
    primaryBtnClass: 'bg-indigo-800 hover:bg-indigo-900 text-white',
    heroCtaClass: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    heroKickerClass: 'text-indigo-200',
    announcementClass: 'border-indigo-200 bg-indigo-50 text-indigo-950',
    swatches: ['#EEF2FF', '#FFFFFF', '#3730A3'],
  },
  {
    id: 'septiembre_independencia',
    name: 'Mes Cívico e Independencia',
    monthLabel: 'Septiembre',
    description: 'Azul cobalto y blanco nacional en honor a El Salvador.',
    pageBgClass: 'bg-blue-50/50',
    sectionBandClass: 'bg-blue-50/75',
    cardBorderClass: 'border-blue-200/80',
    accentTextClass: 'text-blue-800',
    primaryBtnClass: 'bg-blue-800 hover:bg-blue-900 text-white',
    heroCtaClass: 'bg-blue-600 hover:bg-blue-500 text-white',
    heroKickerClass: 'text-blue-200',
    announcementClass: 'border-blue-200 bg-blue-50 text-blue-950',
    swatches: ['#EFF6FF', '#FFFFFF', '#1E40AF'],
  },
  {
    id: 'octubre_tradiciones',
    name: 'Cultura y Tradiciones',
    monthLabel: 'Octubre',
    description: 'Terracota cálida y cobre otoñal para pueblos coloniales.',
    pageBgClass: 'bg-orange-50/40',
    sectionBandClass: 'bg-orange-50/65',
    cardBorderClass: 'border-orange-200/80',
    accentTextClass: 'text-orange-800',
    primaryBtnClass: 'bg-orange-700 hover:bg-orange-800 text-white',
    heroCtaClass: 'bg-orange-600 hover:bg-orange-500 text-white',
    heroKickerClass: 'text-orange-200',
    announcementClass: 'border-orange-200 bg-orange-50 text-orange-950',
    swatches: ['#FFF7ED', '#FFFFFF', '#C2410C'],
  },
  {
    id: 'noviembre_farolitos',
    name: 'Farolitos y Clima Fresco',
    monthLabel: 'Noviembre',
    description: 'Luz cálida de farolitos y atardeceres de montaña.',
    pageBgClass: 'bg-amber-50/50',
    sectionBandClass: 'bg-orange-50/55',
    cardBorderClass: 'border-amber-200',
    accentTextClass: 'text-amber-900',
    primaryBtnClass: 'bg-amber-800 hover:bg-amber-900 text-white',
    heroCtaClass: 'bg-amber-600 hover:bg-amber-500 text-white',
    heroKickerClass: 'text-amber-200',
    announcementClass: 'border-amber-200 bg-amber-50 text-amber-950',
    swatches: ['#FEF3C7', '#FFFFFF', '#92400E'],
  },
  {
    id: 'diciembre_navidad',
    name: 'Navidad y Fin de Año',
    monthLabel: 'Diciembre',
    description: 'Verde pino festivo y espíritu navideño en familia.',
    pageBgClass: 'bg-emerald-50/40',
    sectionBandClass: 'bg-red-50/35',
    cardBorderClass: 'border-emerald-200',
    accentTextClass: 'text-emerald-800',
    primaryBtnClass: 'bg-emerald-800 hover:bg-emerald-900 text-white',
    heroCtaClass: 'bg-red-700 hover:bg-red-600 text-white',
    heroKickerClass: 'text-emerald-200',
    announcementClass: 'border-red-200 bg-red-50 text-red-950',
    swatches: ['#ECFDF5', '#FEF2F2', '#065F46'],
  },
];

export function getMonthThemeId(monthIndex: number): Exclude<SeasonalThemeId, 'auto_mes'> {
  switch (monthIndex) {
    case 0:
      return 'enero_inicio_anio';
    case 1:
      return 'febrero_amor_amistad';
    case 2:
    case 3:
      return 'marzo_abril_semana_santa';
    case 4:
      return 'mayo_madres_flores';
    case 5:
      return 'junio_naturaleza';
    case 6:
      return 'julio_montania';
    case 7:
      return 'agosto_agostinas';
    case 8:
      return 'septiembre_independencia';
    case 9:
      return 'octubre_tradiciones';
    case 10:
      return 'noviembre_farolitos';
    case 11:
      return 'diciembre_navidad';
    default:
      return 'default';
  }
}

export function resolveSeasonalTheme(themeId?: string): SeasonalThemeSpec {
  const effectiveId =
    themeId === 'auto_mes' ? getMonthThemeId(new Date().getMonth()) : themeId || 'default';
  return (
    SEASONAL_THEMES.find((t) => t.id === effectiveId) ||
    SEASONAL_THEMES[0]
  );
}
