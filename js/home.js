(function () {
    'use strict';

    const commerce = window.VigilixCommerce;
    const ui = window.VigilixUI;

    function getAllProducts() {
        return Object.values(commerce.PRODUCTS);
    }

    function getCatalogProducts() {
        return getAllProducts().filter(product => product.filterGroup !== 'licencias');
    }

    function getLicenseProducts() {
        return getAllProducts().filter(product => product.filterGroup === 'licencias');
    }

    let activeCategory = 'todos';
    let activeSearch = '';
    let activeSort = 'featured';
    const selectedBrands = new Set();
    let filterPriceMin = null;
    let filterPriceMax = null;
    let filterOnlyOffers = false;
    let filterOnlyInStock = false;
    let filterOnlyNew = false;
    let filterOnlyFeatured = false;
    let filterOnlyWired = false;
    let filterOnlyWireless = false;
    let filterOnlyKits = false;

    const BRAND_FAMILIES = [
        { key: 'HIKVISION', label: 'Hikvision' },
        { key: 'DAHUA', label: 'Dahua' },
        { key: 'DSC', label: 'DSC' },
        { key: 'HONEYWELL', label: 'Honeywell' },
        { key: 'PARADOX', label: 'Paradox' },
        { key: 'AJAX', label: 'AJAX' },
        { key: 'OPTEX', label: 'Optex' },
        { key: 'VIGILIX', label: 'Vigilix Smart' },
        { key: 'SIMPLEX', label: 'Simplex' },
        { key: 'NOTIFIER', label: 'Notifier' },
        { key: 'SYSTEM SENSOR', label: 'System Sensor' },
        { key: 'ZKTECO', label: 'ZKTeco' },
        { key: 'WESTERN DIGITAL', label: 'Western Digital' },
        { key: 'UBIQUITI', label: 'Ubiquiti' },
        { key: 'MIKROTIK', label: 'MikroTik' },
        { key: 'APC', label: 'APC / Vertiv' },
        { key: 'PANDUIT', label: 'Panduit' }
    ];

    function productMatchesBrand(product, brandKey) {
        const b = String(product.brand || '').toUpperCase();
        const k = String(brandKey || '').toUpperCase();
        if (k === 'APC') return b.includes('APC') || b.includes('VERTIV') || b.includes('FORZA');
        if (k === 'WESTERN DIGITAL') return b.includes('WESTERN DIGITAL') || b.includes('WD');
        return b.includes(k);
    }

    function imageTag(product, altText) {
        const fallback = product.fallbackImage ? ` data-fb="${commerce.escapeHtml(product.fallbackImage)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}"` : '';
        return `<img src="${commerce.escapeHtml(product.image)}" alt="${commerce.escapeHtml(altText || product.name)}" loading="lazy"${fallback}>`;
    }

    function renderFeatured() {
        const container = document.querySelector('#destacados .featured-grid');
        if (!container) return;
        const featured = getCatalogProducts().filter(p => p.featured).slice(0, 4);
        container.innerHTML = featured.map(product => `
            <article class="featured-card">
                <a href="producto.html?sku=${encodeURIComponent(product.sku)}">${imageTag(product)}</a>
                <div>
                    <span>${commerce.escapeHtml(product.category)}</span>
                    <h3><a href="producto.html?sku=${encodeURIComponent(product.sku)}">${commerce.escapeHtml(product.shortName || product.name)}</a></h3>
                    <strong>${commerce.formatMoney(product.price)}</strong>
                    <div class="featured-actions">
                        <a href="producto.html?sku=${encodeURIComponent(product.sku)}">Ver detalles</a>
                        <button type="button" onclick="addProductToCart('${commerce.escapeHtml(product.sku)}', this)" title="Agregar al carrito" aria-label="Agregar ${commerce.escapeHtml(product.name)} al carrito">
                            <i class="fa-solid fa-cart-plus"></i>
                        </button>
                    </div>
                </div>
            </article>
        `).join('');
    }

    function renderNewArrivals() {
        const container = document.querySelector('.arrivals-mini-grid');
        if (!container) return;
        const arrivals = getCatalogProducts().filter(p => p.newArrival).slice(0, 4);
        container.innerHTML = arrivals.map(product => `
            <a class="arrival-item" href="producto.html?sku=${encodeURIComponent(product.sku)}">
                ${imageTag(product)}
                <div class="arrival-info">
                    <span class="tag-new">${commerce.escapeHtml(product.arrivalTag || 'Nuevo Ingreso')}</span>
                    <h4>${commerce.escapeHtml(product.shortName || product.name)}</h4>
                    <div class="arrival-price">${commerce.formatMoney(product.price)}</div>
                </div>
            </a>
        `).join('');
    }

    function getFilteredCatalog() {
        let list = getCatalogProducts().filter(product => {
            const matchesCategory = activeCategory === 'todos' || product.filterGroup === activeCategory;
            if (!matchesCategory) return false;
            if (selectedBrands.size > 0) {
                const anyBrand = [...selectedBrands].some(bk => productMatchesBrand(product, bk));
                if (!anyBrand) return false;
            }
            if (filterPriceMin !== null && product.price < filterPriceMin) return false;
            if (filterPriceMax !== null && product.price > filterPriceMax) return false;
            if (filterOnlyOffers && !(product.oldPrice && product.oldPrice > product.price)) return false;
            if (filterOnlyInStock && typeof product.stock === 'number' && product.stock <= 0) return false;
            if (filterOnlyNew && !product.newArrival) return false;
            if (filterOnlyFeatured && !product.featured) return false;
            if (filterOnlyWired || filterOnlyWireless || filterOnlyKits) {
                const metaText = `${product.name} ${product.description} ${(product.features || []).join(' ')} ${Object.values(product.specs || {}).join(' ')}`.toLowerCase();
                if (filterOnlyKits && !metaText.includes('kit')) return false;
                const isWireless = /inal[aá]mbric|wi[\s-]?fi|jeweller|tri-x|solar|gsm|4g|tuya/.test(metaText);
                const isWired = /cablead|h[ií]brid|poe|direccionable|lazo|corbus|utp|fplr|rs-485|sata|12vdc|24vdc|bus/.test(metaText) || (!isWireless && product.filterGroup !== 'residencial');
                if (filterOnlyWired && !filterOnlyWireless && !isWired) return false;
                if (filterOnlyWireless && !filterOnlyWired && !isWireless) return false;
                if (filterOnlyWired && filterOnlyWireless && !isWired && !isWireless) return false;
            }
            if (!activeSearch) return true;
            const haystack = `${product.sku} ${product.name} ${product.brand} ${product.category} ${product.description}`.toLowerCase();
            return haystack.includes(activeSearch);
        });

        if (activeSort === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
        else if (activeSort === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
        else if (activeSort === 'name-asc') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));

        return list;
    }

    function countActiveAdvancedFilters() {
        let c = selectedBrands.size;
        if (filterPriceMin !== null || filterPriceMax !== null) c += 1;
        if (filterOnlyOffers) c += 1;
        if (filterOnlyInStock) c += 1;
        if (filterOnlyNew) c += 1;
        if (filterOnlyFeatured) c += 1;
        if (filterOnlyWired) c += 1;
        if (filterOnlyWireless) c += 1;
        if (filterOnlyKits) c += 1;
        return c;
    }

    function renderBrandFilterOptions() {
        const container = document.getElementById('filter-brands-list');
        if (!container) return;
        const catalog = getCatalogProducts();
        container.innerHTML = BRAND_FAMILIES.map(b => {
            const count = catalog.filter(p => productMatchesBrand(p, b.key)).length;
            if (!count) return '';
            const active = selectedBrands.has(b.key);
            return `
                <label class="brand-filter-pill ${active ? 'selected' : ''}">
                    <input type="checkbox" ${active ? 'checked' : ''} onchange="toggleBrandFilter('${commerce.escapeHtml(b.key)}')">
                    <span>${commerce.escapeHtml(b.label)}</span>
                    <small>(${count})</small>
                </label>
            `;
        }).join('');

        // Sincronizar también el estado activo en la banda superior de marcas
        document.querySelectorAll('[data-brand-quick]').forEach(btn => {
            btn.classList.toggle('active', selectedBrands.has(btn.dataset.brandQuick));
        });
    }

    function renderActiveFilterChips(matchCount) {
        const chipsBox = document.getElementById('active-filters-chips');
        const badge = document.getElementById('active-filters-badge');
        const openBtn = document.getElementById('btn-open-filters');
        const applyBtn = document.getElementById('btn-apply-filters');

        const advCount = countActiveAdvancedFilters();
        if (badge) {
            badge.textContent = String(advCount);
            badge.classList.toggle('hidden', advCount === 0);
        }
        if (openBtn) openBtn.classList.toggle('has-active', advCount > 0);
        if (applyBtn) applyBtn.textContent = `Ver ${matchCount} ${matchCount === 1 ? 'producto' : 'productos'}`;

        if (!chipsBox) return;
        const chips = [];
        selectedBrands.forEach(bk => {
            const meta = BRAND_FAMILIES.find(b => b.key === bk);
            chips.push(`<span class="active-filter-chip">Marca: ${commerce.escapeHtml(meta ? meta.label : bk)} <button type="button" onclick="toggleBrandFilter('${commerce.escapeHtml(bk)}')" aria-label="Quitar">×</button></span>`);
        });
        if (filterPriceMin !== null || filterPriceMax !== null) {
            const lbl = filterPriceMin !== null && filterPriceMax !== null
                ? `S/ ${filterPriceMin} – S/ ${filterPriceMax}`
                : (filterPriceMin !== null ? `Desde S/ ${filterPriceMin}` : `Hasta S/ ${filterPriceMax}`);
            chips.push(`<span class="active-filter-chip">Precio: ${lbl} <button type="button" onclick="clearPriceFilter()" aria-label="Quitar">×</button></span>`);
        }
        if (filterOnlyOffers) chips.push('<span class="active-filter-chip">En oferta <button type="button" onclick="toggleFlagFilter(\'offers\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyInStock) chips.push('<span class="active-filter-chip">Con stock <button type="button" onclick="toggleFlagFilter(\'instock\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyNew) chips.push('<span class="active-filter-chip">Nuevos ingresos <button type="button" onclick="toggleFlagFilter(\'new\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyFeatured) chips.push('<span class="active-filter-chip">Destacados <button type="button" onclick="toggleFlagFilter(\'featured\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyWired) chips.push('<span class="active-filter-chip">Cableado / Híbrido <button type="button" onclick="toggleFlagFilter(\'wired\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyWireless) chips.push('<span class="active-filter-chip">Inalámbrico / Wi‑Fi <button type="button" onclick="toggleFlagFilter(\'wireless\')" aria-label="Quitar">×</button></span>');
        if (filterOnlyKits) chips.push('<span class="active-filter-chip">Solo Kits <button type="button" onclick="toggleFlagFilter(\'kits\')" aria-label="Quitar">×</button></span>');

        if (chips.length) {
            chips.push('<button type="button" class="clear-filters-inline" onclick="resetCatalogFilters()">Limpiar filtros</button>');
        }
        chipsBox.innerHTML = chips.join('');
    }

    async function toggleWishlistItem(sku, btn) {
        if (!window.VigilixAuth) return;
        const added = await window.VigilixAuth.toggleFavorite(sku);
        if (btn) {
            btn.classList.toggle('is-fav', added);
            const icon = btn.querySelector('i');
            if (icon) icon.className = added ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
        }
        const product = commerce.PRODUCTS[sku];
        ui.showToast(
            added ? 'Guardado en favoritos' : 'Quitado de favoritos',
            product ? `<strong>${commerce.escapeHtml(product.shortName || product.name)}</strong>` : sku
        );
    }

    function renderCatalog() {
        const grid = document.getElementById('main-catalog');
        if (!grid) return;
        const items = getFilteredCatalog();
        const totalCatalog = getCatalogProducts().length;
        const counter = document.getElementById('catalog-results-count');
        if (counter) {
            counter.textContent = `Mostrando ${items.length} de ${totalCatalog} equipos`;
        }
        renderBrandFilterOptions();
        renderActiveFilterChips(items.length);

        if (!items.length) {
            grid.innerHTML = `
                <div class="catalog-empty">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <h3>No encontramos equipos con ese filtro</h3>
                    <p>Prueba otra palabra clave, SKU o limpia los filtros activos.</p>
                    <button type="button" class="btn-outline" onclick="resetCatalogFilters()">Mostrar todos los productos</button>
                </div>
            `;
            return;
        }

        grid.innerHTML = items.map(product => {
            const outOfStock = typeof product.stock === 'number' && product.stock <= 0;
            const fav = window.VigilixAuth ? window.VigilixAuth.isFavorite(product.sku) : false;
            const offPct = commerce.discountPercent ? commerce.discountPercent(product) : 0;
            const stockDotText = outOfStock ? 'Agotado' : (typeof product.stock === 'number' && product.stock <= 5 ? `Quedan ${product.stock}` : 'En stock');
            return `
            <article class="product-card ${outOfStock ? 'out-of-stock' : ''}" data-category="${commerce.escapeHtml(product.filterGroup)}">
                <div class="prod-image">
                    <a href="producto.html?sku=${encodeURIComponent(product.sku)}" aria-label="Ver detalles de ${commerce.escapeHtml(product.name)}">${imageTag(product)}</a>
                    <span class="stock-dot-overlay ${outOfStock ? 'out' : ''}">${stockDotText}</span>
                    ${offPct > 0 ? `<span class="offer-badge">-${offPct}%</span>` : ''}
                    <button type="button" class="btn-fav ${fav ? 'is-fav' : ''}" onclick="toggleWishlistItem('${commerce.escapeHtml(product.sku)}', this)" title="Guardar en favoritos" aria-label="Guardar en favoritos">
                        <i class="${fav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                    </button>
                </div>
                <div class="prod-details">
                    <div class="prod-meta-top">
                        <span class="prod-brand-text">${commerce.escapeHtml(product.brand)} <small class="prod-sku-inline">· ${commerce.escapeHtml(product.sku)}</small></span>
                        <button type="button" class="btn-compare" data-compare-sku="${commerce.escapeHtml(product.sku)}" onclick="VigilixTools.toggleCompare('${commerce.escapeHtml(product.sku)}')" title="Comparar especificaciones" aria-label="Comparar ${commerce.escapeHtml(product.shortName || product.name)}">
                            <i class="fa-solid fa-scale-balanced"></i>
                        </button>
                    </div>
                    <h3 class="prod-title"><a href="producto.html?sku=${encodeURIComponent(product.sku)}">${commerce.escapeHtml(product.shortName || product.name)}</a></h3>
                    <ul class="prod-features-compact">
                        ${(product.features || []).slice(0, 2).map(feat => `<li title="${commerce.escapeHtml(feat)}"><i class="fa-solid fa-check"></i><span>${commerce.escapeHtml(feat)}</span></li>`).join('')}
                    </ul>
                    <div class="prod-footer">
                        <div class="price-row-clean">
                            <div class="price-stack">
                                <span class="prod-price">${commerce.formatMoney(product.price)}</span>
                                ${offPct > 0 ? `<span class="prod-old-price">${commerce.formatMoney(product.oldPrice)}</span>` : ''}
                            </div>
                            <a class="prod-detail-link" href="producto.html?sku=${encodeURIComponent(product.sku)}">Ver detalles →</a>
                        </div>
                        <button type="button" class="btn-add" ${outOfStock ? 'disabled' : ''} onclick="addProductToCart('${commerce.escapeHtml(product.sku)}', this)">
                            <i class="fa-solid ${outOfStock ? 'fa-ban' : 'fa-cart-plus'}"></i> ${outOfStock ? 'Sin stock' : 'Agregar al carrito'}
                        </button>
                    </div>
                </div>
            </article>
        `;
        }).join('');

        if (window.VigilixTools) window.VigilixTools.syncCompareButtons();
    }

    function renderLicenses() {
        const grid = document.querySelector('#licencias .license-grid');
        if (!grid) return;
        const licenses = getLicenseProducts();
        const list = activeSearch
            ? licenses.filter(p => `${p.sku} ${p.name} ${p.description} ${p.licenseBadge}`.toLowerCase().includes(activeSearch))
            : licenses;

        grid.innerHTML = list.map(product => `
            <div class="license-card">
                <div class="license-header">
                    <div class="license-icon"><i class="fa-solid ${commerce.escapeHtml(product.licenseIcon || 'fa-key')}"></i></div>
                    <span class="license-type-badge">${commerce.escapeHtml(product.licenseBadge || 'Licencia')}</span>
                </div>
                <span class="prod-sku">SKU: ${commerce.escapeHtml(product.sku)}</span>
                <h3><a href="producto.html?sku=${encodeURIComponent(product.sku)}">${commerce.escapeHtml(product.name)}</a></h3>
                <p>${commerce.escapeHtml(product.description)}</p>
                <ul class="prod-features">
                    ${product.features.slice(0, 3).map(feat => `<li><i class="fa-solid fa-check"></i> ${commerce.escapeHtml(feat)}</li>`).join('')}
                </ul>
                <div class="prod-footer">
                    <span class="prod-price">${commerce.formatMoney(product.price)}</span>
                    <div class="catalog-actions">
                        <a class="btn-detail" href="producto.html?sku=${encodeURIComponent(product.sku)}">Detalles</a>
                        <button type="button" class="btn-add" onclick="addProductToCart('${commerce.escapeHtml(product.sku)}', this)">
                            <i class="fa-solid fa-cart-plus"></i> Agregar
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
    }

    function addProductToCart(sku, triggerBtn = null) {
        const product = commerce.PRODUCTS[sku];
        if (!product) return;
        commerce.addItem(sku);
        ui.updateCartCounters(true);

        if (triggerBtn) {
            const originalHtml = triggerBtn.innerHTML;
            triggerBtn.classList.add('added');
            triggerBtn.innerHTML = '<i class="fa-solid fa-check"></i> Agregado';
            setTimeout(() => {
                triggerBtn.classList.remove('added');
                triggerBtn.innerHTML = originalHtml;
            }, 950);
        }

        ui.showToast(
            'Producto agregado',
            `<strong>${commerce.escapeHtml(product.shortName || product.name)}</strong> añadido por <strong>${commerce.formatMoney(product.price)}</strong>.`,
            {
                actionLabel: 'Ver carrito rápido',
                onAction: () => ui.openCartDrawer()
            }
        );
    }

    function showSystemToast(title, message) {
        ui.showToast(title, message);
    }

    function filterProducts(category, btnElement = null) {
        activeCategory = category;
        const buttons = document.querySelectorAll('.filter-btn');
        buttons.forEach(btn => {
            const matches = btnElement ? btn === btnElement : btn.dataset.filter === category;
            btn.classList.toggle('active', matches);
        });
        renderCatalog();
        commerce.trackEvent('filtrar_catalogo', {
            tipo_filtro: 'categoria',
            valor_filtro: category
        });
    }

    function sortProducts(value) {
        activeSort = value || 'featured';
        renderCatalog();
        commerce.trackEvent('filtrar_catalogo', {
            tipo_filtro: 'orden',
            valor_filtro: activeSort
        });
    }

    function openFiltersDrawer() {
        renderBrandFilterOptions();
        document.getElementById('filters-drawer')?.classList.add('open');
        document.getElementById('filters-drawer-backdrop')?.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeFiltersDrawer() {
        document.getElementById('filters-drawer')?.classList.remove('open');
        document.getElementById('filters-drawer-backdrop')?.classList.remove('open');
        document.body.style.overflow = '';
    }

    function toggleBrandFilter(brandKey) {
        if (selectedBrands.has(brandKey)) selectedBrands.delete(brandKey);
        else selectedBrands.add(brandKey);
        renderCatalog();
        commerce.trackEvent('filtrar_catalogo', { tipo_filtro: 'marca', valor_filtro: brandKey });
    }

    function filterByBrand(brandKey) {
        const alreadyOnly = selectedBrands.size === 1 && selectedBrands.has(brandKey);
        selectedBrands.clear();
        if (!alreadyOnly) selectedBrands.add(brandKey);
        activeCategory = 'todos';
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.filter === 'todos');
        });
        renderCatalog();
        commerce.trackEvent('filtrar_catalogo', { tipo_filtro: 'marca_banner', valor_filtro: brandKey });
        const sec = document.getElementById('equipos');
        if (sec) sec.scrollIntoView({ behavior: 'smooth' });
    }

    function setQuickPrice(minVal, maxVal) {
        filterPriceMin = minVal !== null && minVal !== '' ? Number(minVal) : null;
        filterPriceMax = maxVal !== null && maxVal !== '' ? Number(maxVal) : null;
        const minEl = document.getElementById('filter-price-min');
        const maxEl = document.getElementById('filter-price-max');
        if (minEl) minEl.value = filterPriceMin !== null ? String(filterPriceMin) : '';
        if (maxEl) maxEl.value = filterPriceMax !== null ? String(filterPriceMax) : '';
        renderCatalog();
        commerce.trackEvent('filtrar_catalogo', { tipo_filtro: 'precio', valor_filtro: `${filterPriceMin ?? 0}-${filterPriceMax ?? 'max'}` });
    }

    function clearPriceFilter() {
        setQuickPrice(null, null);
    }

    function toggleFlagFilter(flag) {
        if (flag === 'offers') {
            filterOnlyOffers = !filterOnlyOffers;
            const el = document.getElementById('filter-only-offers');
            if (el) el.checked = filterOnlyOffers;
        } else if (flag === 'instock') {
            filterOnlyInStock = !filterOnlyInStock;
            const el = document.getElementById('filter-only-instock');
            if (el) el.checked = filterOnlyInStock;
        } else if (flag === 'new') {
            filterOnlyNew = !filterOnlyNew;
            const el = document.getElementById('filter-only-new');
            if (el) el.checked = filterOnlyNew;
        } else if (flag === 'featured') {
            filterOnlyFeatured = !filterOnlyFeatured;
            const el = document.getElementById('filter-only-featured');
            if (el) el.checked = filterOnlyFeatured;
        } else if (flag === 'wired') {
            filterOnlyWired = !filterOnlyWired;
            const el = document.getElementById('filter-only-wired');
            if (el) el.checked = filterOnlyWired;
        } else if (flag === 'wireless') {
            filterOnlyWireless = !filterOnlyWireless;
            const el = document.getElementById('filter-only-wireless');
            if (el) el.checked = filterOnlyWireless;
        } else if (flag === 'kits') {
            filterOnlyKits = !filterOnlyKits;
            const el = document.getElementById('filter-only-kits');
            if (el) el.checked = filterOnlyKits;
        }
        renderCatalog();
    }

    function resetCatalogFilters() {
        activeCategory = 'todos';
        activeSearch = '';
        activeSort = 'featured';
        selectedBrands.clear();
        filterPriceMin = null;
        filterPriceMax = null;
        filterOnlyOffers = false;
        filterOnlyInStock = false;
        filterOnlyNew = false;
        filterOnlyFeatured = false;
        filterOnlyWired = false;
        filterOnlyWireless = false;
        filterOnlyKits = false;
        const searchInput = document.getElementById('search-input');
        if (searchInput) searchInput.value = '';
        const sortSelect = document.getElementById('catalog-sort');
        if (sortSelect) sortSelect.value = 'featured';
        const minEl = document.getElementById('filter-price-min');
        const maxEl = document.getElementById('filter-price-max');
        if (minEl) minEl.value = '';
        if (maxEl) maxEl.value = '';
        ['filter-only-offers', 'filter-only-instock', 'filter-only-new', 'filter-only-featured', 'filter-only-wired', 'filter-only-wireless', 'filter-only-kits'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.checked = false;
        });
        filterProducts('todos');
        renderLicenses();
    }

    function fillQuoteWithCart() {
        const items = commerce.getDetailedCart();
        if (!items.length) {
            ui.showToast('Carrito vacío', 'Agrega productos primero para importarlos a la cotización.');
            return;
        }
        const detailsField = document.getElementById('project-details');
        const totalInput = document.getElementById('total-estimado-input');
        const lines = items.map(item => `• ${item.quantity}x [${item.sku}] ${item.name} (${commerce.formatMoney(item.subtotal)})`);
        const total = Number(Math.max(0, commerce.subtotal() - commerce.discountAmount()).toFixed(2));
        if (detailsField) {
            detailsField.value = `Solicito cotización formal B2B para los siguientes equipos:\n${lines.join('\n')}\nTotal referencial web: ${commerce.formatMoney(total)}`;
        }
        if (totalInput) totalInput.value = String(total);
        ui.showToast('Carrito importado', 'Se cargaron los productos de tu carrito en el formulario de cotización.');
    }

    async function submitQuoteForm(event) {
        event.preventDefault();
        const form = document.getElementById('b2b-quote-form');
        const submitBtn = document.getElementById('btn-submit-quote');
        const company = document.getElementById('company').value;
        const totalInput = document.getElementById('total-estimado-input');
        if (totalInput && Number(totalInput.value) === 0 && commerce.subtotal() > 0) {
            totalInput.value = String(commerce.subtotal());
        }
        const formData = new FormData(form);

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando en servidor...';

        const showQuoteReceipt = (code, savedOffline = false) => {
            const existing = document.getElementById('quote-track-confirm');
            if (existing) existing.remove();
            const box = document.createElement('div');
            box.id = 'quote-track-confirm';
            box.style.cssText = 'margin-top:1rem;padding:1rem 1.15rem;border-radius:10px;border:1px solid rgba(16,185,129,0.4);background:rgba(16,185,129,0.1);color:#d1fae5;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;';
            box.innerHTML = `
                <div>
                    <strong style="display:block;color:#34d399;margin-bottom:3px"><i class="fa-solid fa-circle-check"></i> Cotización B2B registrada · Código ${commerce.escapeHtml(code)}</strong>
                    <small style="color:#a7f3d0">${savedOffline ? 'Guardada en modo local de prueba.' : 'Registrada en servidor MySQL.'} Puedes consultar el estado y la propuesta comercial en cualquier momento.</small>
                </div>
                <a href="rastreo.html?codigo=${encodeURIComponent(code)}" class="btn-primary" style="padding:0.55rem 0.95rem;font-size:0.85rem">
                    <i class="fa-solid fa-magnifying-glass-location"></i> Seguir cotización
                </a>
            `;
            form.insertAdjacentElement('afterend', box);
        };

        const solucion = document.getElementById('solution-type')?.value || 'Proyecto B2B';
        const estimatedValue = Number(totalInput?.value || 0);
        const saveLocalQuote = (code, idVal) => {
            try {
                const list = JSON.parse(localStorage.getItem('vigilix_local_quotes_v1') || '[]');
                if (Array.isArray(list) && !list.some(q => q.codigo_cotizacion === code)) {
                    const user = window.VigilixAuth ? window.VigilixAuth.getUser() : null;
                    list.unshift({
                        id: idVal || Date.now(),
                        codigo_cotizacion: code,
                        usuario_id: user ? user.id : null,
                        razon_social: company,
                        ruc_dni: String(formData.get('ruc_dni') || ''),
                        correo: String(formData.get('correo') || '').toLowerCase(),
                        telefono: String(formData.get('telefono') || ''),
                        solucion_proyecto: solucion,
                        descripcion: String(formData.get('descripcion') || ''),
                        total_estimado: estimatedValue,
                        estado: 'recibida',
                        respuesta_comercial: '',
                        creado_en: new Date().toISOString()
                    });
                    localStorage.setItem('vigilix_local_quotes_v1', JSON.stringify(list.slice(0, 100)));
                }
            } catch (e) {}
        };

        try {
            const response = await fetch('guardar_cotizacion.php', { method: 'POST', body: formData });
            const raw = await response.text();
            let result = null;
            try { result = JSON.parse(raw); } catch (e) { result = null; }

            if (!result || response.status === 404 || response.status === 503) {
                // Fallback local para demostración en PC sin PHP/MySQL
                const localCode = `COT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
                saveLocalQuote(localCode, Date.now());
                commerce.trackEvent('generate_lead', {
                    solucion_proyecto: solucion,
                    origen_lead: estimatedValue > 0 ? 'carrito_b2b' : 'formulario_web',
                    value: estimatedValue,
                    currency: 'PEN',
                    codigo_cotizacion: localCode
                });
                ui.showToast(`Cotización ${localCode} Registrada`, `Gracias, <strong>${commerce.escapeHtml(company)}</strong>. Ya puedes consultar su seguimiento.`);
                showQuoteReceipt(localCode, true);
                form.reset();
                if (totalInput) totalInput.value = '0';
            } else if (result.exito) {
                const code = result.codigo_cotizacion || `COT-${result.id_generado}`;
                saveLocalQuote(code, result.id_generado);
                commerce.trackEvent('generate_lead', {
                    solucion_proyecto: solucion,
                    origen_lead: estimatedValue > 0 ? 'carrito_b2b' : 'formulario_web',
                    value: estimatedValue,
                    currency: 'PEN',
                    codigo_cotizacion: code
                });
                ui.showToast(
                    `Cotización ${code} Guardada`,
                    `Gracias, <strong>${commerce.escapeHtml(company)}</strong>. Tu solicitud se registró con seguimiento en vivo.`
                );
                showQuoteReceipt(code, false);
                form.reset();
                if (totalInput) totalInput.value = '0';
            } else {
                ui.showToast('Error al Registrar', commerce.escapeHtml(result.mensaje || 'No se pudo guardar en la base de datos.'));
            }
        } catch (error) {
            const localCode = `COT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
            saveLocalQuote(localCode, Date.now());
            ui.showToast(`Cotización ${localCode} Guardada (Local)`, `Gracias, <strong>${commerce.escapeHtml(company)}</strong>. Puedes seguirla con el código ${localCode}.`);
            showQuoteReceipt(localCode, true);
            form.reset();
            if (totalInput) totalInput.value = '0';
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Enviar Solicitud';
        }
    }

    function subscribeNewsletter(event) {
        event.preventDefault();
        const emailInput = document.getElementById('newsletter-email');
        commerce.trackEvent('suscripcion_boletin', { ubicacion: 'footer' });
        ui.showToast('Suscripción Activa', `El correo <strong>${commerce.escapeHtml(emailInput.value)}</strong> ha sido registrado en el boletín técnico.`);
        emailInput.value = '';
    }

    window.addProductToCart = addProductToCart;
    window.toggleWishlistItem = toggleWishlistItem;
    window.showSystemToast = showSystemToast;
    window.filterProducts = filterProducts;
    window.filterByBrand = filterByBrand;
    window.toggleBrandFilter = toggleBrandFilter;
    window.openFiltersDrawer = openFiltersDrawer;
    window.closeFiltersDrawer = closeFiltersDrawer;
    window.setQuickPrice = setQuickPrice;
    window.clearPriceFilter = clearPriceFilter;
    window.toggleFlagFilter = toggleFlagFilter;
    window.sortProducts = sortProducts;
    window.resetCatalogFilters = resetCatalogFilters;
    window.fillQuoteWithCart = fillQuoteWithCart;
    window.submitQuoteForm = submitQuoteForm;
    window.subscribeNewsletter = subscribeNewsletter;

    window.addEventListener('vigilix:catalog-synced', () => {
        renderFeatured();
        renderNewArrivals();
        renderCatalog();
        renderLicenses();
    });
    window.addEventListener('vigilix:wishlist-updated', renderCatalog);

    document.addEventListener('DOMContentLoaded', () => {
        renderFeatured();
        renderNewArrivals();
        renderCatalog();
        renderLicenses();

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closeFiltersDrawer();
        });

        const minPriceEl = document.getElementById('filter-price-min');
        const maxPriceEl = document.getElementById('filter-price-max');
        const syncPriceInputs = () => {
            filterPriceMin = minPriceEl && minPriceEl.value !== '' ? Number(minPriceEl.value) : null;
            filterPriceMax = maxPriceEl && maxPriceEl.value !== '' ? Number(maxPriceEl.value) : null;
            renderCatalog();
        };
        if (minPriceEl) minPriceEl.addEventListener('input', syncPriceInputs);
        if (maxPriceEl) maxPriceEl.addEventListener('input', syncPriceInputs);

        const bindFlag = (id, setter) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', () => { setter(el.checked); renderCatalog(); });
        };
        bindFlag('filter-only-offers', v => { filterOnlyOffers = v; });
        bindFlag('filter-only-instock', v => { filterOnlyInStock = v; });
        bindFlag('filter-only-new', v => { filterOnlyNew = v; });
        bindFlag('filter-only-featured', v => { filterOnlyFeatured = v; });
        bindFlag('filter-only-wired', v => { filterOnlyWired = v; });
        bindFlag('filter-only-wireless', v => { filterOnlyWireless = v; });
        bindFlag('filter-only-kits', v => { filterOnlyKits = v; });

        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            let searchTimer = null;
            searchInput.addEventListener('input', event => {
                activeSearch = event.target.value.toLowerCase().trim();
                renderCatalog();
                renderLicenses();
                clearTimeout(searchTimer);
                if (activeSearch.length >= 2) {
                    searchTimer = setTimeout(() => {
                        const found = getFilteredCatalog().length;
                        commerce.trackEvent('search', {
                            search_term: activeSearch,
                            resultados_encontrados: found
                        });
                    }, 700);
                }
            });
        }

        const waFooter = document.getElementById('footer-whatsapp-link');
        if (waFooter) {
            waFooter.href = commerce.whatsappUrl('Hola Vigilix, deseo asesoría B2B sobre equipos de seguridad electrónica.');
            waFooter.addEventListener('click', () => {
                commerce.trackEvent('contacto_whatsapp', { ubicacion: 'footer', sku: '', numero_pedido: '' });
            });
        }

        const pdfBtn = document.getElementById('btn-descarga-pdf');
        if (pdfBtn) {
            pdfBtn.addEventListener('click', () => {
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: 'descarga_pdf',
                    accion_herramienta: 'descargar'
                });
            });
        }

        const quoteSection = document.getElementById('cotizar');
        if (quoteSection && 'IntersectionObserver' in window) {
            let quoteViewed = false;
            const observer = new IntersectionObserver(entries => {
                if (quoteViewed) return;
                if (entries.some(entry => entry.isIntersecting)) {
                    quoteViewed = true;
                    commerce.trackEvent('ver_formulario_cotizacion', { ubicacion: 'home' });
                    observer.disconnect();
                }
            }, { threshold: 0.25 });
            observer.observe(quoteSection);
        }

        const draft = commerce.consumeQuoteDraft();
        if (draft) {
            const detailsField = document.getElementById('project-details');
            const totalInput = document.getElementById('total-estimado-input');
            if (detailsField) detailsField.value = draft.text;
            if (totalInput) totalInput.value = String(draft.total);
            ui.showToast('Carrito listo para cotizar', 'Completa tus datos de empresa para enviar tu solicitud B2B.');
        }

        commerce.track('view_item_list', {
            item_list_id: 'catalogo_principal',
            item_list_name: 'Catálogo principal'
        });
    });
})();
