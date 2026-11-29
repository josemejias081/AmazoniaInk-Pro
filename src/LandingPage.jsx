import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  Eraser,
  FileCheck2,
  Grid,
  Layers,
  Lock,
  Maximize2,
  Ruler,
  ShieldCheck,
  Shirt,
  Sparkles,
  Upload,
  Zap
} from 'lucide-react';
import logo from '../sources/logo.jpeg';
import tshirtFrontImg from './assets/mockups/tshirt_front.jpg';
import hoodieFrontImg from './assets/mockups/hoodie_front.jpg';
import capFrontImg from './assets/mockups/cap_front.jpg';
import bookCoverImg from './assets/mockups/book_cover.jpg';
import toteBagImg from './assets/mockups/tote_bag.jpg';
import thermosBottleImg from './assets/mockups/thermos_bottle.jpg';
import { calculateDtfPricingQuote } from './utils/dtfOrderManager.js';

const STUDIO_MODULES = [
  {
    id: 'bg',
    step: '01',
    title: 'Quitar fondo',
    badge: 'CUENTAGOTAS · IA',
    icon: Eraser,
    description: 'Knockout y contracción DTF.'
  },
  {
    id: 'halftone',
    step: '02',
    title: 'Semitonos',
    badge: 'LPI',
    icon: Grid,
    description: 'Tramas DTF y fotolitos.'
  },
  {
    id: 'vector',
    step: '03',
    title: 'Vectorizar',
    badge: 'SVG',
    icon: Layers,
    description: 'Separación SVG y pantallas.'
  },
  {
    id: 'scale',
    step: '04',
    title: 'Escalar y espejo',
    badge: '300 DPI',
    icon: Maximize2,
    description: 'Medidas en cm a 300 DPI.'
  },
  {
    id: 'gangsheet',
    step: '05',
    title: 'Plancha DTF',
    badge: '58 CM',
    icon: Ruler,
    description: 'Montaje de varios diseños.'
  },
  {
    id: 'mockups',
    step: '06',
    title: 'Mockups 3D',
    badge: 'FICHAS',
    icon: Shirt,
    description: 'Camisetas, tazas, gorras y libros.'
  },
  {
    id: 'export',
    step: '07',
    title: 'Exportación',
    badge: 'PNG · SVG',
    icon: Download,
    description: 'PNG 300 DPI, SVG y fotolitos.'
  }
];

// Cambiar a `true` cuando se habilite la cotización comercial / pasarela de pagos en la landing
const SHOW_DTF_PRICING_CALCULATOR = false;

const FAQ_ITEMS = [
  {
    q: '¿Mis diseños o los logos de mis clientes son privados?',
    a: 'Totalmente. Todo se trabaja directo en tu navegador, sin subir tus imágenes a servidores externos ni a la nube. Tus archivos y los de tus clientes se quedan siempre en tu equipo.'
  },
  {
    q: '¿Puedo armar metros completos de DTF listos para mandar a imprimir?',
    a: 'Sí. Puedes acomodar varios diseños en una misma plancha de 58 o 60 cm de ancho y descargarla en alta calidad lista para imprimir. Si tu rollo pasa del metro de largo, también puedes bajarlo dividido en tramos de 1 metro para trabajarlo más cómodo.'
  },
  {
    q: '¿Los archivos vectorizados sirven para vinilo textil o para abrir en Illustrator y Corel?',
    a: 'Sí. Al vectorizar obtienes trazos limpios y suaves que puedes abrir sin problema en Illustrator, CorelDRAW o enviar directo a tu plotter de corte de vinilo, ya con el tamaño real en centímetros.'
  },
  {
    q: '¿Cuando descargo un diseño sale con el tamaño exacto en centímetros?',
    a: 'Sí. Si configuraste tu logo a 28 cm de ancho, al abrirlo en tu programa de impresión o diseño llegará exactamente a 28 cm, sin tener que volver a medirlo ni perder nitidez.'
  },
  {
    q: '¿Para qué sirve la Ficha de Aprobación de Cliente en los Mockups?',
    a: 'Con un solo clic creas una lámina profesional lista para enviar por WhatsApp antes de estampar. Muestra cómo quedará el diseño en la prenda o taza, las medidas reales en centímetros y un código de pedido para evitar malentendidos con tu cliente.'
  },
  {
    q: '¿Necesito instalar algún programa o pagar suscripción para usar la app?',
    a: 'No. Funciona gratis y directo desde tu navegador, sin instalaciones ni registros complicados. Solo sube tu imagen y empieza a preparar tus archivos para estampar.'
  }
];

export default function LandingPage({
  onEnterStudio,
  onUploadAndEnter,
  skipLandingNextTime = false,
  onToggleSkipLanding = () => {},
  hasActiveSession = false
}) {
  const [isDraggingHero, setIsDraggingHero] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  // Estado de la mini-calculadora interactiva de metros DTF en la Landing
  const [calcMeters, setCalcMeters] = useState(3.5);
  const [calcBasePrice, setCalcBasePrice] = useState(12.5);
  const [calcBillingMode, setCalcBillingMode] = useState('exact');
  const [calcUrgent, setCalcUrgent] = useState(false);

  const liveQuote = useMemo(
    () =>
      calculateDtfPricingQuote({
        sheetWidthCm: 58,
        usedHeightCm: Math.round(calcMeters * 100),
        basePricePerMeter: calcBasePrice,
        billingMode: calcBillingMode,
        taxRatePercent: 21,
        urgentProduction: calcUrgent,
        currency: 'EUR'
      }),
    [calcMeters, calcBasePrice, calcBillingMode, calcUrgent]
  );

  const handleHeroDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingHero(false);
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length > 0) {
      onUploadAndEnter(files);
    }
  };

  const handleHeroFileInput = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 0) {
      onUploadAndEnter(files);
    }
    event.target.value = '';
  };

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* ====================================================================
          1. BARRA DE NAVEGACIÓN SUPERIOR (STICKY NAVBAR)
      ==================================================================== */}
      <header className="sticky top-0 z-40 border-b border-stone-800/80 bg-stone-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#inicio" className="flex items-center gap-3 group">
            <img
              src={logo}
              alt="AmazoniaInk Pro"
              className="h-10 w-10 rounded-xl border border-stone-700 object-cover shadow-md shadow-emerald-500/10"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-white">
                  AmazoniaInk{' '}
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-xs font-black text-green-950">
                    Pro
                  </span>
                </span>
              </div>
              <p className="hidden text-[11px] text-stone-400 sm:block">
                DTF • Sublimación • Serigrafía
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-stone-300 lg:flex">
            <a href="#modulos" className="transition hover:text-emerald-400">
              7 Módulos
            </a>
            <a href="#mockups" className="transition hover:text-emerald-400">
              Mockups 3D
            </a>
            {SHOW_DTF_PRICING_CALCULATOR ? (
              <a href="#tarifas" className="transition hover:text-emerald-400">
                Calculadora DTF
              </a>
            ) : (
              <a href="#taller" className="transition hover:text-emerald-400">
                Para tu Taller
              </a>
            )}
            <a href="#flujo" className="transition hover:text-emerald-400">
              Flujo de Taller
            </a>
            <a href="#faq" className="transition hover:text-emerald-400">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEnterStudio('gangsheet')}
              className="hidden rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-bold text-stone-200 transition hover:border-emerald-500/50 hover:bg-stone-800 sm:inline-flex sm:items-center sm:gap-1.5 cursor-pointer"
            >
              <Ruler className="h-3.5 w-3.5 text-emerald-400" />
              <span>Armar Metro DTF</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterStudio('bg')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-stone-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer"
            >
              <span>{hasActiveSession ? 'Volver al Estudio' : 'Abrir Estudio Gratis'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          2. HERO PRINCIPAL (ABOVE THE FOLD + DROPZONE DIRECTO)
      ==================================================================== */}
      <section
        id="inicio"
        className="relative overflow-hidden border-b border-stone-800/80"
      >
        {/* Resplandor ambiental sutil */}
        <div
          className="pointer-events-none absolute -top-32 left-1/2 h-[460px] w-[780px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-[120px]"
          aria-hidden="true"
        />

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          {/* Columna Izquierda: Propuesta de valor + CTAs + Dropzone */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Suite de Preimpresión 100% Local · Sin Suscripciones ni Nube</span>
            </div>

            <h1 className="text-3xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl">
              Preimpresión Industrial,{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">
                Creador de Metros DTF
              </span>{' '}
              y Mockups 3D en tu navegador.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
              Elimina fondos complejos sin halos blancos, genera semitonos tacto cero, vectoriza en{' '}
              <strong className="text-white">Curvas Bézier Cúbicas</strong>, arma bobinas de{' '}
              <strong className="text-white">58–60 cm a 300 DPI</strong> hasta 2.5 metros y envía{' '}
              <strong className="text-white">Fichas de Aprobación Fotorrealistas</strong> a tus clientes en segundos.
            </p>

            {/* Botones CTA Principales */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnterStudio('bg')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-stone-950 shadow-xl shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer"
              >
                <Zap className="h-4 w-4" />
                <span>Entrar al Estudio Completo</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onEnterStudio('gangsheet')}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3.5 text-sm font-bold text-stone-100 transition hover:border-emerald-500/50 hover:bg-stone-800 cursor-pointer"
              >
                <Ruler className="h-4 w-4 text-emerald-400" />
                <span>Creador de Metros (58 cm)</span>
              </button>
            </div>

            {/* Dropzone Directo desde la Landing al Estudio */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingHero(true);
              }}
              onDragLeave={() => setIsDraggingHero(false)}
              onDrop={handleHeroDrop}
              className={`rounded-2xl border-2 border-dashed p-4 transition ${
                isDraggingHero
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : 'border-stone-800 bg-stone-900/70 hover:border-emerald-500/50'
              }`}
            >
              <label className="flex cursor-pointer items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Upload className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white sm:text-sm">
                    Suelta tu diseño aquí o haz clic para empezar al instante
                  </div>
                  <div className="text-[11px] text-stone-400">
                    Admite PNG, JPG y WebP de alta resolución · Se abre directo en 1. Quitar Fondo
                  </div>
                </div>
                <span className="hidden rounded-lg border border-stone-700 bg-stone-800 px-3 py-1.5 text-[11px] font-bold text-emerald-300 sm:inline-block">
                  Subir archivo
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleHeroFileInput}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Indicadores Técnicos Verificables */}
            <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
              {[
                { value: '300 DPI', label: 'Metadatos pHYs reales' },
                { value: '220 MPx', label: 'Rollos hasta 2.5 m' },
                { value: 'Bézier', label: 'SVG Illustrator / Corte' },
                { value: '100% Local', label: 'Cero subida a nube' }
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-stone-800/90 bg-stone-900/60 px-3 py-2.5"
                >
                  <div className="font-mono text-sm font-black text-emerald-400">{stat.value}</div>
                  <div className="text-[11px] text-stone-400">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Columna Derecha: Composición Visual Fotorrealista con Activos Reales del Proyecto */}
          <div className="relative lg:col-span-6">
            <div className="rounded-3xl border border-stone-800 bg-stone-900/80 p-4 shadow-2xl shadow-black/60">
              {/* Barra superior estilo aplicación */}
              <div className="mb-3 flex items-center justify-between border-b border-stone-800 pb-2.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 font-mono text-stone-400">
                    AmazoniaInk Pro • Vista de Preimpresión y Mockups
                  </span>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  58 cm @ 300 DPI
                </span>
              </div>

              {/* Collage fotorrealista de soportes reales */}
              <div className="grid grid-cols-12 gap-3">
                <button
                  type="button"
                  onClick={() => onEnterStudio('mockups')}
                  className="group relative col-span-7 overflow-hidden rounded-2xl border border-stone-800 bg-stone-950 text-left cursor-pointer"
                >
                  <img
                    src={tshirtFrontImg}
                    alt="Mockup fotorrealista de camiseta frontal"
                    className="h-72 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-80"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950 via-stone-950/70 to-transparent p-3">
                    <div className="text-xs font-bold text-white">Mockups Fotorrealistas 3D</div>
                    <div className="text-[10px] text-emerald-300">
                      Camisetas, Tazas 360°, Gorras, Termos y Libros →
                    </div>
                  </div>
                </button>

                <div className="col-span-5 grid grid-rows-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onEnterStudio('mockups')}
                    className="group relative overflow-hidden rounded-2xl border border-stone-800 bg-stone-950 text-left cursor-pointer"
                  >
                    <img
                      src={capFrontImg}
                      alt="Mockup fotorrealista de gorra estructurada"
                      className="h-34 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-[154px]"
                    />
                    <span className="absolute bottom-2 left-2 rounded-md bg-stone-950/85 px-2 py-0.5 text-[10px] font-semibold text-stone-200">
                      Gorra 6 Paneles
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEnterStudio('mockups')}
                    className="group relative overflow-hidden rounded-2xl border border-stone-800 bg-stone-950 text-left cursor-pointer"
                  >
                    <img
                      src={thermosBottleImg}
                      alt="Mockup fotorrealista de termo cilíndrico"
                      className="h-34 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-[154px]"
                    />
                    <span className="absolute bottom-2 left-2 rounded-md bg-stone-950/85 px-2 py-0.5 text-[10px] font-semibold text-stone-200">
                      Termo & Taza 11oz 360°
                    </span>
                  </button>
                </div>
              </div>

              {/* Barra inferior de acceso rápido */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-950/90 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-stone-300">
                  <FileCheck2 className="h-4 w-4 text-emerald-400" />
                  <span>Incluye exportación de Ficha Técnica de Aprobación para WhatsApp</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterStudio('mockups')}
                  className="font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  Probar Mockups →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          3. FLUJO DE TRABAJO: SIETE PASOS (DISEÑO MINIMALISTA 8 TARJETAS)
      ==================================================================== */}
      <section
        id="modulos"
        className="border-b border-stone-900 bg-stone-950 py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400">
              <span>◇</span>
              <span>Flujo de trabajo</span>
            </span>
            <h2 className="mt-4 text-3xl font-extrabold leading-[1.06] tracking-tight text-stone-100 sm:text-5xl">
              Siete pasos.
              <span className="block text-stone-600">Del archivo del cliente a la prensa.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-stone-400 sm:text-base">
              Cada herramienta abre directamente en el estudio. Úsalas en orden o salta a la que
              necesites.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {STUDIO_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onEnterStudio(mod.id)}
                  className="group relative flex flex-col gap-2.5 rounded-[18px] border border-stone-800 bg-stone-900 p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500 hover:bg-gradient-to-b hover:from-emerald-950/60 hover:to-stone-900 cursor-pointer"
                >
                  <span className="absolute right-4 top-4 font-mono text-[10px] tracking-widest text-stone-600">
                    {mod.step}
                  </span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 bg-stone-800 text-emerald-400 transition group-hover:border-emerald-400 group-hover:bg-emerald-500 group-hover:text-stone-950">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-1 text-[15px] font-extrabold uppercase tracking-wide text-stone-100">
                    {mod.title}
                  </h3>
                  <p className="text-[13px] leading-snug text-stone-400">{mod.description}</p>
                  <span className="mt-auto self-start rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                    {mod.badge}
                  </span>
                </button>
              );
            })}

            {/* 8ª tarjeta punteada "Abrir estudio" para equilibrar la cuadrícula */}
            <button
              type="button"
              onClick={() => onEnterStudio('bg')}
              className="group relative flex flex-col gap-2.5 rounded-[18px] border border-dashed border-stone-700 bg-stone-900 p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500 hover:bg-gradient-to-b hover:from-emerald-950/60 hover:to-stone-900 cursor-pointer"
            >
              <span className="absolute right-4 top-4 font-mono text-[10px] tracking-widest text-stone-600">
                →
              </span>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 bg-stone-800 text-amber-400 transition group-hover:border-emerald-400 group-hover:bg-emerald-500 group-hover:text-stone-950">
                <Sparkles className="h-5 w-5" />
              </span>
              <h3 className="mt-1 text-[15px] font-extrabold uppercase tracking-wide text-stone-100">
                Abrir estudio
              </h3>
              <p className="text-[13px] leading-snug text-stone-400">
                Todo el flujo en una sola pantalla.
              </p>
              <span className="mt-auto self-start rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                GRATIS
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          4. GALERÍA DE SOPORTES DEL ESTUDIO DE MOCKUPS 3D
      ==================================================================== */}
      <section
        id="mockups"
        className="border-y border-stone-800/80 bg-stone-900/40 py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
                Cierra ventas antes de imprimir
              </span>
              <h2 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
                Estudio de Mockups Fotorrealistas y Taza 11 oz 360°
              </h2>
              <p className="text-sm text-stone-400">
                Escalado real en centímetros, fusión de pliegues reales sobre tu diseño y exportación de
                Ficha de Aprobación con código de pedido.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterStudio('mockups')}
              className="inline-flex items-center gap-2 self-start rounded-xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-stone-950 shadow-lg shadow-amber-500/15 transition hover:bg-amber-300 cursor-pointer"
            >
              <Shirt className="h-4 w-4" />
              <span>Abrir Estudio de Mockups</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { img: tshirtFrontImg, label: 'Camiseta Frontal & Espalda', sub: 'Pecho Izq. · A4 · A3' },
              { img: hoodieFrontImg, label: 'Sudadera / Hoodie', sub: 'Algodón pesado' },
              { img: capFrontImg, label: 'Gorra 6 Paneles', sub: 'Curvatura de copa' },
              { img: toteBagImg, label: 'Tote Bag Lienzo', sub: 'Textura de lona' },
              { img: bookCoverImg, label: 'Libro / Agenda 3D', sub: 'Portada & UV DTF' },
              { img: thermosBottleImg, label: 'Termo & Taza 11 oz', sub: 'Giro 360° + Base' }
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => onEnterStudio('mockups')}
                className="group overflow-hidden rounded-2xl border border-stone-800 bg-stone-950 text-left transition hover:border-emerald-500/50 cursor-pointer"
              >
                <div className="aspect-[4/5] overflow-hidden bg-stone-900">
                  <img
                    src={card.img}
                    alt={card.label}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-3">
                  <div className="text-xs font-bold text-white">{card.label}</div>
                  <div className="text-[10px] text-stone-400">{card.sub}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          5. CALCULADORA INTERACTIVA DE METROS DTF (OCULTA HASTA INTEGRAR PAGOS)
             O SECCIÓN DE BENEFICIOS Y CTA PARA TALLERES DE ESTAMPADO
      ==================================================================== */}
      {SHOW_DTF_PRICING_CALCULATOR ? (
        <section id="tarifas" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Cotización comercial instantánea
              </span>
              <h2 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
                Calcula tus metros DTF con descuentos automáticos por volumen
              </h2>
              <p className="text-sm leading-relaxed text-stone-300">
                Usa el mismo motor de tarifas del Creador de Metros ([58–60 cm] a 300 DPI). Simula tu
                pedido con tramos de descuento automático en{' '}
                <strong className="text-emerald-300">+3 m (-8%)</strong>,{' '}
                <strong className="text-emerald-300">+5 m (-15%)</strong> y{' '}
                <strong className="text-emerald-300">+10 m (-22%)</strong>.
              </p>
              <div className="space-y-2 pt-2 text-xs text-stone-300">
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Exportación streaming por franjas hasta 2.5 m a 300 DPI</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>División automática en tramos de 1 metro (100 cm)</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Envío directo por WhatsApp Business, Webhook API o paquete JSON + PNG</span>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-stone-800 bg-stone-900/90 p-6 shadow-2xl lg:col-span-7">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-semibold text-stone-300">Metros lineales (58 cm)</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {calcMeters.toFixed(2)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="15"
                      step="0.25"
                      value={calcMeters}
                      onChange={(e) => setCalcMeters(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-stone-500">
                      <span>0.5 m</span>
                      <span>3 m (-8%)</span>
                      <span>5 m (-15%)</span>
                      <span>10 m+ (-22%)</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <label className="text-stone-300">
                      <span className="mb-1 block text-[11px] text-stone-400">Tarifa base (€/m)</span>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="0.5"
                        value={calcBasePrice}
                        onChange={(e) => setCalcBasePrice(Math.max(1, Number(e.target.value) || 12.5))}
                        className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-2 font-mono text-white"
                      />
                    </label>
                    <label className="text-stone-300">
                      <span className="mb-1 block text-[11px] text-stone-400">Facturación</span>
                      <select
                        value={calcBillingMode}
                        onChange={(e) => setCalcBillingMode(e.target.value)}
                        className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2 py-2 text-white"
                      >
                        <option value="exact">Exacto por cm</option>
                        <option value="half-meter">Tramos 0.5 m</option>
                        <option value="full-meter">Metros enteros</option>
                      </select>
                    </label>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-stone-800 bg-stone-950 px-3 py-2.5 text-xs text-stone-200">
                    <span>Producción Exprés 24h (+20%)</span>
                    <input
                      type="checkbox"
                      checked={calcUrgent}
                      onChange={(e) => setCalcUrgent(e.target.checked)}
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>
                </div>

                {/* Resumen del presupuesto calculado */}
                <div className="flex flex-col justify-between rounded-2xl border border-stone-800 bg-stone-950 p-4 text-xs">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-200">Presupuesto Estimado</span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {liveQuote.tierLabel}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-400">
                      <span>Metros facturables:</span>
                      <span className="font-mono text-stone-200">
                        {liveQuote.billableMeters.toFixed(2)} m × {liveQuote.unitPricePerMeter.toFixed(2)} €
                      </span>
                    </div>
                    {liveQuote.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Ahorro por volumen:</span>
                        <span className="font-mono">-{liveQuote.discountAmount.toFixed(2)} €</span>
                      </div>
                    )}
                    <div className="flex justify-between text-stone-400">
                      <span>Base imponible:</span>
                      <span className="font-mono">{liveQuote.netTotal.toFixed(2)} €</span>
                    </div>
                    <div className="flex justify-between text-stone-400">
                      <span>IVA (21%):</span>
                      <span className="font-mono">{liveQuote.taxAmount.toFixed(2)} €</span>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-stone-800 pt-2.5">
                      <span className="font-bold text-white">TOTAL ESTIMADO:</span>
                      <span className="font-mono text-2xl font-black text-amber-300">
                        {liveQuote.total.toFixed(2)} €
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEnterStudio('gangsheet')}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-stone-950 transition hover:bg-emerald-400 cursor-pointer"
                  >
                    <span>Armar este rollo en Plancha DTF</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section id="taller" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Hecho para estampadores</span>
              </span>
              <h2 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
                Menos tiempo editando archivos, más tiempo estampando
              </h2>
              <p className="text-sm leading-relaxed text-stone-300">
                Ya sea que trabajes con <strong className="text-white">DTF, sublimación, serigrafía o vinilo</strong>,
                aquí tienes todo en un solo lugar para arreglar los archivos que mandan tus clientes sin depender de
                programas pesados ni suscripciones mensuales.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterStudio('bg')}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-stone-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer"
                >
                  <Zap className="h-4 w-4" />
                  <span>Empezar gratis ahora</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onEnterStudio('gangsheet')}
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-xs font-bold text-stone-200 transition hover:border-emerald-500/50 hover:bg-stone-800 cursor-pointer"
                >
                  <Ruler className="h-4 w-4 text-emerald-400" />
                  <span>Armar mi plancha DTF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {[
                {
                  icon: Eraser,
                  title: 'Contornos limpios sin halos',
                  text: 'Quita fondos y limpia automáticamente el borde para que no aparezcan líneas blancas al estampar en prendas oscuras.'
                },
                {
                  icon: Ruler,
                  title: 'Aprovecha cada centímetro',
                  text: 'Acomoda varios diseños y repeticiones en tu plancha de 58 o 60 cm y evita desperdiciar material en cada bajada.'
                },
                {
                  icon: CheckCircle2,
                  title: 'Aprueba antes de planchar',
                  text: 'Muestra cómo queda el arte en camisetas, gorras o tazas 360° y manda la ficha por WhatsApp para que tu cliente dé el visto bueno.'
                },
                {
                  icon: ShieldCheck,
                  title: '100% gratis y sin instalaciones',
                  text: 'Ábrelo desde cualquier navegador, sube tus archivos con total privacidad y descárgalos al tamaño exacto listos para imprimir.'
                }
              ].map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className="rounded-2xl border border-stone-800 bg-stone-900/80 p-5 space-y-2.5 transition hover:border-emerald-500/40"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-extrabold text-white">{benefit.title}</h3>
                    <p className="text-xs leading-relaxed text-stone-400">{benefit.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ====================================================================
          6. FLUJO EN 3 PASOS + GARANTÍAS DE TALLER
      ==================================================================== */}
      <section id="flujo" className="border-y border-stone-800/80 bg-stone-900/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 text-center">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Del archivo del cliente a la impresora en 3 pasos
            </span>
            <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">
              Sin Photoshop, sin Illustrator y sin tiempos muertos
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                icon: Lock,
                step: '1. Carga Privada',
                text: 'Arrastra PNG, JPG o WebP hasta 220 MPx. Todo se procesa localmente en la memoria de tu navegador con privacidad absoluta.'
              },
              {
                icon: Cpu,
                step: '2. Prepara y Optimiza',
                text: 'Limpia el fondo con choke anti-halo, crea semitonos tacto cero, separa tintas en curvas Bézier o empaqueta tu metro de 58 cm.'
              },
              {
                icon: ShieldCheck,
                step: '3. Aprueba y Produce',
                text: 'Envía la Ficha de Aprobación 3D por WhatsApp a tu cliente y descarga el PNG 300 DPI con pHYs o los fotolitos listos para el RIP.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-stone-800 bg-stone-950/90 p-6 space-y-3"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-extrabold text-white">{item.step}</h3>
                  <p className="text-xs leading-relaxed text-stone-400">{item.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ====================================================================
          7. PREGUNTAS FRECUENTES (FAQ)
      ==================================================================== */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Preguntas frecuentes
          </span>
          <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">
            Respuestas rápidas para tu día a día en el taller
          </h2>
        </div>

        <div className="space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-stone-800 bg-stone-900/75"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-white cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-emerald-400 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-stone-800/80 px-5 py-4 text-xs leading-relaxed text-stone-300">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
          8. CTA FINAL Y FOOTER
      ==================================================================== */}
      <footer className="border-t border-stone-800 bg-stone-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 rounded-3xl border border-emerald-500/35 bg-emerald-500/15 p-8 text-center md:flex-row md:text-left">
            <div className="space-y-2">
              <h3 className="text-xl font-black text-white sm:text-2xl">
                ¿Listo para preparar tu próximo diseño o metro DTF?
              </h3>
              <p className="text-xs text-stone-300 sm:text-sm">
                Abre el estudio ahora mismo con muestras técnicas integradas o sube tu propio archivo.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnterStudio('bg')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-extrabold text-stone-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer"
              >
                <span>Abrir Estudio</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onEnterStudio('gangsheet')}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-stone-800 cursor-pointer"
              >
                <span>Ir a Plancha DTF</span>
              </button>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-stone-800/80 pt-6 text-xs text-stone-400 sm:flex-row">
            <div className="flex items-center gap-2.5">
              <img
                src={logo}
                alt="AmazoniaInk Pro"
                className="h-7 w-7 rounded-lg border border-stone-700 object-cover"
              />
              <span>
                <strong className="text-stone-200">AmazoniaInk® Pro</strong> · Laboratorio de
                Preimpresión DTF, Sublimación y Serigrafía
              </span>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-stone-300">
              <input
                type="checkbox"
                checked={skipLandingNextTime}
                onChange={(e) => onToggleSkipLanding(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-400 rounded"
              />
              <span>Ir directo al Estudio en próximas visitas</span>
            </label>
          </div>
        </div>
      </footer>
    </div>
  );
}
