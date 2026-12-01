(function () {
    'use strict';

    const commerce = window.VigilixCommerce;

    function getToastContainer() {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            document.body.appendChild(container);
        }
        return container;
    }

    function showToast(title, message, options = {}) {
        const container = getToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast ${options.variant ? `toast-${options.variant}` : ''}`.trim();
        const iconClass = options.icon || 'fa-circle-check';
        const actionHtml = options.actionLabel
            ? `<button type="button" class="toast-action">${commerce.escapeHtml(options.actionLabel)}</button>`
            : '';

        toast.innerHTML = `
            <div class="toast-icon"><i class="fa-solid ${iconClass}"></i></div>
            <div class="toast-content">
                <h5>${commerce.escapeHtml(title)}</h5>
                <p>${message}</p>
                ${actionHtml}
            </div>
        `;

        if (options.actionLabel && typeof options.onAction === 'function') {
            toast.querySelector('.toast-action').addEventListener('click', () => {
                options.onAction();
                toast.remove();
            });
        }

        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 350);
        }, options.duration || 3600);
    }

    function updateCartCounters(animate = false) {
        const totalItems = commerce.count();
        document.querySelectorAll('.cart-counter').forEach(counter => {
            counter.textContent = totalItems;
            if (animate) {
                counter.style.transform = 'scale(1.38)';
                setTimeout(() => { counter.style.transform = 'scale(1)'; }, 220);
            }
        });
    }

    function ensureCartDrawer() {
        if (document.getElementById('vx-cart-drawer')) return;
        const backdrop = document.createElement('div');
        backdrop.id = 'vx-cart-backdrop';
        backdrop.className = 'cart-drawer-backdrop';
        backdrop.addEventListener('click', closeCartDrawer);

        const drawer = document.createElement('aside');
        drawer.id = 'vx-cart-drawer';
        drawer.className = 'cart-drawer';
        drawer.setAttribute('aria-label', 'Resumen rápido del carrito');
        drawer.innerHTML = `
            <div class="cart-drawer-header">
                <h3><i class="fa-solid fa-cart-shopping"></i> Tu carrito <span id="vx-drawer-count">0</span></h3>
                <button type="button" class="cart-drawer-close" aria-label="Cerrar carrito"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div id="vx-drawer-shipping-bar" class="drawer-shipping-bar"></div>
            <div id="vx-drawer-body" class="cart-drawer-body"></div>
            <div id="vx-drawer-footer" class="cart-drawer-footer"></div>
        `;

        drawer.querySelector('.cart-drawer-close').addEventListener('click', closeCartDrawer);
        drawer.addEventListener('click', event => {
            const dec = event.target.closest('[data-drawer-dec]');
            const inc = event.target.closest('[data-drawer-inc]');
            const rem = event.target.closest('[data-drawer-remove]');
            if (dec) {
                const sku = dec.dataset.drawerDec;
                const item = commerce.getCart().find(entry => entry.sku === sku);
                if (item) commerce.updateQuantity(sku, item.quantity - 1);
            } else if (inc) {
                const sku = inc.dataset.drawerInc;
                const item = commerce.getCart().find(entry => entry.sku === sku);
                if (item) commerce.updateQuantity(sku, item.quantity + 1);
            } else if (rem) {
                commerce.removeItem(rem.dataset.drawerRemove);
            }
        });

        document.body.appendChild(backdrop);
        document.body.appendChild(drawer);
    }

    function renderCartDrawer() {
        const drawer = document.getElementById('vx-cart-drawer');
        if (!drawer) return;
        const items = commerce.getDetailedCart();
        const sub = commerce.subtotal();
        const count = commerce.count();
        const threshold = commerce.FREE_SHIPPING_THRESHOLD;
        const remaining = Math.max(0, threshold - sub);
        const pct = Math.min(100, Math.round((sub / threshold) * 100));

        document.getElementById('vx-drawer-count').textContent = count;
        const bar = document.getElementById('vx-drawer-shipping-bar');
        const body = document.getElementById('vx-drawer-body');
        const footer = document.getElementById('vx-drawer-footer');

        if (!items.length) {
            bar.innerHTML = '';
            body.innerHTML = `
                <div class="drawer-empty">
                    <i class="fa-solid fa-bag-shopping"></i>
                    <p>Tu carrito está vacío</p>
                    <small>Agrega equipos de videovigilancia, incendios o redes.</small>
                </div>
            `;
            footer.innerHTML = `<a href="index.html#equipos" class="btn-outline drawer-btn" onclick="VigilixUI.closeCartDrawer()">Explorar catálogo</a>`;
            return;
        }

        bar.innerHTML = remaining > 0
            ? `<div class="shipping-progress-text">Agrega <strong>${commerce.formatMoney(remaining)}</strong> más para <span>envío GRATIS</span> en Lima</div><div class="shipping-progress-track"><div class="shipping-progress-fill" style="width:${pct}%"></div></div>`
            : `<div class="shipping-progress-text unlocked"><i class="fa-solid fa-truck-fast"></i> ¡Tienes <strong>envío GRATIS</strong> en Lima Metropolitana!</div><div class="shipping-progress-track"><div class="shipping-progress-fill" style="width:100%"></div></div>`;

        body.innerHTML = items.map(item => `
            <div class="drawer-item">
                <img src="${commerce.escapeHtml(item.image)}" alt="${commerce.escapeHtml(item.name)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}" data-fb="${commerce.escapeHtml(item.fallbackImage || '')}">
                <div class="drawer-item-info">
                    <a href="producto.html?sku=${encodeURIComponent(item.sku)}" class="drawer-item-title">${commerce.escapeHtml(item.shortName || item.name)}</a>
                    <div class="drawer-item-price">${commerce.formatMoney(item.price)} c/u</div>
                    <div class="drawer-qty-row">
                        <div class="mini-stepper">
                            <button type="button" data-drawer-dec="${commerce.escapeHtml(item.sku)}" aria-label="Reducir cantidad">−</button>
                            <span>${item.quantity}</span>
                            <button type="button" data-drawer-inc="${commerce.escapeHtml(item.sku)}" aria-label="Aumentar cantidad">+</button>
                        </div>
                        <button type="button" class="drawer-remove" data-drawer-remove="${commerce.escapeHtml(item.sku)}" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                </div>
                <strong class="drawer-item-sub">${commerce.formatMoney(item.subtotal)}</strong>
            </div>
        `).join('');

        footer.innerHTML = `
            <div class="drawer-total-row">
                <span>Subtotal (${count} ${count === 1 ? 'ud.' : 'uds.'})</span>
                <strong>${commerce.formatMoney(sub)}</strong>
            </div>
            <div class="drawer-payment-pills">
                <span><i class="fa-regular fa-credit-card"></i> Tarjeta</span>
                <span class="pill-yape">Yape</span>
                <span class="pill-plin">Plin</span>
                <span>Contraentrega</span>
            </div>
            <div class="drawer-actions">
                <a href="carrito.html" class="btn-outline drawer-btn">Ver carrito completo</a>
                <a href="${window.VigilixAuth && !window.VigilixAuth.isLoggedIn() ? 'cuenta.html?next=checkout%2Fenvio.html&motivo=compra' : 'checkout/envio.html'}" class="btn-primary drawer-btn" onclick="VigilixCommerce.trackCartEvent('begin_checkout')">Ir a pagar →</a>
            </div>
        `;
    }

    function openCartDrawer() {
        ensureCartDrawer();
        renderCartDrawer();
        document.getElementById('vx-cart-backdrop').classList.add('open');
        document.getElementById('vx-cart-drawer').classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeCartDrawer() {
        const backdrop = document.getElementById('vx-cart-backdrop');
        const drawer = document.getElementById('vx-cart-drawer');
        if (backdrop) backdrop.classList.remove('open');
        if (drawer) drawer.classList.remove('open');
        document.body.style.overflow = '';
    }

    function setupMobileMenu() {
        const toggle = document.querySelector('.mobile-menu-toggle');
        const nav = document.querySelector('.nav-menu');
        if (!toggle || !nav) return;

        toggle.addEventListener('click', () => {
            const open = nav.classList.toggle('mobile-open');
            toggle.setAttribute('aria-expanded', String(open));
            const icon = toggle.querySelector('i');
            if (icon) icon.className = open ? 'fa-solid fa-xmark' : 'fa-solid fa-bars';
        });

        nav.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                nav.classList.remove('mobile-open');
                toggle.setAttribute('aria-expanded', 'false');
                const icon = toggle.querySelector('i');
                if (icon) icon.className = 'fa-solid fa-bars';
            });
        });
    }

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeCartDrawer();
    });

    window.addEventListener('vigilix:cart-updated', () => {
        updateCartCounters(false);
        renderCartDrawer();
    });

    function renderPromoBar() {
        if (!commerce || !commerce.getPromoBar) return;
        const header = document.querySelector('header');
        if (!header) return;
        const promo = commerce.getPromoBar();
        let bar = document.getElementById('vx-promo-strip');
        if (!promo || !promo.enabled || !promo.text || sessionStorage.getItem('vx_promo_closed') === '1') {
            if (bar) bar.remove();
            return;
        }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'vx-promo-strip';
            bar.className = 'promo-strip';
            header.insertAdjacentElement('afterend', bar);
        }
        const cta = promo.cta_text
            ? `<a class="promo-cta" href="${commerce.escapeHtml(promo.cta_url || 'index.html#equipos')}">${commerce.escapeHtml(promo.cta_text)} →</a>`
            : '';
        bar.innerHTML = `
            <div class="container promo-strip-inner">
                <span><i class="fa-solid fa-bolt"></i> ${commerce.escapeHtml(promo.text)}</span>
                <div class="promo-strip-actions">
                    ${cta}
                    <button type="button" class="promo-close" aria-label="Cerrar anuncio">×</button>
                </div>
            </div>
        `;
        bar.querySelector('.promo-close').addEventListener('click', () => {
            sessionStorage.setItem('vx_promo_closed', '1');
            bar.remove();
        });
    }

    function renderCookieBanner() {
        try {
            if (localStorage.getItem('vigilix_cookie_consent_v1')) return;
        } catch (e) { return; }
        if (document.getElementById('vx-cookie-banner')) return;

        const banner = document.createElement('div');
        banner.id = 'vx-cookie-banner';
        banner.className = 'cookie-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Aviso de cookies y privacidad');
        banner.innerHTML = `
            <div class="cookie-banner-text">
                <strong><i class="fa-solid fa-cookie-bite"></i> Privacidad y Cookies (Ley N° 29733)</strong>
                <span>Usamos cookies esenciales y analítica (GA4/GTM) para guardar tu carrito y mejorar tu experiencia. Consulta nuestra <a href="legal.html#privacidad">Política de Protección de Datos</a>.</span>
            </div>
            <div class="cookie-banner-actions">
                <button type="button" class="cookie-btn-sec" data-cookie-choice="essential">Solo esenciales</button>
                <button type="button" class="cookie-btn-pri" data-cookie-choice="all">Aceptar todas</button>
            </div>
        `;
        banner.querySelectorAll('[data-cookie-choice]').forEach(btn => {
            btn.addEventListener('click', () => {
                const choice = btn.dataset.cookieChoice;
                try {
                    localStorage.setItem('vigilix_cookie_consent_v1', JSON.stringify({ choice, at: new Date().toISOString() }));
                } catch (e) {}
                if (commerce && commerce.trackEvent) {
                    commerce.trackEvent('preferencia_cookies', { opcion_cookies: choice });
                }
                banner.remove();
            });
        });
        document.body.appendChild(banner);
    }

    function formatWaDisplay(waDigits) {
        const d = String(waDigits || '51987654321').replace(/\D/g, '');
        if (d.length === 11 && d.startsWith('51')) {
            return `+51 ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
        }
        return `+${d}`;
    }

    function applySiteContact() {
        if (!commerce || !commerce.getSiteContact) return;
        const c = commerce.getSiteContact();
        const waDisp = formatWaDisplay(c.whatsapp);
        const waHref = commerce.whatsappUrl('Hola Vigilix, deseo información sobre equipos o proyectos de seguridad.');
        const telHref = `tel:+${String(c.telefono || '').replace(/\D/g, '')}`;

        document.querySelectorAll('[data-contact-wa]').forEach(el => {
            if (el.tagName === 'A') el.href = waHref;
            const suffix = el.dataset.contactWaSuffix || '';
            if (el.dataset.contactWa !== 'href-only') {
                const icon = el.querySelector('i');
                if (icon) el.innerHTML = `${icon.outerHTML} ${commerce.escapeHtml(waDisp)}${suffix}`;
                else el.textContent = `${waDisp}${suffix}`;
            }
        });
        document.querySelectorAll('[data-contact-email]').forEach(el => {
            if (el.tagName === 'A') el.href = `mailto:${c.correo}`;
            if (el.dataset.contactEmail !== 'href-only') {
                const icon = el.querySelector('i');
                if (icon) el.innerHTML = `${icon.outerHTML} ${commerce.escapeHtml(c.correo)}`;
                else el.textContent = c.correo;
            }
        });
        document.querySelectorAll('[data-contact-phone]').forEach(el => {
            if (el.tagName === 'A') el.href = telHref;
            el.textContent = c.telefono;
        });
        document.querySelectorAll('[data-contact-address]').forEach(el => {
            el.textContent = c.direccion;
        });
        document.querySelectorAll('[data-contact-schedule]').forEach(el => {
            el.textContent = c.horario;
        });
        document.querySelectorAll('[data-contact-ruc]').forEach(el => {
            el.textContent = c.ruc;
        });
        document.querySelectorAll('[data-contact-company]').forEach(el => {
            el.textContent = c.empresa;
        });
        const waFooter = document.getElementById('footer-whatsapp-link');
        if (waFooter) waFooter.href = commerce.whatsappUrl('Hola Vigilix, deseo asesoría B2B sobre equipos de seguridad electrónica.');

        const waFloat = document.getElementById('vx-floating-wa');
        if (waFloat) waFloat.href = commerce.whatsappUrl('Hola Vigilix, necesito asesoría comercial sobre sus equipos de seguridad.');
    }

    function renderFloatingWhatsApp() {
        if (!commerce || document.getElementById('vx-floating-wa')) return;
        const a = document.createElement('a');
        a.id = 'vx-floating-wa';
        a.className = 'floating-wa-btn';
        a.href = commerce.whatsappUrl('Hola Vigilix, necesito asesoría comercial sobre sus equipos de seguridad.');
        a.target = '_blank';
        a.rel = 'noopener';
        a.title = 'Escríbenos por WhatsApp';
        a.setAttribute('aria-label', 'Contactar por WhatsApp');
        a.innerHTML = '<i class="fa-brands fa-whatsapp"></i><span>WhatsApp</span>';
        a.addEventListener('click', () => {
            commerce.trackEvent('contacto_whatsapp', { ubicacion: 'boton_flotante', sku: '', numero_pedido: '' });
        });
        document.body.appendChild(a);
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateCartCounters(false);
        setupMobileMenu();
        renderPromoBar();
        renderFloatingWhatsApp();
        applySiteContact();
        renderCookieBanner();
    });

    window.addEventListener('vigilix:catalog-synced', () => {
        renderPromoBar();
        applySiteContact();
    });

    window.VigilixUI = {
        showToast,
        updateCartCounters,
        openCartDrawer,
        closeCartDrawer,
        renderCartDrawer
    };
})();
