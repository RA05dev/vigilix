(function () {
    'use strict';

    const commerce = window.VigilixCommerce;
    const auth = window.VigilixAuth;

    function saveLocalClaim(claim) {
        try {
            const list = JSON.parse(localStorage.getItem('vigilix_local_claims_v1') || '[]');
            if (Array.isArray(list)) {
                list.unshift(claim);
                localStorage.setItem('vigilix_local_claims_v1', JSON.stringify(list.slice(0, 100)));
            }
        } catch (e) {}
    }

    function renderReceipt(claim, isLocal) {
        document.getElementById('claims-form-card').classList.add('hidden');
        const box = document.getElementById('claims-receipt');
        box.classList.remove('hidden');

        box.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--border-color);padding-bottom:1rem;margin-bottom:1.2rem">
                <div>
                    <span class="badge-tech" style="border-color:rgba(16,185,129,0.5);color:#34d399;margin-bottom:0.5rem"><i class="fa-solid fa-circle-check"></i> HOJA DE RECLAMACIÓN REGISTRADA</span>
                    <div class="claims-code-pill">${commerce.escapeHtml(claim.codigo_reclamo)}</div>
                    <div style="font-size:0.82rem;color:var(--text-secondary)">Fecha de registro: ${commerce.escapeHtml(claim.creado_en)} · ${isLocal ? 'Modo demostración local' : 'Confirmado en servidor MySQL'}</div>
                </div>
                <div style="text-align:right;font-size:0.84rem;color:var(--text-secondary)">
                    <strong style="color:var(--text-primary);display:block">Vigilix Security Distribution S.A.C.</strong>
                    RUC: 20601234567
                </div>
            </div>

            <div class="claims-provider" style="margin-bottom:1.1rem">
                <div><small>Tipo</small><strong style="text-transform:uppercase">${commerce.escapeHtml(claim.tipo)}</strong></div>
                <div><small>Consumidor</small><strong>${commerce.escapeHtml(claim.nombre_completo)}</strong></div>
                <div><small>Documento</small><strong>${commerce.escapeHtml(claim.tipo_doc)} ${commerce.escapeHtml(claim.num_doc)}</strong></div>
                <div><small>Correo / Teléfono</small><strong>${commerce.escapeHtml(claim.correo)} · ${commerce.escapeHtml(claim.telefono)}</strong></div>
            </div>

            <div style="margin-bottom:1.2rem;font-size:0.9rem;line-height:1.6">
                <p><strong>Bien o servicio:</strong> ${commerce.escapeHtml(claim.descripcion_bien)}${claim.codigo_pedido ? ` (Orden: ${commerce.escapeHtml(claim.codigo_pedido)})` : ''}${claim.monto_reclamado > 0 ? ` · Monto: ${commerce.formatMoney(claim.monto_reclamado)}` : ''}</p>
                <p><strong>Detalle:</strong> ${commerce.escapeHtml(claim.detalle)}</p>
                <p><strong>Pedido del consumidor:</strong> ${commerce.escapeHtml(claim.pedido_consumidor)}</p>
            </div>

            <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:1.2rem">
                Guarda o imprime esta constancia. Puedes consultar el estado y la respuesta formal de Vigilix en cualquier momento con el código <strong>${commerce.escapeHtml(claim.codigo_reclamo)}</strong>.
            </p>

            <div class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn-primary" onclick="window.print()"><i class="fa-solid fa-print"></i> Imprimir / Guardar PDF</button>
                <a href="rastreo.html?codigo=${encodeURIComponent(claim.codigo_reclamo)}" class="btn-outline"><i class="fa-solid fa-magnifying-glass-location"></i> Consultar seguimiento</a>
                <a href="index.html" class="btn-outline">Volver a la tienda</a>
            </div>
        `;
        box.scrollIntoView({ behavior: 'smooth' });
    }

    document.addEventListener('DOMContentLoaded', () => {
        const form = document.getElementById('claims-form');
        const errEl = document.getElementById('claims-error');
        const btn = document.getElementById('claims-submit-btn');

        // Autocompletar si el usuario tiene sesión iniciada
        if (auth) {
            auth.ready().then(user => {
                if (!user) return;
                const nameEl = document.getElementById('cl-name');
                const emailEl = document.getElementById('cl-email');
                const phoneEl = document.getElementById('cl-phone');
                const addrEl = document.getElementById('cl-address');
                if (nameEl && !nameEl.value) nameEl.value = user.nombre || '';
                if (emailEl && !emailEl.value) emailEl.value = user.correo || '';
                if (phoneEl && !phoneEl.value) phoneEl.value = user.celular || '';
                if (addrEl && !addrEl.value && user.direccion) addrEl.value = `${user.direccion}${user.distrito ? `, ${user.distrito}` : ''}`;
            });
        }

        // Autocompletar código de pedido si viene por URL ?pedido=VGX-...
        const presetOrder = new URLSearchParams(location.search).get('pedido');
        if (presetOrder) {
            const ordEl = document.getElementById('cl-order');
            if (ordEl) ordEl.value = presetOrder;
        }

        form.addEventListener('submit', async event => {
            event.preventDefault();
            errEl.textContent = '';

            const fd = new FormData(form);
            const payload = {
                tipo: String(fd.get('tipo') || 'reclamo'),
                nombre_completo: String(fd.get('nombre_completo') || '').trim(),
                tipo_doc: String(fd.get('tipo_doc') || 'DNI'),
                num_doc: String(fd.get('num_doc') || '').trim(),
                correo: String(fd.get('correo') || '').trim().toLowerCase(),
                telefono: String(fd.get('telefono') || '').trim(),
                domicilio: String(fd.get('domicilio') || '').trim(),
                codigo_pedido: String(fd.get('codigo_pedido') || '').trim().toUpperCase(),
                monto_reclamado: Number(fd.get('monto_reclamado') || 0),
                descripcion_bien: String(fd.get('descripcion_bien') || '').trim(),
                detalle: String(fd.get('detalle') || '').trim(),
                pedido_consumidor: String(fd.get('pedido_consumidor') || '').trim()
            };

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Registrando Hoja de Reclamación...';

            const makeFallbackCode = () => `LR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

            try {
                const res = await fetch('guardar_reclamacion.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const raw = await res.text();
                let data = null;
                try { data = JSON.parse(raw); } catch (e) { data = null; }

                if (!data || res.status === 404 || res.status === 503) {
                    const localRec = {
                        id: Date.now(),
                        codigo_reclamo: makeFallbackCode(),
                        ...payload,
                        estado: 'registrado',
                        respuesta_empresa: '',
                        creado_en: new Date().toLocaleString('es-PE')
                    };
                    saveLocalClaim(localRec);
                    commerce.trackEvent('registrar_reclamacion', { tipo_reclamo: payload.tipo });
                    renderReceipt(localRec, true);
                    return;
                }

                if (!res.ok || !data.exito) {
                    errEl.textContent = data.mensaje || 'No se pudo registrar la reclamación.';
                    return;
                }

                const saved = {
                    id: data.id_registro || Date.now(),
                    codigo_reclamo: data.codigo_reclamo,
                    ...payload,
                    estado: data.estado || 'registrado',
                    respuesta_empresa: '',
                    creado_en: data.fecha || new Date().toLocaleString('es-PE')
                };
                saveLocalClaim(saved);
                commerce.trackEvent('registrar_reclamacion', { tipo_reclamo: payload.tipo });
                renderReceipt(saved, false);
            } catch (err) {
                const localRec = {
                    id: Date.now(),
                    codigo_reclamo: makeFallbackCode(),
                    ...payload,
                    estado: 'registrado',
                    respuesta_empresa: '',
                    creado_en: new Date().toLocaleString('es-PE')
                };
                saveLocalClaim(localRec);
                renderReceipt(localRec, true);
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Registrar Hoja de Reclamación';
            }
        });
    });
})();
