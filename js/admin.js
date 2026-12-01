(function () {
    'use strict';

    const auth = window.VigilixAuth;
    const commerce = window.VigilixCommerce;

    let state = {
        stats: {},
        products: [],
        orders: [],
        quotes: [],
        claims: [],
        coupons: [],
        users: []
    };

    const TAB_TITLES = {
        dashboard: 'Resumen Ejecutivo',
        products: 'Gestión de Publicaciones',
        stock: 'Control de Inventario y Stock',
        orders: 'Gestión de Pedidos Online',
        quotes: 'Cotizaciones B2B',
        claims: 'Libro de Reclamaciones Virtual',
        coupons: 'Cupones de Descuento',
        users: 'Clientes Registrados',
        settings: 'Configuración General de la Tienda'
    };

    const STATUS_OPTIONS = [
        ['pending-confirmation', 'Pendiente'],
        ['paid', 'Pagado'],
        ['preparing', 'En preparación'],
        ['shipped', 'Enviado'],
        ['delivered', 'Entregado'],
        ['cancelled', 'Cancelado']
    ];

    function notify(msg) {
        const toast = document.createElement('div');
        toast.className = 'admin-toast';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3200);
    }

    let localMode = false;
    let trendDays = 7;

    function readLocal(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; }
    }

    function writeLocal(key, val) {
        localStorage.setItem(key, JSON.stringify(val));
    }

    function ensureLocalProducts() {
        let list = readLocal('vigilix_local_catalog_v1', null);
        const deletedSkus = new Set(readLocal('vigilix_local_deleted_skus_v1', []));
        const defaults = Object.values(window.VigilixProducts || commerce.PRODUCTS);
        if (!Array.isArray(list) || !list.length) {
            let nextId = 1;
            list = defaults.map(p => ({
                id: nextId++,
                sku: p.sku,
                name: p.name,
                short_name: p.shortName || p.name,
                price: Number(p.price),
                old_price: p.oldPrice || null,
                stock: typeof p.stock === 'number' ? p.stock : (p.filterGroup === 'licencias' ? 50 : 15),
                category: p.category,
                filter_group: p.filterGroup || 'cctv',
                brand: p.brand || 'VIGILIX',
                image: p.image,
                fallback_image: p.fallbackImage || '',
                featured: Boolean(p.featured),
                new_arrival: Boolean(p.newArrival),
                arrival_tag: p.arrivalTag || '',
                license_badge: p.licenseBadge || '',
                license_icon: p.licenseIcon || 'fa-key',
                description: p.description || '',
                features: p.features || [],
                specs: p.specs || {},
                activo: true
            }));
            writeLocal('vigilix_local_catalog_v1', list);
        } else {
            const existingSkus = new Set(list.map(p => p.sku));
            let nextId = Math.max(0, ...list.map(p => Number(p.id) || 0)) + 1;
            let added = false;
            defaults.forEach(p => {
                if (!existingSkus.has(p.sku) && !deletedSkus.has(p.sku)) {
                    list.push({
                        id: nextId++,
                        sku: p.sku,
                        name: p.name,
                        short_name: p.shortName || p.name,
                        price: Number(p.price),
                        old_price: p.oldPrice || null,
                        stock: typeof p.stock === 'number' ? p.stock : (p.filterGroup === 'licencias' ? 50 : 15),
                        category: p.category,
                        filter_group: p.filterGroup || 'cctv',
                        brand: p.brand || 'VIGILIX',
                        image: p.image,
                        fallback_image: p.fallbackImage || '',
                        featured: Boolean(p.featured),
                        new_arrival: Boolean(p.newArrival),
                        arrival_tag: p.arrivalTag || '',
                        license_badge: p.licenseBadge || '',
                        license_icon: p.licenseIcon || 'fa-key',
                        description: p.description || '',
                        features: p.features || [],
                        specs: p.specs || {},
                        activo: true
                    });
                    added = true;
                }
            });
            if (added) writeLocal('vigilix_local_catalog_v1', list);
        }
        return list;
    }

    function ensureLocalCoupons() {
        let list = readLocal('vigilix_local_coupons_v1', null);
        if (!Array.isArray(list) || !list.length) {
            let id = 1;
            list = Object.values(commerce.COUPONS).map(c => ({
                id: id++,
                code: c.code,
                type: c.type,
                value: Number(c.value),
                min_subtotal: Number(c.minSubtotal || 0),
                label: c.label,
                activo: true
            }));
            writeLocal('vigilix_local_coupons_v1', list);
        }
        return list;
    }

    function runLocalAdmin(action, payload = null) {
        const products = ensureLocalProducts();
        const coupons = ensureLocalCoupons();
        const orders = readLocal('vigilix_local_orders_v1', []);
        const quotes = readLocal('vigilix_local_quotes_v1', []);
        const claims = readLocal('vigilix_local_claims_v1', []);
        const usersRaw = readLocal('vigilix_local_users_v1', []);
        const admin = auth.getUser();

        if (action === 'dashboard') {
            const ventas = orders.filter(o => o.estado !== 'cancelled').reduce((s, o) => s + Number(o.total || 0), 0);
            const pendientes = orders.filter(o => o.estado === 'pending-confirmation').length;
            const activos = products.filter(p => p.activo).length;
            const bajo = products.filter(p => p.activo && p.stock <= 5).length;
            const users = usersRaw.map(u => ({
                id: u.id, nombre: u.nombre, correo: u.correo, celular: u.celular || '',
                rol: u.rol, distrito: u.distrito || '', creado_en: u.creado_en || '',
                pedidos_count: orders.filter(o => o.cliente_correo === u.correo).length
            }));
            return {
                ok: true,
                admin,
                stats: {
                    ventas_totales: ventas,
                    pedidos_totales: orders.length,
                    pedidos_pendientes: pendientes,
                    productos_activos: activos,
                    stock_bajo: bajo,
                    clientes_totales: users.filter(u => u.rol === 'cliente').length,
                    cotizaciones_totales: quotes.length
                },
                products,
                orders,
                quotes,
                claims,
                coupons,
                users,
                promoBar: readLocal('vigilix_local_promo_v1', {
                    enabled: true,
                    text: 'Envío GRATIS en Lima desde S/ 500 · Usa el cupón VIGILIX10 (10% dcto.) · Pagos con Tarjeta, Yape y Plin',
                    cta_text: 'Ver ofertas',
                    cta_url: 'index.html#equipos'
                }),
                siteContact: readLocal('vigilix_local_contact_v1', commerce.getSiteContact()),
                geminiConfigured: false,
                geminiModel: 'gemini-2.5-flash'
            };
        }

        if (action === 'save_product') {
            const catMap = {
                residencial: 'Videovigilancia residencial', cctv: 'Videovigilancia IP',
                incendio: 'Detección de incendios', intrusion: 'Intrusión y alarmas',
                acceso: 'Control de acceso', redes: 'Redes y energía', licencias: 'Licencias VMS'
            };
            const sku = String(payload.sku || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
            const id = Number(payload.id || 0);
            if (!sku || !payload.name || payload.price <= 0) throw new Error('SKU, nombre y precio (> 0) son obligatorios.');
            if (products.some(p => p.sku === sku && p.id !== id)) throw new Error('Ya existe otro producto con ese SKU.');
            const oldPriceVal = payload.old_price && Number(payload.old_price) > Number(payload.price) ? Number(payload.old_price) : null;

            const entry = {
                id: id || (Math.max(0, ...products.map(p => p.id)) + 1),
                sku,
                name: payload.name,
                short_name: payload.name,
                price: Number(payload.price),
                old_price: oldPriceVal,
                stock: Math.max(0, Number(payload.stock || 0)),
                category: catMap[payload.filter_group] || 'Seguridad electrónica',
                filter_group: payload.filter_group || 'cctv',
                brand: String(payload.brand || 'VIGILIX').toUpperCase(),
                image: payload.image || 'assets/camera-bullet.svg',
                featured: Boolean(payload.featured),
                new_arrival: Boolean(payload.new_arrival),
                arrival_tag: payload.new_arrival ? 'Nuevo Ingreso' : '',
                description: payload.description || '',
                features: payload.features || [],
                specs: payload.specs || {},
                activo: Boolean(payload.activo)
            };

            if (id) {
                const idx = products.findIndex(p => p.id === id);
                if (idx >= 0) products[idx] = { ...products[idx], ...entry };
            } else {
                products.unshift(entry);
            }
            writeLocal('vigilix_local_catalog_v1', products);
            return { ok: true, id: entry.id };
        }

        if (action === 'update_stock') {
            const item = products.find(p => p.id === Number(payload.id));
            if (item) item.stock = Math.max(0, Number(payload.stock || 0));
            writeLocal('vigilix_local_catalog_v1', products);
            return { ok: true };
        }

        if (action === 'delete_product') {
            const target = products.find(p => p.id === Number(payload.id));
            if (target && target.sku) {
                const del = readLocal('vigilix_local_deleted_skus_v1', []);
                if (!del.includes(target.sku)) { del.push(target.sku); writeLocal('vigilix_local_deleted_skus_v1', del); }
            }
            writeLocal('vigilix_local_catalog_v1', products.filter(p => p.id !== Number(payload.id)));
            return { ok: true };
        }

        if (action === 'update_order_status') {
            const ord = orders.find(o => o.id === Number(payload.id));
            let msg = 'Estado del pedido actualizado.';
            if (ord) {
                const prev = ord.estado;
                ord.estado = payload.estado;
                if (prev !== 'cancelled' && payload.estado === 'cancelled') {
                    (ord.items || []).forEach(it => {
                        const prod = products.find(p => p.sku === it.sku);
                        if (prod) prod.stock = (Number(prod.stock) || 0) + Number(it.qty || it.quantity || 1);
                    });
                    writeLocal('vigilix_local_catalog_v1', products);
                    msg = 'Estado actualizado. Stock repuesto automáticamente.';
                } else if (prev === 'cancelled' && payload.estado !== 'cancelled') {
                    (ord.items || []).forEach(it => {
                        const prod = products.find(p => p.sku === it.sku);
                        if (prod) prod.stock = Math.max(0, (Number(prod.stock) || 0) - Number(it.qty || it.quantity || 1));
                    });
                    writeLocal('vigilix_local_catalog_v1', products);
                    msg = 'Estado actualizado. Stock descontado nuevamente.';
                }
            }
            writeLocal('vigilix_local_orders_v1', orders);
            return { ok: true, mensaje: msg };
        }

        if (action === 'update_quote') {
            const q = quotes.find(item => Number(item.id) === Number(payload.id));
            if (q) {
                q.estado = payload.estado || q.estado || 'recibida';
                q.respuesta_comercial = String(payload.respuesta_comercial ?? q.respuesta_comercial ?? '').trim();
                q.actualizado_en = new Date().toISOString();
                writeLocal('vigilix_local_quotes_v1', quotes);
            }
            return { ok: true, mensaje: 'Seguimiento de cotización B2B actualizado.' };
        }

        if (action === 'update_claim') {
            const cl = claims.find(item => Number(item.id) === Number(payload.id));
            if (cl) {
                cl.estado = payload.estado || cl.estado || 'registrado';
                cl.respuesta_empresa = String(payload.respuesta_empresa ?? cl.respuesta_empresa ?? '').trim();
                cl.actualizado_en = new Date().toISOString();
                writeLocal('vigilix_local_claims_v1', claims);
            }
            return { ok: true, mensaje: 'Hoja de Reclamación actualizada.' };
        }

        if (action === 'save_coupon') {
            const code = String(payload.code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
            if (!code) throw new Error('Ingresa un código de cupón válido.');
            const existing = coupons.find(c => c.code === code);
            const rec = {
                id: existing ? existing.id : (Math.max(0, ...coupons.map(c => c.id)) + 1),
                code, type: payload.type, value: Number(payload.value),
                min_subtotal: Number(payload.min_subtotal || 0),
                label: payload.label || `${payload.value}${payload.type === 'percent' ? '%' : ' PEN'} de descuento`,
                activo: true
            };
            if (existing) Object.assign(existing, rec);
            else coupons.unshift(rec);
            writeLocal('vigilix_local_coupons_v1', coupons);
            return { ok: true };
        }

        if (action === 'toggle_coupon') {
            const c = coupons.find(item => item.id === Number(payload.id));
            if (c) c.activo = Boolean(payload.activo);
            writeLocal('vigilix_local_coupons_v1', coupons);
            return { ok: true };
        }

        if (action === 'delete_coupon') {
            writeLocal('vigilix_local_coupons_v1', coupons.filter(c => c.id !== Number(payload.id)));
            return { ok: true };
        }

        if (action === 'save_promo_bar') {
            writeLocal('vigilix_local_promo_v1', {
                enabled: Boolean(payload.enabled),
                text: String(payload.text || '').trim(),
                cta_text: String(payload.cta_text || 'Ver ofertas').trim(),
                cta_url: String(payload.cta_url || 'index.html#equipos').trim()
            });
            return { ok: true };
        }

        if (action === 'save_site_contact') {
            let wa = String(payload.whatsapp || '51987654321').replace(/\D/g, '');
            if (wa.length === 9 && wa.startsWith('9')) wa = `51${wa}`;
            writeLocal('vigilix_local_contact_v1', {
                empresa: String(payload.empresa || '').trim(),
                ruc: String(payload.ruc || '').trim(),
                whatsapp: wa || '51987654321',
                yape_plin: String(payload.yape_plin || '').trim(),
                telefono: String(payload.telefono || '').trim(),
                correo: String(payload.correo || '').trim(),
                direccion: String(payload.direccion || '').trim(),
                horario: String(payload.horario || '').trim()
            });
            return { ok: true, mensaje: 'Datos de contacto actualizados en toda la web.' };
        }

        if (action === 'update_user_role') {
            const targetId = Number(payload.id);
            const newRole = payload.rol === 'admin' ? 'admin' : 'cliente';
            if (admin && targetId === Number(admin.id) && newRole !== 'admin') {
                throw new Error('No puedes quitarte el rol de administrador a ti mismo.');
            }
            const u = usersRaw.find(item => Number(item.id) === targetId);
            if (u) u.rol = newRole;
            writeLocal('vigilix_local_users_v1', usersRaw);
            return { ok: true };
        }

        return { ok: true };
    }

    async function apiAdmin(action, payload = null) {
        if (!localMode) {
            try {
                const opts = payload
                    ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
                    : { method: 'GET', credentials: 'same-origin' };
                const res = await fetch(`api/admin.php?action=${encodeURIComponent(action)}`, opts);
                if (res.status === 503 || res.status === 404) {
                    localMode = true;
                } else {
                    const data = await res.json();
                    if (!data.ok) throw new Error(data.mensaje || 'Error en el servidor');
                    return data;
                }
            } catch (err) {
                if (err instanceof SyntaxError || err.message === 'Failed to fetch') {
                    localMode = true;
                } else {
                    throw err;
                }
            }
        }
        return runLocalAdmin(action, payload);
    }

    async function loadDashboard() {
        try {
            await commerce.syncCatalog();
            const data = await apiAdmin('dashboard');
            state = data;
            document.getElementById('admin-gate').classList.add('hidden');
            document.getElementById('admin-shell').classList.remove('hidden');
            document.getElementById('admin-welcome-line').textContent = `Sesión activa: ${data.admin.nombre} (${data.admin.correo})`;
            const localNotice = document.getElementById('admin-local-banner');
            if (localNotice) localNotice.classList.toggle('hidden', !localMode);
            renderAll();
        } catch (err) {
            document.getElementById('admin-shell').classList.add('hidden');
            document.getElementById('admin-gate').classList.remove('hidden');
        }
    }

    function stockPill(stock) {
        if (stock <= 0) return '<span class="pill pill-zero">Agotado</span>';
        if (stock <= 5) return `<span class="pill pill-low">Bajo (${stock})</span>`;
        return `<span class="pill pill-ok">${stock} uds</span>`;
    }

    function renderAll() {
        const s = state.stats || {};
        const validOrders = (state.orders || []).filter(o => o.estado !== 'cancelled');
        const salesTotal = Number(s.ventas_totales || 0);
        const aov = validOrders.length ? salesTotal / validOrders.length : 0;
        const invValue = (state.products || []).filter(p => p.activo).reduce((sum, p) => sum + (Number(p.price || 0) * Number(p.stock || 0)), 0);
        const openClaims = (state.claims || []).filter(c => c.estado !== 'atendido').length;

        document.getElementById('kpi-sales').textContent = commerce.formatMoney(salesTotal);
        const aovEl = document.getElementById('kpi-aov');
        if (aovEl) aovEl.textContent = commerce.formatMoney(aov);
        const invEl = document.getElementById('kpi-inventory-val');
        if (invEl) invEl.textContent = commerce.formatMoney(invValue);
        document.getElementById('kpi-orders').textContent = `${s.pedidos_totales || 0} (${s.pedidos_pendientes || 0} pend.)`;
        document.getElementById('kpi-products').textContent = s.productos_activos || 0;
        document.getElementById('kpi-low-stock').textContent = s.stock_bajo || 0;
        const quotesCount = (state.quotes || []).length;
        const activeCoupons = (state.coupons || []).filter(c => c.activo).length;
        document.getElementById('kpi-users').textContent = s.clientes_totales || 0;
        document.getElementById('kpi-quotes').textContent = quotesCount;
        const kpiClaims = document.getElementById('kpi-claims');
        if (kpiClaims) kpiClaims.textContent = openClaims;

        document.getElementById('nav-prod-count').textContent = state.products.length;
        document.getElementById('nav-low-count').textContent = s.stock_bajo || 0;
        document.getElementById('nav-order-count').textContent = s.pedidos_pendientes || 0;
        const navQuote = document.getElementById('nav-quote-count');
        if (navQuote) navQuote.textContent = quotesCount;
        const navClaim = document.getElementById('nav-claim-count');
        if (navClaim) navClaim.textContent = openClaims;
        const navCoupon = document.getElementById('nav-coupon-count');
        if (navCoupon) navCoupon.textContent = activeCoupons;

        renderDashboardWidgets();
        renderSalesTrendChart();
        renderCategoryDonutChart();
        renderCharts();
        renderSiteContactForm();
        renderPromoBarForm();
        renderProductsTable();
        renderStockTable();
        renderOrdersTable();
        renderQuotesTable();
        renderClaimsTable();
        renderCouponsTable();
        renderUsersTable();
    }

    function parseOrderDateKey(raw) {
        if (!raw) return '';
        const str = String(raw).trim();
        const m = str.match(/^(\d{4}-\d{2}-\d{2})/);
        if (m) return m[1];
        const d = new Date(str);
        if (Number.isNaN(d.getTime())) return '';
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function renderSalesTrendChart() {
        const box = document.getElementById('chart-sales-trend');
        const strip = document.getElementById('dash-health-strip');
        if (!box) return;

        const days = trendDays || 7;
        const now = new Date();
        const buckets = [];
        const bucketMap = new Map();

        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const shortLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
            const entry = { key, label: shortLabel, revenue: 0, count: 0 };
            buckets.push(entry);
            bucketMap.set(key, entry);
        }

        const allOrders = state.orders || [];
        const validOrders = allOrders.filter(o => o.estado !== 'cancelled');
        validOrders.forEach(o => {
            const k = parseOrderDateKey(o.creado_en);
            if (k && bucketMap.has(k)) {
                const b = bucketMap.get(k);
                b.revenue += Number(o.total || 0);
                b.count += 1;
            }
        });

        const W = 560, H = 180;
        const padL = 52, padR = 14, padT = 16, padB = 28;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const maxRev = Math.max(100, ...buckets.map(b => b.revenue));
        const niceMax = Math.ceil(maxRev / 50) * 50;

        const pts = buckets.map((b, idx) => {
            const x = padL + (buckets.length === 1 ? plotW / 2 : (idx / (buckets.length - 1)) * plotW);
            const y = padT + plotH - (b.revenue / niceMax) * plotH;
            return { ...b, x, y };
        });

        const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

        const gridLines = [0, 0.25, 0.5, 0.75, 1].map(frac => {
            const y = padT + plotH - frac * plotH;
            const val = Math.round(niceMax * frac);
            return `
                <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" />
                <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="10">S/${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}</text>
            `;
        }).join('');

        const stepLabel = days <= 7 ? 1 : (days <= 14 ? 2 : 5);
        const xLabels = pts.map((p, idx) => {
            if (idx % stepLabel !== 0 && idx !== pts.length - 1) return '';
            return `<text x="${p.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="#94a3b8" font-size="10">${p.label}</text>`;
        }).join('');

        const dots = pts.map(p => `
            <circle class="line-chart-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.revenue > 0 ? 4 : 2.6}" fill="${p.revenue > 0 ? '#00f2fe' : '#334155'}" stroke="#080d14" stroke-width="1.5">
                <title>${p.label}: ${commerce.formatMoney(p.revenue)} (${p.count} pedido${p.count === 1 ? '' : 's'})</title>
            </circle>
        `).join('');

        box.innerHTML = `
            <svg class="line-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tendencia de ventas en los últimos ${days} días">
                <defs>
                    <linearGradient id="vxAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#00f2fe" stop-opacity="0.32" />
                        <stop offset="100%" stop-color="#00f2fe" stop-opacity="0.01" />
                    </linearGradient>
                </defs>
                ${gridLines}
                <path d="${areaPath}" fill="url(#vxAreaGrad)" />
                <path d="${linePath}" fill="none" stroke="#00f2fe" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
                ${dots}
                ${xLabels}
            </svg>
        `;

        if (strip) {
            const periodRev = buckets.reduce((s, b) => s + b.revenue, 0);
            const periodCnt = buckets.reduce((s, b) => s + b.count, 0);
            const cancelledCnt = allOrders.filter(o => o.estado === 'cancelled').length;
            const cancelRate = allOrders.length ? Math.round((cancelledCnt / allOrders.length) * 100) : 0;
            const couponCnt = validOrders.filter(o => String(o.cupon || '').trim() !== '').length;
            const couponRate = validOrders.length ? Math.round((couponCnt / validOrders.length) * 100) : 0;

            strip.innerHTML = `
                <div class="health-item">
                    <small>Últimos ${days} días</small>
                    <strong style="color:var(--cyan)">${commerce.formatMoney(periodRev)} (${periodCnt})</strong>
                </div>
                <div class="health-item">
                    <small>Tasa cancelación</small>
                    <strong style="color:${cancelRate > 15 ? 'var(--danger)' : 'var(--green)'}">${cancelRate}% (${cancelledCnt}/${allOrders.length})</strong>
                </div>
                <div class="health-item">
                    <small>Pedidos con cupón</small>
                    <strong style="color:var(--amber)">${couponRate}% (${couponCnt}/${validOrders.length})</strong>
                </div>
            `;
        }
    }

    function renderCategoryDonutChart() {
        const box = document.getElementById('chart-category-donut');
        const titleEl = document.getElementById('donut-chart-title');
        if (!box) return;

        const CAT_META = {
            cctv: { label: 'CCTV & NVR', color: '#00f2fe' },
            incendio: { label: 'Incendios', color: '#ff9f43' },
            intrusion: { label: 'Intrusión / Alarmas', color: '#f97316' },
            acceso: { label: 'Acceso Biométrico', color: '#10b981' },
            redes: { label: 'Redes & Energía', color: '#a855f7' },
            residencial: { label: 'Residencial', color: '#38bdf8' },
            licencias: { label: 'Licencias VMS', color: '#f472b6' }
        };

        const prodBySku = new Map((state.products || []).map(p => [String(p.sku || '').toUpperCase(), p.filter_group || 'cctv']));
        const totals = {};
        Object.keys(CAT_META).forEach(k => { totals[k] = 0; });

        const validOrders = (state.orders || []).filter(o => o.estado !== 'cancelled');
        let hasSales = false;
        validOrders.forEach(o => {
            (o.items || []).forEach(it => {
                const sku = String(it.sku || '').toUpperCase();
                const grp = prodBySku.get(sku) || 'cctv';
                const qty = Number(it.qty || it.quantity || 1);
                const sub = Number(it.subtotal || (Number(it.price || 0) * qty));
                if (sub > 0) {
                    totals[grp] = (totals[grp] || 0) + sub;
                    hasSales = true;
                }
            });
        });

        // Si aún no hay ventas, mostrar distribución del valor de inventario por categoría
        if (!hasSales) {
            if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-circle-half-stroke" style="color:var(--amber)"></i> Inventario por categoría';
            (state.products || []).filter(p => p.activo).forEach(p => {
                const grp = p.filter_group || 'cctv';
                totals[grp] = (totals[grp] || 0) + (Number(p.price || 0) * Number(p.stock || 0));
            });
        } else if (titleEl) {
            titleEl.innerHTML = '<i class="fa-solid fa-circle-half-stroke" style="color:var(--amber)"></i> Ventas por categoría';
        }

        const slices = Object.entries(totals)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => ({ key: k, value: v, ...(CAT_META[k] || { label: k, color: '#64748b' }) }))
            .sort((a, b) => b.value - a.value);

        const grandTotal = slices.reduce((s, x) => s + x.value, 0);
        if (!grandTotal) {
            box.innerHTML = '<p style="color:var(--muted);font-size:0.84rem">Sin datos suficientes para graficar.</p>';
            return;
        }

        const r = 56, cx = 76, cy = 76, circ = 2 * Math.PI * r;
        let offset = 0;
        const arcs = slices.map(sl => {
            const pct = sl.value / grandTotal;
            const dash = pct * circ;
            const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${sl.color}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${sl.label}: ${commerce.formatMoney(sl.value)} (${Math.round(pct * 100)}%)</title></circle>`;
            offset += dash;
            return el;
        }).join('');

        const totalShort = grandTotal >= 1000 ? `S/ ${(grandTotal / 1000).toFixed(1)}k` : commerce.formatMoney(grandTotal);
        box.innerHTML = `
            <div class="donut-svg-wrap">
                <svg viewBox="0 0 152 152" width="152" height="152" role="img" aria-label="Distribución por categoría">
                    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#172133" stroke-width="18" />
                    ${arcs}
                    <text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="700" font-family="Rajdhani, sans-serif">${totalShort}</text>
                    <text x="${cx}" y="${cy + 13}" text-anchor="middle" fill="#94a3b8" font-size="9">${hasSales ? 'EN VENTAS' : 'INVENTARIO'}</text>
                </svg>
            </div>
            <div class="donut-legend">
                ${slices.map(sl => {
                    const pct = Math.round((sl.value / grandTotal) * 100);
                    return `
                        <div class="donut-legend-row">
                            <span class="donut-legend-left"><span class="donut-swatch" style="background:${sl.color}"></span>${sl.label}</span>
                            <strong>${pct}% <small style="color:var(--muted);font-weight:600">(${commerce.formatMoney(sl.value)})</small></strong>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderCharts() {
        const payContainer = document.getElementById('chart-payment-methods');
        const statusContainer = document.getElementById('chart-order-status');
        const validOrders = state.orders.filter(o => o.estado !== 'cancelled');

        if (payContainer) {
            const methods = [
                { key: 'tarjeta', label: 'Tarjeta (Visa / MC)', cls: '' },
                { key: 'yape', label: 'Yape', cls: 'yape' },
                { key: 'plin', label: 'Plin', cls: 'green' },
                { key: 'cash-on-delivery', label: 'Contraentrega', cls: 'amber' }
            ];
            const totals = methods.map(m => {
                const matching = validOrders.filter(o => o.metodo_pago === m.key);
                return { ...m, amount: matching.reduce((s, o) => s + Number(o.total || 0), 0), count: matching.length };
            });
            const maxVal = Math.max(1, ...totals.map(t => t.amount));
            payContainer.innerHTML = totals.map(t => {
                const pct = Math.round((t.amount / maxVal) * 100);
                return `
                    <div>
                        <div class="bar-row-head"><span>${t.label} (${t.count})</span><strong>${commerce.formatMoney(t.amount)}</strong></div>
                        <div class="bar-track"><div class="bar-fill ${t.cls}" style="width:${pct}%"></div></div>
                    </div>
                `;
            }).join('');
        }

        if (statusContainer) {
            const groups = [
                { key: 'pending-confirmation', label: 'Pendiente', cls: 'amber' },
                { key: 'paid', label: 'Pagado', cls: 'green' },
                { key: 'preparing', label: 'En preparación', cls: '' },
                { key: 'shipped', label: 'Enviado', cls: 'yape' },
                { key: 'delivered', label: 'Entregado', cls: 'green' },
                { key: 'cancelled', label: 'Cancelado', cls: 'danger' }
            ];
            const totalOrders = Math.max(1, state.orders.length);
            statusContainer.innerHTML = groups.map(g => {
                const count = state.orders.filter(o => o.estado === g.key).length;
                const pct = Math.round((count / totalOrders) * 100);
                return `
                    <div>
                        <div class="bar-row-head"><span>${g.label}</span><strong>${count} (${pct}%)</strong></div>
                        <div class="bar-track"><div class="bar-fill ${g.cls}" style="width:${pct}%"></div></div>
                    </div>
                `;
            }).join('');
        }

        const topContainer = document.getElementById('chart-top-products');
        if (topContainer) {
            const skuMap = new Map();
            validOrders.forEach(o => {
                (o.items || []).forEach(it => {
                    const sku = String(it.sku || it.name || 'Equipo');
                    const qty = Number(it.qty || it.quantity || 1);
                    const sub = Number(it.subtotal || (Number(it.price || 0) * qty));
                    const cur = skuMap.get(sku) || { sku, name: it.name || sku, qty: 0, revenue: 0 };
                    cur.qty += qty;
                    cur.revenue += sub;
                    skuMap.set(sku, cur);
                });
            });
            const top5 = [...skuMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
            if (!top5.length) {
                topContainer.innerHTML = '<p style="color:var(--muted);font-size:0.84rem">Aún no hay ventas registradas para calcular el ranking de productos.</p>';
            } else {
                const maxRev = Math.max(1, ...top5.map(t => t.revenue));
                topContainer.innerHTML = top5.map(t => {
                    const pct = Math.round((t.revenue / maxRev) * 100);
                    return `
                        <div>
                            <div class="bar-row-head"><span>${commerce.escapeHtml(String(t.name).slice(0, 38))} (${t.qty} uds)</span><strong>${commerce.formatMoney(t.revenue)}</strong></div>
                            <div class="bar-track"><div class="bar-fill green" style="width:${pct}%"></div></div>
                        </div>
                    `;
                }).join('');
            }
        }
    }

    function stripPePrefix(raw, digitsOnly = false) {
        const s = String(raw || '').trim();
        if (digitsOnly) {
            const d = s.replace(/\D/g, '');
            return d.length > 9 && d.startsWith('51') ? d.slice(2) : d;
        }
        return s.replace(/^\+?51[\s-]*/, '').trim();
    }

    function renderSiteContactForm() {
        const c = state.siteContact || commerce.getSiteContact();
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        setVal('cfg-company', c.empresa);
        setVal('cfg-ruc', c.ruc);
        setVal('cfg-whatsapp', stripPePrefix(c.whatsapp, true));
        setVal('cfg-wallet', stripPePrefix(c.yape_plin, false));
        setVal('cfg-email', c.correo);
        setVal('cfg-phone', stripPePrefix(c.telefono, false));
        setVal('cfg-address', c.direccion);
        setVal('cfg-schedule', c.horario);

        const gemPill = document.getElementById('gemini-status-pill');
        if (gemPill) {
            if (state.geminiConfigured) {
                const prov = state.aiProvider || 'IA';
                gemPill.className = 'pill pill-ok';
                gemPill.textContent = `✓ ${prov} Activo (${state.geminiModel || 'llama-3.3-70b-versatile'})`;
            } else {
                gemPill.className = 'pill pill-low';
                gemPill.textContent = '○ Asistente IA: Sin API Key en config.local.php (modo local)';
            }
        }
    }

    function renderPromoBarForm() {
        const promo = state.promoBar;
        if (!promo) return;
        const textEl = document.getElementById('promo-text');
        const ctaTextEl = document.getElementById('promo-cta-text');
        const ctaUrlEl = document.getElementById('promo-cta-url');
        const enabledEl = document.getElementById('promo-enabled');
        if (textEl) textEl.value = promo.text || '';
        if (ctaTextEl) ctaTextEl.value = promo.cta_text || '';
        if (ctaUrlEl) ctaUrlEl.value = promo.cta_url || '';
        if (enabledEl) enabledEl.checked = Boolean(promo.enabled);
    }

    function renderDashboardWidgets() {
        const recentBody = document.getElementById('dash-recent-orders');
        const recent = state.orders.slice(0, 6);
        recentBody.innerHTML = recent.length
            ? recent.map(o => `
                <tr>
                    <td><strong>${commerce.escapeHtml(o.codigo_pedido)}</strong></td>
                    <td>${commerce.escapeHtml(o.cliente_nombre)}</td>
                    <td>${commerce.escapeHtml(o.metodo_pago)}</td>
                    <td><strong>${commerce.formatMoney(o.total)}</strong></td>
                    <td><span class="pill ${o.estado === 'paid' || o.estado === 'delivered' ? 'pill-ok' : o.estado === 'cancelled' ? 'pill-zero' : 'pill-low'}">${commerce.escapeHtml(o.estado)}</span></td>
                </tr>
            `).join('')
            : '<tr><td colspan="5" style="color:var(--muted)">Aún no hay pedidos registrados.</td></tr>';

        const lowBody = document.getElementById('dash-low-stock');
        const lowItems = state.products.filter(p => p.stock <= 5).slice(0, 8);
        lowBody.innerHTML = lowItems.length
            ? lowItems.map(p => `
                <tr>
                    <td><strong>${commerce.escapeHtml(p.short_name || p.name)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(p.sku)}</small></td>
                    <td>${stockPill(p.stock)}</td>
                    <td><button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.quickRestock(${p.id}, ${p.stock + 10})">+10 uds</button></td>
                </tr>
            `).join('')
            : '<tr><td colspan="3" style="color:var(--green)">✓ Todo el inventario tiene stock saludable.</td></tr>';
    }

    function renderProductsTable() {
        const term = (document.getElementById('prod-search').value || '').toLowerCase().trim();
        const cat = document.getElementById('prod-cat-filter').value;
        const stFilter = (document.getElementById('prod-status-filter')?.value) || 'todos';
        const rows = state.products.filter(p => {
            if (cat !== 'todos' && p.filter_group !== cat) return false;
            if (stFilter === 'activos' && !p.activo) return false;
            if (stFilter === 'ocultos' && p.activo) return false;
            if (stFilter === 'ofertas' && !(p.old_price && Number(p.old_price) > Number(p.price))) return false;
            if (stFilter === 'bajo' && Number(p.stock) > 5) return false;
            if (!term) return true;
            return `${p.sku} ${p.name} ${p.brand}`.toLowerCase().includes(term);
        });

        const tbody = document.getElementById('products-tbody');
        tbody.innerHTML = rows.length
            ? rows.map(p => `
                <tr>
                    <td><img class="thumb" src="${commerce.escapeHtml(p.image)}" alt=""></td>
                    <td>
                        <small style="color:var(--cyan)">${commerce.escapeHtml(p.sku)}</small><br>
                        <strong>${commerce.escapeHtml(p.name)}</strong><br>
                        <small style="color:var(--muted)">${commerce.escapeHtml(p.brand)}${p.featured ? ' · ★ Destacado' : ''}</small>
                    </td>
                    <td>${commerce.escapeHtml(p.filter_group)}</td>
                    <td><strong>${commerce.formatMoney(p.price)}</strong>${p.old_price ? `<br><small style="color:var(--muted);text-decoration:line-through">${commerce.formatMoney(p.old_price)}</small>` : ''}</td>
                    <td>${stockPill(p.stock)}</td>
                    <td><span class="pill ${p.activo ? 'pill-ok' : 'pill-zero'}">${p.activo ? 'Activo' : 'Oculto'}</span></td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.editProduct(${p.id})"><i class="fa-solid fa-pen"></i></button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="AdminApp.deleteProduct(${p.id}, '${commerce.escapeHtml(p.sku)}')"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>
            `).join('')
            : '<tr><td colspan="7" style="color:var(--muted)">Sin publicaciones que coincidan.</td></tr>';
    }

    function renderStockTable() {
        const term = (document.getElementById('stock-search')?.value || '').toLowerCase().trim();
        const cat = (document.getElementById('stock-cat-filter')?.value) || 'todos';
        const filter = document.getElementById('stock-filter').value;
        const rows = state.products.filter(p => {
            if (cat !== 'todos' && p.filter_group !== cat) return false;
            if (filter === 'agotado' && p.stock > 0) return false;
            if (filter === 'bajo' && !(p.stock > 0 && p.stock <= 5)) return false;
            if (term && !`${p.sku} ${p.name} ${p.short_name || ''} ${p.brand}`.toLowerCase().includes(term)) return false;
            return true;
        });

        document.getElementById('stock-tbody').innerHTML = rows.map(p => `
            <tr>
                <td><code>${commerce.escapeHtml(p.sku)}</code></td>
                <td><strong>${commerce.escapeHtml(p.short_name || p.name)}</strong></td>
                <td>${commerce.escapeHtml(p.brand)}</td>
                <td>${stockPill(p.stock)}</td>
                <td>
                    <div class="stock-inline">
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.stepStockInput(${p.id}, -1)">−</button>
                        <input id="stock-input-${p.id}" type="number" min="0" value="${p.stock}">
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.stepStockInput(${p.id}, 1)">+</button>
                    </div>
                </td>
                <td><button type="button" class="btn btn-primary btn-sm" onclick="AdminApp.saveStock(${p.id})">Guardar</button></td>
            </tr>
        `).join('') || '<tr><td colspan="6" style="color:var(--muted)">No hay productos en este filtro.</td></tr>';
    }

    function renderOrdersTable() {
        const term = (document.getElementById('orders-search')?.value || '').toLowerCase().trim();
        const filter = document.getElementById('orders-status-filter').value;
        const payFilter = (document.getElementById('orders-pay-filter')?.value) || 'todos';
        const rows = state.orders.filter(o => {
            if (filter !== 'todos' && o.estado !== filter) return false;
            if (payFilter !== 'todos' && o.metodo_pago !== payFilter) return false;
            if (term && !`${o.codigo_pedido} ${o.cliente_nombre} ${o.cliente_correo} ${o.cliente_celular} ${o.distrito || ''}`.toLowerCase().includes(term)) return false;
            return true;
        });
        document.getElementById('orders-tbody').innerHTML = rows.length
            ? rows.map(o => `
                <tr>
                    <td><strong>${commerce.escapeHtml(o.codigo_pedido)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(o.creado_en || '')}</small></td>
                    <td><strong>${commerce.escapeHtml(o.cliente_nombre)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(o.cliente_celular)} · ${commerce.escapeHtml(o.cliente_correo)}</small></td>
                    <td>${commerce.escapeHtml(o.metodo_entrega)}<br><small style="color:var(--muted)">${commerce.escapeHtml(o.distrito || '')}</small></td>
                    <td>${commerce.escapeHtml(o.metodo_pago)}<br><small style="color:var(--muted)">${commerce.escapeHtml(o.detalle_pago || '')}</small></td>
                    <td><strong>${commerce.formatMoney(o.total)}</strong></td>
                    <td>
                        <select onchange="AdminApp.changeOrderStatus(${o.id}, this.value)">
                            ${STATUS_OPTIONS.map(([val, lbl]) => `<option value="${val}" ${o.estado === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                        </select>
                    </td>
                    <td><button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.viewOrder(${o.id})">Ver</button></td>
                </tr>
            `).join('')
            : '<tr><td colspan="7" style="color:var(--muted)">No hay pedidos registrados.</td></tr>';
    }

    const QUOTE_STATUS_OPTIONS = [
        ['recibida', 'Recibida'],
        ['en_evaluacion', 'En evaluación técnica'],
        ['cotizada', 'Propuesta enviada'],
        ['aprobada', 'Aprobada'],
        ['cerrada', 'Cerrada']
    ];

    function renderQuotesTable() {
        const tbody = document.getElementById('quotes-tbody');
        const term = (document.getElementById('quotes-search')?.value || '').toLowerCase().trim();
        const stFilter = (document.getElementById('quotes-status-filter')?.value) || 'todos';
        const rows = (state.quotes || []).filter(q => {
            const st = q.estado || 'recibida';
            if (stFilter !== 'todos' && st !== stFilter) return false;
            if (term && !`${q.codigo_cotizacion || `COT-${q.id}`} ${q.razon_social} ${q.ruc_dni} ${q.correo} ${q.telefono} ${q.solucion_proyecto} ${q.descripcion || ''}`.toLowerCase().includes(term)) return false;
            return true;
        });
        tbody.innerHTML = rows.length
            ? rows.map(q => {
                const code = q.codigo_cotizacion || `COT-${q.id}`;
                const st = q.estado || 'recibida';
                const phoneDigits = String(q.telefono || '').replace(/\D/g, '');
                const waPhone = phoneDigits.startsWith('51') ? phoneDigits : `51${phoneDigits}`;
                const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent(`Hola ${q.razon_social}, te contactamos de Vigilix por tu cotización ${code} (${q.solucion_proyecto}).`)}`;
                return `
                    <tr>
                        <td><strong style="color:var(--cyan)">${commerce.escapeHtml(code)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(q.creado_en || '')}</small></td>
                        <td><strong>${commerce.escapeHtml(q.razon_social)}</strong><br><small style="color:var(--muted)">RUC/DNI: ${commerce.escapeHtml(q.ruc_dni)}</small></td>
                        <td>${commerce.escapeHtml(q.correo)}<br><small style="color:var(--muted)">${commerce.escapeHtml(q.telefono)}</small></td>
                        <td><strong>${commerce.escapeHtml(q.solucion_proyecto)}</strong><br><small style="color:var(--muted);display:block;max-width:240px">${commerce.escapeHtml(String(q.descripcion || '').slice(0, 120))}${String(q.descripcion || '').length > 120 ? '…' : ''}</small>${q.respuesta_comercial ? `<small style="color:#67e8f9;display:block;margin-top:4px"><i class="fa-solid fa-comment-dots"></i> ${commerce.escapeHtml(q.respuesta_comercial)}</small>` : ''}</td>
                        <td><strong>${commerce.formatMoney(q.total_estimado || 0)}</strong></td>
                        <td>
                            <select onchange="AdminApp.changeQuoteStatus(${q.id}, this.value)">
                                ${QUOTE_STATUS_OPTIONS.map(([val, lbl]) => `<option value="${val}" ${st === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                            </select>
                        </td>
                        <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap">
                                <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.openQuoteModal(${q.id})" title="Ver detalle completo y responder al cliente"><i class="fa-solid fa-reply"></i> Ver / Responder</button>
                                <a href="${waLink}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" title="Escribir por WhatsApp al solicitante (${commerce.escapeHtml(q.telefono || '')})"><i class="fa-brands fa-whatsapp"></i></a>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('')
            : '<tr><td colspan="7" style="color:var(--muted)">No hay cotizaciones B2B registradas aún.</td></tr>';
    }

    const CLAIM_STATUS_OPTIONS = [
        ['registrado', 'Registrado'],
        ['en_proceso', 'En revisión'],
        ['atendido', 'Atendido / Respondido']
    ];

    function renderClaimsTable() {
        const tbody = document.getElementById('claims-tbody');
        if (!tbody) return;
        const term = (document.getElementById('claims-search')?.value || '').toLowerCase().trim();
        const typeFilter = (document.getElementById('claims-type-filter')?.value) || 'todos';
        const stFilter = (document.getElementById('claims-status-filter')?.value) || 'todos';
        const list = (state.claims || []).filter(c => {
            const st = c.estado || 'registrado';
            if (typeFilter !== 'todos' && c.tipo !== typeFilter) return false;
            if (stFilter !== 'todos' && st !== stFilter) return false;
            if (term && !`${c.codigo_reclamo} ${c.nombre_completo} ${c.num_doc} ${c.correo} ${c.codigo_pedido || ''} ${c.descripcion_bien || ''}`.toLowerCase().includes(term)) return false;
            return true;
        });
        tbody.innerHTML = list.length
            ? list.map(c => {
                const st = c.estado || 'registrado';
                return `
                    <tr>
                        <td><strong style="color:var(--cyan)">${commerce.escapeHtml(c.codigo_reclamo)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(c.creado_en || '')}</small></td>
                        <td><span class="pill ${c.tipo === 'reclamo' ? 'pill-zero' : 'pill-low'}" style="text-transform:uppercase">${commerce.escapeHtml(c.tipo)}</span></td>
                        <td><strong>${commerce.escapeHtml(c.nombre_completo)}</strong><br><small style="color:var(--muted)">${commerce.escapeHtml(c.tipo_doc)} ${commerce.escapeHtml(c.num_doc)} · ${commerce.escapeHtml(c.correo)}</small></td>
                        <td>${commerce.escapeHtml(c.descripcion_bien)}${c.codigo_pedido ? `<br><small style="color:var(--cyan)">Orden: ${commerce.escapeHtml(c.codigo_pedido)}</small>` : ''}</td>
                        <td style="max-width:250px;font-size:0.8rem;color:var(--muted)">${commerce.escapeHtml(String(c.detalle || '').slice(0, 120))}${c.respuesta_empresa ? `<div style="color:#67e8f9;margin-top:4px"><i class="fa-solid fa-reply"></i> ${commerce.escapeHtml(c.respuesta_empresa)}</div>` : ''}</td>
                        <td>
                            <select onchange="AdminApp.changeClaimStatus(${c.id}, this.value)">
                                ${CLAIM_STATUS_OPTIONS.map(([val, lbl]) => `<option value="${val}" ${st === val ? 'selected' : ''}>${lbl}</option>`).join('')}
                            </select>
                        </td>
                        <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap">
                                <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.respondClaim(${c.id})"><i class="fa-solid fa-reply"></i> Responder</button>
                                <a href="rastreo.html?codigo=${encodeURIComponent(c.codigo_reclamo)}" target="_blank" class="btn btn-outline btn-sm" title="Ver en seguimiento"><i class="fa-solid fa-eye"></i></a>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('')
            : '<tr><td colspan="7" style="color:var(--muted)">No hay hojas de reclamación registradas.</td></tr>';
    }

    function renderCouponsTable() {
        const term = (document.getElementById('coupons-search')?.value || '').toLowerCase().trim();
        const stFilter = (document.getElementById('coupons-status-filter')?.value) || 'todos';
        const rows = (state.coupons || []).filter(c => {
            if (stFilter === 'activos' && !c.activo) return false;
            if (stFilter === 'inactivos' && c.activo) return false;
            if (term && !`${c.code} ${c.label || ''}`.toLowerCase().includes(term)) return false;
            return true;
        });
        document.getElementById('coupons-tbody').innerHTML = rows.length
            ? rows.map(c => `
            <tr>
                <td><strong style="color:var(--cyan)">${commerce.escapeHtml(c.code)}</strong></td>
                <td>${c.type === 'percent' ? `${c.value}%` : commerce.formatMoney(c.value)}</td>
                <td>${commerce.formatMoney(c.min_subtotal)}</td>
                <td>${commerce.escapeHtml(c.label)}</td>
                <td><span class="pill ${c.activo ? 'pill-ok' : 'pill-zero'}">${c.activo ? 'Activo' : 'Inactivo'}</span></td>
                <td>
                    <div style="display:flex;gap:6px">
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.toggleCoupon(${c.id}, ${!c.activo})">${c.activo ? 'Desactivar' : 'Activar'}</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="AdminApp.deleteCoupon(${c.id})">Eliminar</button>
                    </div>
                </td>
            </tr>
        `).join('')
            : '<tr><td colspan="6" style="color:var(--muted)">No hay cupones que coincidan con el filtro.</td></tr>';
    }

    function renderUsersTable() {
        const currentId = state.admin ? Number(state.admin.id) : 0;
        const term = (document.getElementById('users-search')?.value || '').toLowerCase().trim();
        const roleFilter = (document.getElementById('users-role-filter')?.value) || 'todos';
        const rows = (state.users || []).filter(u => {
            if (roleFilter !== 'todos' && u.rol !== roleFilter) return false;
            if (term && !`${u.id} ${u.nombre} ${u.correo} ${u.celular || ''} ${u.distrito || ''}`.toLowerCase().includes(term)) return false;
            return true;
        });
        document.getElementById('users-tbody').innerHTML = rows.length
            ? rows.map(u => {
            const isSelf = Number(u.id) === currentId;
            const nextRole = u.rol === 'admin' ? 'cliente' : 'admin';
            const btnLabel = u.rol === 'admin' ? 'Pasar a cliente' : 'Hacer Admin';
            return `
            <tr>
                <td>#${u.id}</td>
                <td><strong>${commerce.escapeHtml(u.nombre)}</strong></td>
                <td>${commerce.escapeHtml(u.correo)}</td>
                <td>${commerce.escapeHtml(u.celular || '—')}</td>
                <td>${commerce.escapeHtml(u.distrito || '—')}</td>
                <td><span class="pill ${u.rol === 'admin' ? 'pill-low' : 'pill-ok'}">${commerce.escapeHtml(u.rol)}</span></td>
                <td><strong>${u.pedidos_count}</strong></td>
                <td><small style="color:var(--muted)">${commerce.escapeHtml(u.creado_en || '')}</small></td>
                <td>${isSelf ? '<small style="color:var(--muted)">Tu cuenta</small>' : `<button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.changeUserRole(${u.id}, '${nextRole}')">${btnLabel}</button>`}</td>
            </tr>
        `;
        }).join('')
            : '<tr><td colspan="9" style="color:var(--muted)">No hay clientes que coincidan con la búsqueda.</td></tr>';
    }

    // === Acciones del Modal Producto ===
    function openProductModal(product = null) {
        const modal = document.getElementById('product-modal');
        document.getElementById('product-form-error').textContent = '';
        document.getElementById('p-upload').value = '';

        if (product) {
            document.getElementById('product-modal-title').textContent = `Editar: ${product.sku}`;
            document.getElementById('p-id').value = product.id;
            document.getElementById('p-sku').value = product.sku;
            document.getElementById('p-brand').value = product.brand || '';
            document.getElementById('p-name').value = product.name || '';
            document.getElementById('p-price').value = product.price;
            document.getElementById('p-old-price').value = product.old_price || '';
            document.getElementById('p-stock').value = product.stock;
            document.getElementById('p-group').value = product.filter_group || 'cctv';
            document.getElementById('p-image').value = product.image || 'assets/camera-bullet.svg';
            document.getElementById('p-desc').value = product.description || '';
            document.getElementById('p-features').value = (product.features || []).join('\n');
            document.getElementById('p-specs').value = Object.entries(product.specs || {}).map(([k, v]) => `${k}: ${v}`).join('\n');
            document.getElementById('p-featured').checked = Boolean(product.featured);
            document.getElementById('p-new').checked = Boolean(product.new_arrival);
            document.getElementById('p-active').checked = Boolean(product.activo);
        } else {
            document.getElementById('product-modal-title').textContent = 'Nueva Publicación';
            document.getElementById('product-form').reset();
            document.getElementById('p-id').value = '0';
            document.getElementById('p-stock').value = '10';
            document.getElementById('p-image').value = 'assets/camera-bullet.svg';
            document.getElementById('p-active').checked = true;
        }
        modal.classList.add('open');
    }

    function closeProductModal() {
        document.getElementById('product-modal').classList.remove('open');
    }

    const AdminApp = {
        goTab(tab) {
            const btn = document.querySelector(`[data-tab="${tab}"]`);
            if (btn) btn.click();
        },
        setTrendDays(days) {
            trendDays = Number(days) || 7;
            document.querySelectorAll('#trend-range-pills .range-pill').forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.days) === trendDays);
            });
            renderSalesTrendChart();
        },
        editProduct(id) {
            const p = state.products.find(item => Number(item.id) === Number(id));
            if (p) openProductModal(p);
        },
        async deleteProduct(id, sku) {
            if (!confirm(`¿Seguro que deseas eliminar la publicación ${sku}? Esta acción no se puede deshacer.`)) return;
            try {
                await apiAdmin('delete_product', { id });
                notify(`Publicación ${sku} eliminada.`);
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        stepStockInput(id, delta) {
            const input = document.getElementById(`stock-input-${id}`);
            if (!input) return;
            input.value = Math.max(0, (Number(input.value) || 0) + delta);
        },
        async saveStock(id) {
            const input = document.getElementById(`stock-input-${id}`);
            const stock = Math.max(0, Number(input.value) || 0);
            try {
                await apiAdmin('update_stock', { id, stock });
                notify('Stock actualizado en vivo.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async quickRestock(id, nextStock) {
            try {
                await apiAdmin('update_stock', { id, stock: nextStock });
                notify(`Stock actualizado a ${nextStock} unidades.`);
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async changeOrderStatus(id, estado) {
            try {
                const res = await apiAdmin('update_order_status', { id, estado });
                notify((res && res.mensaje) || 'Estado del pedido actualizado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async changeQuoteStatus(id, estado) {
            const q = state.quotes.find(item => Number(item.id) === Number(id));
            try {
                await apiAdmin('update_quote', { id, estado, respuesta_comercial: (q && q.respuesta_comercial) || '' });
                notify('Estado de cotización B2B actualizado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        openQuoteModal(id) {
            const q = state.quotes.find(item => Number(item.id) === Number(id));
            if (!q) return;
            const code = q.codigo_cotizacion || `COT-${q.id}`;
            const phoneDigits = String(q.telefono || '').replace(/\D/g, '');
            const waPhone = phoneDigits.startsWith('51') ? phoneDigits : `51${phoneDigits}`;
            const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent(`Hola ${q.razon_social}, te contactamos de Vigilix por tu cotización ${code} (${q.solucion_proyecto}).`)}`;

            document.getElementById('quote-modal-title').textContent = `Cotización B2B · ${code}`;
            document.getElementById('q-id').value = q.id;
            document.getElementById('q-status').value = q.estado || 'recibida';
            document.getElementById('q-response').value = q.respuesta_comercial || '';
            document.getElementById('q-track-link').href = `rastreo.html?codigo=${encodeURIComponent(code)}`;
            document.getElementById('q-wa-link').href = waLink;

            document.getElementById('quote-modal-detail').innerHTML = `
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:0.84rem">
                    <div style="background:#0b111c;border:1px solid var(--border);border-radius:7px;padding:8px 10px">
                        <small style="color:var(--muted);display:block;font-size:0.7rem">EMPRESA / RUC</small>
                        <strong>${commerce.escapeHtml(q.razon_social || '—')}</strong><br>
                        <span style="color:var(--muted)">RUC/DNI: ${commerce.escapeHtml(q.ruc_dni || '—')}</span>
                    </div>
                    <div style="background:#0b111c;border:1px solid var(--border);border-radius:7px;padding:8px 10px">
                        <small style="color:var(--muted);display:block;font-size:0.7rem">CONTACTO DEL SOLICITANTE</small>
                        <strong>${commerce.escapeHtml(q.correo || '—')}</strong><br>
                        <span style="color:var(--muted)">Tel: ${commerce.escapeHtml(q.telefono || '—')}</span>
                    </div>
                    <div style="background:#0b111c;border:1px solid var(--border);border-radius:7px;padding:8px 10px">
                        <small style="color:var(--muted);display:block;font-size:0.7rem">SOLUCIÓN SOLICITADA</small>
                        <strong style="color:var(--cyan)">${commerce.escapeHtml(q.solucion_proyecto || 'Proyecto B2B')}</strong>
                    </div>
                    <div style="background:#0b111c;border:1px solid var(--border);border-radius:7px;padding:8px 10px">
                        <small style="color:var(--muted);display:block;font-size:0.7rem">ESTIMADO / FECHA</small>
                        <strong>${commerce.formatMoney(q.total_estimado || 0)}</strong><br>
                        <span style="color:var(--muted)">${commerce.escapeHtml(q.creado_en || '')}</span>
                    </div>
                </div>
                <div style="background:#0b111c;border:1px solid var(--border);border-radius:7px;padding:10px 12px;font-size:0.85rem;line-height:1.5">
                    <small style="color:var(--muted);display:block;font-size:0.7rem;margin-bottom:4px">DETALLE DEL PROYECTO ENVIADO POR EL CLIENTE</small>
                    ${commerce.escapeHtml(q.descripcion || 'Sin descripción adicional.')}
                </div>
            `;
            document.getElementById('quote-modal').classList.add('open');
        },
        editQuoteResponse(id) {
            this.openQuoteModal(id);
        },
        async changeClaimStatus(id, estado) {
            const cl = (state.claims || []).find(item => Number(item.id) === Number(id));
            try {
                await apiAdmin('update_claim', { id, estado, respuesta_empresa: (cl && cl.respuesta_empresa) || '' });
                notify('Estado de reclamación actualizado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async respondClaim(id) {
            const cl = (state.claims || []).find(item => Number(item.id) === Number(id));
            if (!cl) return;
            const reply = prompt(`Respuesta formal de Vigilix para ${cl.codigo_reclamo} (${cl.nombre_completo}):`, cl.respuesta_empresa || '');
            if (reply === null) return;
            try {
                await apiAdmin('update_claim', {
                    id,
                    estado: reply.trim() ? 'atendido' : (cl.estado || 'en_proceso'),
                    respuesta_empresa: reply.trim()
                });
                notify('Respuesta oficial guardada. El consumidor ya puede consultarla en Rastreo.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        viewOrder(id) {
            const o = state.orders.find(item => Number(item.id) === Number(id));
            if (!o) return;
            document.getElementById('order-modal-title').textContent = `Pedido ${o.codigo_pedido}`;
            document.getElementById('order-modal-body').innerHTML = `
                <p style="margin-bottom:10px"><strong>Cliente:</strong> ${commerce.escapeHtml(o.cliente_nombre)} · ${commerce.escapeHtml(o.cliente_celular)} · ${commerce.escapeHtml(o.cliente_correo)}</p>
                <p style="margin-bottom:10px"><strong>Entrega:</strong> ${commerce.escapeHtml(o.metodo_entrega)} — ${commerce.escapeHtml(o.direccion || 'Recojo')} ${commerce.escapeHtml(o.distrito || '')} ${o.referencia ? `(${commerce.escapeHtml(o.referencia)})` : ''}</p>
                <p style="margin-bottom:14px"><strong>Pago:</strong> ${commerce.escapeHtml(o.metodo_pago)} · ${commerce.escapeHtml(o.detalle_pago || '')}</p>
                <table><thead><tr><th>SKU</th><th>Producto</th><th>Cant.</th><th>Subtotal</th></tr></thead><tbody>
                    ${(o.items || []).map(i => `<tr><td><code>${commerce.escapeHtml(i.sku)}</code></td><td>${commerce.escapeHtml(i.name)}</td><td>${i.qty || i.quantity}</td><td><strong>${commerce.formatMoney(i.subtotal)}</strong></td></tr>`).join('')}
                </tbody></table>
                <div style="margin-top:14px;text-align:right;font-size:1.05rem">
                    Subtotal: ${commerce.formatMoney(o.subtotal)} · Descuento: −${commerce.formatMoney(o.descuento)} · Envío: ${commerce.formatMoney(o.costo_envio)}<br>
                    <strong style="color:var(--cyan);font-size:1.3rem">Total: ${commerce.formatMoney(o.total)}</strong>
                </div>
            `;
            document.getElementById('order-modal').classList.add('open');
        },
        async toggleCoupon(id, activo) {
            try {
                await apiAdmin('toggle_coupon', { id, activo });
                notify('Cupón actualizado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async deleteCoupon(id) {
            if (!confirm('¿Eliminar este cupón?')) return;
            try {
                await apiAdmin('delete_coupon', { id });
                notify('Cupón eliminado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async changeUserRole(id, rol) {
            if (!confirm(`¿Confirmas cambiar el rol de este usuario a ${rol.toUpperCase()}?`)) return;
            try {
                await apiAdmin('update_user_role', { id, rol });
                notify(`Rol actualizado a ${rol}.`);
                loadDashboard();
            } catch (err) { notify(err.message); }
        },
        async testAi() {
            if (localMode) {
                notify('Estás en modo estático local (sin PHP). Sube los archivos a InfinityFree o usa php -S para probar Groq IA.');
                return;
            }
            notify('Probando conexión real con Groq IA...');
            try {
                const res = await apiAdmin('test_ai', {});
                notify(res.mensaje || 'Conexión IA exitosa.');
            } catch (err) {
                notify(err.message || 'No se pudo conectar con Groq IA.');
            }
        },
        exportCsv(kind) {
            const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
            let headers = [];
            let rows = [];
            if (kind === 'orders') {
                headers = ['Codigo', 'Fecha', 'Cliente', 'Correo', 'Celular', 'Entrega', 'Distrito', 'Pago', 'Detalle Pago', 'Cupon', 'Subtotal', 'Descuento', 'Envio', 'Total', 'Estado'];
                rows = state.orders.map(o => [o.codigo_pedido, o.creado_en, o.cliente_nombre, o.cliente_correo, o.cliente_celular, o.metodo_entrega, o.distrito, o.metodo_pago, o.detalle_pago, o.cupon, o.subtotal, o.descuento, o.costo_envio, o.total, o.estado]);
            } else if (kind === 'products') {
                headers = ['SKU', 'Nombre', 'Marca', 'Categoria', 'Precio', 'Precio Anterior', 'Stock', 'Destacado', 'Activo'];
                rows = state.products.map(p => [p.sku, p.name, p.brand, p.filter_group, p.price, p.old_price || '', p.stock, p.featured ? 'SI' : 'NO', p.activo ? 'SI' : 'NO']);
            } else if (kind === 'quotes') {
                headers = ['Codigo', 'Razon Social', 'RUC/DNI', 'Correo', 'Telefono', 'Solucion', 'Descripcion', 'Total Estimado', 'Estado', 'Respuesta Comercial'];
                rows = state.quotes.map(q => [q.codigo_cotizacion || `COT-${q.id}`, q.razon_social, q.ruc_dni, q.correo, q.telefono, q.solucion_proyecto, q.descripcion, q.total_estimado, q.estado || 'recibida', q.respuesta_comercial || '']);
            } else if (kind === 'claims') {
                headers = ['Codigo', 'Fecha', 'Tipo', 'Consumidor', 'Documento', 'Correo', 'Telefono', 'Pedido', 'Monto', 'Bien', 'Detalle', 'Solicitud', 'Estado', 'Respuesta Empresa'];
                rows = (state.claims || []).map(c => [c.codigo_reclamo, c.creado_en, c.tipo, c.nombre_completo, `${c.tipo_doc} ${c.num_doc}`, c.correo, c.telefono, c.codigo_pedido, c.monto_reclamado, c.descripcion_bien, c.detalle, c.pedido_consumidor, c.estado, c.respuesta_empresa || '']);
            } else if (kind === 'users') {
                headers = ['ID', 'Nombre', 'Correo', 'Celular', 'Distrito', 'Rol', 'Pedidos', 'Fecha Registro'];
                rows = (state.users || []).map(u => [u.id, u.nombre, u.correo, u.celular || '', u.distrito || '', u.rol, u.pedidos_count || 0, u.creado_en || '']);
            }
            const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `vigilix-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            notify(`Archivo Excel (CSV) de ${kind} descargado.`);
        }
    };

    window.AdminApp = AdminApp;

    document.addEventListener('DOMContentLoaded', () => {
        // Navegación sidebar
        document.querySelectorAll('[data-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.tab;
                document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === btn));
                document.querySelectorAll('[data-view]').forEach(v => v.classList.toggle('hidden', v.dataset.view !== tab));
                document.getElementById('admin-section-title').textContent = TAB_TITLES[tab] || 'Panel Admin';
            });
        });

        // Login admin
        document.getElementById('admin-login-form').addEventListener('submit', async event => {
            event.preventDefault();
            const err = document.getElementById('admin-login-error');
            err.textContent = '';
            try {
                const user = await auth.login(
                    document.getElementById('adm-email').value,
                    document.getElementById('adm-pass').value
                );
                if (user.rol !== 'admin') {
                    err.textContent = 'Esta cuenta es de cliente y no tiene permisos de administrador.';
                    return;
                }
                loadDashboard();
            } catch (error) {
                err.textContent = error.message;
            }
        });

        document.getElementById('admin-logout-btn').addEventListener('click', async () => {
            await auth.logout();
            window.location.href = 'index.html';
        });

        document.getElementById('admin-refresh-btn').addEventListener('click', loadDashboard);
        document.getElementById('btn-new-product').addEventListener('click', () => openProductModal(null));
        document.getElementById('close-product-modal').addEventListener('click', closeProductModal);
        document.getElementById('cancel-product-modal').addEventListener('click', closeProductModal);
        document.getElementById('close-order-modal').addEventListener('click', () => document.getElementById('order-modal').classList.remove('open'));
        const closeQuoteModal = () => {
            const qm = document.getElementById('quote-modal');
            if (qm) qm.classList.remove('open');
        };
        const closeQuoteBtn = document.getElementById('close-quote-modal');
        const cancelQuoteBtn = document.getElementById('cancel-quote-modal');
        if (closeQuoteBtn) closeQuoteBtn.addEventListener('click', closeQuoteModal);
        if (cancelQuoteBtn) cancelQuoteBtn.addEventListener('click', closeQuoteModal);
        const quoteReplyForm = document.getElementById('quote-reply-form');
        if (quoteReplyForm) {
            quoteReplyForm.addEventListener('submit', async event => {
                event.preventDefault();
                const id = Number(document.getElementById('q-id').value);
                const estado = document.getElementById('q-status').value;
                const respuesta_comercial = document.getElementById('q-response').value.trim();
                try {
                    await apiAdmin('update_quote', { id, estado, respuesta_comercial });
                    closeQuoteModal();
                    notify('Respuesta comercial guardada. El cliente ya puede verla en Mi Cuenta y Seguimiento.');
                    loadDashboard();
                } catch (err) { notify(err.message); }
            });
        }

        const bindFilter = (id, ev, fn) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener(ev, fn);
        };
        bindFilter('prod-search', 'input', renderProductsTable);
        bindFilter('prod-cat-filter', 'change', renderProductsTable);
        bindFilter('prod-status-filter', 'change', renderProductsTable);
        bindFilter('stock-search', 'input', renderStockTable);
        bindFilter('stock-cat-filter', 'change', renderStockTable);
        bindFilter('stock-filter', 'change', renderStockTable);
        bindFilter('orders-search', 'input', renderOrdersTable);
        bindFilter('orders-status-filter', 'change', renderOrdersTable);
        bindFilter('orders-pay-filter', 'change', renderOrdersTable);
        bindFilter('quotes-search', 'input', renderQuotesTable);
        bindFilter('quotes-status-filter', 'change', renderQuotesTable);
        bindFilter('claims-search', 'input', renderClaimsTable);
        bindFilter('claims-type-filter', 'change', renderClaimsTable);
        bindFilter('claims-status-filter', 'change', renderClaimsTable);
        bindFilter('coupons-search', 'input', renderCouponsTable);
        bindFilter('coupons-status-filter', 'change', renderCouponsTable);
        bindFilter('users-search', 'input', renderUsersTable);
        bindFilter('users-role-filter', 'change', renderUsersTable);

        // Subir imagen de producto (PHP en servidor o DataURL en modo local)
        document.getElementById('p-upload').addEventListener('change', async event => {
            const file = event.target.files[0];
            if (!file) return;
            if (!localMode) {
                const fd = new FormData();
                fd.append('image', file);
                try {
                    const res = await fetch('api/admin.php?action=upload_image', { method: 'POST', credentials: 'same-origin', body: fd });
                    if (res.ok) {
                        const data = await res.json();
                        if (data.ok) {
                            document.getElementById('p-image').value = data.path;
                            notify('Imagen subida a assets/.');
                            return;
                        }
                    }
                } catch (err) {}
            }
            const reader = new FileReader();
            reader.onload = () => {
                document.getElementById('p-image').value = reader.result;
                notify('Imagen cargada en modo local.');
            };
            reader.readAsDataURL(file);
        });

        // Guardar publicación (crear o editar)
        document.getElementById('product-form').addEventListener('submit', async event => {
            event.preventDefault();
            const errBox = document.getElementById('product-form-error');
            errBox.textContent = '';

            const features = document.getElementById('p-features').value.split('\n').map(s => s.trim()).filter(Boolean);
            const specs = {};
            document.getElementById('p-specs').value.split('\n').forEach(line => {
                const idx = line.indexOf(':');
                if (idx > 0) {
                    const k = line.slice(0, idx).trim();
                    const v = line.slice(idx + 1).trim();
                    if (k && v) specs[k] = v;
                }
            });

            const payload = {
                id: Number(document.getElementById('p-id').value) || 0,
                sku: document.getElementById('p-sku').value.trim(),
                brand: document.getElementById('p-brand').value.trim(),
                name: document.getElementById('p-name').value.trim(),
                price: Number(document.getElementById('p-price').value),
                old_price: document.getElementById('p-old-price').value ? Number(document.getElementById('p-old-price').value) : null,
                stock: Number(document.getElementById('p-stock').value),
                filter_group: document.getElementById('p-group').value,
                image: document.getElementById('p-image').value.trim(),
                description: document.getElementById('p-desc').value.trim(),
                features,
                specs,
                featured: document.getElementById('p-featured').checked,
                new_arrival: document.getElementById('p-new').checked,
                activo: document.getElementById('p-active').checked
            };

            try {
                await apiAdmin('save_product', payload);
                closeProductModal();
                notify('Publicación guardada y sincronizada en la tienda.');
                loadDashboard();
            } catch (error) {
                errBox.textContent = error.message;
            }
        });

        // Guardar datos de contacto globales de la empresa
        const contactForm = document.getElementById('site-contact-form');
        if (contactForm) {
            contactForm.addEventListener('submit', async event => {
                event.preventDefault();
                const waLocal = stripPePrefix(document.getElementById('cfg-whatsapp').value, true);
                if (waLocal.length !== 9) {
                    notify('El número de WhatsApp debe tener 9 dígitos (sin incluir el +51).');
                    return;
                }
                const walletLocal = stripPePrefix(document.getElementById('cfg-wallet').value, false);
                const phoneLocal = stripPePrefix(document.getElementById('cfg-phone').value, false);
                try {
                    await apiAdmin('save_site_contact', {
                        empresa: document.getElementById('cfg-company').value.trim(),
                        ruc: document.getElementById('cfg-ruc').value.trim(),
                        whatsapp: `51${waLocal}`,
                        yape_plin: walletLocal,
                        correo: document.getElementById('cfg-email').value.trim(),
                        telefono: phoneLocal ? `+51 ${phoneLocal}` : '',
                        direccion: document.getElementById('cfg-address').value.trim(),
                        horario: document.getElementById('cfg-schedule').value.trim()
                    });
                    notify('Datos de contacto actualizados globalmente en toda la tienda.');
                    loadDashboard();
                } catch (err) { notify(err.message); }
            });
        }

        // Guardar barra promocional
        document.getElementById('promo-bar-form').addEventListener('submit', async event => {
            event.preventDefault();
            try {
                await apiAdmin('save_promo_bar', {
                    enabled: document.getElementById('promo-enabled').checked,
                    text: document.getElementById('promo-text').value.trim(),
                    cta_text: document.getElementById('promo-cta-text').value.trim(),
                    cta_url: document.getElementById('promo-cta-url').value.trim()
                });
                notify('Barra promocional actualizada en toda la tienda.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        });

        // Guardar cupón
        document.getElementById('coupon-admin-form').addEventListener('submit', async event => {
            event.preventDefault();
            try {
                await apiAdmin('save_coupon', {
                    code: document.getElementById('cup-code').value.trim(),
                    type: document.getElementById('cup-type').value,
                    value: Number(document.getElementById('cup-val').value),
                    min_subtotal: Number(document.getElementById('cup-min').value) || 0,
                    label: document.getElementById('cup-label').value.trim()
                });
                event.target.reset();
                notify('Cupón guardado.');
                loadDashboard();
            } catch (err) { notify(err.message); }
        });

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

        auth.ready().then(user => {
            if (user && user.rol === 'admin') loadDashboard();
        });
    });
})();
