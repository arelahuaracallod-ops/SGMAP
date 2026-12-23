const sesion = JSON.parse(sessionStorage.getItem('sgmap_portal_session_v1') || 'null');
if (!sesion || sesion.rol !== 'CENTRO_CONTROL') {
  window.location.href = 'login.html';
}

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxLkaLu2Fz9Mkl5vAzmuE_BvAe5wglx3T6NS8VUBa7VT9_0urt-6OxdNYN9vHIK6jyh/exec';
let chartInstance = null;
let fallaChartInstance = null;
let ticketsData = []; 
let proveedoresData = [];
let ticketValidacionActual = '';
let filtroTablaDashActual = 'TODOS';

// Variables temporales para imagen de evidencia (solo para el correo)
let imagenTicketBase64 = null;
let imagenTicketNombre = '';
let imagenTicketTipo = '';

// --- MANEJO DE IMAGEN TEMPORAL ---
function limpiarImagenTicket() {
    imagenTicketBase64 = null;
    imagenTicketNombre = '';
    imagenTicketTipo = '';
    const inputImg = document.getElementById('imagenEvidencia');
    if (inputImg) inputImg.value = '';
    document.getElementById('previewImagenContainer')?.classList.add('hidden');
    document.getElementById('placeholderImagen')?.classList.remove('hidden');
}

function procesarArchivoImagen(file) {
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            const maxDim = 1200;
            let width = img.width;
            let height = img.height;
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
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            imagenTicketBase64 = dataUrl.split(',')[1];
            imagenTicketTipo = 'image/jpeg';
            imagenTicketNombre = (file.name ? file.name.replace(/\.[^/.]+$/, '') : 'evidencia') + '.jpg';

            const previewImg = document.getElementById('previewImagen');
            if (previewImg) previewImg.src = dataUrl;
            document.getElementById('placeholderImagen')?.classList.add('hidden');
            document.getElementById('previewImagenContainer')?.classList.remove('hidden');
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
}

// --- REGLAS Y CÁLCULOS DE PLAZO ---
function obtenerLimitePlazo(prioridad) {
    const p = (prioridad || '').toLowerCase();
    if (p.includes('crítica') || p.includes('critica')) return 4;
    if (p.includes('alta')) return 24;
    return 48;
}

function obtenerInfoPlazo(t) {
    const estadoNorm = (t.estado || "").trim().toLowerCase();
    const limite = obtenerLimitePlazo(t.prioridad);
    const esCerradoOVerif = (estadoNorm === 'cerrada' || estadoNorm === 'en verificación' || estadoNorm === 'en verificacion');

    let transcurrido = 0;
    if (esCerradoOVerif) {
        if (t.tiempo !== undefined && t.tiempo !== null && t.tiempo !== '') {
            transcurrido = parseInt(t.tiempo.toString().replace(/\D/g, ''), 10) || 0;
        }
    } else {
        const fechaInicio = new Date(t.fecha);
        if (!isNaN(fechaInicio.getTime())) {
            transcurrido = Math.max(0, Math.floor((new Date() - fechaInicio) / (1000 * 60 * 60)));
        }
    }

    const diferencia = limite - transcurrido;
    const vencido = diferencia < 0;
    const enRiesgo = !esCerradoOVerif && !vencido && transcurrido >= (limite * 0.75);

    let resumenTexto = '';
    if (estadoNorm === 'cerrada') {
        resumenTexto = vencido
            ? `Cerrado en ${transcurrido}h · Fuera de plazo (+${Math.abs(diferencia)}h)`
            : `Cerrado en ${transcurrido}h · En plazo`;
    } else if (estadoNorm === 'en verificación' || estadoNorm === 'en verificacion') {
        resumenTexto = vencido
            ? `Resuelto en ${transcurrido}h · Fuera de plazo (+${Math.abs(diferencia)}h)`
            : `Resuelto en ${transcurrido}h · En plazo`;
    } else if (vencido) {
        resumenTexto = `${transcurrido}h / ${limite}h · Vencido +${Math.abs(diferencia)}h`;
    } else {
        resumenTexto = `${transcurrido}h / ${limite}h · Quedan ${diferencia}h`;
    }

    return { limite, transcurrido, diferencia, vencido, enRiesgo, esCerradoOVerif, resumenTexto };
}

function renderPildoraPlazo(t) {
    const p = (t.prioridad || 'Media').toLowerCase();
    let etiqueta = 'Media · 48h';
    let clases = 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/80';

    if (p.includes('crítica') || p.includes('critica')) {
        etiqueta = 'Crítica · 4h';
        clases = 'bg-red-100/90 text-red-700 border-red-200 hover:bg-red-200/80';
    } else if (p.includes('alta')) {
        etiqueta = 'Alta · 24h';
        clases = 'bg-amber-100/90 text-amber-800 border-amber-200 hover:bg-amber-200/80';
    }

    return `<button type="button" onclick="abrirModalDetalle('${t.ticket}')" title="Clic para ver tiempo transcurrido y correo enviado" class="${clases} border px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5"><i class="far fa-envelope text-[11px] opacity-75"></i>${etiqueta}</button>`;
}

function parseHoras(t) {
    return obtenerInfoPlazo(t).transcurrido;
}

// --- FUNCIONES DE MODALES ---
function abrirModalValidacion(ticketId) {
    ticketValidacionActual = ticketId;
    document.getElementById('valTicketId').textContent = ticketId;
    document.getElementById('valObservaciones').value = '';
    document.getElementById('valMsg').classList.add('hidden');
    document.getElementById('validacionModal').classList.remove('hidden');
}

function cerrarModalValidacion() {
    document.getElementById('validacionModal').classList.add('hidden');
    ticketValidacionActual = '';
}

function abrirModalDetalle(ticketId) {
    const t = ticketsData.find(item => item.ticket === ticketId);
    if (!t) return;

    const infoPlazo = obtenerInfoPlazo(t);

    document.getElementById('detTicket').textContent = t.ticket;
    document.getElementById('detFecha').textContent = t.fecha ? new Date(t.fecha).toLocaleString('es-PE') : 'N/A';
    document.getElementById('detProveedor').textContent = t.proveedor || 'N/A';
    document.getElementById('detProyecto').textContent = t.proyecto || 'N/A';
    document.getElementById('detUnidad').textContent = t.unidad || 'N/A';
    document.getElementById('detPrioridadEstado').textContent = `${t.prioridad || 'Media'} (${infoPlazo.limite}h) • ${t.estado || 'Pendiente'}`;
    document.getElementById('detAsunto').textContent = t.asunto || 'Sin asunto registrado';
    document.getElementById('detIncidencia').textContent = t.incidencia || 'Sin detalle extendido registrado.';

    const bloqueSla = document.getElementById('detBloqueSLA');
    const resumenSla = document.getElementById('detSlaResumen');
    const badgeSla = document.getElementById('detSlaBadge');

    resumenSla.textContent = infoPlazo.resumenTexto;
    if (infoPlazo.vencido) {
        bloqueSla.className = 'rounded-xl p-3.5 border border-red-200 bg-red-50 text-red-900 flex items-center justify-between';
        badgeSla.className = 'px-3 py-1 rounded-full text-xs font-bold bg-red-600 text-white whitespace-nowrap';
        badgeSla.textContent = 'Vencido';
    } else if (infoPlazo.enRiesgo) {
        bloqueSla.className = 'rounded-xl p-3.5 border border-amber-200 bg-amber-50 text-amber-900 flex items-center justify-between';
        badgeSla.className = 'px-3 py-1 rounded-full text-xs font-bold bg-amber-500 text-white whitespace-nowrap';
        badgeSla.textContent = 'En Riesgo';
    } else {
        bloqueSla.className = 'rounded-xl p-3.5 border border-emerald-200 bg-emerald-50 text-emerald-900 flex items-center justify-between';
        badgeSla.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-600 text-white whitespace-nowrap';
        badgeSla.textContent = 'En Plazo';
    }

    const bloqueObs = document.getElementById('detBloqueObs');
    if (t.observaciones && t.observaciones.trim() !== '') {
        document.getElementById('detObservaciones').textContent = t.observaciones;
        bloqueObs.classList.remove('hidden');
    } else {
        bloqueObs.classList.add('hidden');
    }

    document.getElementById('detalleCorreoModal').classList.remove('hidden');
}

function cerrarModalDetalle() {
    document.getElementById('detalleCorreoModal').classList.add('hidden');
}

function abrirModalPass() {
    document.getElementById('adminPass').value = '';
    document.getElementById('passModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('adminPass').focus(), 100);
}

function verificarClave() {
    if (document.getElementById('adminPass').value === "4TR4$") {
        document.getElementById('passModal').classList.add('hidden');
        document.getElementById('adminModal').classList.remove('hidden');
    } else { 
        alert("Acceso denegado."); 
    }
}

function cerrarAdmin() {
    document.getElementById('adminModal').classList.add('hidden');
    document.getElementById('adminForm').reset();
    document.getElementById('adminMsg').classList.add('hidden');
}

function abrirDashboard() { 
    document.getElementById('dashboardModal').classList.remove('hidden'); 
    actualizarDashboardUI(); 
}

function cerrarDashboard() { 
    document.getElementById('dashboardModal').classList.add('hidden'); 
}

function cambiarFiltroTablaDash(estadoFiltro) {
    filtroTablaDashActual = estadoFiltro;
    ['TODOS', 'VENCIDAS', 'EN_PLAZO'].forEach(tab => {
        const btn = document.getElementById(`tabDash-${tab}`);
        if (!btn) return;
        if (tab === estadoFiltro) {
            btn.className = 'px-2.5 py-1 rounded-md bg-white text-transaltisa-primary shadow-sm transition-all';
        } else {
            btn.className = 'px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 transition-all';
        }
    });
    actualizarDashboardUI();
}

// --- CERRAR MODALES CON TECLA ESCAPE ---
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const detalleModal = document.getElementById('detalleCorreoModal');
        const valModal = document.getElementById('validacionModal');
        const dashModal = document.getElementById('dashboardModal');
        const passModal = document.getElementById('passModal');
        const adminModal = document.getElementById('adminModal');

        if (detalleModal && !detalleModal.classList.contains('hidden')) {
            cerrarModalDetalle();
        } else if (valModal && !valModal.classList.contains('hidden')) {
            cerrarModalValidacion();
        } else if (dashModal && !dashModal.classList.contains('hidden')) {
            cerrarDashboard();
        } else if (passModal && !passModal.classList.contains('hidden')) {
            passModal.classList.add('hidden');
        } else if (adminModal && !adminModal.classList.contains('hidden')) {
            cerrarAdmin();
        }
    }
});

// --- BÚSQUEDA ---
const buscadorEl = document.getElementById('buscador');
if (buscadorEl) {
    buscadorEl.addEventListener('input', function(e) {
        const filtro = e.target.value.toLowerCase();
        const filas = document.querySelectorAll('#tablaCuerpo tr');
        filas.forEach(fila => { 
            fila.style.display = fila.textContent.toLowerCase().includes(filtro) ? '' : 'none'; 
        });
    });
}

// --- OPERACIONES PRINCIPALES ---
async function procesarValidacion(accion) {
    const obs = document.getElementById('valObservaciones').value.trim();
    
    if (accion === 'observar' && obs === '') {
        alert("Por favor, ingrese el motivo o las observaciones para devolver el ticket al proveedor.");
        document.getElementById('valObservaciones').focus();
        return;
    }

    const btnDevolver = document.getElementById('btnDevolver');
    const btnAprobar = document.getElementById('btnAprobar');
    const msg = document.getElementById('valMsg');
    
    btnDevolver.disabled = true; btnAprobar.disabled = true;
    msg.textContent = "Procesando...";
    msg.className = "text-sm text-center font-bold mb-4 text-blue-600 block";

    try {
        await fetch(APPS_SCRIPT_URL, { 
            method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ action: 'validarTicket', ticket: ticketValidacionActual, tipoAccion: accion, observacion: obs }) 
        });
        
        msg.textContent = accion === 'cerrar' ? "¡Ticket aprobado y cerrado!" : "¡Ticket devuelto al proveedor!";
        msg.className = accion === 'cerrar' ? "text-sm text-center font-bold mb-4 text-emerald-600 block" : "text-sm text-center font-bold mb-4 text-amber-600 block";
        
        setTimeout(() => { cerrarModalValidacion(); cargarDatosGenerales(); }, 1500);
    } catch (error) { 
        msg.textContent = "Error de red al procesar."; msg.className = "text-sm text-center font-bold mb-4 text-red-600 block"; 
    } finally {
        btnDevolver.disabled = false; btnAprobar.disabled = false;
    }
}

const adminFormEl = document.getElementById('adminForm');
if (adminFormEl) {
    adminFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btnGuardarProv');
        const msg = document.getElementById('adminMsg');
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...'; btn.disabled = true;
        try {
            await fetch(APPS_SCRIPT_URL, { 
                method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ 
                    action: 'guardarProveedor', 
                    proveedor: document.getElementById('nuevoProveedor').value.toUpperCase().trim(), 
                    correos: document.getElementById('nuevoCorreos').value.toLowerCase().trim() 
                }) 
            });
            msg.textContent = "Guardado con éxito"; msg.className = "text-sm text-center font-bold mt-3 text-green-600 block";
            adminFormEl.reset();
            setTimeout(() => { cerrarAdmin(); cargarDatosGenerales(); }, 1500);
        } catch (error) { 
            msg.textContent = "Error al guardar"; msg.className = "text-sm text-center font-bold mt-3 text-red-600 block"; 
        } finally { 
            btn.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Sincronizar Datos'; btn.disabled = false; 
        }
    });
}

const ticketFormEl = document.getElementById('ticketForm');
if (ticketFormEl) {
    ticketFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = ticketFormEl.querySelector('button[type="submit"]');
        const msg = document.getElementById('statusMsg');
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...'; btn.disabled = true;
        try {
            await fetch(APPS_SCRIPT_URL, { 
                method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ 
                    action: 'nuevoTicket', 
                    proveedor: document.getElementById('proveedor').value, 
                    proyecto: document.getElementById('proyecto').value, 
                    unidad: document.getElementById('unidad').value.toUpperCase().trim(), 
                    prioridad: document.getElementById('prioridad').value, 
                    asunto: document.getElementById('asunto').value.trim(), 
                    incidencia: document.getElementById('incidencia').value.trim(),
                    imagenBase64: imagenTicketBase64,
                    imagenNombre: imagenTicketNombre,
                    imagenTipo: imagenTicketTipo
                }) 
            });
            msg.textContent = "¡Ticket Desplegado!"; msg.className = "text-sm text-center font-bold mt-3 text-green-500 block";
            ticketFormEl.reset();
            limpiarImagenTicket();
            setTimeout(cargarDatosGenerales, 1500);
        } catch (error) { 
            msg.textContent = "Error de red"; msg.className = "text-sm text-center font-bold mt-3 text-red-500 block"; 
        } finally { 
            btn.innerHTML = '<i class="fas fa-paper-plane"></i> Desplegar Ticket'; btn.disabled = false; 
            setTimeout(() => msg.classList.add('hidden'), 5000); 
        }
    });

    // Adjuntar imagen por selector o pegando captura (Ctrl+V)
    document.getElementById('imagenEvidencia')?.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            procesarArchivoImagen(e.target.files[0]);
        }
    });

    ticketFormEl.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
                const file = items[i].getAsFile();
                procesarArchivoImagen(file);
                break;
            }
        }
    });
}

// --- FILTROS DE FECHA Y DATOS ---
function filtrarPorRangoFechas(tickets) {
    const desdeVal = document.getElementById('filtroFechaDesde')?.value || '';
    const hastaVal = document.getElementById('filtroFechaHasta')?.value || '';

    if (!desdeVal && !hastaVal) return tickets;

    const fechaDesde = desdeVal ? new Date(desdeVal + 'T00:00:00') : null;
    const fechaHasta = hastaVal ? new Date(hastaVal + 'T23:59:59') : null;

    return tickets.filter(t => {
        if (!t.fecha) return false;
        const fechaTicket = new Date(t.fecha);
        if (isNaN(fechaTicket.getTime())) return false;
        if (fechaDesde && fechaTicket < fechaDesde) return false;
        if (fechaHasta && fechaTicket > fechaHasta) return false;
        return true;
    });
}

function obtenerTextoPeriodoSeleccionado() {
    const desdeVal = document.getElementById('filtroFechaDesde')?.value || '';
    const hastaVal = document.getElementById('filtroFechaHasta')?.value || '';
    if (desdeVal && hastaVal) return `Del ${desdeVal} al ${hastaVal}`;
    if (desdeVal) return `Desde ${desdeVal}`;
    if (hastaVal) return `Hasta ${hastaVal}`;
    return 'Todo el Histórico';
}

function obtenerDatosFiltrados() {
    const prov = document.getElementById('filtroDashboard')?.value || 'TODOS';
    const proy = document.getElementById('filtroProyecto')?.value || 'TODOS';
    let filtrados = ticketsData;
    if (prov !== "TODOS") filtrados = filtrados.filter(t => t.proveedor === prov);
    if (proy !== "TODOS") filtrados = filtrados.filter(t => t.proyecto === proy);
    return filtrarPorRangoFechas(filtrados);
}

// --- DASHBOARD Y GRÁFICOS ---
function actualizarDashboardUI() {
    const proveedorSel = document.getElementById('filtroDashboard')?.value || 'TODOS';
    const filtrados = obtenerDatosFiltrados();
    
    let atenciones = 0, sumaHoras = 0, cumplidosPlazo = 0, fueraPlazoCerrados = 0;
    let abiertasTotal = 0, abiertasVencidas = 0, abiertasEnPlazo = 0;
    const fallasConteo = { 'GPS': 0, 'Cámaras': 0, 'Energía': 0, 'Otros': 0 };
    
    const tbodyDash = document.getElementById('tablaDashboardSLA');
    if (tbodyDash) tbodyDash.innerHTML = '';

    let filasRenderizadas = 0;

    filtrados.forEach(t => {
        const textoBusqueda = ((t.asunto || "") + " " + (t.incidencia || "")).toLowerCase();
        const infoPlazo = obtenerInfoPlazo(t);
        
        if (textoBusqueda.includes('gps') || textoBusqueda.includes('satelital')) fallasConteo['GPS']++;
        else if (textoBusqueda.includes('camara') || textoBusqueda.includes('cámara') || textoBusqueda.includes('video')) fallasConteo['Cámaras']++;
        else if (textoBusqueda.includes('energia') || textoBusqueda.includes('energía') || textoBusqueda.includes('bateria') || textoBusqueda.includes('corriente')) fallasConteo['Energía']++;
        else fallasConteo['Otros']++;

        if (infoPlazo.esCerradoOVerif) {
            atenciones++;
            sumaHoras += infoPlazo.transcurrido;
            if (!infoPlazo.vencido) cumplidosPlazo++;
            else fueraPlazoCerrados++;
        } else {
            abiertasTotal++;
            if (infoPlazo.vencido) abiertasVencidas++;
            else abiertasEnPlazo++;
        }

        const pasaFiltroTab =
            filtroTablaDashActual === 'TODOS' ||
            (filtroTablaDashActual === 'VENCIDAS' && infoPlazo.vencido) ||
            (filtroTablaDashActual === 'EN_PLAZO' && !infoPlazo.vencido);

        if (tbodyDash && pasaFiltroTab) {
            filasRenderizadas++;
            const fechaCorta = t.fecha ? new Date(t.fecha).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : 'N/A';
            let balanceHtml = '';

            if (infoPlazo.esCerradoOVerif) {
                balanceHtml = infoPlazo.vencido
                    ? `<span class="text-red-600 font-bold bg-red-50 px-2.5 py-0.5 rounded-full">Fuera de plazo (+${Math.abs(infoPlazo.diferencia)}h)</span>`
                    : `<span class="text-emerald-600 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full">En plazo</span>`;
            } else if (infoPlazo.vencido) {
                balanceHtml = `<span class="text-red-600 font-bold bg-red-50 px-2.5 py-0.5 rounded-full">Vencido +${Math.abs(infoPlazo.diferencia)}h</span>`;
            } else if (infoPlazo.enRiesgo) {
                balanceHtml = `<span class="text-amber-600 font-bold bg-amber-50 px-2.5 py-0.5 rounded-full">En riesgo · Quedan ${infoPlazo.diferencia}h</span>`;
            } else {
                balanceHtml = `<span class="text-blue-600 font-semibold bg-blue-50 px-2.5 py-0.5 rounded-full">Quedan ${infoPlazo.diferencia}h</span>`;
            }

            tbodyDash.insertAdjacentHTML('beforeend', `
                <tr class="hover:bg-slate-50 cursor-pointer" onclick="abrirModalDetalle('${t.ticket}')">
                    <td class="px-3.5 py-2.5 font-bold text-transaltisa-secondary whitespace-nowrap">${t.ticket}</td>
                    <td class="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">${fechaCorta}</td>
                    <td class="px-3.5 py-2.5 whitespace-nowrap"><span class="font-semibold text-slate-700">${t.proveedor}</span> · <span class="uppercase font-bold text-slate-600">${t.unidad}</span></td>
                    <td class="px-3.5 py-2.5 font-semibold text-slate-600 whitespace-nowrap">${t.prioridad || 'Media'} (${infoPlazo.limite}h)</td>
                    <td class="px-3.5 py-2.5 font-semibold text-slate-600 whitespace-nowrap">${t.estado}</td>
                    <td class="px-3.5 py-2.5 font-bold ${infoPlazo.vencido ? 'text-red-600' : 'text-slate-700'} whitespace-nowrap">${infoPlazo.transcurrido} hrs</td>
                    <td class="px-3.5 py-2.5 whitespace-nowrap">${balanceHtml}</td>
                </tr>
            `);
        }
    });

    if (tbodyDash && filasRenderizadas === 0) {
        tbodyDash.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-400">No hay solicitudes que coincidan con este filtro.</td></tr>`;
    }

    document.getElementById('dash-total').textContent = filtrados.length;
    document.getElementById('dash-atenciones').textContent = atenciones;
    document.getElementById('dash-sub-atenciones').textContent = `${cumplidosPlazo} en plazo / ${fueraPlazoCerrados} fuera de plazo`;
    document.getElementById('dash-abiertas').textContent = abiertasTotal;
    document.getElementById('dash-sub-abiertas').textContent = `${abiertasVencidas} vencidas / ${abiertasEnPlazo} en plazo`;
    document.getElementById('dash-tiempo').textContent = atenciones > 0 ? `Prom. resolución: ${Math.round(sumaHoras / atenciones)} hrs` : 'Prom. resolución: 0 hrs';
    document.getElementById('dash-sla').textContent = atenciones > 0 ? Math.round((cumplidosPlazo / atenciones) * 100) + '%' : '100%';

    const ctx = document.getElementById('proveedorChart').getContext('2d');
    const ctxFalla = document.getElementById('fallaChart').getContext('2d');
    
    if (chartInstance) chartInstance.destroy();
    if (fallaChartInstance) fallaChartInstance.destroy();

    const leyendaEstados = document.getElementById('leyendaEstados');
    if (leyendaEstados) {
        leyendaEstados.style.display = proveedorSel === "TODOS" ? "none" : "flex";
    }

    if (proveedorSel === "TODOS") {
        const labels = proveedoresData.map(p => p.nombre);
        chartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    { label: 'Total Solicitudes', data: labels.map(l => filtrados.filter(t => t.proveedor === l).length), backgroundColor: '#cbd5e1', borderRadius: 6 },
                    { label: 'Atenciones Resueltas', data: labels.map(l => filtrados.filter(t => {
                        const st = (t.estado || "").trim().toLowerCase();
                        return t.proveedor === l && (st === 'cerrada' || st === 'en verificación' || st === 'en verificacion');
                    }).length), backgroundColor: '#1A52A0', borderRadius: 6 }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false, animation: { duration: 0 }, plugins: { legend: { position: 'top' } } }
        });
    } else {
        chartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: filtrados.map(t => t.ticket),
                datasets: [{ 
                    label: 'Horas Transcurridas', 
                    data: filtrados.map(t => parseHoras(t)), 
                    backgroundColor: filtrados.map(t => {
                        const st = (t.estado || "").trim().toLowerCase();
                        if (st === 'pendiente') return '#f59e0b';
                        if (st === 'en atención' || st === 'en atencion') return '#3b82f6';
                        if (st === 'en verificación' || st === 'en verificacion') return '#a855f7';
                        return '#10b981';
                    }), 
                    borderRadius: 6, maxBarThickness: 35 
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, animation: { duration: 0 }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { font: { size: 10 } } }, y: { beginAtZero: true } } }
        });
    }

    fallaChartInstance = new Chart(ctxFalla, {
        type: 'doughnut', 
        data: { 
            labels: ['GPS', 'Cámaras', 'Energía', 'Otros'], 
            datasets: [{ 
                data: [fallasConteo['GPS'], fallasConteo['Cámaras'], fallasConteo['Energía'], fallasConteo['Otros']], 
                backgroundColor: ['#3b82f6', '#8b5cf6', '#f59e0b', '#cbd5e1'], 
                borderWidth: 0 
            }] 
        }, 
        options: { 
            responsive: true, 
            maintainAspectRatio: false, 
            animation: { duration: 0 }, 
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } 
        }
    });
}

// --- FUNCIONES DE EXPORTACIÓN ---
function exportarExcel() {
    const prov = document.getElementById('filtroDashboard')?.value || 'TODOS';
    const proy = document.getElementById('filtroProyecto')?.value || 'TODOS';
    const temp = obtenerTextoPeriodoSeleccionado();
    
    const kpiData = [
        ["TRANSALTISA | SGMAP - REPORTE EJECUTIVO DE CONTROL"],
        ["Fecha de Emisión:", new Date().toLocaleString()],
        ["Filtro Proveedor:", prov],
        ["Filtro Proyecto:", proy],
        ["Periodo:", temp],
        [],
        ["MÉTRICAS DE RENDIMIENTO"],
        ["Total Solicitudes:", document.getElementById('dash-total').textContent],
        ["Atenciones Finalizadas:", document.getElementById('dash-atenciones').textContent],
        ["Abiertas en Curso:", document.getElementById('dash-abiertas').textContent],
        ["% Cumplimiento:", document.getElementById('dash-sla').textContent],
        [],
        ["DETALLE DE ATENCIONES POR PROVEEDOR"]
    ];

    const filtrados = obtenerDatosFiltrados();
    const tableHeaders = ["Ticket ID", "Fecha y Hora", "Proveedor", "Proyecto", "Unidad", "Prioridad", "Plazo Máximo (hrs)", "Estado", "Horas Transcurridas", "Cumplimiento de Plazo", "Asunto", "Detalle de Falla"];
    const tableRows = filtrados.map(t => {
        const infoPlazo = obtenerInfoPlazo(t);
        return [
            t.ticket, t.fecha, t.proveedor, t.proyecto || "N/A", t.unidad, t.prioridad, infoPlazo.limite, t.estado, infoPlazo.transcurrido, infoPlazo.vencido ? "Vencido / Fuera de plazo" : "En plazo", t.asunto || "N/A", t.incidencia || "N/A"
        ];
    });

    const finalData = kpiData.concat([tableHeaders]).concat(tableRows);

    const ws = XLSX.utils.aoa_to_sheet(finalData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Reporte Ejecutivo");
    XLSX.writeFile(wb, `SGMAP_Reporte_${prov}_${new Date().toISOString().slice(0,10)}.xlsx`);
}

async function exportarPDF() {
    const prov = document.getElementById('filtroDashboard')?.value || 'TODOS';
    const proy = document.getElementById('filtroProyecto')?.value || 'TODOS';
    const periodo = obtenerTextoPeriodoSeleccionado();
    const filtrados = obtenerDatosFiltrados();

    const imgBarras = document.getElementById('proveedorChart').toDataURL('image/png', 1.0);
    const imgDona = document.getElementById('fallaChart').toDataURL('image/png', 1.0);

    const kpiTotal = document.getElementById('dash-total').textContent;
    const kpiAtenciones = document.getElementById('dash-atenciones').textContent;
    const subAtenciones = document.getElementById('dash-sub-atenciones').textContent;
    const kpiAbiertas = document.getElementById('dash-abiertas').textContent;
    const subAbiertas = document.getElementById('dash-sub-abiertas').textContent;
    const kpiCumplimiento = document.getElementById('dash-sla').textContent;
    const subTiempo = document.getElementById('dash-tiempo').textContent;

    const filasHtml = filtrados.map(t => {
        const info = obtenerInfoPlazo(t);
        const fechaCorta = t.fecha ? new Date(t.fecha).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : 'N/A';
        const colorEstado = info.vencido ? '#dc2626' : (info.enRiesgo ? '#d97706' : '#059669');
        const textoBalance = info.esCerradoOVerif
            ? (info.vencido ? `Fuera de plazo (+${Math.abs(info.diferencia)}h)` : 'En plazo')
            : (info.vencido ? `Vencido +${Math.abs(info.diferencia)}h` : `Quedan ${info.diferencia}h`);

        return `
            <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 8px; font-weight: 700; color: #0B336A;">${t.ticket}</td>
                <td style="padding: 6px 8px; color: #475569;">${fechaCorta}</td>
                <td style="padding: 6px 8px; color: #1e293b;"><strong>${t.proveedor}</strong> · ${t.unidad}</td>
                <td style="padding: 6px 8px; color: #334155;">${t.prioridad || 'Media'} (${info.limite}h)</td>
                <td style="padding: 6px 8px; color: #334155;">${t.estado}</td>
                <td style="padding: 6px 8px; font-weight: 700; color: ${info.vencido ? '#dc2626' : '#1e293b'};">${info.transcurrido} hrs</td>
                <td style="padding: 6px 8px; font-weight: 700; color: ${colorEstado};">${textoBalance}</td>
            </tr>
        `;
    }).join('');

    const telon = document.createElement('div');
    telon.setAttribute('data-html2canvas-ignore', 'true');
    telon.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(2px);';
    telon.innerHTML = '<div style="background:#fff;padding:14px 24px;border-radius:12px;font-family:Inter,sans-serif;font-size:13px;font-weight:700;color:#0B336A;box-shadow:0 10px 25px rgba(0,0,0,0.2);">Generando reporte PDF...</div>';

    // position: fixed en (0,0) evita cualquier desplazamiento horizontal al capturar
    const wrapperPDF = document.createElement('div');
    wrapperPDF.style.cssText = 'position:fixed;left:0;top:0;width:960px;background:#ffffff;z-index:99998;margin:0;padding:0;';

    const contenedorPDF = document.createElement('div');
    contenedorPDF.style.cssText = 'width:960px;background:#ffffff;padding:20px;font-family:Inter,sans-serif;box-sizing:border-box;margin:0;';

    contenedorPDF.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #0B336A; padding-bottom: 10px; margin-bottom: 14px;">
            <div>
                <h1 style="color:#0B336A; font-size: 18px; font-weight: 800; margin:0;">TRANSALTISA | SGMAP — REPORTE DE CONTROL</h1>
                <p style="color:#64748b; font-size: 11px; margin: 4px 0 0 0;">Proveedor: <strong>${prov}</strong> | Proyecto: <strong>${proy}</strong> | Periodo: <strong>${periodo}</strong></p>
            </div>
            <div style="text-align:right; color:#64748b; font-size: 10px;">
                Emitido el:<br><strong>${new Date().toLocaleString('es-PE')}</strong>
            </div>
        </div>

        <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px;">
                <div style="font-size:9px; font-weight:700; color:#64748b; text-transform:uppercase;">Total Solicitudes</div>
                <div style="font-size:20px; font-weight:800; color:#1e293b; margin:2px 0;">${kpiTotal}</div>
                <div style="font-size:9px; color:#94a3b8;">En el periodo filtrado</div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px;">
                <div style="font-size:9px; font-weight:700; color:#64748b; text-transform:uppercase;">Finalizadas / Verif.</div>
                <div style="font-size:20px; font-weight:800; color:#059669; margin:2px 0;">${kpiAtenciones}</div>
                <div style="font-size:9px; color:#64748b;">${subAtenciones}</div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px;">
                <div style="font-size:9px; font-weight:700; color:#64748b; text-transform:uppercase;">Abiertas en Curso</div>
                <div style="font-size:20px; font-weight:800; color:#d97706; margin:2px 0;">${kpiAbiertas}</div>
                <div style="font-size:9px; color:#64748b;">${subAbiertas}</div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px;">
                <div style="font-size:9px; font-weight:700; color:#64748b; text-transform:uppercase;">% Cumplimiento</div>
                <div style="font-size:20px; font-weight:800; color:#7c3aed; margin:2px 0;">${kpiCumplimiento}</div>
                <div style="font-size:9px; color:#64748b;">${subTiempo}</div>
            </div>
        </div>

        <div style="display:grid; grid-template-columns: 2fr 1fr; gap: 12px; margin-bottom: 16px;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px; text-align:center;">
                <div style="font-size:10px; font-weight:700; color:#475569; text-transform:uppercase; margin-bottom:6px;">Comportamiento de Atenciones</div>
                <img class="pdf-chart-img" src="${imgBarras}" style="width:100%; height:180px; object-fit:contain; display:block; margin:0 auto;" />
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px; text-align:center;">
                <div style="font-size:10px; font-weight:700; color:#475569; text-transform:uppercase; margin-bottom:6px;">Incidencias Recurrentes</div>
                <img class="pdf-chart-img" src="${imgDona}" style="width:100%; height:180px; object-fit:contain; display:block; margin:0 auto;" />
            </div>
        </div>

        <div>
            <div style="font-size:11px; font-weight:800; color:#0B336A; text-transform:uppercase; margin-bottom:6px;">Detalle de Tiempos por Solicitud</div>
            <table style="width:100%; border-collapse:collapse; font-size:10px; text-align:left;">
                <thead>
                    <tr style="background:#f1f5f9; color:#475569; text-transform:uppercase; font-size:9px;">
                        <th style="padding:7px 8px;">Ticket</th>
                        <th style="padding:7px 8px;">Ingreso</th>
                        <th style="padding:7px 8px;">Proveedor / Unidad</th>
                        <th style="padding:7px 8px;">Prioridad</th>
                        <th style="padding:7px 8px;">Estado</th>
                        <th style="padding:7px 8px;">Transcurrido</th>
                        <th style="padding:7px 8px;">Estado del Plazo</th>
                    </tr>
                </thead>
                <tbody>
                    ${filasHtml || '<tr><td colspan="7" style="padding:10px; text-align:center; color:#94a3b8;">Sin registros en el periodo</td></tr>'}
                </tbody>
            </table>
        </div>
    `;

    wrapperPDF.appendChild(contenedorPDF);
    document.body.appendChild(wrapperPDF);
    document.body.appendChild(telon);

    const imgs = Array.from(contenedorPDF.querySelectorAll('.pdf-chart-img'));
    await Promise.all(imgs.map(img => img.decode ? img.decode().catch(() => {}) : Promise.resolve()));

    const opt = {
        margin: 0.2,
        filename: `SGMAP_Reporte_Control_${prov}_${new Date().toISOString().slice(0, 10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 960, windowWidth: 960 },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'landscape' }
    };

    try {
        await html2pdf().set(opt).from(contenedorPDF).save();
    } finally {
        wrapperPDF.remove();
        telon.remove();
    }
}

// --- CARGA DE DATOS INICIAL ---
async function cargarDatosGenerales() {
    const tbody = document.getElementById('tablaCuerpo');
    const selectProv = document.getElementById('proveedor');
    const filtroDash = document.getElementById('filtroDashboard');
    
    tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400 font-medium"><i class="fas fa-spinner fa-spin mr-2"></i> Sincronizando datos...</td></tr>';
    try {
        const response = await fetch(APPS_SCRIPT_URL);
        const data = await response.json();
        ticketsData = data.tickets || data;
        proveedoresData = data.proveedores || [];

        if (proveedoresData.length > 0) {
            const prevProv = selectProv.value; const prevFiltro = filtroDash.value;
            selectProv.innerHTML = '<option value="">Seleccionar...</option>';
            filtroDash.innerHTML = '<option value="TODOS">Todos los Proveedores</option>';
            proveedoresData.forEach(prov => {
                selectProv.insertAdjacentHTML('beforeend', `<option value="${prov.nombre}">${prov.nombre}</option>`);
                filtroDash.insertAdjacentHTML('beforeend', `<option value="${prov.nombre}">${prov.nombre}</option>`);
            });
            selectProv.value = prevProv; filtroDash.value = prevFiltro || 'TODOS';
        }

        tbody.innerHTML = '';
        let aTiempo = 0, enRiesgo = 0, vencidos = 0;
        
        ticketsData.forEach(t => { 
            const estadoNorm = (t.estado || "").trim().toLowerCase();
            let colorEstado = 'bg-slate-100 text-slate-600', botonAccion = '';
            let rowClass = "hover:bg-slate-50 transition-colors border-b border-slate-50", rowIcon = "";

            const infoPlazo = obtenerInfoPlazo(t);

            if (estadoNorm !== 'cerrada') {
                if (infoPlazo.vencido) vencidos++;
                else if (infoPlazo.enRiesgo) enRiesgo++;
                else aTiempo++;

                if (infoPlazo.vencido || (t.prioridad && t.prioridad.includes('Crítica'))) { 
                    rowClass = "bg-red-50/70 hover:bg-red-100/70 border-b border-red-100"; 
                    rowIcon = `<i class="fas fa-circle text-[8px] text-red-500 mr-2 animate-pulse"></i>`; 
                } else if (infoPlazo.enRiesgo) { 
                    rowClass = "bg-amber-50/50 hover:bg-amber-100/60 border-b border-amber-100"; 
                    rowIcon = `<i class="fas fa-exclamation-triangle text-[10px] text-amber-500 mr-2"></i>`; 
                }
            }

            if (estadoNorm === 'pendiente') { 
                colorEstado = 'bg-amber-50 text-amber-600 border border-amber-200'; 
                botonAccion = `<span class="text-slate-400 text-[11px] italic font-medium whitespace-nowrap"><i class="fas fa-hourglass-half mr-1 text-slate-300"></i> Esperando al proveedor</span>`;
            } 
            else if (estadoNorm === 'en atención' || estadoNorm === 'en atencion') { 
                colorEstado = 'bg-blue-50 text-blue-600 border border-blue-200'; 
                botonAccion = `<span class="text-slate-400 text-[11px] italic font-medium whitespace-nowrap"><i class="fas fa-tools mr-1 text-slate-300"></i> En manos del proveedor</span>`;
            } 
            else if (estadoNorm === 'en verificación' || estadoNorm === 'en verificacion') { 
                colorEstado = 'bg-purple-50 text-purple-600 border border-purple-200 font-bold'; 
                botonAccion = `<button type="button" onclick="abrirModalValidacion('${t.ticket}')" class="bg-purple-100 hover:bg-purple-600 hover:text-white text-purple-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm whitespace-nowrap"><i class="fas fa-clipboard-check mr-1"></i> Validar</button>`; 
            } else if (estadoNorm === 'cerrada') { 
                colorEstado = 'bg-emerald-50 text-emerald-600 border border-emerald-200'; 
                botonAccion = `<i class="fas fa-check text-emerald-500"></i>`;
            }
            
            const estadoVisible = t.estado || 'Desconocido';

            tbody.insertAdjacentHTML('beforeend', `
              <tr class="${rowClass}">
                <td class="px-4 py-3.5 font-bold whitespace-nowrap">
                  <button type="button" onclick="abrirModalDetalle('${t.ticket}')" class="text-slate-800 hover:text-transaltisa-secondary transition-colors inline-flex items-center">
                    ${rowIcon}${t.ticket}
                  </button>
                </td>
                <td class="px-4 py-3.5 font-medium text-slate-500 whitespace-nowrap">${t.proveedor}</td>
                <td class="px-4 py-3.5 font-bold text-slate-700 uppercase whitespace-nowrap">${t.unidad}</td>
                <td class="px-4 py-3.5 whitespace-nowrap"><span class="${colorEstado} py-1 px-3 rounded-full text-xs inline-block whitespace-nowrap">${estadoVisible}</span></td>
                <td class="px-4 py-3.5 text-center whitespace-nowrap">${renderPildoraPlazo(t)}</td>
                <td class="px-4 py-3.5 text-center whitespace-nowrap">${botonAccion}</td>
              </tr>
            `);
        });
        
        document.getElementById('kpi-abiertos').textContent = aTiempo; 
        document.getElementById('kpi-proximos').textContent = enRiesgo; 
        document.getElementById('kpi-vencidos').textContent = vencidos;
        
        if (!document.getElementById('dashboardModal').classList.contains('hidden')) actualizarDashboardUI();
    } catch (error) { 
        tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-red-400"><i class="fas fa-wifi mr-2"></i> Error de conexión</td></tr>'; 
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const inputDesde = document.getElementById('filtroFechaDesde');
    const inputHasta = document.getElementById('filtroFechaHasta');
    const btnLimpiar = document.getElementById('btnLimpiarFechas');

    if (inputDesde) inputDesde.addEventListener('change', actualizarDashboardUI);
    if (inputHasta) inputHasta.addEventListener('change', actualizarDashboardUI);
    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', () => {
            if (inputDesde) inputDesde.value = '';
            if (inputHasta) inputHasta.value = '';
            actualizarDashboardUI();
        });
    }

    cargarDatosGenerales();
});
