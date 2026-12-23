/* =========================================================
   CONFIGURACIÓN GENERAL — SGMAP PORTAL DE PROVEEDORES
   ---------------------------------------------------------
   MODO_DEMO = true  -> Funciona de inmediato con datos locales
                        y persistencia en localStorage.
   MODO_DEMO = false -> Conecta con tu Google Apps Script real.
   ========================================================= */
const MODO_DEMO = true;
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxLkaLu2Fz9Mkl5vAzmuE_BvAe5wglx3T6NS8VUBa7VT9_0urt-6OxdNYN9vHIK6jyh/exec';
const STORAGE_KEY_TICKETS = 'sgmap_portal_tickets_v1';
const STORAGE_KEY_SESSION = 'sgmap_portal_session_v1';
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/* =========================================================
   ICONOS SVG Y PROVEEDORES
   (Para agregar o editar empresas, modifica este arreglo)
   ========================================================= */
const ICONOS_PROVEEDOR = {
  RRV: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
      <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
      <circle cx="12" cy="12" r="2" fill="currentColor"/>
      <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
      <path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/>
    </svg>`,
  WISETRACK: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 10v11"/>
      <path d="M8 21l4-10 4 10"/>
      <path d="M9.5 16h5"/>
      <circle cx="12" cy="8" r="1.7" fill="currentColor"/>
      <path d="M7.5 11a6 6 0 0 1 0-6"/>
      <path d="M16.5 5a6 6 0 0 1 0 6"/>
    </svg>`,
  TRACKLOG: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="6" cy="17" r="2"/>
      <path d="M6 15c0-3 3-3 6-3s6 0 6-3"/>
      <path d="M18 3a3 3 0 0 0-3 3c0 2.5 3 5 3 5s3-2.5 3-5a3 3 0 0 0-3-3z"/>
      <circle cx="18" cy="6" r="1" fill="currentColor"/>
      <path d="M8 17h3a2 2 0 0 0 0-4"/>
    </svg>`,
  MIO: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M13 5.5a5 5 0 0 1 4.5 4.5"/>
      <path d="M13 2.5a8 8 0 0 1 7.5 7.5"/>
      <text x="11" y="19.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="currentColor" stroke="none" font-family="Inter, sans-serif">MIO</text>
    </svg>`,
  COMSATEL: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 10a7.31 7.31 0 0 0 10 10Z" fill="currentColor" fill-opacity="0.14"/>
      <path d="m9 15 3.5-3.5"/>
      <circle cx="13" cy="11" r="1" fill="currentColor"/>
      <path d="M16 12a5 5 0 0 0-5-5"/>
      <path d="M20 12a9 9 0 0 0-9-9"/>
      <path d="M6 20h6"/>
    </svg>`,
  NAVISAF: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="2" fill="currentColor"/>
      <path d="M8.5 8.5a5 5 0 0 0 0 7"/>
      <path d="M15.5 8.5a5 5 0 0 1 0 7"/>
      <path d="M5.5 5.5a9.2 9.2 0 0 0 0 13"/>
      <path d="M18.5 5.5a9.2 9.2 0 0 1 0 13"/>
    </svg>`
};

// Credenciales SOLO para pruebas en MODO_DEMO = true.
// En producción, la validación siempre debe realizarse en Apps Script.
const PROVEEDORES_CONFIG = [
  { id: 'RRV',       nombre: 'RRV',       demoUser: 'soporte@rrv.com',       demoPass: 'rrv2026' },
  { id: 'WISETRACK', nombre: 'WISETRACK', demoUser: 'soporte@wisetrack.com', demoPass: 'wise2026' },
  { id: 'TRACKLOG',  nombre: 'TRACKLOG',  demoUser: 'soporte@tracklog.com',  demoPass: 'track2026' },
  { id: 'MIO',       nombre: 'MIO',       demoUser: 'soporte@mio.com',       demoPass: 'mio2026' },
  { id: 'COMSATEL',  nombre: 'COMSATEL',  demoUser: 'soporte@comsatel.com',  demoPass: 'com2026' },
  { id: 'NAVISAF',   nombre: 'NAVISAF',   demoUser: 'soporte@navisaf.com',   demoPass: 'navi2026' }
];

/* =========================================================
   ESTADO EN MEMORIA
   ========================================================= */
let proveedorSeleccionadoLogin = 'MIO';
let sesionActiva = null; // { proveedor, usuario, token? }
let todosLosTickets = [];
let tabActiva = 'TODAS';
let ticketSeleccionadoId = null;
let ticketEnModalId = null;
let archivosTemporalesModal = {}; // { [docId]: { nombre, tipo, tamano, dataUrl? } }

/* =========================================================
   GENERADOR DE DATOS DEMO
   ========================================================= */
function horasAtrasISO(horas) {
  return new Date(Date.now() - horas * 3600 * 1000).toISOString();
}

function construirDatosDemo() {
  return [
    // --- MIO (12 tickets: 2 Pendientes, 1 En atención, 2 Observadas, 7 Atendidas) ---
    {
      ticket: 'TK-2026-0018',
      proveedor: 'MIO',
      proyecto: 'MARCOBRE',
      unidad: 'VDI134',
      prioridad: 'Crítica',
      estado: 'Pendiente',
      fecha: horasAtrasISO(6), // Vencido +2h (SLA 4h)
      asunto: 'Falla de transmisión GPS',
      incidencia: 'La unidad VDI134 dejó de reportar posición satelital en ruta desde las 04:15 hrs. Se requiere revisión técnica de equipo GPS, verificación de antena y envío de evidencia de operatividad.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'ficha_VDI134.pdf' },
        { id: 'd2', nombre: 'Informe técnico GPS', estado: 'Pendiente', archivo: '' },
        { id: 'd3', nombre: 'Evidencia fotográfica', estado: 'Pendiente', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0017',
      proveedor: 'MIO',
      proyecto: 'MOLY-COPY',
      unidad: 'CFT412',
      prioridad: 'Media',
      estado: 'Pendiente',
      fecha: horasAtrasISO(10),
      asunto: 'Validación de geocercas de velocidad',
      incidencia: 'Se solicita confirmar la parametrización de velocidades máximas cargadas en la plataforma MIO para el corredor sur según hoja de ruta vigente.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'listado_tramos.xlsx' },
        { id: 'd2', nombre: 'Matriz de geocercas', estado: 'Pendiente', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0016',
      proveedor: 'MIO',
      proyecto: 'MARCOBRE',
      unidad: 'AKH719',
      prioridad: 'Alta',
      estado: 'Observada',
      fecha: horasAtrasISO(19), // Quedan 5h (SLA 24h)
      asunto: 'Reubicación de cámara de cabina',
      incidencia: 'Se solicitó reubicar la cámara DMS de la unidad AKH719 para evitar obstrucción en el campo visual del operador.',
      observaciones: 'La foto enviada se encuentra borrosa y no permite verificar el ángulo final de la cámara. Adjuntar nueva foto nítida.',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'orden_servicio.pdf' },
        { id: 'd2', nombre: 'Informe técnico', estado: 'Recibido', archivo: 'informe_AKH719.pdf' },
        { id: 'd3', nombre: 'Foto de instalación', estado: 'Observado', archivo: 'foto_inicial.jpg' }
      ],
      historial: [
        { fecha: horasAtrasISO(12), autor: 'MIO', texto: 'Se realizó el reajuste físico del soporte DMS.', enlace: '' }
      ]
    },
    {
      ticket: 'TK-2026-0015',
      proveedor: 'MIO',
      proyecto: 'CÁTODOS',
      unidad: 'BGH902',
      prioridad: 'Alta',
      estado: 'Observada',
      fecha: horasAtrasISO(26), // Vencido +2h
      asunto: 'Alerta de desconexión de batería',
      incidencia: 'Equipo satelital emite alertas reiteradas de corte de alimentación principal durante ralentí.',
      observaciones: 'Falta adjuntar medición de voltaje en bornes y firma de conformidad del técnico.',
      docs: [
        { id: 'd1', nombre: 'Registro de voltaje', estado: 'Observado', archivo: '' },
        { id: 'd2', nombre: 'Acta de intervención', estado: 'Recibido', archivo: 'acta_BGH902.pdf' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0014',
      proveedor: 'MIO',
      proyecto: 'MARCOBRE',
      unidad: 'BEY899',
      prioridad: 'Alta',
      estado: 'En atención',
      fecha: horasAtrasISO(10), // Quedan 14h
      asunto: 'Revisión de sensor de fatiga',
      incidencia: 'Se detectaron falsos positivos de somnolencia en movimiento. Realizar recalibración y pruebas de campo.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'log_eventos.xlsx' },
        { id: 'd2', nombre: 'Evidencia fotográfica', estado: 'Recibido', archivo: 'calibracion.jpg' },
        { id: 'd3', nombre: 'Informe técnico', estado: 'Pendiente', archivo: '' }
      ],
      historial: [
        { fecha: horasAtrasISO(4), autor: 'MIO', texto: 'Técnico en base realizando pruebas de recalibración.', enlace: '' }
      ]
    },
    {
      ticket: 'TK-2026-0013',
      proveedor: 'MIO',
      proyecto: 'CONCENTRADO',
      unidad: 'AXT205',
      prioridad: 'Media',
      estado: 'En Verificación',
      fecha: horasAtrasISO(28),
      tiempo: '22 hrs',
      asunto: 'Actualización de firmware GPS',
      incidencia: 'Aplicar actualización v4.8 en dispositivo principal de la unidad AXT205.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'serie_equipo.pdf' },
        { id: 'd2', nombre: 'Captura de versión', estado: 'Recibido', archivo: 'firmware_ok.png' }
      ],
      historial: [
        { fecha: horasAtrasISO(6), autor: 'MIO', texto: 'Firmware actualizado y transmitiendo con normalidad.', enlace: '' }
      ]
    },
    {
      ticket: 'TK-2026-0012',
      proveedor: 'MIO',
      proyecto: 'MARCOBRE',
      unidad: 'VDI930',
      prioridad: 'Alta',
      estado: 'Cerrada',
      fecha: horasAtrasISO(72),
      tiempo: '18 hrs',
      asunto: 'Reemplazo de chip M2M',
      incidencia: 'Cambio de SIM multioperador por intermitencia en zona alta.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Informe técnico', estado: 'Recibido', archivo: 'inf_VDI930.pdf' },
        { id: 'd2', nombre: 'Evidencia fotográfica', estado: 'Recibido', archivo: 'chip_instalado.jpg' }
      ],
      historial: [
        { fecha: horasAtrasISO(54), autor: 'MIO', texto: 'Chip reemplazado y validado con tráfico en línea.', enlace: '' }
      ]
    },
    {
      ticket: 'TK-2026-0009',
      proveedor: 'MIO',
      proyecto: 'MOLY-COPY',
      unidad: 'VDI000',
      prioridad: 'Media',
      estado: 'Cerrada',
      fecha: horasAtrasISO(110),
      tiempo: '24 hrs',
      asunto: 'Certificado de operatividad GPS',
      incidencia: 'Emisión de constancia anual de operatividad para auditoría de cliente.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Certificado GPS', estado: 'Recibido', archivo: 'cert_VDI000.pdf' }
      ],
      historial: [
        { fecha: horasAtrasISO(86), autor: 'MIO', texto: 'Certificado emitido y aprobado por Transaltisa.', enlace: '' }
      ]
    },
    {
      ticket: 'TK-2026-0008',
      proveedor: 'MIO',
      proyecto: 'MARCOBRE',
      unidad: 'BXY771',
      prioridad: 'Alta',
      estado: 'Cerrada',
      fecha: horasAtrasISO(190),
      tiempo: '15 hrs',
      asunto: 'Mantenimiento preventivo de antena',
      incidencia: 'Verificación de cableado coaxial y sellado impermeable.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Acta de mantenimiento', estado: 'Recibido', archivo: 'acta_BXY771.pdf' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0006',
      proveedor: 'MIO',
      proyecto: 'CÁTODOS',
      unidad: 'CAH310',
      prioridad: 'Media',
      estado: 'Cerrada',
      fecha: horasAtrasISO(260),
      tiempo: '30 hrs',
      asunto: 'Calibración de alerta de exceso',
      incidencia: 'Ajuste de tolerancia en curva pronunciada.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Reporte de pruebas', estado: 'Recibido', archivo: 'pruebas_CAH310.pdf' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0004',
      proveedor: 'MIO',
      proyecto: 'MOLY-COPY',
      unidad: 'DFK219',
      prioridad: 'Crítica',
      estado: 'Cerrada',
      fecha: horasAtrasISO(340),
      tiempo: '3 hrs',
      asunto: 'Recuperación de señal satelital',
      incidencia: 'Pérdida de transmisión en salida de terminal.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Informe técnico', estado: 'Recibido', archivo: 'inf_DFK219.pdf' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0002',
      proveedor: 'MIO',
      proyecto: 'CONCENTRADO',
      unidad: 'VDI885',
      prioridad: 'Media',
      estado: 'Cerrada',
      fecha: horasAtrasISO(420),
      tiempo: '20 hrs',
      asunto: 'Alta de nueva unidad en plataforma',
      incidencia: 'Configuración de alertas, conductor y geocercas.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Ficha de alta', estado: 'Recibido', archivo: 'alta_VDI885.pdf' }
      ],
      historial: []
    },

    // --- Otros proveedores (para probar aislamiento de datos por empresa) ---
    {
      ticket: 'TK-2026-0021',
      proveedor: 'RRV',
      proyecto: 'MARCOBRE',
      unidad: 'FHT301',
      prioridad: 'Crítica',
      estado: 'Pendiente',
      fecha: horasAtrasISO(5),
      asunto: 'Revisión de botón de pánico',
      incidencia: 'Prueba semanal arrojó ausencia de evento en consola.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Datos de la unidad', estado: 'Recibido', archivo: 'ficha_FHT301.pdf' },
        { id: 'd2', nombre: 'Evidencia de prueba', estado: 'Pendiente', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0020',
      proveedor: 'RRV',
      proyecto: 'CÁTODOS',
      unidad: 'FHT410',
      prioridad: 'Alta',
      estado: 'Cerrada',
      fecha: horasAtrasISO(60),
      tiempo: '14 hrs',
      asunto: 'Revisión de antena externa',
      incidencia: 'Reemplazo por daño en base magnética.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Informe técnico', estado: 'Recibido', archivo: 'inf_FHT410.pdf' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0022',
      proveedor: 'WISETRACK',
      proyecto: 'MOLY-COPY',
      unidad: 'WTR102',
      prioridad: 'Alta',
      estado: 'En atención',
      fecha: horasAtrasISO(9),
      asunto: 'Intermitencia en video streaming',
      incidencia: 'El canal 2 de cámara frontal se congela durante transmisión.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Log de red M2M', estado: 'Recibido', archivo: 'log_red.csv' },
        { id: 'd2', nombre: 'Informe técnico', estado: 'Pendiente', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0023',
      proveedor: 'TRACKLOG',
      proyecto: 'CONCENTRADO',
      unidad: 'TRK509',
      prioridad: 'Media',
      estado: 'Pendiente',
      fecha: horasAtrasISO(14),
      asunto: 'Envío de certificado de homologación',
      incidencia: 'Regularizar certificado actualizado para unidad TRK509.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Certificado vigente', estado: 'Pendiente', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0024',
      proveedor: 'COMSATEL',
      proyecto: 'MARCOBRE',
      unidad: 'CMS204',
      prioridad: 'Alta',
      estado: 'Observada',
      fecha: horasAtrasISO(16),
      asunto: 'Actualización de reporte de paradas',
      incidencia: 'Ajustar umbral de parada no autorizada a 10 minutos.',
      observaciones: 'Se recibió captura antigua; adjuntar reporte del día.',
      docs: [
        { id: 'd1', nombre: 'Reporte actualizado', estado: 'Observado', archivo: '' }
      ],
      historial: []
    },
    {
      ticket: 'TK-2026-0025',
      proveedor: 'NAVISAF',
      proyecto: 'MOLY-COPY',
      unidad: 'NVS812',
      prioridad: 'Alta',
      estado: 'Cerrada',
      fecha: horasAtrasISO(90),
      tiempo: '12 hrs',
      asunto: 'Calibración de telemetría CAN',
      incidencia: 'Lectura de RPM inconsistente en plataforma.',
      observaciones: '',
      docs: [
        { id: 'd1', nombre: 'Informe técnico', estado: 'Recibido', archivo: 'can_NVS812.pdf' }
      ],
      historial: []
    }
  ];
}

/* =========================================================
   UTILIDADES (SEGURIDAD, FECHAS, SLA, FORMATO)
   ========================================================= */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, ''');
}

function esUrlSegura(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function normalizarEstado(estado) {
  const e = (estado || '').trim().toLowerCase();
  if (e === 'pendiente') return 'pendiente';
  if (e === 'en atención' || e === 'en atencion') return 'en_atencion';
  if (e === 'observada' || e === 'observado') return 'observada';
  if (e === 'en verificación' || e === 'en verificacion') return 'en_verificacion';
  if (e === 'cerrada' || e === 'cerrado') return 'cerrada';
  return 'pendiente';
}

function obtenerLimitePlazo(prioridad) {
  const p = (prioridad || '').toLowerCase();
  if (p.includes('crítica') || p.includes('critica')) return 4;
  if (p.includes('alta')) return 24;
  return 48;
}

function obtenerInfoPlazo(t) {
  const est = normalizarEstado(t.estado);
  const limite = obtenerLimitePlazo(t.prioridad);
  const esAtendida = est === 'cerrada' || est === 'en_verificacion';

  let transcurrido = 0;
  if (esAtendida) {
    if (t.tiempo !== undefined && t.tiempo !== null && t.tiempo !== '') {
      transcurrido = parseInt(String(t.tiempo).replace(/\D/g, ''), 10) || 0;
    }
  } else {
    const inicio = new Date(t.fecha);
    if (!isNaN(inicio.getTime())) {
      transcurrido = Math.max(0, Math.floor((Date.now() - inicio.getTime()) / 3600000));
    }
  }

  const diferencia = limite - transcurrido;
  const vencido = diferencia < 0;
  const enRiesgo = !esAtendida && !vencido && transcurrido >= limite * 0.75;

  let etiquetaTabla = '';
  let claseBadge = 'badge-sla-ok';

  if (esAtendida) {
    etiquetaTabla = vencido ? `Fuera de plazo (+${Math.abs(diferencia)}h)` : 'En plazo';
    claseBadge = vencido ? 'badge-sla-vencido' : 'sla-text-green';
  } else if (vencido) {
    etiquetaTabla = `Vencido +${Math.abs(diferencia)}h`;
    claseBadge = 'badge-sla-vencido';
  } else if (enRiesgo) {
    etiquetaTabla = `Quedan ${diferencia}h`;
    claseBadge = 'badge-sla-riesgo';
  } else {
    etiquetaTabla = `Quedan ${diferencia}h`;
    claseBadge = 'badge-sla-ok';
  }

  const clasePrioridad = (t.prioridad || '').toLowerCase().includes('crítica') || (t.prioridad || '').toLowerCase().includes('critica')
    ? 'badge-sla-vencido'
    : (t.prioridad || '').toLowerCase().includes('alta')
      ? 'badge-sla-riesgo'
      : 'badge-sla-media';

  return { limite, transcurrido, diferencia, vencido, enRiesgo, esAtendida, etiquetaTabla, claseBadge, clasePrioridad };
}

function obtenerResumenDocs(t) {
  const docs = Array.isArray(t.docs) ? t.docs : [];
  const total = docs.length;
  const recibidos = docs.filter(d => d.estado === 'Recibido').length;
  const pendientes = docs.filter(d => d.estado === 'Pendiente' || d.estado === 'Observado');

  let texto = 'Completo';
  let clase = 'doc-pending-green';

  if (total === 0) {
    texto = 'Sin docs.';
    clase = 'doc-pending-green';
  } else if (pendientes.length === 0) {
    texto = 'Completo';
    clase = 'doc-pending-green';
  } else if (pendientes.length === 1) {
    texto = pendientes[0].nombre;
    clase = 'doc-pending-amber';
  } else {
    texto = `${pendientes.length} docs. faltantes`;
    clase = 'doc-pending-red';
  }

  return { total, recibidos, faltantes: pendientes.length, texto, clase, docs };
}

function formatearFecha(iso) {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function mostrarToast(mensaje, tipo = 'info') {
  const cont = document.getElementById('toast-container');
  if (!cont) return;
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.textContent = mensaje;
  cont.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/* =========================================================
   PERSISTENCIA LOCAL (MODO DEMO)
   ========================================================= */
function cargarTicketsLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TICKETS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch { /* ignora errores de JSON corrupto */ }
  const inicial = construirDatosDemo();
  guardarTicketsLocal(inicial);
  return inicial;
}

function guardarTicketsLocal(lista) {
  try {
    localStorage.setItem(STORAGE_KEY_TICKETS, JSON.stringify(lista));
  } catch {
    mostrarToast('Límite de almacenamiento local alcanzado (demo). Los cambios siguen activos en esta sesión.', 'warning');
  }
}

// Utilidad rápida para restablecer los datos demo desde consola si lo necesitas: resetearDatosDemo()
window.resetearDatosDemo = function () {
  localStorage.removeItem(STORAGE_KEY_TICKETS);
  todosLosTickets = construirDatosDemo();
  guardarTicketsLocal(todosLosTickets);
  if (sesionActiva) renderPortal();
  mostrarToast('Datos de prueba restablecidos.', 'info');
};

/* =========================================================
   PANTALLA 1: SELECCIÓN DE PROVEEDOR Y LOGIN
   ========================================================= */
function renderGridProveedores() {
  const grid = document.getElementById('grid-proveedores');
  if (!grid) return;

  grid.innerHTML = PROVEEDORES_CONFIG.map(prov => {
    const selected = prov.id === proveedorSeleccionadoLogin ? 'selected' : '';
    return `
      <button type="button" class="provider-card ${selected}" data-provider-id="${escapeHtml(prov.id)}" aria-pressed="${prov.id === proveedorSeleccionadoLogin}">
        <span class="provider-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <div class="provider-icon-box" aria-hidden="true">${ICONOS_PROVEEDOR[prov.id] || ''}</div>
        <span class="provider-name">${escapeHtml(prov.nombre)}</span>
      </button>
    `;
  }).join('');

  grid.querySelectorAll('.provider-card').forEach(btn => {
    btn.addEventListener('click', () => {
      seleccionarProveedorLogin(btn.dataset.providerId, true);
    });
  });
}

function seleccionarProveedorLogin(providerId, abrirPanel = true) {
  const prov = PROVEEDORES_CONFIG.find(p => p.id === providerId);
  if (!prov) return;

  proveedorSeleccionadoLogin = prov.id;

  document.querySelectorAll('.provider-card').forEach(card => {
    const isSel = card.dataset.providerId === prov.id;
    card.classList.toggle('selected', isSel);
    card.setAttribute('aria-pressed', String(isSel));
  });

  document.getElementById('login-logo').innerHTML = ICONOS_PROVEEDOR[prov.id] || '';
  document.getElementById('login-proveedor-label').textContent = `Proveedor: ${prov.nombre}`;
  document.getElementById('login-footer-text').textContent = `Acceso exclusivo para personal autorizado ${prov.nombre}`;
  document.getElementById('input-usuario').placeholder = `ejemplo@${prov.id.toLowerCase()}.com`;

  const errorBox = document.getElementById('login-error');
  errorBox.classList.add('hidden');
  errorBox.textContent = '';

  if (abrirPanel) {
    mostrarPanelLogin(true);
    setTimeout(() => document.getElementById('input-usuario').focus(), 60);
  }
}

function mostrarPanelLogin(visible) {
  const layout = document.getElementById('login-layout');
  const panel = document.getElementById('panel-login');
  const backdrop = document.getElementById('login-backdrop');

  panel.classList.toggle('hidden', !visible);
  backdrop.classList.toggle('hidden', !visible);
  layout.classList.toggle('panel-closed', !visible);
}

async function manejarLogin(e) {
  e.preventDefault();
  const usuario = document.getElementById('input-usuario').value.trim().toLowerCase();
  const password = document.getElementById('input-password').value;
  const errorBox = document.getElementById('login-error');
  const btn = document.getElementById('btn-ingresar');

  if (!proveedorSeleccionadoLogin) {
    errorBox.textContent = 'Selecciona tu empresa antes de ingresar.';
    errorBox.classList.remove('hidden');
    return;
  }

  if (!usuario || !password) {
    errorBox.textContent = 'Ingresa tu usuario y contraseña.';
    errorBox.classList.remove('hidden');
    return;
  }

  errorBox.classList.add('hidden');
  btn.disabled = true;
  const textoOriginal = btn.innerHTML;
  btn.textContent = 'Verificando acceso...';

  try {
    if (MODO_DEMO) {
      const prov = PROVEEDORES_CONFIG.find(p => p.id === proveedorSeleccionadoLogin);
      if (!prov || usuario !== prov.demoUser || password !== prov.demoPass) {
        errorBox.innerHTML = `Credenciales incorrectas. Prueba demo: <strong>${escapeHtml(prov.demoUser)}</strong> / <strong>${escapeHtml(prov.demoPass)}</strong>`;
        errorBox.classList.remove('hidden');
        return;
      }
      sesionActiva = { proveedor: prov.id, usuario };
      todosLosTickets = cargarTicketsLocal();
    } else {
      const resp = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'loginProveedor',
          proveedor: proveedorSeleccionadoLogin,
          usuario,
          password
        })
      });
      const data = await resp.json();
      if (!data.ok) {
        errorBox.textContent = data.message || 'Credenciales inválidas.';
        errorBox.classList.remove('hidden');
        return;
      }
      sesionActiva = { proveedor: proveedorSeleccionadoLogin, usuario, token: data.token };
      await cargarTicketsDesdeBackend();
    }

    sessionStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(sesionActiva));
    abrirVistaPortal();
  } catch {
    errorBox.textContent = 'Error de conexión. Intenta nuevamente.';
    errorBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = textoOriginal;
  }
}

function cerrarSesion() {
  sesionActiva = null;
  sessionStorage.removeItem(STORAGE_KEY_SESSION);
  document.getElementById('form-login').reset();
  document.getElementById('vista-portal').classList.add('hidden');
  document.getElementById('vista-login').classList.remove('hidden');
  mostrarPanelLogin(window.innerWidth >= 980);
  renderGridProveedores();
}

/* =========================================================
   CONEXIÓN CON APPS SCRIPT (CUANDO MODO_DEMO = false)
   ========================================================= */
async function cargarTicketsDesdeBackend() {
  const url = `${APPS_SCRIPT_URL}?action=getTicketsProveedor&proveedor=${encodeURIComponent(sesionActiva.proveedor)}&token=${encodeURIComponent(sesionActiva.token || '')}`;
  const resp = await fetch(url);
  const data = await resp.json();
  todosLosTickets = Array.isArray(data.tickets) ? data.tickets : [];
}

async function enviarRespuestaBackend(payload) {
  const resp = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'responderTicketProveedor',
      token: sesionActiva.token || '',
      proveedor: sesionActiva.proveedor,
      ...payload
    })
  });
  return resp.json();
}

/* =========================================================
   PANTALLA 2: PORTAL AUTENTICADO Y FILTROS
   ========================================================= */
function abrirVistaPortal() {
  if (!sesionActiva) return;

  const provId = sesionActiva.proveedor;
  document.getElementById('header-prov-icon').innerHTML = ICONOS_PROVEEDOR[provId] || '';
  document.getElementById('header-prov-nombre').textContent = `Portal de Proveedores · ${provId}`;
  document.getElementById('greeting-title').textContent = `Bienvenido, ${provId}`;

  document.getElementById('vista-login').classList.add('hidden');
  document.getElementById('vista-portal').classList.remove('hidden');

  tabActiva = 'TODAS';
  document.getElementById('buscador-tickets').value = '';
  document.getElementById('filtro-periodo').value = 'TODOS';

  const delProveedor = obtenerTicketsProveedor();
  ticketSeleccionadoId = delProveedor[0]?.ticket || null;

  renderPortal();
}

function obtenerTicketsProveedor() {
  if (!sesionActiva) return [];
  const base = todosLosTickets.filter(t => t.proveedor === sesionActiva.proveedor);
  return filtrarPorPeriodo(base);
}

function filtrarPorPeriodo(lista) {
  const periodo = document.getElementById('filtro-periodo')?.value || 'TODOS';
  if (periodo === 'TODOS') return lista;

  const ahora = new Date();
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

  return lista.filter(t => {
    const f = new Date(t.fecha);
    if (isNaN(f.getTime())) return false;
    if (periodo === 'HOY') return f >= inicioHoy;
    if (periodo === '7D') return (ahora - f) <= 7 * 24 * 3600000;
    if (periodo === '30D') return (ahora - f) <= 30 * 24 * 3600000;
    if (periodo === 'MES') return f.getMonth() === ahora.getMonth() && f.getFullYear() === ahora.getFullYear();
    return true;
  });
}

function contarPorCategoria(lista) {
  const conteos = { TODAS: lista.length, PENDIENTES: 0, EN_ATENCION: 0, OBSERVADAS: 0, ATENDIDAS: 0 };
  lista.forEach(t => {
    const est = normalizarEstado(t.estado);
    if (est === 'pendiente') conteos.PENDIENTES++;
    else if (est === 'en_atencion') conteos.EN_ATENCION++;
    else if (est === 'observada') conteos.OBSERVADAS++;
    else conteos.ATENDIDAS++; // Cerrada + En Verificación
  });
  return conteos;
}

function obtenerTicketsFiltradosTabla() {
  const base = obtenerTicketsProveedor();
  const texto = (document.getElementById('buscador-tickets')?.value || '').trim().toLowerCase();

  return base.filter(t => {
    const est = normalizarEstado(t.estado);
    const pasaTab =
      tabActiva === 'TODAS' ||
      (tabActiva === 'PENDIENTES' && est === 'pendiente') ||
      (tabActiva === 'EN_ATENCION' && est === 'en_atencion') ||
      (tabActiva === 'OBSERVADAS' && est === 'observada') ||
      (tabActiva === 'ATENDIDAS' && (est === 'cerrada' || est === 'en_verificacion'));

    if (!pasaTab) return false;
    if (!texto) return true;

    const hay = [
      t.ticket,
      t.unidad,
      t.asunto,
      t.proyecto,
      ...(t.docs || []).map(d => d.nombre)
    ].join(' ').toLowerCase();

    return hay.includes(texto);
  });
}

function renderPortal() {
  const delProveedor = obtenerTicketsProveedor();
  const conteos = contarPorCategoria(delProveedor);

  // KPIs
  document.getElementById('kpi-total').textContent = conteos.TODAS;
  document.getElementById('kpi-pendientes').textContent = conteos.PENDIENTES;
  document.getElementById('kpi-en-atencion').textContent = conteos.EN_ATENCION;
  document.getElementById('kpi-observadas').textContent = conteos.OBSERVADAS;
  document.getElementById('kpi-atendidas').textContent = conteos.ATENDIDAS;

  // Tabs
  const tabsDef = [
    { id: 'TODAS',       label: `Todas (${conteos.TODAS})` },
    { id: 'PENDIENTES',  label: `Pendientes (${conteos.PENDIENTES})` },
    { id: 'EN_ATENCION', label: `En atención (${conteos.EN_ATENCION})` },
    { id: 'OBSERVADAS',  label: `Observadas (${conteos.OBSERVADAS})` },
    { id: 'ATENDIDAS',   label: `Atendidas (${conteos.ATENDIDAS})` }
  ];

  const tabsBar = document.getElementById('tabs-estado');
  tabsBar.innerHTML = tabsDef.map(tab => `
    <button
      type="button"
      role="tab"
      aria-selected="${tabActiva === tab.id}"
      class="tab-pill ${tabActiva === tab.id ? 'active' : ''}"
      data-tab="${tab.id}"
    >${escapeHtml(tab.label)}</button>
  `).join('');

  tabsBar.querySelectorAll('.tab-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      tabActiva = btn.dataset.tab;
      renderPortal();
    });
  });

  // Tabla
  const filtrados = obtenerTicketsFiltradosTabla();
  const tbody = document.getElementById('tabla-solicitudes');
  const empty = document.getElementById('empty-state');

  if (filtrados.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    if (!filtrados.some(t => t.ticket === ticketSeleccionadoId)) {
      ticketSeleccionadoId = filtrados[0].ticket;
    }

    tbody.innerHTML = filtrados.map(t => {
      const est = normalizarEstado(t.estado);
      const plazo = obtenerInfoPlazo(t);
      const docs = obtenerResumenDocs(t);
      const isSelected = t.ticket === ticketSeleccionadoId;

      let dotClass = 'dot-pendiente';
      let badgeEstado = 'badge-pendiente';
      let btnAccion = `<button type="button" class="btn-row-navy" data-action="responder" data-ticket="${escapeHtml(t.ticket)}">Atender</button>`;

      if (est === 'en_atencion') {
        dotClass = 'dot-en-atencion';
        badgeEstado = 'badge-en-atencion';
        btnAccion = `<button type="button" class="btn-row-blue" data-action="responder" data-ticket="${escapeHtml(t.ticket)}">Continuar</button>`;
      } else if (est === 'observada') {
        dotClass = 'dot-observada';
        badgeEstado = 'badge-observada';
        btnAccion = `<button type="button" class="btn-row-purple" data-action="responder" data-ticket="${escapeHtml(t.ticket)}">Subsanar</button>`;
      } else if (est === 'en_verificacion') {
        dotClass = 'dot-en-verificacion';
        badgeEstado = 'badge-en-verificacion';
        btnAccion = `<button type="button" class="btn-row-link" data-action="correo" data-ticket="${escapeHtml(t.ticket)}">En revisión</button>`;
      } else if (est === 'cerrada') {
        dotClass = 'dot-cerrada';
        badgeEstado = 'badge-cerrada';
        btnAccion = `<button type="button" class="btn-row-link" data-action="correo" data-ticket="${escapeHtml(t.ticket)}">Ver</button>`;
      }

      const slaHtml = plazo.esAtendida && !plazo.vencido
        ? `<span class="sla-text-green">${escapeHtml(plazo.etiquetaTabla)}</span>`
        : `<span class="badge ${plazo.claseBadge}">
             <svg class="sla-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
               <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
             </svg>
             ${escapeHtml(plazo.etiquetaTabla)}
           </span>`;

      const docHtml = docs.faltantes === 0
        ? `<span class="doc-pending-green">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
               <polyline points="20 6 9 17 4 12"/>
             </svg>
             ${escapeHtml(docs.texto)}
           </span>`
        : `<span class="${docs.clase}">${escapeHtml(docs.texto)}</span>`;

      return `
        <tr class="${isSelected ? 'selected-row' : ''}" data-row-ticket="${escapeHtml(t.ticket)}">
          <td>
            <span class="ticket-cell">
              <span class="status-dot ${dotClass}" aria-hidden="true"></span>
              ${escapeHtml(t.ticket)}
            </span>
          </td>
          <td class="unit-cell">${escapeHtml(t.unidad)}</td>
          <td><span class="badge ${badgeEstado}">${escapeHtml(t.estado)}</span></td>
          <td>${docHtml}</td>
          <td>${slaHtml}</td>
          <td class="td-action">${btnAccion}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr').forEach(row => {
      row.addEventListener('click', (e) => {
        const actionBtn = e.target.closest('[data-action]');
        if (actionBtn) {
          e.stopPropagation();
          const tid = actionBtn.dataset.ticket;
          ticketSeleccionadoId = tid;
          renderPortal();
          if (actionBtn.dataset.action === 'responder') abrirModalResponder(tid);
          else abrirModalCorreo(tid);
          return;
        }
        ticketSeleccionadoId = row.dataset.rowTicket;
        renderPortal();
      });
    });
  }

  renderDetalleTicket();
}

function renderDetalleTicket() {
  const panel = document.getElementById('panel-detalle');
  const t = todosLosTickets.find(x => x.ticket === ticketSeleccionadoId && x.proveedor === sesionActiva?.proveedor);

  if (!t) {
    panel.innerHTML = `<div class="detail-empty">Selecciona una solicitud de la tabla para ver su detalle y documentación pendiente.</div>`;
    return;
  }

  const est = normalizarEstado(t.estado);
  const plazo = obtenerInfoPlazo(t);
  const docs = obtenerResumenDocs(t);
  const pct = docs.total > 0 ? Math.round((docs.recibidos / docs.total) * 100) : 100;

  let badgeEstado = 'badge-pendiente';
  if (est === 'en_atencion') badgeEstado = 'badge-en-atencion';
  else if (est === 'observada') badgeEstado = 'badge-observada';
  else if (est === 'en_verificacion') badgeEstado = 'badge-en-verificacion';
  else if (est === 'cerrada') badgeEstado = 'badge-cerrada';

  const checklistHtml = docs.docs.map(d => {
    let icon = `
      <svg class="chk-icon chk-pendiente" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
      </svg>`;
    if (d.estado === 'Recibido') {
      icon = `
        <svg class="chk-icon chk-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#10B981" stroke="#10B981"/>
          <polyline points="8 12.5 11 15.5 16 9.5" stroke="#FFFFFF" stroke-width="2.4"/>
        </svg>`;
    } else if (d.estado === 'Observado') {
      icon = `
        <svg class="chk-icon chk-obs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>`;
    }
    return `<li class="checklist-item">${icon}<span>${escapeHtml(d.nombre)} (${escapeHtml(d.estado)})</span></li>`;
  }).join('');

  const observacionHtml = t.observaciones
    ? `<div class="obs-callout"><strong>Observación de Transaltisa:</strong>${escapeHtml(t.observaciones)}</div>`
    : '';

  const esSoloLectura = est === 'cerrada' || est === 'en_verificacion';
  const textoBoton = est === 'observada'
    ? 'Subsanar y reenviar sustento'
    : esSoloLectura
      ? (est === 'cerrada' ? 'Ticket atendido y cerrado' : 'Enviado · En verificación')
      : 'Subir documentación y responder';

  panel.innerHTML = `
    <span class="detail-eyebrow">DETALLE DEL TICKET</span>
    <h3 class="detail-ticket-id">${escapeHtml(t.ticket)}</h3>
    <p class="detail-unit-line">Unidad: ${escapeHtml(t.unidad)} · ${escapeHtml(t.proyecto || 'General')}</p>

    <div class="detail-badges">
      <span class="badge ${badgeEstado}">${escapeHtml(t.estado)}</span>
      <span class="badge ${plazo.clasePrioridad}">${escapeHtml(t.prioridad || 'Media')} · ${plazo.limite}h</span>
    </div>

    <hr class="detail-divider" />

    <p class="detail-subject"><strong>Asunto:</strong> ${escapeHtml(t.asunto)}</p>
    ${observacionHtml}

    <h4 class="detail-progress-title">Información y Documentación (${docs.recibidos}/${docs.total})</h4>
    <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <div class="progress-fill" style="width:${pct}%"></div>
    </div>

    <ul class="checklist-list">
      ${checklistHtml || '<li class="checklist-item">Sin documentación adicional requerida.</li>'}
    </ul>

    <button type="button" id="btn-detalle-responder" class="btn-primary-navy btn-full" ${esSoloLectura ? 'disabled' : ''}>
      <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
        <polyline points="17 8 12 3 7 8"/>
        <line x1="12" y1="3" x2="12" y2="15"/>
      </svg>
      <span>${escapeHtml(textoBoton)}</span>
    </button>

    <button type="button" id="btn-detalle-correo" class="detail-cta-link">
      Ver detalle y correo original
    </button>
  `;

  if (!esSoloLectura) {
    document.getElementById('btn-detalle-responder').addEventListener('click', () => abrirModalResponder(t.ticket));
  }
  document.getElementById('btn-detalle-correo').addEventListener('click', () => abrirModalCorreo(t.ticket));
}

/* =========================================================
   MODALES: SUBIR DOCUMENTACIÓN Y CORREO ORIGINAL
   ========================================================= */
function abrirModalResponder(ticketId) {
  const t = todosLosTickets.find(x => x.ticket === ticketId && x.proveedor === sesionActiva?.proveedor);
  if (!t) return;

  ticketEnModalId = ticketId;
  archivosTemporalesModal = {};

  document.getElementById('modal-resp-subtitle').textContent = `${t.ticket} · Unidad: ${t.unidad} · Proyecto: ${t.proyecto || 'General'}`;
  document.getElementById('resp-enlace').value = '';
  document.getElementById('resp-comentario').value = '';
  document.getElementById('resp-error').classList.add('hidden');

  const alerta = document.getElementById('modal-resp-alerta');
  if (t.observaciones) {
    alerta.innerHTML = `<strong>Observación pendiente de subsanar:</strong>${escapeHtml(t.observaciones)}`;
    alerta.classList.remove('hidden');
  } else {
    alerta.classList.add('hidden');
  }

  renderChecklistModal(t);
  document.getElementById('modal-responder').classList.remove('hidden');
}

function renderChecklistModal(t) {
  const cont = document.getElementById('modal-checklist-container');
  const docs = Array.isArray(t.docs) ? t.docs : [];

  cont.innerHTML = docs.map(d => {
    const nuevo = archivosTemporalesModal[d.id];
    const tieneArchivo = Boolean(nuevo || (d.estado === 'Recibido' && d.archivo));
    const metaTexto = nuevo
      ? `Nuevo archivo: ${nuevo.nombre}`
      : (d.archivo ? `Actual: ${d.archivo} (${d.estado})` : `Estado: ${d.estado}`);

    return `
      <div class="upload-doc-row">
        <div class="upload-doc-info">
          <div class="upload-doc-name">${escapeHtml(d.nombre)}</div>
          <div class="upload-doc-meta ${tieneArchivo ? 'ok' : ''}">${escapeHtml(metaTexto)}</div>
        </div>
        <div class="upload-doc-actions">
          <label class="btn-file-label">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            <span>${nuevo ? 'Cambiar' : (d.estado === 'Recibido' ? 'Reemplazar' : 'Adjuntar')}</span>
            <input type="file" data-doc-id="${escapeHtml(d.id)}" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.doc,.docx" />
          </label>
        </div>
      </div>
    `;
  }).join('');

  cont.querySelectorAll('input[type="file"]').forEach(inp => {
    inp.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) {
        mostrarToast('El archivo supera el límite de 5 MB.', 'error');
        e.target.value = '';
        return;
      }
      archivosTemporalesModal[inp.dataset.docId] = {
        nombre: file.name,
        tipo: file.type,
        tamano: file.size
      };
      // Si es imagen, comprimimos en cliente siguiendo el estándar de SGMAP
      if (file.type.startsWith('image/')) {
        comprimirImagenParaEnvio(file, inp.dataset.docId);
      }
      renderChecklistModal(t);
    });
  });
}

function comprimirImagenParaEnvio(file, docId) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      if (archivosTemporalesModal[docId]) {
        archivosTemporalesModal[docId].base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
      }
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function procesarEnvioRespuesta(nuevoEstado) {
  const t = todosLosTickets.find(x => x.ticket === ticketEnModalId && x.proveedor === sesionActiva?.proveedor);
  if (!t) return;

  const comentario = document.getElementById('resp-comentario').value.trim();
  const enlace = document.getElementById('resp-enlace').value.trim();
  const errorBox = document.getElementById('resp-error');

  if (!comentario) {
    errorBox.textContent = 'Escribe el detalle técnico o comentario de tu respuesta.';
    errorBox.classList.remove('hidden');
    return;
  }

  if (enlace && !esUrlSegura(enlace)) {
    errorBox.textContent = 'El enlace debe iniciar con https:// o http://';
    errorBox.classList.remove('hidden');
    return;
  }

  errorBox.classList.add('hidden');

  // Actualiza documentos adjuntos
  const docsActualizados = (t.docs || []).map(d => {
    if (archivosTemporalesModal[d.id]) {
      return { ...d, estado: 'Recibido', archivo: archivosTemporalesModal[d.id].nombre };
    }
    return d;
  });

  if (nuevoEstado === 'En Verificación') {
    const aunFaltan = docsActualizados.filter(d => d.estado !== 'Recibido');
    if (aunFaltan.length > 0 && !enlace) {
      errorBox.textContent = `Aún falta adjuntar: ${aunFaltan.map(x => x.nombre).join(', ')}. Adjunta el archivo, agrega un enlace o guarda el avance como "En atención".`;
      errorBox.classList.remove('hidden');
      return;
    }
  }

  if (!MODO_DEMO) {
    try {
      await enviarRespuestaBackend({
        ticket: t.ticket,
        nuevoEstado,
        comentario,
        enlace,
        docs: archivosTemporalesModal
      });
    } catch {
      mostrarToast('No se pudo sincronizar con SGMAP.', 'error');
      return;
    }
  }

  t.docs = docsActualizados;
  t.estado = nuevoEstado;
  if (nuevoEstado === 'En Verificación') {
    const inicio = new Date(t.fecha);
    const hrs = isNaN(inicio.getTime()) ? 0 : Math.max(0, Math.floor((Date.now() - inicio.getTime()) / 3600000));
    t.tiempo = `${hrs} hrs`;
    t.observaciones = '';
  }

  if (!Array.isArray(t.historial)) t.historial = [];
  t.historial.unshift({
    fecha: new Date().toISOString(),
    autor: sesionActiva.proveedor,
    texto: comentario,
    enlace: enlace || ''
  });

  if (MODO_DEMO) guardarTicketsLocal(todosLosTickets);

  cerrarModal('modal-responder');
  renderPortal();

  const msg = nuevoEstado === 'En Verificación'
    ? `Ticket ${t.ticket} enviado a verificación de Transaltisa.`
    : `Avance guardado en ${t.ticket} (En atención).`;
  mostrarToast(msg, 'success');
}

function abrirModalCorreo(ticketId) {
  const t = todosLosTickets.find(x => x.ticket === ticketId && x.proveedor === sesionActiva?.proveedor);
  if (!t) return;

  const plazo = obtenerInfoPlazo(t);
  document.getElementById('modal-correo-subtitle').textContent = `${t.ticket} · ${t.unidad}`;

  const historialHtml = Array.isArray(t.historial) && t.historial.length > 0
    ? t.historial.map(h => `
        <div class="history-item">
          <div class="history-item-head">
            <span>${escapeHtml(h.autor)}</span>
            <span>${escapeHtml(formatearFecha(h.fecha))}</span>
          </div>
          <p>${escapeHtml(h.texto)}</p>
          ${esUrlSegura(h.enlace) ? `<a class="history-link" href="${escapeHtml(h.enlace)}" target="_blank" rel="noopener noreferrer">Ver enlace de respaldo</a>` : ''}
        </div>
      `).join('')
    : '<p class="modal-section-hint">Aún no hay respuestas registradas por el proveedor.</p>';

  const docsAdjuntos = (t.docs || []).map(d =>
    `<li>${escapeHtml(d.nombre)} — <strong>${escapeHtml(d.estado)}</strong>${d.archivo ? ` (${escapeHtml(d.archivo)})` : ''}</li>`
  ).join('');

  document.getElementById('modal-correo-body').innerHTML = `
    <div class="email-meta-grid">
      <div class="email-meta-item"><span>Ticket</span><strong>${escapeHtml(t.ticket)}</strong></div>
      <div class="email-meta-item"><span>Fecha de emisión</span><strong>${escapeHtml(formatearFecha(t.fecha))}</strong></div>
      <div class="email-meta-item"><span>Proveedor / Unidad</span><strong>${escapeHtml(t.proveedor)} · ${escapeHtml(t.unidad)}</strong></div>
      <div class="email-meta-item"><span>Proyecto</span><strong>${escapeHtml(t.proyecto || 'General')}</strong></div>
      <div class="email-meta-item"><span>Prioridad / Plazo SLA</span><strong>${escapeHtml(t.prioridad || 'Media')} (${plazo.limite}h)</strong></div>
      <div class="email-meta-item"><span>Estado actual</span><strong>${escapeHtml(t.estado)} · ${escapeHtml(plazo.etiquetaTabla)}</strong></div>
    </div>

    <div class="email-frame">
      <div class="email-frame-head">
        <strong>De:</strong> Centro de Control — TRANSALTISA <control@transaltisa.com><br/>
        <strong>Para:</strong> ${escapeHtml(sesionActiva.usuario)}<br/>
        <strong>Asunto:</strong> [${escapeHtml(t.ticket)}] ${escapeHtml(t.asunto)} — Unidad ${escapeHtml(t.unidad)}
      </div>
      <div class="email-frame-body">${escapeHtml(t.incidencia || 'Sin descripción adicional.')}</div>
    </div>

    ${t.observaciones ? `<div class="obs-callout"><strong>Última observación de Transaltisa:</strong>${escapeHtml(t.observaciones)}</div>` : ''}

    <div class="modal-section">
      <h4 class="modal-section-title">Documentación del requerimiento</h4>
      <ul style="margin:6px 0 0;padding-left:18px;font-size:12.5px;color:#334155;line-height:1.6;">
        ${docsAdjuntos || '<li>Sin ítems registrados.</li>'}
      </ul>
    </div>

    <div class="modal-section" style="margin-bottom:0;">
      <h4 class="modal-section-title">Historial de respuestas</h4>
      <div class="history-list" style="margin-top:8px;">${historialHtml}</div>
    </div>
  `;

  document.getElementById('modal-correo').classList.remove('hidden');
}

function cerrarModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

/* =========================================================
   EXPORTAR A EXCEL (.XLSX) CON RESPALDO CSV
   ========================================================= */
function exportarExcel() {
  const filtrados = obtenerTicketsFiltradosTabla();
  if (filtrados.length === 0) {
    mostrarToast('No hay solicitudes para exportar con el filtro actual.', 'warning');
    return;
  }

  const encabezados = [
    'Ticket', 'Fecha Emisión', 'Proyecto', 'Unidad', 'Prioridad',
    'SLA (hrs)', 'Estado', 'Doc. Pendiente', 'Docs. Recibidos',
    'Total Docs.', 'Estado del Plazo', 'Asunto', 'Observaciones'
  ];

  const filas = filtrados.map(t => {
    const plazo = obtenerInfoPlazo(t);
    const docs = obtenerResumenDocs(t);
    return [
      t.ticket, formatearFecha(t.fecha), t.proyecto || 'General', t.unidad,
      t.prioridad || 'Media', plazo.limite, t.estado, docs.texto,
      docs.recibidos, docs.total, plazo.etiquetaTabla, t.asunto || '', t.observaciones || ''
    ];
  });

  const fechaHoy = new Date().toISOString().slice(0, 10);
  const nombreBase = `SGMAP_${sesionActiva.proveedor}_Solicitudes_${fechaHoy}`;

  if (window.XLSX) {
    const aoa = [
      [`TRANSALTISA | SGMAP — REPORTE DE SOLICITUDES (${sesionActiva.proveedor})`],
      ['Generado el:', new Date().toLocaleString('es-PE')],
      ['Filtro estado:', tabActiva],
      [],
      encabezados,
      ...filas
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mis Solicitudes');
    XLSX.writeFile(wb, `${nombreBase}.xlsx`);
    mostrarToast('Excel exportado correctamente.', 'success');
  } else {
    // Respaldo CSV si no hay acceso a internet para cargar SheetJS
    const csv = [encabezados, ...filas]
      .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${nombreBase}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    mostrarToast('Exportado como CSV (SheetJS no disponible sin conexión).', 'info');
  }
}

/* =========================================================
   INICIALIZACIÓN Y EVENTOS GLOBALES
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  todosLosTickets = cargarTicketsLocal();
  renderGridProveedores();

  // En escritorio mostramos el login de MIO listo (igual que la propuesta).
  // En tablet/celular queda oculto hasta que el usuario toque su empresa.
  seleccionarProveedorLogin('MIO', window.innerWidth >= 980);

  // Eventos pantalla de login
  document.getElementById('form-login').addEventListener('submit', manejarLogin);
  document.getElementById('btn-cerrar-login').addEventListener('click', () => mostrarPanelLogin(false));
  document.getElementById('login-backdrop').addEventListener('click', () => mostrarPanelLogin(false));
  document.getElementById('btn-olvide-pass').addEventListener('click', () => {
    document.getElementById('modal-olvide-pass').classList.remove('hidden');
  });

  document.getElementById('btn-toggle-pass').addEventListener('click', () => {
    const inp = document.getElementById('input-password');
    const mostrar = inp.type === 'password';
    inp.type = mostrar ? 'text' : 'password';
    document.getElementById('icon-eye-open').classList.toggle('hidden', mostrar);
    document.getElementById('icon-eye-off').classList.toggle('hidden', !mostrar);
  });

  // Eventos portal autenticado
  document.getElementById('btn-cerrar-sesion').addEventListener('click', cerrarSesion);
  document.getElementById('filtro-periodo').addEventListener('change', renderPortal);
  document.getElementById('buscador-tickets').addEventListener('input', renderPortal);
  document.getElementById('btn-exportar-excel').addEventListener('click', exportarExcel);

  document.querySelectorAll('.kpi-card').forEach(card => {
    card.addEventListener('click', () => {
      tabActiva = card.dataset.kpiTab;
      renderPortal();
    });
  });

  // Eventos modales
  document.getElementById('form-responder').addEventListener('submit', (e) => {
    e.preventDefault();
    procesarEnvioRespuesta('En Verificación');
  });
  document.getElementById('btn-guardar-avance').addEventListener('click', () => {
    procesarEnvioRespuesta('En atención');
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => cerrarModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.add('hidden');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden'));
      if (!document.getElementById('vista-login').classList.contains('hidden') && window.innerWidth < 980) {
        mostrarPanelLogin(false);
      }
    }
  });

  // Restaurar sesión activa si el usuario recarga la pestaña
  try {
    const sesionGuardada = sessionStorage.getItem(STORAGE_KEY_SESSION);
    if (sesionGuardada) {
      sesionActiva = JSON.parse(sesionGuardada);
      abrirVistaPortal();
    }
  } catch {
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
  }
});
