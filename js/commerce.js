(function () {
    'use strict';

    const CART_KEY = 'vigilix_cart_v1';
    const SHIPPING_KEY = 'vigilix_shipping_v1';
    const ORDER_KEY = 'vigilix_last_order_v1';
    const COUPON_KEY = 'vigilix_coupon_v1';
    const QUOTE_DRAFT_KEY = 'vigilix_quote_draft_v1';
    const FREE_SHIPPING_THRESHOLD = 500;
    const WHATSAPP_NUMBER = '51987654321';

    const PRODUCTS = window.VigilixProducts || {};

    const COUPONS = {
        'VIGILIX10': { code: 'VIGILIX10', type: 'percent', value: 10, minSubtotal: 100, label: '10% de descuento en tu compra' },
        'PROYECTO5': { code: 'PROYECTO5', type: 'percent', value: 5, minSubtotal: 0, label: '5% de descuento para integradores' },
        'BIENVENIDO': { code: 'BIENVENIDO', type: 'fixed', value: 20, minSubtotal: 150, label: 'S/ 20.00 de descuento de bienvenida' }
    };

    const PAYMENT_METHODS = {
        'tarjeta': {
            id: 'tarjeta',
            label: 'Tarjeta de Crédito / Débito',
            shortLabel: 'Tarjeta',
            description: 'Visa, Mastercard, Amex o Diners con validación inmediata.',
            statusLabel: 'Pago aprobado',
            statusColor: 'var(--green)'
        },
        'yape': {
            id: 'yape',
            label: 'Yape',
            shortLabel: 'Yape',
            description: 'Escanea el QR o yapea al 987 654 321 (Vigilix Security S.A.C.).',
            statusLabel: 'Verificando comprobante Yape',
            statusColor: '#c084fc'
        },
        'plin': {
            id: 'plin',
            label: 'Plin',
            shortLabel: 'Plin',
            description: 'Escanea el QR o plinea al 987 654 321 (BBVA / Interbank / Scotiabank).',
            statusLabel: 'Verificando comprobante Plin',
            statusColor: 'var(--cyan)'
        },
        'cash-on-delivery': {
            id: 'cash-on-delivery',
            label: 'Pago contraentrega',
            shortLabel: 'Contraentrega',
            description: 'Paga en efectivo o con POS al momento de recibir tu pedido.',
            statusLabel: 'Por coordinar entrega',
            statusColor: 'var(--amber)'
        }
    };

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>'"]/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[char]));
    }

    function readJson(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key));
            return value ?? fallback;
        } catch (error) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function getCart() {
        const cart = readJson(CART_KEY, []);
        if (!Array.isArray(cart)) return [];
        return cart.filter(item => PRODUCTS[item.sku] && Number.isInteger(item.quantity) && item.quantity > 0);
    }

    function saveCart(cart) {
        writeJson(CART_KEY, cart);
        window.dispatchEvent(new CustomEvent('vigilix:cart-updated', { detail: cart }));
    }

    function addItem(sku, quantity = 1) {
        if (!PRODUCTS[sku]) throw new Error('Producto no disponible');
        if (typeof PRODUCTS[sku].stock === 'number' && PRODUCTS[sku].stock <= 0) {
            throw new Error('Este producto se encuentra agotado temporalmente.');
        }
        const qty = Math.max(1, Math.min(99, Number(quantity) || 1));
        const cart = getCart();
        const existing = cart.find(item => item.sku === sku);
        const maxAllowed = typeof PRODUCTS[sku].stock === 'number' ? Math.max(1, PRODUCTS[sku].stock) : 99;
        if (existing) existing.quantity = Math.min(maxAllowed, existing.quantity + qty);
        else cart.push({ sku, quantity: Math.min(maxAllowed, qty) });
        saveCart(cart);
        track('add_to_cart', { items: [gaItem(PRODUCTS[sku], qty)], value: PRODUCTS[sku].price * qty });
        return cart;
    }

    function updateQuantity(sku, quantity) {
        const next = Math.max(0, Math.min(99, Math.floor(Number(quantity) || 0)));
        const cart = getCart();
        const item = cart.find(entry => entry.sku === sku);
        if (!item) return cart;
        if (next === 0) return removeItem(sku);
        item.quantity = next;
        saveCart(cart);
        return cart;
    }

    function removeItem(sku) {
        const product = PRODUCTS[sku];
        const current = getCart().find(item => item.sku === sku);
        const cart = getCart().filter(item => item.sku !== sku);
        saveCart(cart);
        if (product && current) {
            track('remove_from_cart', {
                items: [gaItem(product, current.quantity)],
                value: product.price * current.quantity
            });
        }
        return cart;
    }

    function clearCart() {
        saveCart([]);
        clearCoupon();
    }

    function getDetailedCart() {
        return getCart().map(item => ({
            ...PRODUCTS[item.sku],
            quantity: item.quantity,
            subtotal: Number((PRODUCTS[item.sku].price * item.quantity).toFixed(2))
        }));
    }

    function subtotal() {
        return Number(getDetailedCart().reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
    }

    function count() {
        return getCart().reduce((sum, item) => sum + item.quantity, 0);
    }

    function getCoupon() {
        const saved = readJson(COUPON_KEY, null);
        if (!saved || !COUPONS[saved.code]) return null;
        return COUPONS[saved.code];
    }

    function applyCoupon(rawCode) {
        const code = String(rawCode || '').trim().toUpperCase();
        const coupon = COUPONS[code];
        if (!coupon) return { ok: false, message: 'Cupón no válido. Prueba VIGILIX10 o PROYECTO5.' };
        const currentSubtotal = subtotal();
        if (currentSubtotal < coupon.minSubtotal) {
            return {
                ok: false,
                message: `Este cupón requiere una compra mínima de ${formatMoney(coupon.minSubtotal)}.`
            };
        }
        writeJson(COUPON_KEY, { code: coupon.code });
        window.dispatchEvent(new CustomEvent('vigilix:cart-updated', { detail: getCart() }));
        return { ok: true, coupon, message: `Cupón ${coupon.code} aplicado: ${coupon.label}.` };
    }

    function clearCoupon() {
        localStorage.removeItem(COUPON_KEY);
        window.dispatchEvent(new CustomEvent('vigilix:cart-updated', { detail: getCart() }));
    }

    function discountAmount(baseSubtotal = subtotal()) {
        const coupon = getCoupon();
        if (!coupon || baseSubtotal < coupon.minSubtotal) return 0;
        if (coupon.type === 'percent') return Number(((baseSubtotal * coupon.value) / 100).toFixed(2));
        return Math.min(baseSubtotal, coupon.value);
    }

    function formatMoney(value) {
        return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(value) || 0);
    }

    function gaItem(product, quantity) {
        return {
            item_id: product.sku,
            item_name: product.name,
            item_category: product.category,
            price: product.price,
            quantity
        };
    }

    function track(eventName, ecommerce = {}) {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({ event: eventName, ecommerce: { currency: 'PEN', ...ecommerce } });
    }

    function trackEvent(eventName, params = {}) {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: eventName, ...params });
    }

    function trackCartEvent(eventName, extra = {}) {
        const items = getDetailedCart();
        const coupon = getCoupon();
        const sub = subtotal();
        const discount = discountAmount(sub);
        track(eventName, {
            items: items.map(item => gaItem(item, item.quantity)),
            value: Number(Math.max(0, sub - discount).toFixed(2)),
            ...(coupon ? { coupon: coupon.code, discount } : {}),
            ...extra
        });
    }

    function saveShipping(data) {
        writeJson(SHIPPING_KEY, data);
    }

    function getShipping() {
        return readJson(SHIPPING_KEY, null);
    }

    function shippingCost(method, currentSubtotal = subtotal()) {
        if (method === 'pickup') return 0;
        if (method === 'delivery-provincia') return 25;
        if (method === 'delivery-lima') return currentSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 10;
        return 0;
    }

    function shippingMethodLabel(method) {
        if (method === 'pickup') return 'Recojo coordinado';
        if (method === 'delivery-provincia') return 'Envío a Provincias (Shalom / Olva)';
        return 'Envío en Lima Metropolitana';
    }

    function saveQuoteDraftFromCart() {
        const items = getDetailedCart();
        if (!items.length) return false;
        const lines = items.map(item => `• ${item.quantity}x [${item.sku}] ${item.name} (${formatMoney(item.subtotal)})`);
        const total = Number(Math.max(0, subtotal() - discountAmount()).toFixed(2));
        writeJson(QUOTE_DRAFT_KEY, {
            text: `Solicito cotización formal B2B para los siguientes equipos:\n${lines.join('\n')}\nTotal referencial web: ${formatMoney(total)}`,
            total
        });
        return true;
    }

    function consumeQuoteDraft() {
        const draft = readJson(QUOTE_DRAFT_KEY, null);
        if (draft) localStorage.removeItem(QUOTE_DRAFT_KEY);
        return draft;
    }

    function statusLabelFor(status, methodKey) {
        if (status === 'paid') return 'Pago confirmado';
        if (status === 'preparing') return 'Preparando despacho';
        if (status === 'shipped') return 'En ruta / Enviado';
        if (status === 'delivered') return 'Entregado';
        if (status === 'cancelled') return 'Cancelado';
        if (methodKey === 'cash-on-delivery') return 'Por coordinar entrega';
        if (methodKey === 'yape' || methodKey === 'plin') return 'Pendiente de validación';
        return 'Pendiente de confirmación';
    }

    function buildOrderDraft(paymentInfo = {}, fixedOrderId = null) {
        const items = getDetailedCart();
        const shipping = getShipping();
        if (!items.length || !shipping) throw new Error('El pedido está incompleto');

        const sub = subtotal();
        const coupon = getCoupon();
        const discount = discountAmount(sub);
        const deliveryCost = shippingCost(shipping.deliveryMethod, sub);
        const total = Number(Math.max(0, sub - discount + deliveryCost).toFixed(2));
        const methodKey = PAYMENT_METHODS[paymentInfo.method] ? paymentInfo.method : 'cash-on-delivery';
        const methodMeta = PAYMENT_METHODS[methodKey];
        const simOutcome = methodKey === 'cash-on-delivery'
            ? 'pending'
            : (paymentInfo.simulationOutcome || (methodKey === 'tarjeta' ? 'approved' : 'pending'));
        const status = simOutcome === 'approved' ? 'paid' : 'pending-confirmation';
        const now = new Date();

        return {
            id: fixedOrderId || `VGX-${now.getFullYear()}-${String(Date.now()).slice(-6)}`,
            createdAt: now.toISOString(),
            items,
            shipping,
            subtotal: sub,
            coupon: coupon ? coupon.code : null,
            discount,
            shippingCost: deliveryCost,
            total,
            paymentMethod: methodKey,
            paymentLabel: methodMeta.label,
            paymentDetail: paymentInfo.detail || methodMeta.description,
            paymentMeta: paymentInfo.meta || {},
            invoice: paymentInfo.invoice || { type: 'boleta', docNumber: '', businessName: '' },
            simulationOutcome: simOutcome,
            isTestTransaction: true,
            status,
            statusLabel: statusLabelFor(status, methodKey)
        };
    }

    function finalizeOrder(order, serverResult = null) {
        if (serverResult && serverResult.exito) {
            order.serverSaved = true;
            order.serverRecordId = serverResult.id_registro || null;
            if (serverResult.estado) {
                order.status = serverResult.estado;
                order.statusLabel = statusLabelFor(serverResult.estado, order.paymentMethod);
            }
        } else {
            order.serverSaved = false;
        }

        writeJson(ORDER_KEY, order);

        // Guardar también en historial local (evitando duplicados por codigo_pedido)
        const localOrders = readJson('vigilix_local_orders_v1', []);
        if (Array.isArray(localOrders) && !localOrders.some(o => o.codigo_pedido === order.id)) {
            const shipping = order.shipping || {};
            localOrders.unshift({
                id: order.serverRecordId || Date.now(),
                codigo_pedido: order.id,
                cliente_nombre: shipping.name || '',
                cliente_celular: shipping.phone || '',
                cliente_correo: (shipping.email || '').toLowerCase(),
                metodo_entrega: shipping.deliveryMethod || 'delivery-lima',
                direccion: shipping.address || '',
                distrito: shipping.district || '',
                referencia: shipping.reference || '',
                metodo_pago: order.paymentMethod,
                detalle_pago: order.paymentDetail,
                cupon: order.coupon || '',
                subtotal: order.subtotal,
                descuento: order.discount,
                costo_envio: order.shippingCost,
                total: order.total,
                estado: order.status,
                items: order.items,
                creado_en: order.createdAt
            });
            writeJson('vigilix_local_orders_v1', localOrders.slice(0, 100));
        }

        // Descontar stock local si existe catálogo local editado
        const localCatalog = readJson('vigilix_local_catalog_v1', null);
        if (Array.isArray(localCatalog)) {
            (order.items || []).forEach(it => {
                const match = localCatalog.find(p => p.sku === it.sku);
                if (match) match.stock = Math.max(0, (Number(match.stock) || 0) - it.quantity);
            });
            writeJson('vigilix_local_catalog_v1', localCatalog);
        }

        // Disparar purchase en GA4 identificado como transacción de flujo simulado
        track('purchase', {
            transaction_id: order.id,
            value: order.total,
            shipping: order.shippingCost,
            payment_type: order.paymentMethod,
            payment_status: order.status,
            payment_mode: 'simulado',
            is_test: true,
            server_verified: Boolean(order.serverSaved),
            tipo_comprobante: (order.invoice && order.invoice.type) || 'boleta',
            ...(order.coupon ? { coupon: order.coupon, discount: order.discount } : {}),
            items: (order.items || []).map(item => gaItem(item, item.quantity))
        });

        clearCart();
        return order;
    }

    function makeOrder(paymentInfo = {}) {
        const draft = buildOrderDraft(paymentInfo);
        return finalizeOrder(draft, null);
    }

    function getLastOrder() {
        return readJson(ORDER_KEY, null);
    }

    function whatsappUrl(message) {
        const wa = String((currentSiteContact && currentSiteContact.whatsapp) || WHATSAPP_NUMBER).replace(/\D/g, '') || WHATSAPP_NUMBER;
        return `https://wa.me/${wa}?text=${encodeURIComponent(String(message || 'Hola Vigilix, deseo información comercial.'))}`;
    }

    async function syncOrderToServer(order, endpoint = '../guardar_pedido.php') {
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(order)
            });
            const raw = await response.text();
            let result = null;
            try { result = JSON.parse(raw); } catch (e) { result = null; }

            // Si no es JSON o devuelve 404/405/503 en PC local sin PHP/MySQL -> modo local offline
            if (!result || response.status === 404 || response.status === 503) {
                return { ok: false, offline: true, mensaje: (result && result.mensaje) || 'Sin conexión PHP/MySQL local' };
            }
            if (response.ok && result.exito) {
                return { ok: true, data: result };
            }
            return {
                ok: false,
                offline: false,
                rejected: Boolean(result.rechazado) || response.status === 402,
                status: response.status,
                mensaje: result.mensaje || 'No se pudo confirmar el pedido en el servidor.'
            };
        } catch (error) {
            return { ok: false, offline: true, mensaje: 'Modo local sin servidor PHP.' };
        }
    }

    const DEFAULT_PROMO_BAR = {
        enabled: true,
        text: 'Envío GRATIS en Lima desde S/ 500 · Usa el cupón VIGILIX10 (10% dcto.) · Pagos con Tarjeta, Yape y Plin',
        cta_text: 'Ver ofertas',
        cta_url: 'index.html#equipos'
    };

    const DEFAULT_SITE_CONTACT = {
        empresa: 'Vigilix Security Distribution S.A.C.',
        ruc: '20601234567',
        whatsapp: '51987654321',
        yape_plin: '987 654 321',
        telefono: '+51 (01) 640-9800 / Anexo 104',
        correo: 'proyectos@vigilix-security.com',
        direccion: 'Av. Javier Prado Este 4200, Santiago de Surco, Lima',
        horario: 'L-V 8:30 a 18:30 · Sáb 9:00 a 13:00'
    };

    let currentPromoBar = readJson('vigilix_local_promo_v1', DEFAULT_PROMO_BAR);
    let currentSiteContact = { ...DEFAULT_SITE_CONTACT, ...(readJson('vigilix_local_contact_v1', null) || {}) };

    function getPromoBar() {
        return currentPromoBar;
    }

    function getSiteContact() {
        return currentSiteContact;
    }

    function discountPercent(product) {
        if (!product || !product.oldPrice || product.oldPrice <= product.price) return 0;
        return Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100);
    }

    function applyLocalOverrides() {
        const localPromo = readJson('vigilix_local_promo_v1', null);
        if (localPromo) currentPromoBar = localPromo;
        const localContact = readJson('vigilix_local_contact_v1', null);
        if (localContact) currentSiteContact = { ...DEFAULT_SITE_CONTACT, ...localContact };
        const localProds = readJson('vigilix_local_catalog_v1', null);
        if (Array.isArray(localProds) && localProds.length) {
            const deletedSkus = new Set(readJson('vigilix_local_deleted_skus_v1', []));
            const savedBySku = new Map(localProds.map(p => [p.sku, p]));
            const defaultsSnapshot = Object.values(window.VigilixProducts || {});
            // Fusionar productos nuevos del catálogo base que no estaban guardados en localStorage
            let mergedChanged = false;
            let nextId = Math.max(0, ...localProds.map(p => Number(p.id) || 0)) + 1;
            defaultsSnapshot.forEach(p => {
                if (!savedBySku.has(p.sku) && !deletedSkus.has(p.sku)) {
                    const rec = {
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
                    };
                    localProds.push(rec);
                    savedBySku.set(p.sku, rec);
                    mergedChanged = true;
                }
            });
            if (mergedChanged) writeJson('vigilix_local_catalog_v1', localProds);

            Object.keys(PRODUCTS).forEach(k => delete PRODUCTS[k]);
            localProds.filter(p => p.activo !== false).forEach(p => {
                const stock = Number(p.stock ?? 15);
                const isLic = p.filter_group === 'licencias';
                PRODUCTS[p.sku] = {
                    sku: p.sku,
                    name: p.name,
                    shortName: p.short_name || p.name,
                    price: Number(p.price),
                    oldPrice: p.old_price && Number(p.old_price) > Number(p.price) ? Number(p.old_price) : null,
                    stock,
                    stockLabel: isLic ? (stock > 0 ? 'Entrega Digital' : 'Sin stock') : (stock > 0 ? `En Stock (${stock} uds)` : 'Agotado'),
                    currency: 'PEN',
                    category: p.category,
                    filterGroup: p.filter_group,
                    brand: p.brand,
                    image: p.image,
                    fallbackImage: p.fallback_image || 'assets/camera-bullet.svg',
                    featured: Boolean(p.featured),
                    newArrival: Boolean(p.new_arrival),
                    arrivalTag: p.arrival_tag || '',
                    licenseBadge: p.license_badge || '',
                    licenseIcon: p.license_icon || 'fa-key',
                    description: p.description || '',
                    features: Array.isArray(p.features) ? p.features : [],
                    specs: p.specs || {}
                };
            });
        }
        const localCoupons = readJson('vigilix_local_coupons_v1', null);
        if (Array.isArray(localCoupons) && localCoupons.length) {
            Object.keys(COUPONS).forEach(k => delete COUPONS[k]);
            localCoupons.filter(c => c.activo !== false).forEach(c => {
                COUPONS[c.code] = {
                    code: c.code,
                    type: c.type,
                    value: Number(c.value),
                    minSubtotal: Number(c.min_subtotal || 0),
                    label: c.label
                };
            });
        }
        window.dispatchEvent(new CustomEvent('vigilix:catalog-synced', { detail: PRODUCTS }));
    }

    async function syncCatalog() {
        const base = /\/checkout\//.test(location.pathname) ? '../' : '';
        try {
            let res = await fetch(`${base}api/catalogo.php`);
            if (!res.ok) throw new Error('offline');
            let data = await res.json();
            const localSkus = Object.keys(PRODUCTS);
            const remoteSkus = (data && data.products) ? Object.keys(data.products) : [];
            const missingDefaults = localSkus.filter(s => !remoteSkus.includes(s));
            if (data && data.ok && (data.empty || (missingDefaults.length > 0 && !sessionStorage.getItem('vx_seeded_v5')))) {
                sessionStorage.setItem('vx_seeded_v5', '1');
                const toSeed = (data.empty ? Object.values(PRODUCTS) : missingDefaults.map(s => PRODUCTS[s])).map(p => ({
                    ...p,
                    stock: p.filterGroup === 'licencias' ? 50 : 15
                }));
                await fetch(`${base}api/catalogo.php?action=seed`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ products: toSeed })
                });
                res = await fetch(`${base}api/catalogo.php`);
                data = await res.json();
            }
            if (data && data.ok && data.products && Object.keys(data.products).length > 0) {
                Object.keys(PRODUCTS).forEach(k => delete PRODUCTS[k]);
                Object.assign(PRODUCTS, data.products);
                if (data.coupons && Object.keys(data.coupons).length > 0) {
                    Object.keys(COUPONS).forEach(k => delete COUPONS[k]);
                    Object.assign(COUPONS, data.coupons);
                }
                if (data.promoBar) currentPromoBar = data.promoBar;
                if (data.siteContact) currentSiteContact = { ...DEFAULT_SITE_CONTACT, ...data.siteContact };
                window.dispatchEvent(new CustomEvent('vigilix:catalog-synced', { detail: PRODUCTS }));
                return;
            }
        } catch (error) {
            applyLocalOverrides();
        }
    }

    syncCatalog();

    window.VigilixCommerce = {
        PRODUCTS,
        COUPONS,
        PAYMENT_METHODS,
        FREE_SHIPPING_THRESHOLD,
        WHATSAPP_NUMBER,
        escapeHtml,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        getCart,
        getDetailedCart,
        subtotal,
        count,
        getCoupon,
        applyCoupon,
        clearCoupon,
        discountAmount,
        formatMoney,
        track,
        trackEvent,
        trackCartEvent,
        saveShipping,
        getShipping,
        shippingCost,
        shippingMethodLabel,
        saveQuoteDraftFromCart,
        consumeQuoteDraft,
        statusLabelFor,
        buildOrderDraft,
        finalizeOrder,
        makeOrder,
        getLastOrder,
        whatsappUrl,
        syncOrderToServer,
        syncCatalog,
        getPromoBar,
        getSiteContact,
        discountPercent
    };
})();
