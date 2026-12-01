(function () {
    'use strict';

    const commerce = window.VigilixCommerce;

    const STEPS = [
        { key: 'pending-confirmation', label: 'Pedido recibido', sub: 'Orden registrada', icon: 'fa-clipboard-check' },
        { key: 'paid', label: 'Pago validado', sub: 'Confirmado', icon: 'fa-circle-check' },
        { key: 'preparing', label: 'En preparación', sub: 'Embalaje técnico', icon: 'fa-box-open' },
        { key: 'shipped', label: 'En camino', sub: 'Courier / Despacho', icon: 'fa-truck-fast' },
        { key: 'delivered', label: 'Entregado', sub: 'Completado', icon: 'fa-house-circle-check' }
    ];

    const STEP_INDEX = {
        'pending-confirmation': 0,
        'paid': 1,
        'preparing': 2,
        'shipped': 3,
        'delivered': 4
    };

    function findLocalOrder(code) {
        try {
            const list = JSON.parse(localStorage.getItem('vigilix_local_orders_v1') || '[]');
            const hit = Array.isArray(list) ? list.find(o => String(o.codigo_pedido || '').toUpperCase() === code) : null;
            if (hit) {
                return {
                    codigo_pedido: hit.codigo_pedido,
                    cliente: hit.cliente_nombre || 'Cliente Vigilix',
                    metodo_entrega: hit.metodo_entrega,
                    distrito: hit.distrito || '',
                    metodo_pago: hit.metodo_pago,
                    total: Number(hit.total || 0),
                    estado: hit.estado || 'pending-confirmation',
                    items: hit.items || [],
                    creado_en: hit.creado_en
                };
            }
        } catch (e) {}
        const last = commerce.getLastOrder();
        if (last && String(last.id || '').toUpperCase() === code) {
            return {
                codigo_pedido: last.id,
                cliente: (last.shipping && last.shipping.name) || 'Cliente Vigilix',
                metodo_entrega: (last.shipping && last.shipping.deliveryMethod) || 'delivery-lima',
                distrito: (last.shipping && last.shipping.district) || '',
                metodo_pago: last.paymentMethod,
                total: Number(last.total || 0),
                estado: last.status || 'pending-confirmation',
                items: last.items || [],
                creado_en: last.createdAt
            };
        }
        return null;
    }

    function buildBackBar() {
        const qs = new URLSearchParams(location.search);
        const from = qs.get('from');
        const tab = qs.get('tab');
        if (from === 'cuenta') {
            const href = tab === 'quotes' ? 'cuenta.html?tab=quotes' : 'cuenta.html';
            const label = tab === 'quotes' ? 'Volver a mis cotizaciones' : 'Volver a mis pedidos';
            return `<div style="margin-bottom:12px"><a href="${href}" class="btn-outline" style="padding:0.35rem 0.78rem;font-size:0.8rem;display:inline-flex;align-items:center;gap:6px"><i class="fa-solid fa-arrow-left"></i> ${label}</a></div>`;
        }
        return `<div style="margin-bottom:12px"><button type="button" onclick="if(history.length>1){history.back()}else{location.href='index.html'}" class="btn-outline" style="padding:0.35rem 0.78rem;font-size:0.8rem;display:inline-flex;align-items:center;gap:6px"><i class="fa-solid fa-arrow-left"></i> Volver</button></div>`;
    }

    function renderOrder(order) {
        const resultEl = document.getElementById('track-result');
        const errEl = document.getElementById('track-error');
        errEl.classList.add('hidden');
        resultEl.classList.remove('hidden');

        const isCancelled = order.estado === 'cancelled';
        const isCod = order.metodo_pago === 'cash-on-delivery';
        const activeIdx = STEP_INDEX[order.estado] ?? 0;
        const dateStr = order.creado_en ? new Date(String(order.creado_en).replace(' ', 'T')).toLocaleString('es-PE') : '';

        const stepsForOrder = isCod
            ? [
                { key: 'pending-confirmation', label: 'Pedido recibido', sub: 'Por coordinar entrega', icon: 'fa-clipboard-check' },
                { key: 'paid', label: 'Entrega coordinada', sub: 'Fecha confirmada', icon: 'fa-calendar-check' },
                { key: 'preparing', label: 'En preparación', sub: 'Embalaje técnico', icon: 'fa-box-open' },
                { key: 'shipped', label: 'En camino', sub: 'Pago al recibir', icon: 'fa-truck-fast' },
                { key: 'delivered', label: 'Entregado', sub: 'Completado', icon: 'fa-house-circle-check' }
            ]
            : STEPS;

        const timelineHtml = isCancelled
            ? `<div class="track-cancelled"><strong><i class="fa-solid fa-circle-xmark"></i> Pedido cancelado:</strong> esta orden fue anulada. Si tienes dudas contáctanos por WhatsApp.</div>`
            : `<div class="track-timeline">
                ${stepsForOrder.map((st, idx) => {
                    const cls = idx < activeIdx ? 'done' : (idx === activeIdx ? 'active' : '');
                    return `<div class="track-step ${cls}"><div class="track-dot"><i class="fa-solid ${st.icon}"></i></div><div><strong>${st.label}</strong><small>${st.sub}</small></div></div>`;
                }).join('')}
               </div>`;

        const payMeta = commerce.PAYMENT_METHODS[order.metodo_pago];
        const payLabel = payMeta ? payMeta.label : order.metodo_pago;
        const waHref = commerce.whatsappUrl(`Hola Vigilix, consulto por el seguimiento de mi pedido ${order.codigo_pedido}.`);

        resultEl.innerHTML = `
            ${buildBackBar()}
            <div class="track-head">
                <div>
                    <small style="color:var(--text-secondary);display:block">CÓDIGO DE PEDIDO</small>
                    <div class="track-code">${commerce.escapeHtml(order.codigo_pedido)}</div>
                </div>
                <div style="text-align:right">
                    <small style="color:var(--text-secondary);display:block">FECHA DE REGISTRO</small>
                    <strong>${commerce.escapeHtml(dateStr || 'Reciente')}</strong>
                </div>
            </div>

            ${timelineHtml}

            <div class="track-meta">
                <div><small>Cliente</small><strong>${commerce.escapeHtml(order.cliente)}</strong></div>
                <div><small>Entrega</small><strong>${commerce.escapeHtml(commerce.shippingMethodLabel(order.metodo_entrega))}${order.distrito ? ` · ${commerce.escapeHtml(order.distrito)}` : ''}</strong></div>
                <div><small>Pago / Total</small><strong>${commerce.escapeHtml(payLabel)} · ${commerce.formatMoney(order.total)}</strong></div>
            </div>

            <div class="track-items">
                <strong style="display:block;margin-bottom:8px;font-family:var(--font-tech);text-transform:uppercase;color:var(--accent-cyan)">Productos del pedido</strong>
                ${(order.items || []).map(i => `
                    <div class="track-item-row">
                        <span>${i.qty || i.quantity || 1} × ${commerce.escapeHtml(i.name || i.sku)}</span>
                        <strong>${commerce.formatMoney(i.subtotal || 0)}</strong>
                    </div>
                `).join('')}
            </div>

            <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
                <a href="${waHref}" target="_blank" rel="noopener" class="btn-primary" style="background:#25d366;border-color:#25d366;color:#061a0e">
                    <i class="fa-brands fa-whatsapp"></i> Consultar por WhatsApp
                </a>
                <a href="index.html#equipos" class="btn-outline">Seguir comprando</a>
            </div>
        `;
    }

    const QUOTE_STEPS = [
        { key: 'recibida', label: 'Solicitud recibida', sub: 'Registrada', icon: 'fa-file-signature' },
        { key: 'en_evaluacion', label: 'Evaluación técnica', sub: 'Ingeniería B2B', icon: 'fa-compass-drafting' },
        { key: 'cotizada', label: 'Propuesta enviada', sub: 'Lista para revisión', icon: 'fa-file-invoice-dollar' },
        { key: 'aprobada', label: 'Aprobada / Cerrada', sub: 'Proyecto confirmado', icon: 'fa-handshake' }
    ];

    const QUOTE_INDEX = {
        recibida: 0,
        en_evaluacion: 1,
        cotizada: 2,
        aprobada: 3,
        cerrada: 3
    };

    function findLocalQuote(code) {
        try {
            const list = JSON.parse(localStorage.getItem('vigilix_local_quotes_v1') || '[]');
            const hit = Array.isArray(list) ? list.find(q => String(q.codigo_cotizacion || '').toUpperCase() === code) : null;
            if (hit) {
                return {
                    codigo_cotizacion: hit.codigo_cotizacion,
                    empresa: hit.razon_social || 'Empresa cliente',
                    solucion_proyecto: hit.solucion_proyecto || 'Proyecto B2B',
                    descripcion: hit.descripcion || '',
                    total_estimado: Number(hit.total_estimado || 0),
                    estado: hit.estado || 'recibida',
                    respuesta_comercial: hit.respuesta_comercial || '',
                    creado_en: hit.creado_en || '',
                    actualizado_en: hit.actualizado_en || ''
                };
            }
        } catch (e) {}
        return null;
    }

    function renderQuote(quote) {
        const resultEl = document.getElementById('track-result');
        const errEl = document.getElementById('track-error');
        errEl.classList.add('hidden');
        resultEl.classList.remove('hidden');

        const activeIdx = QUOTE_INDEX[quote.estado] ?? 0;
        const dateStr = quote.creado_en ? new Date(String(quote.creado_en).replace(' ', 'T')).toLocaleString('es-PE') : 'Reciente';
        const waHref = commerce.whatsappUrl(`Hola Vigilix, consulto por el seguimiento de mi cotización B2B ${quote.codigo_cotizacion} (${quote.solucion_proyecto}).`);

        resultEl.innerHTML = `
            ${buildBackBar()}
            <div class="track-head">
                <div>
                    <small style="color:var(--text-secondary);display:block">COTIZACIÓN B2B</small>
                    <div class="track-code">${commerce.escapeHtml(quote.codigo_cotizacion)}</div>
                </div>
                <div style="text-align:right">
                    <small style="color:var(--text-secondary);display:block">FECHA DE SOLICITUD</small>
                    <strong>${commerce.escapeHtml(dateStr)}</strong>
                </div>
            </div>

            <div class="track-timeline" style="grid-template-columns:repeat(4,1fr)">
                ${QUOTE_STEPS.map((st, idx) => {
                    const cls = idx < activeIdx ? 'done' : (idx === activeIdx ? 'active' : '');
                    return `<div class="track-step ${cls}"><div class="track-dot"><i class="fa-solid ${st.icon}"></i></div><div><strong>${st.label}</strong><small>${st.sub}</small></div></div>`;
                }).join('')}
            </div>

            <div class="track-meta">
                <div><small>Empresa / Cliente</small><strong>${commerce.escapeHtml(quote.empresa)}</strong></div>
                <div><small>Solución solicitada</small><strong>${commerce.escapeHtml(quote.solucion_proyecto)}</strong></div>
                <div><small>Total referencial</small><strong>${quote.total_estimado > 0 ? commerce.formatMoney(quote.total_estimado) : 'Por definir'}</strong></div>
            </div>

            ${quote.respuesta_comercial ? `
                <div style="padding:14px 16px;border-radius:10px;background:rgba(6,182,212,0.08);border:1px solid rgba(6,182,212,0.35);margin-bottom:1rem">
                    <strong style="display:block;color:var(--accent-cyan);margin-bottom:4px"><i class="fa-solid fa-comment-dots"></i> Respuesta del asesor comercial Vigilix</strong>
                    <p style="margin:0;color:var(--text-primary);font-size:0.92rem;line-height:1.5">${commerce.escapeHtml(quote.respuesta_comercial)}</p>
                </div>
            ` : ''}

            <div class="track-items">
                <strong style="display:block;margin-bottom:8px;font-family:var(--font-tech);text-transform:uppercase;color:var(--accent-cyan)">Detalle de requerimiento</strong>
                <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;white-space:pre-line">${commerce.escapeHtml(quote.descripcion || 'Sin detalle adicional.')}</p>
            </div>

            <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
                <a href="${waHref}" target="_blank" rel="noopener" class="btn-primary" style="background:#25d366;border-color:#25d366;color:#061a0e">
                    <i class="fa-brands fa-whatsapp"></i> Hablar con asesor B2B
                </a>
                <a href="index.html#equipos" class="btn-outline">Ver catálogo</a>
            </div>
        `;
    }

    const CLAIM_STEPS = [
        { key: 'registrado', label: 'Registrado', sub: 'Hoja recibida', icon: 'fa-book-open' },
        { key: 'en_proceso', label: 'En revisión', sub: 'Evaluación legal/técnica', icon: 'fa-magnifying-glass' },
        { key: 'atendido', label: 'Atendido', sub: 'Respuesta emitida', icon: 'fa-circle-check' }
    ];

    const CLAIM_INDEX = { registrado: 0, en_proceso: 1, atendido: 2 };

    function findLocalClaim(code) {
        try {
            const list = JSON.parse(localStorage.getItem('vigilix_local_claims_v1') || '[]');
            const hit = Array.isArray(list) ? list.find(c => String(c.codigo_reclamo || '').toUpperCase() === code) : null;
            if (hit) {
                return {
                    codigo_reclamo: hit.codigo_reclamo,
                    tipo: hit.tipo || 'reclamo',
                    consumidor: hit.nombre_completo || 'Consumidor',
                    codigo_pedido: hit.codigo_pedido || '',
                    monto_reclamado: Number(hit.monto_reclamado || 0),
                    descripcion_bien: hit.descripcion_bien || '',
                    estado: hit.estado || 'registrado',
                    respuesta_empresa: hit.respuesta_empresa || '',
                    creado_en: hit.creado_en || ''
                };
            }
        } catch (e) {}
        return null;
    }

    function renderClaim(claim) {
        const resultEl = document.getElementById('track-result');
        const errEl = document.getElementById('track-error');
        errEl.classList.add('hidden');
        resultEl.classList.remove('hidden');

        const activeIdx = CLAIM_INDEX[claim.estado] ?? 0;
        const dateStr = claim.creado_en ? new Date(String(claim.creado_en).replace(' ', 'T')).toLocaleString('es-PE') : 'Reciente';

        resultEl.innerHTML = `
            <div class="track-head">
                <div>
                    <small style="color:var(--text-secondary);display:block">LIBRO DE RECLAMACIONES · ${commerce.escapeHtml(String(claim.tipo || 'reclamo').toUpperCase())}</small>
                    <div class="track-code">${commerce.escapeHtml(claim.codigo_reclamo)}</div>
                </div>
                <div style="text-align:right">
                    <small style="color:var(--text-secondary);display:block">FECHA DE REGISTRO</small>
                    <strong>${commerce.escapeHtml(dateStr)}</strong>
                </div>
            </div>

            <div class="track-timeline" style="grid-template-columns:repeat(3,1fr)">
                ${CLAIM_STEPS.map((st, idx) => {
                    const cls = idx < activeIdx ? 'done' : (idx === activeIdx ? 'active' : '');
                    return `<div class="track-step ${cls}"><div class="track-dot"><i class="fa-solid ${st.icon}"></i></div><div><strong>${st.label}</strong><small>${st.sub}</small></div></div>`;
                }).join('')}
            </div>

            <div class="track-meta">
                <div><small>Consumidor</small><strong>${commerce.escapeHtml(claim.consumidor)}</strong></div>
                <div><small>Bien / Servicio</small><strong>${commerce.escapeHtml(claim.descripcion_bien)}</strong></div>
                <div><small>Orden / Monto</small><strong>${claim.codigo_pedido ? commerce.escapeHtml(claim.codigo_pedido) : 'No especificado'}${claim.monto_reclamado > 0 ? ` · ${commerce.formatMoney(claim.monto_reclamado)}` : ''}</strong></div>
            </div>

            ${claim.respuesta_empresa ? `
                <div style="padding:14px 16px;border-radius:10px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.38);margin-bottom:1rem">
                    <strong style="display:block;color:#34d399;margin-bottom:4px"><i class="fa-solid fa-circle-check"></i> Respuesta formal de Vigilix Security Distribution S.A.C.</strong>
                    <p style="margin:0;color:var(--text-primary);font-size:0.92rem;line-height:1.5">${commerce.escapeHtml(claim.respuesta_empresa)}</p>
                </div>
            ` : `
                <div style="padding:12px 15px;border-radius:10px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.3);margin-bottom:1rem;font-size:0.88rem;color:#fde68a">
                    Tu hoja de reclamación está en atención dentro del plazo legal máximo de 15 días hábiles (Ley N° 29571).
                </div>
            `}

            <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
                <a href="reclamaciones.html" class="btn-outline">Ir al Libro de Reclamaciones</a>
                <a href="index.html" class="btn-primary">Volver a Vigilix</a>
            </div>
        `;
    }

    async function searchOrder(rawCode) {
        const code = String(rawCode || '').trim().toUpperCase();
        const errEl = document.getElementById('track-error');
        const resultEl = document.getElementById('track-result');
        if (!code) return;

        errEl.classList.add('hidden');
        resultEl.classList.add('hidden');

        try {
            const res = await fetch(`api/catalogo.php?action=track&codigo=${encodeURIComponent(code)}`);
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok) {
                    if (data.type === 'claim' && data.claim) { renderClaim(data.claim); return; }
                    if (data.type === 'quote' && data.quote) { renderQuote(data.quote); return; }
                    if (data.order) { renderOrder(data.order); return; }
                }
            } else if (res.status === 404) {
                const data = await res.json();
                const localOrder = findLocalOrder(code);
                if (localOrder) { renderOrder(localOrder); return; }
                const localQuote = findLocalQuote(code);
                if (localQuote) { renderQuote(localQuote); return; }
                const localClaim = findLocalClaim(code);
                if (localClaim) { renderClaim(localClaim); return; }
                errEl.textContent = data.mensaje || `No encontramos el código ${code}.`;
                errEl.classList.remove('hidden');
                return;
            }
        } catch (e) {}

        const localOrder = findLocalOrder(code);
        if (localOrder) { renderOrder(localOrder); return; }
        const localQuote = findLocalQuote(code);
        if (localQuote) { renderQuote(localQuote); return; }
        const localClaim = findLocalClaim(code);
        if (localClaim) { renderClaim(localClaim); return; }

        errEl.textContent = `No encontramos ningún pedido, cotización ni reclamación con el código ${code}. Verifica que esté escrito correctamente.`;
        errEl.classList.remove('hidden');
    }

    document.addEventListener('DOMContentLoaded', () => {
        const form = document.getElementById('track-form');
        const input = document.getElementById('track-code-input');

        form.addEventListener('submit', event => {
            event.preventDefault();
            searchOrder(input.value);
        });

        const params = new URLSearchParams(location.search);
        const preset = params.get('codigo');
        if (preset) {
            input.value = preset;
            searchOrder(preset);
        }
    });
})();
