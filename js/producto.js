(function () {
    'use strict';

    const commerce = window.VigilixCommerce;
    const ui = window.VigilixUI;
    const params = new URLSearchParams(location.search);
    const sku = params.get('sku');
    let seoInjected = false;
    let viewTracked = false;

    function currentProduct() {
        return commerce.PRODUCTS[sku] || null;
    }

    function selectedQuantity() {
        const input = document.getElementById('quantity');
        const value = Math.max(1, Math.min(20, Math.floor(Number(input.value) || 1)));
        input.value = value;
        return value;
    }

    function stepQuantity(delta) {
        const input = document.getElementById('quantity');
        if (!input) return;
        const next = Math.max(1, Math.min(20, (Number(input.value) || 1) + delta));
        input.value = next;
    }

    function addSelected() {
        const product = currentProduct();
        if (!product) return;
        try {
            const quantity = selectedQuantity();
            commerce.addItem(sku, quantity);
            ui.updateCartCounters(true);
            ui.showToast(
                'Carrito actualizado',
                `${quantity} ${quantity === 1 ? 'unidad agregada' : 'unidades agregadas'} de <strong>${commerce.escapeHtml(product.shortName || product.name)}</strong>.`,
                {
                    actionLabel: 'Ver carrito rápido',
                    onAction: () => ui.openCartDrawer()
                }
            );
        } catch (err) {
            ui.showToast('Sin stock', commerce.escapeHtml(err.message));
        }
    }

    function addRelatedProduct(targetSku) {
        const item = commerce.PRODUCTS[targetSku];
        if (!item) return;
        try {
            commerce.addItem(targetSku, 1);
            ui.updateCartCounters(true);
            ui.showToast('Agregado', `<strong>${commerce.escapeHtml(item.shortName || item.name)}</strong> añadido al carrito.`, {
                actionLabel: 'Ver carrito rápido',
                onAction: () => ui.openCartDrawer()
            });
        } catch (err) {
            ui.showToast('Sin stock', commerce.escapeHtml(err.message));
        }
    }

    function buyNow() {
        const product = currentProduct();
        if (!product) return;
        try {
            commerce.addItem(sku, selectedQuantity());
            location.href = 'carrito.html';
        } catch (err) {
            ui.showToast('Sin stock', commerce.escapeHtml(err.message));
        }
    }

    async function toggleProductFavorite() {
        const product = currentProduct();
        if (!product || !window.VigilixAuth) return;
        const added = await window.VigilixAuth.toggleFavorite(product.sku);
        syncFavButton();
        ui.showToast(
            added ? 'Guardado en favoritos' : 'Quitado de favoritos',
            `<strong>${commerce.escapeHtml(product.shortName || product.name)}</strong>`
        );
    }

    function syncFavButton() {
        const btn = document.getElementById('product-fav-btn');
        if (!btn || !window.VigilixAuth) return;
        const fav = window.VigilixAuth.isFavorite(sku);
        btn.classList.toggle('is-fav', fav);
        btn.innerHTML = fav
            ? '<i class="fa-solid fa-heart"></i> En tus favoritos'
            : '<i class="fa-regular fa-heart"></i> Guardar en favoritos';
    }

    function injectProductSeo(current) {
        if (seoInjected) return;
        seoInjected = true;
        const setMeta = (selector, content) => {
            const tag = document.querySelector(selector);
            if (tag) tag.setAttribute('content', content);
        };
        setMeta('meta[name="description"]', `${current.name} (${current.sku}) — ${current.description} Precio: ${commerce.formatMoney(current.price)}.`);
        setMeta('meta[property="og:title"]', `${current.name} | Vigilix`);
        setMeta('meta[property="og:description"]', `${current.description} Precio online: ${commerce.formatMoney(current.price)}.`);

        const jsonLd = {
            '@context': 'https://schema.org',
            '@type': 'Product',
            sku: current.sku,
            name: current.name,
            description: current.description,
            brand: { '@type': 'Brand', name: current.brand || 'Vigilix' },
            category: current.category,
            offers: {
                '@type': 'Offer',
                priceCurrency: 'PEN',
                price: current.price,
                availability: (typeof current.stock === 'number' && current.stock <= 0)
                    ? 'https://schema.org/OutOfStock'
                    : 'https://schema.org/InStock',
                url: location.href
            }
        };
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.textContent = JSON.stringify(jsonLd);
        document.head.appendChild(script);
    }

    function renderRelated(current) {
        const container = document.getElementById('related-products');
        if (!container) return;
        const related = Object.values(commerce.PRODUCTS)
            .filter(item => item.sku !== current.sku && item.filterGroup === current.filterGroup)
            .slice(0, 4);

        const section = container.closest('section');
        if (!related.length) {
            if (section) section.classList.add('hidden');
            return;
        }
        if (section) section.classList.remove('hidden');

        container.innerHTML = related.map(item => `
            <article class="featured-card">
                <a href="producto.html?sku=${encodeURIComponent(item.sku)}">
                    <img src="${commerce.escapeHtml(item.image)}" alt="${commerce.escapeHtml(item.name)}" loading="lazy" ${item.fallbackImage ? `data-fb="${commerce.escapeHtml(item.fallbackImage)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}"` : ''}>
                </a>
                <div>
                    <span>${commerce.escapeHtml(item.brand || item.category)}</span>
                    <h3><a href="producto.html?sku=${encodeURIComponent(item.sku)}">${commerce.escapeHtml(item.shortName || item.name)}</a></h3>
                    <strong>${commerce.formatMoney(item.price)}</strong>
                    <div class="featured-actions">
                        <a href="producto.html?sku=${encodeURIComponent(item.sku)}">Ver detalles</a>
                        <button type="button" onclick="addRelatedProduct('${commerce.escapeHtml(item.sku)}')" title="Agregar al carrito">
                            <i class="fa-solid fa-cart-plus"></i>
                        </button>
                    </div>
                </div>
            </article>
        `).join('');
    }

    function renderProductPage() {
        const product = currentProduct();
        const content = document.getElementById('product-content');
        const missing = document.getElementById('product-missing');

        if (!product) {
            content.classList.add('hidden');
            missing.classList.remove('hidden');
            return;
        }

        missing.classList.add('hidden');
        content.classList.remove('hidden');
        document.title = `${product.name} | Vigilix`;
        document.getElementById('breadcrumb-name').textContent = product.name;
        document.getElementById('product-category').textContent = product.category;
        document.getElementById('product-name').textContent = product.name;
        document.getElementById('product-description').textContent = product.description;
        document.getElementById('product-sku').textContent = product.sku;
        const priceEl = document.getElementById('product-price');
        const offPct = commerce.discountPercent ? commerce.discountPercent(product) : 0;
        priceEl.innerHTML = offPct > 0
            ? `${commerce.formatMoney(product.price)} <span class="detail-old-price">${commerce.formatMoney(product.oldPrice)}</span> <span class="detail-off-pill">-${offPct}%</span>`
            : commerce.formatMoney(product.price);

        const outOfStock = typeof product.stock === 'number' && product.stock <= 0;
        const stockText = document.getElementById('product-stock-text');
        if (stockText) {
            stockText.textContent = outOfStock ? 'Agotado' : (product.stockLabel || 'En stock');
            stockText.style.color = outOfStock ? '#fb7185' : 'var(--accent-green)';
        }
        document.querySelectorAll('.buy-actions button').forEach(btn => {
            btn.disabled = outOfStock;
        });

        const waBtn = document.getElementById('product-whatsapp-btn');
        if (waBtn) {
            waBtn.href = commerce.whatsappUrl(
                `Hola Vigilix, me interesa el producto: ${product.name} (SKU: ${product.sku}) publicado a ${commerce.formatMoney(product.price)}. ¿Tienen stock disponible?`
            );
            waBtn.onclick = () => {
                commerce.trackEvent('contacto_whatsapp', {
                    ubicacion: 'producto',
                    sku: product.sku,
                    numero_pedido: ''
                });
            };
        }

        const img = document.getElementById('product-image');
        img.src = product.image;
        img.alt = product.name;
        if (product.fallbackImage) {
            img.onerror = () => {
                if (img.src !== product.fallbackImage) img.src = product.fallbackImage;
            };
        }

        document.getElementById('cta-name').textContent = `${product.shortName || product.name} listo para tu proyecto`;
        document.getElementById('product-features').innerHTML = (product.features || [])
            .map(item => `<li><i class="fa-solid fa-check"></i> ${commerce.escapeHtml(item)}</li>`)
            .join('');

        const icons = ['fa-shield-halved', 'fa-gears', 'fa-diagram-project', 'fa-circle-check'];
        document.getElementById('feature-cards').innerHTML = (product.features || [])
            .map((item, index) => `
                <article class="detail-card">
                    <i class="fa-solid ${icons[index % icons.length]}"></i>
                    <h3>${commerce.escapeHtml(item)}</h3>
                    <p>Característica integrada para mejorar la operación y confiabilidad del sistema.</p>
                </article>
            `).join('');

        document.getElementById('spec-table').innerHTML = Object.entries(product.specs || {})
            .map(([key, value]) => `<tr><th>${commerce.escapeHtml(key)}</th><td>${commerce.escapeHtml(value)}</td></tr>`)
            .join('');

        syncFavButton();
        injectProductSeo(product);
        renderRelated(product);

        if (!viewTracked) {
            viewTracked = true;
            commerce.track('view_item', {
                value: product.price,
                items: [{
                    item_id: product.sku,
                    item_name: product.name,
                    item_category: product.category,
                    price: product.price,
                    quantity: 1
                }]
            });
        }
    }

    window.addSelected = addSelected;
    window.addRelatedProduct = addRelatedProduct;
    window.buyNow = buyNow;
    window.stepQuantity = stepQuantity;
    window.toggleProductFavorite = toggleProductFavorite;

    document.addEventListener('DOMContentLoaded', renderProductPage);
    window.addEventListener('vigilix:catalog-synced', renderProductPage);
    window.addEventListener('vigilix:wishlist-updated', syncFavButton);
})();
