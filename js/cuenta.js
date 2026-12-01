(function () {
    'use strict';

    const auth = window.VigilixAuth;
    const commerce = window.VigilixCommerce;
    const ui = window.VigilixUI;
    const params = new URLSearchParams(location.search);
    const nextUrl = params.get('next');
    const motivo = params.get('motivo');

    const STATUS_LABELS = {
        'pending-confirmation': 'Pendiente de confirmación',
        'paid': 'Pago aprobado',
        'preparing': 'En preparación',
        'shipped': 'En camino / Enviado',
        'delivered': 'Entregado',
        'cancelled': 'Cancelado'
    };

    function safeRedirectNext() {
        if (!nextUrl) return false;
        // Permitir solo rutas relativas seguras dentro del mismo sitio
        if (/^https?:\/\//i.test(nextUrl) || nextUrl.startsWith('//')) return false;
        location.href = nextUrl;
        return true;
    }

    async function renderOrders() {
        const list = document.getElementById('user-orders-list');
        const countEl = document.getElementById('orders-count');
        if (!list) return;
        list.innerHTML = '<p style="color:var(--text-secondary)">Cargando tus pedidos…</p>';
        const orders = await auth.getOrders();
        if (countEl) countEl.textContent = orders.length;

        if (!orders.length) {
            list.innerHTML = `
                <div class="empty-state-box">
                    <i class="fa-solid fa-box-open"></i>
                    <p>Aún no has realizado pedidos con esta cuenta.</p>
                    <a href="index.html#equipos" class="btn-outline" style="margin-top:0.8rem">Explorar catálogo</a>
                </div>
            `;
            return;
        }

        list.innerHTML = orders.map(order => {
            const st = order.estado || 'pending-confirmation';
            const statusText = commerce.statusLabelFor ? commerce.statusLabelFor(st, order.metodo_pago) : (STATUS_LABELS[st] || st);
            const dateStr = order.creado_en ? new Date(order.creado_en.replace(' ', 'T')).toLocaleString('es-PE') : '';
            const itemsSummary = (order.items || [])
                .map(i => `${i.qty || i.quantity || 1}× ${commerce.escapeHtml(i.name || i.sku)}`)
                .join(' · ');
            return `
                <article class="order-card">
                    <div class="order-card-top">
                        <span class="order-code">${commerce.escapeHtml(order.codigo_pedido)}</span>
                        <span class="status-badge status-${commerce.escapeHtml(st)}">${commerce.escapeHtml(statusText)}</span>
                    </div>
                    <div class="order-items-mini">${itemsSummary || 'Pedido registrado'}</div>
                    <div class="order-card-bottom">
                        <span style="color:var(--text-secondary)">${commerce.escapeHtml(order.detalle_pago || order.metodo_pago || '')} · ${commerce.escapeHtml(dateStr)}</span>
                        <div style="display:flex;align-items:center;gap:12px">
                            <a href="rastreo.html?codigo=${encodeURIComponent(order.codigo_pedido)}&from=cuenta" class="btn-track-pill"><i class="fa-solid fa-truck-fast"></i> Rastrear</a>
                            <strong>${commerce.formatMoney(order.total)}</strong>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    function renderWishlist() {
        const grid = document.getElementById('user-wishlist-grid');
        const countEl = document.getElementById('fav-count');
        const favSkus = auth.getWishlist().filter(sku => commerce.PRODUCTS[sku]);
        if (countEl) countEl.textContent = favSkus.length;
        if (!grid) return;

        if (!favSkus.length) {
            grid.innerHTML = `
                <div class="empty-state-box" style="grid-column:1/-1">
                    <i class="fa-regular fa-heart"></i>
                    <p>No tienes productos guardados en favoritos.</p>
                    <a href="index.html#equipos" class="btn-outline" style="margin-top:0.8rem">Descubrir equipos</a>
                </div>
            `;
            return;
        }

        grid.innerHTML = favSkus.map(sku => {
            const p = commerce.PRODUCTS[sku];
            return `
                <article class="featured-card">
                    <a href="producto.html?sku=${encodeURIComponent(p.sku)}">
                        <img src="${commerce.escapeHtml(p.image)}" alt="${commerce.escapeHtml(p.name)}" ${p.fallbackImage ? `data-fb="${commerce.escapeHtml(p.fallbackImage)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}"` : ''}>
                    </a>
                    <div>
                        <span>${commerce.escapeHtml(p.brand || p.category)}</span>
                        <h3><a href="producto.html?sku=${encodeURIComponent(p.sku)}">${commerce.escapeHtml(p.shortName || p.name)}</a></h3>
                        <strong>${commerce.formatMoney(p.price)}</strong>
                        <div class="featured-actions">
                            <button type="button" style="background:transparent;color:#fda4af;width:auto;font-size:0.8rem" onclick="VigilixAuth.toggleFavorite('${commerce.escapeHtml(p.sku)}')">Quitar</button>
                            <button type="button" onclick="VigilixCommerce.addItem('${commerce.escapeHtml(p.sku)}');VigilixUI.updateCartCounters(true);VigilixUI.showToast('Agregado','<strong>${commerce.escapeHtml(p.shortName || p.name)}</strong> añadido al carrito.');" title="Agregar al carrito">
                                <i class="fa-solid fa-cart-plus"></i>
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    async function renderQuotes() {
        const container = document.getElementById('user-quotes-list');
        const countEl = document.getElementById('quotes-count');
        if (!container) return;
        container.innerHTML = '<p style="color:var(--text-secondary)">Cargando cotizaciones B2B...</p>';
        const quotes = auth.getQuotes ? await auth.getQuotes() : [];
        if (countEl) countEl.textContent = quotes.length;
        if (!quotes.length) {
            container.innerHTML = `
                <div class="empty-state-box">
                    <i class="fa-solid fa-file-signature"></i>
                    <p>Aún no has enviado solicitudes de cotización B2B con esta cuenta.</p>
                    <a href="index.html#cotizar" class="btn-outline" style="margin-top:0.8rem">Solicitar cotización B2B</a>
                </div>
            `;
            return;
        }
        const quoteStatusMeta = {
            recibida: { label: 'Recibida', color: '#f59e0b' },
            en_evaluacion: { label: 'En evaluación técnica', color: '#38bdf8' },
            cotizada: { label: 'Propuesta enviada', color: '#a78bfa' },
            aprobada: { label: 'Aprobada', color: '#10b981' },
            cerrada: { label: 'Cerrada', color: '#94a3b8' }
        };
        container.innerHTML = quotes.map(q => {
            const st = quoteStatusMeta[q.estado] || quoteStatusMeta.recibida;
            const code = q.codigo_cotizacion || `COT-${q.id}`;
            const dateStr = q.creado_en ? new Date(String(q.creado_en).replace(' ', 'T')).toLocaleString('es-PE') : '';
            return `
                <article class="order-card">
                    <div class="order-card-top">
                        <div>
                            <span class="order-code">${commerce.escapeHtml(code)}</span>
                            <span style="display:block;font-size:0.8rem;color:var(--text-secondary)">${commerce.escapeHtml(q.solucion_proyecto || 'Proyecto B2B')} · ${commerce.escapeHtml(dateStr)}</span>
                        </div>
                        <span class="status-badge" style="color:${st.color};border-color:${st.color}55;background:${st.color}18">${st.label}</span>
                    </div>
                    <p style="font-size:0.86rem;color:var(--text-secondary);margin:0.4rem 0 0.7rem;line-height:1.5">${commerce.escapeHtml(q.descripcion || '')}</p>
                    ${q.respuesta_comercial
                        ? `<div style="padding:0.65rem 0.85rem;border-radius:8px;background:rgba(0,242,254,0.08);border:1px solid rgba(0,242,254,0.32);font-size:0.84rem;color:#cffafe;margin-bottom:0.75rem"><strong><i class="fa-solid fa-comment-dots"></i> Respuesta comercial Vigilix:</strong> ${commerce.escapeHtml(q.respuesta_comercial)}</div>`
                        : `<div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.7rem"><i class="fa-regular fa-clock"></i> Nuestro equipo de ingeniería revisará tu solicitud y publicará aquí la propuesta comercial.</div>`
                    }
                    <div class="order-card-bottom">
                        <span>Estimado: <strong style="color:var(--text-primary)">${commerce.formatMoney(q.total_estimado || 0)}</strong></span>
                        <a href="rastreo.html?codigo=${encodeURIComponent(code)}&from=cuenta&tab=quotes" class="btn-track-pill"><i class="fa-solid fa-magnifying-glass-location"></i> Ver seguimiento</a>
                    </div>
                </article>
            `;
        }).join('');
    }

    function renderAccountState(user) {
        const guestView = document.getElementById('auth-guest-view');
        const userView = document.getElementById('auth-user-view');
        const banner = document.getElementById('auth-checkout-banner');

        if (!user) {
            guestView.classList.remove('hidden');
            userView.classList.add('hidden');
            if (banner) banner.classList.toggle('hidden', motivo !== 'compra' && !nextUrl);
            return;
        }

        if (nextUrl && motivo === 'compra') {
            if (safeRedirectNext()) return;
        }

        guestView.classList.add('hidden');
        userView.classList.remove('hidden');

        const isAdmin = user.rol === 'admin';
        document.getElementById('user-greeting-name').textContent = user.nombre;
        document.getElementById('user-role-badge').textContent = isAdmin ? 'ADMINISTRADOR' : 'CLIENTE VIGILIX';

        document.querySelectorAll('[data-admin-only]').forEach(el => el.classList.toggle('hidden', !isAdmin));
        document.querySelectorAll('[data-client-only]').forEach(el => el.classList.toggle('hidden', isAdmin));

        document.getElementById('prof-name').value = user.nombre || '';
        document.getElementById('prof-phone').value = user.celular || '';
        document.getElementById('prof-address').value = user.direccion || '';
        document.getElementById('prof-district').value = user.distrito || '';

        const requestedTab = params.get('tab');
        const validClientTabs = ['orders', 'quotes', 'wishlist', 'profile'];
        const defaultTab = isAdmin ? 'profile' : (validClientTabs.includes(requestedTab) ? requestedTab : 'orders');
        document.querySelectorAll('[data-panel-tab]').forEach(b => b.classList.toggle('active', b.dataset.panelTab === defaultTab));
        document.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== defaultTab));

        if (!isAdmin) {
            renderOrders();
            renderQuotes();
            renderWishlist();
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        // Toggle ver/ocultar contraseña
        document.querySelectorAll('[data-toggle-pass]').forEach(btn => {
            btn.addEventListener('click', () => {
                const input = document.getElementById(btn.dataset.togglePass);
                if (!input) return;
                const showing = input.type === 'text';
                input.type = showing ? 'password' : 'text';
                const icon = btn.querySelector('i');
                if (icon) icon.className = showing ? 'fa-regular fa-eye' : 'fa-regular fa-eye-slash';
            });
        });

        // Tabs Login / Registro
        document.querySelectorAll('[data-auth-tab]').forEach(tab => {
            tab.addEventListener('click', () => {
                const mode = tab.dataset.authTab;
                document.querySelectorAll('[data-auth-tab]').forEach(t => t.classList.toggle('active', t === tab));
                document.getElementById('login-form').classList.toggle('hidden', mode !== 'login');
                document.getElementById('register-form').classList.toggle('hidden', mode !== 'register');
            });
        });

        // Tabs Panel Mi Cuenta
        document.querySelectorAll('[data-panel-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.panelTab;
                document.querySelectorAll('[data-panel-tab]').forEach(b => b.classList.toggle('active', b === btn));
                document.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== target));
            });
        });

        // Login submit
        document.getElementById('login-form').addEventListener('submit', async event => {
            event.preventDefault();
            const err = document.getElementById('login-error');
            err.textContent = '';
            try {
                const user = await auth.login(
                    document.getElementById('login-email').value,
                    document.getElementById('login-password').value
                );
                ui.showToast('Bienvenido', `Sesión iniciada como <strong>${commerce.escapeHtml(user.nombre)}</strong>.`);
                if (user.rol === 'admin' && !nextUrl) {
                    renderAccountState(user);
                } else if (!safeRedirectNext()) {
                    renderAccountState(user);
                }
            } catch (error) {
                err.textContent = error.message;
            }
        });

        // Register submit
        document.getElementById('register-form').addEventListener('submit', async event => {
            event.preventDefault();
            const err = document.getElementById('register-error');
            err.textContent = '';
            try {
                const user = await auth.register({
                    nombre: document.getElementById('reg-name').value.trim(),
                    correo: document.getElementById('reg-email').value.trim(),
                    celular: document.getElementById('reg-phone').value.trim(),
                    password: document.getElementById('reg-password').value
                });
                ui.showToast('Cuenta creada', `¡Bienvenido a Vigilix, <strong>${commerce.escapeHtml(user.nombre)}</strong>!`);
                if (!safeRedirectNext()) renderAccountState(user);
            } catch (error) {
                err.textContent = error.message;
            }
        });

        // Profile update
        document.getElementById('profile-form').addEventListener('submit', async event => {
            event.preventDefault();
            const msg = document.getElementById('profile-msg');
            msg.textContent = '';
            try {
                await auth.updateProfile({
                    nombre: document.getElementById('prof-name').value.trim(),
                    celular: document.getElementById('prof-phone').value.trim(),
                    direccion: document.getElementById('prof-address').value.trim(),
                    distrito: document.getElementById('prof-district').value.trim()
                });
                msg.style.color = 'var(--accent-green)';
                msg.textContent = '✓ Tus datos se guardaron correctamente.';
            } catch (error) {
                msg.style.color = '#fda4af';
                msg.textContent = error.message;
            }
        });

        // Cambio de contraseña
        const cpForm = document.getElementById('change-password-form');
        if (cpForm) {
            cpForm.addEventListener('submit', async event => {
                event.preventDefault();
                const msg = document.getElementById('cp-msg');
                msg.textContent = '';
                const cur = document.getElementById('cp-current').value;
                const next = document.getElementById('cp-new').value;
                const conf = document.getElementById('cp-confirm').value;
                if (next !== conf) {
                    msg.style.color = '#fda4af';
                    msg.textContent = 'La nueva contraseña y su confirmación no coinciden.';
                    return;
                }
                try {
                    await auth.changePassword(cur, next);
                    cpForm.reset();
                    msg.style.color = 'var(--accent-green)';
                    msg.textContent = '✓ Contraseña actualizada correctamente.';
                    ui.showToast('Seguridad actualizada', 'Tu contraseña se cambió con éxito.');
                } catch (error) {
                    msg.style.color = '#fda4af';
                    msg.textContent = error.message;
                }
            });
        }

        // Logout
        document.getElementById('logout-btn').addEventListener('click', async () => {
            await auth.logout();
            window.location.href = 'index.html';
        });

        auth.ready().then(renderAccountState);
        window.addEventListener('vigilix:wishlist-updated', renderWishlist);
        window.addEventListener('vigilix:catalog-synced', renderWishlist);
    });
})();
