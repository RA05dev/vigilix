(function () {
    'use strict';

    const commerce = window.VigilixCommerce;
    const getProductsList = () => Object.values(commerce.PRODUCTS);
    const chatHistory = [];
    let aiAvailable = true;

    function toggleChatbot(forceOpen = false) {
        const chatbotWindow = document.getElementById('chatbot-window');
        const toggler = document.querySelector('.chatbot-toggler');
        const icon = document.getElementById('chatbot-icon');
        if (!chatbotWindow) return;
        const wasOpen = chatbotWindow.classList.contains('active');
        if (forceOpen) chatbotWindow.classList.add('active');
        else chatbotWindow.classList.toggle('active');
        const isOpen = chatbotWindow.classList.contains('active');
        if (toggler) toggler.classList.toggle('is-open', isOpen);
        if (!wasOpen && isOpen) {
            commerce.trackEvent('usar_chatbot', { accion_chatbot: 'abrir', modo_chatbot: aiAvailable ? 'ia' : 'local' });
        }
        if (icon) icon.className = isOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-robot';
    }

    function appendMessage(htmlContent, sender) {
        const chatBody = document.getElementById('chat-body');
        if (!chatBody) return null;
        const msgDiv = document.createElement('div');
        msgDiv.className = `chat-msg ${sender}`;
        if (sender === 'user') msgDiv.textContent = htmlContent;
        else msgDiv.innerHTML = htmlContent;
        chatBody.appendChild(msgDiv);
        chatBody.scrollTop = chatBody.scrollHeight;
        return msgDiv;
    }

    function assistantAddToCart(sku, btn = null) {
        if (typeof window.addProductToCart === 'function') {
            window.addProductToCart(sku, btn);
            return;
        }
        const product = commerce.PRODUCTS[sku];
        if (!product) return;
        commerce.addItem(sku);
        if (btn) {
            const prev = btn.textContent;
            btn.textContent = '✓ Agregado';
            setTimeout(() => { btn.textContent = prev; }, 1200);
        }
        if (window.VigilixUI) {
            window.VigilixUI.updateCartCounters(true);
            window.VigilixUI.showToast(
                'Producto agregado',
                `<strong>${commerce.escapeHtml(product.shortName || product.name)}</strong> añadido por <strong>${commerce.formatMoney(product.price)}</strong>.`,
                { actionLabel: 'Ir al carrito', onAction: () => { location.href = 'carrito.html'; } }
            );
        }
    }

    function renderProductCards(products, intro) {
        const list = products.slice(0, 4);
        const cards = list.map(product => `
            <div class="chat-product-item">
                <div>
                    <strong>${commerce.escapeHtml(product.shortName || product.name)}</strong>
                    <span>${commerce.formatMoney(product.price)}</span>
                </div>
                <div>
                    <a href="producto.html?sku=${encodeURIComponent(product.sku)}">Detalles</a>
                    <button type="button" onclick="assistantAddToCart('${commerce.escapeHtml(product.sku)}', this)">+ Carrito</button>
                </div>
            </div>
        `).join('');
        return `${intro}<div class="chat-product-list">${cards}</div><div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="sendQuickChat('Menú principal')">← Categorías</button><a class="chat-chip" href="carrito.html">Ver carrito</a></div>`;
    }

    function goToQuoteForm() {
        const section = document.getElementById('cotizar');
        if (section) {
            const win = document.getElementById('chatbot-window');
            if (win && win.classList.contains('active')) toggleChatbot();
            section.scrollIntoView({ behavior: 'smooth' });
        } else {
            location.href = 'index.html#cotizar';
        }
    }

    function buildContextualActions(userQuestion, replyText) {
        const combined = `${userQuestion || ''} ${replyText || ''}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const chips = [];
        if (/(cotiz|volumen|mayor|proyecto|licitacion|b2b|formulario|presupuesto formal)/.test(combined)) {
            chips.push('<button type="button" class="chat-chip" onclick="goToQuoteForm()"><i class="fa-solid fa-file-signature"></i> Ir al Formulario de Cotización</button>');
            chips.push(`<a class="chat-chip" href="${commerce.whatsappUrl('Hola Vigilix, deseo una cotización por volumen / proyecto B2B.')}" target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp"></i> WhatsApp B2B</a>`);
        }
        if (/(rastrea|seguimiento|vgx-|cot-|lr-)/.test(combined)) {
            chips.push('<a class="chat-chip" href="rastreo.html"><i class="fa-solid fa-magnifying-glass-location"></i> Seguimiento en Vivo</a>');
        }
        if (/(reclamo|queja|indecopi|libro de reclamaciones)/.test(combined)) {
            chips.push('<a class="chat-chip" href="reclamaciones.html"><i class="fa-solid fa-book-open"></i> Libro de Reclamaciones</a>');
        }
        if (/(arma tu kit|armar kit|configurador de kits)/.test(combined)) {
            if (window.VigilixTools && window.VigilixTools.openKitBuilder) {
                chips.push('<button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder()"><i class="fa-solid fa-cubes"></i> Abrir Armador de Kits</button>');
            } else {
                chips.push('<a class="chat-chip" href="index.html#equipos"><i class="fa-solid fa-cubes"></i> Ver Kits en Catálogo</a>');
            }
        }
        if (/(hitool|sadp|ivms|configtool|smartpss|dls 5|compass|babyware|soporte|utilitario)/.test(combined)) {
            chips.push('<a class="chat-chip" href="index.html#soporte"><i class="fa-solid fa-download"></i> Ir a Soporte y Software</a>');
        }
        if (/(carrito|comprar ahora|checkout)/.test(combined)) {
            chips.push('<a class="chat-chip" href="carrito.html"><i class="fa-solid fa-cart-shopping"></i> Ver Carrito</a>');
        }
        return chips.length ? `<div class="chat-quick-btns">${chips.slice(0, 3).join('')}</div>` : '';
    }

    function formatAiReply(rawText, providerName = 'IA Vigilix', userQuestion = '') {
        // Corregir cualquier dominio ficticio si el LLM lo llegara a escribir
        const realOrigin = window.location.origin && window.location.origin.startsWith('http')
            ? window.location.origin
            : 'https://vigilix.infinityfree.me';
        const sanitized = String(rawText || '')
            .replace(/https?:\/\/(?:www\.)?vigilix-security\.com\/cotiz[^\s)<]*/gi, `${realOrigin}/index.html#cotizar`)
            .replace(/https?:\/\/(?:www\.)?vigilix-security\.com[^\s)<]*/gi, `${realOrigin}/index.html`);

        const escaped = commerce.escapeHtml(sanitized)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" style="color:var(--accent-cyan);text-decoration:underline;word-break:break-all">$1</a>')
            .replace(/\n/g, '<br>');
        const badge = `<div style="font-size:0.7rem;color:var(--accent-cyan);margin-bottom:4px;font-weight:700"><i class="fa-solid fa-sparkles"></i> ${commerce.escapeHtml(providerName)} · Catálogo en vivo</div>`;
        const actionsHtml = buildContextualActions(userQuestion, sanitized);

        // Extraer SKUs mencionados por la IA entre corchetes o texto directo
        const mentioned = getProductsList().filter(p => sanitized.toUpperCase().includes(p.sku.toUpperCase())).slice(0, 3);
        if (!mentioned.length) return badge + escaped + actionsHtml;
        return renderProductCards(mentioned, badge + escaped) + actionsHtml;
    }

    function localSmartReply(input) {
        const allProducts = getProductsList();
        const q = input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

        // 1. Consulta sobre el carrito actual
        if (q.includes('carrito') || q.includes('llevo') || q.includes('mi pedido')) {
            const items = commerce.getDetailedCart();
            if (!items.length) {
                return `Tu carrito está vacío ahora. Puedes explorar los <strong>${allProducts.length} equipos</strong> o usar el <button type="button" class="chat-inline-link" onclick="VigilixTools.openKitBuilder()">Armador de Kit CCTV</button>.`;
            }
            const lines = items.map(i => `• ${i.quantity}× ${commerce.escapeHtml(i.shortName || i.name)} (${commerce.formatMoney(i.subtotal)})`).join('<br>');
            const sub = commerce.subtotal();
            const faltante = Math.max(0, commerce.FREE_SHIPPING_THRESHOLD - sub);
            const shipNote = faltante > 0
                ? `Te faltan <strong>${commerce.formatMoney(faltante)}</strong> para envío gratis en Lima.`
                : `¡Ya calificas para <strong>envío GRATIS</strong> en Lima!`;
            return `Llevas <strong>${commerce.count()} unidad(es)</strong> por <strong>${commerce.formatMoney(sub)}</strong>:<br>${lines}<br>${shipNote}<div class="chat-quick-btns"><a class="chat-chip" href="carrito.html">Ir al carrito</a><a class="chat-chip" href="checkout/envio.html">Pagar ahora</a></div>`;
        }

        // 2. Contacto corporativo dinámico (WhatsApp, correo copiable + Gmail, teléfono, dirección, horario)
        if (q.includes('contacto') || q.includes('correo') || q.includes('email') || q.includes('telefono') || q.includes('direccion') || q.includes('ubicacion') || q.includes('horario') || q.includes('donde quedan') || q.includes('llamar')) {
            const c = commerce.getSiteContact ? commerce.getSiteContact() : {};
            const email = c.correo || 'proyectos@vigilix-security.com';
            const gmailUrl = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(email)}&su=${encodeURIComponent('Consulta Comercial Vigilix')}`;
            return `<strong>${commerce.escapeHtml(c.empresa || 'Vigilix Security Distribution S.A.C.')}</strong> (RUC ${commerce.escapeHtml(c.ruc || '20601234567')}):<br>• <strong>WhatsApp:</strong> +${commerce.escapeHtml(c.whatsapp || '51987654321')}<br>• <strong>Correo:</strong> ${commerce.escapeHtml(email)}<br>• <strong>Teléfono:</strong> ${commerce.escapeHtml(c.telefono || '+51 (01) 640-9800')}<br>• <strong>Dirección:</strong> ${commerce.escapeHtml(c.direccion || 'Av. Javier Prado Este 4200, Surco, Lima')}<br>• <strong>Horario:</strong> ${commerce.escapeHtml(c.horario || 'L-V 8:30 a 18:30')}<div class="chat-quick-btns"><a class="chat-chip" href="${commerce.whatsappUrl('Hola Vigilix, deseo información comercial.')}" target="_blank" rel="noopener">Abrir WhatsApp</a><button type="button" class="chat-chip" onclick="copyAssistantEmail('${commerce.escapeHtml(email)}', this)">Copiar correo</button><a class="chat-chip" href="${gmailUrl}" target="_blank" rel="noopener">Abrir en Gmail</a></div>`;
        }

        // 2b. Rastreo de pedidos, cotizaciones B2B o reclamaciones
        if (q.includes('rastrea') || q.includes('seguimiento') || q.includes('estado de mi') || q.includes('vgx-') || q.includes('cot-') || q.includes('lr-')) {
            return `Puedes consultar el estado en vivo de tu <strong>Pedido (VGX-)</strong>, <strong>Cotización B2B (COT-)</strong> o <strong>Reclamación (LR-)</strong> desde nuestra página de seguimiento:<div class="chat-quick-btns"><a class="chat-chip" href="rastreo.html">Ir a Seguimiento en Vivo</a><a class="chat-chip" href="cuenta.html">Ver Mi Cuenta</a></div>`;
        }

        // 2c. Libro de Reclamaciones, garantía y Protección de Datos
        if (q.includes('reclamo') || q.includes('queja') || q.includes('indecopi') || q.includes('libro') || q.includes('devolucion') || q.includes('garantia')) {
            return `Todos nuestros equipos tienen <strong>garantía oficial de 12 a 24 meses</strong> y 7 días para cambios/devoluciones. También disponemos de <strong>Libro de Reclamaciones Virtual (INDECOPI)</strong> con código de seguimiento:<div class="chat-quick-btns"><a class="chat-chip" href="reclamaciones.html">Libro de Reclamaciones</a><a class="chat-chip" href="legal.html#garantias">Ver Garantías</a></div>`;
        }

        if (q.includes('privacidad') || q.includes('datos') || q.includes('cookie') || q.includes('legal') || q.includes('terminos') || q.includes('29733')) {
            return `Cumplimos con la <strong>Ley N° 29733 de Protección de Datos Personales</strong> (derechos ARCO) y nunca almacenamos números completos de tarjeta ni CVV.<div class="chat-quick-btns"><a class="chat-chip" href="legal.html#privacidad">Política de Privacidad</a><a class="chat-chip" href="legal.html#terminos">Términos</a></div>`;
        }

        // 2d. Ofertas y promociones en vivo
        if (q.includes('oferta') || q.includes('promocion') || q.includes('rebaja')) {
            const deals = allProducts.filter(p => p.oldPrice && p.oldPrice > p.price);
            if (deals.length) {
                return renderProductCards(deals, `Tenemos <strong>${deals.length} equipos en oferta</strong> hoy (además aplica el cupón <strong>VIGILIX10</strong> en tu carrito):`);
            }
        }

        // 2f. Intrusión y Alarmas Antirrobo (DSC, Honeywell Vista, Paradox, AJAX, PIR 90°/exterior, magnéticos, comunicadores)
        if (q.includes('intrusion') || q.includes('alarma') || q.includes('antirrobo') || q.includes('dsc') || q.includes('vista') || q.includes('paradox') || q.includes('ajax') || q.includes('pir') || q.includes('wachao') || q.includes('magnetico') || q.includes('teclado') || q.includes('comunicador') || q.includes('optex') || q.includes('ax pro')) {
            let matches = allProducts.filter(p => p.filterGroup === 'intrusion');
            if (q.includes('inalambric') || q.includes('wifi') || q.includes('ajax') || q.includes('ax pro')) {
                const wl = matches.filter(p => /inal[aá]mbric|wi[\s-]?fi|ajax|ax pro/i.test(`${p.name} ${p.description} ${(p.features || []).join(' ')}`));
                if (wl.length) matches = wl;
            } else if (q.includes('cablead') || q.includes('dsc') || q.includes('vista') || q.includes('paradox')) {
                const wd = matches.filter(p => /cablead|h[ií]brid|dsc|vista|paradox/i.test(`${p.name} ${p.brand} ${p.description}`));
                if (wd.length) matches = wd;
            } else if (q.includes('exterior') || q.includes('wachao') || q.includes('cortina') || q.includes('optex')) {
                const ext = matches.filter(p => /exterior|wachao|cortina|optex|dg85/i.test(`${p.name} ${p.description}`));
                if (ext.length) matches = ext;
            } else if (q.includes('pir') || q.includes('sensor')) {
                const pirs = matches.filter(p => /pir|sensor|magnetico/i.test(`${p.name} ${p.description}`));
                if (pirs.length) matches = pirs;
            }
            if (matches.length) {
                return renderProductCards(matches, `En <strong>Intrusión & Alarmas Antirrobo</strong> (cableados e inalámbricos) tenemos <strong>${matches.length} opciones</strong> compatibles:`);
            }
        }

        // 2g. Licencias VMS y Software de Monitoreo (HikCentral, Hik-Connect, iVMS-4200, Dahua DSS Pro, SmartPSS, Alarmas)
        if (q.includes('licencia') || q.includes('hikcentral') || q.includes('hik-connect') || q.includes('hik connect') || q.includes('ivms') || q.includes('dahua') || q.includes('dss') || q.includes('smartpss') || q.includes('monitoreo') || q.includes('vms') || q.includes('cloud')) {
            const lics = allProducts.filter(p => p.filterGroup === 'licencias');
            const noteFree = 'Nota: <strong>iVMS-4200</strong> (Hikvision) y <strong>SmartPSS Lite</strong> (Dahua) son clientes gratuitos disponibles en <a href="index.html#soporte" style="color:var(--accent-cyan);text-decoration:underline">Soporte</a>. Para proyectos corporativos o monitoreo multi-sitio:';
            return renderProductCards(lics, noteFree);
        }

        // 2h. Utilitarios y Soporte (HiTools, SADP, ConfigTool, DLS 5, Compass, BabyWare)
        if (q.includes('hitool') || q.includes('sadp') || q.includes('configtool') || q.includes('dls') || q.includes('compass') || q.includes('babyware') || q.includes('utilitario') || q.includes('software') || q.includes('soporte')) {
            return `En nuestra sección de <strong>Soporte Técnico</strong> reunimos los utilitarios oficiales:<br>• <strong>Hikvision:</strong> HiTools Delivery, SADP Tool e iVMS-4200 (gratis)<br>• <strong>Dahua:</strong> ConfigTool y SmartPSS Lite (gratis)<br>• <strong>Alarmas:</strong> DSC DLS 5, Honeywell Compass, Paradox BabyWare y AJAX PRO<div class="chat-quick-btns"><a class="chat-chip" href="index.html#soporte">Ir a Soporte y Utilitarios</a></div>`;
        }

        // 2e. Compra como invitado o con cuenta
        if (q.includes('invitado') || q.includes('cuenta') || q.includes('registrar') || q.includes('iniciar sesion')) {
            return `Nuestro checkout es <strong>híbrido</strong>: puedes comprar directamente como <strong>invitado</strong> o crear tu cuenta gratis en <a href="cuenta.html" style="color:var(--accent-cyan);font-weight:bold;text-decoration:underline;">Mi Cuenta</a> para guardar favoritos, autocompletar envíos y ver tu historial en vivo.`;
        }

        // 2e2. Filtros avanzados y marcas
        if (q.includes('filtro') || q.includes('filtrar') || q.includes('marcas')) {
            return `Puedes filtrar los <strong>${allProducts.length} productos</strong> por <strong>marca</strong> (Hikvision, Simplex, Honeywell, Notifier, ZKTeco, WD Purple, Ubiquiti, APC), <strong>rango de precios</strong>, ofertas o stock:<div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="openFiltersDrawer()">Abrir Filtros Avanzados</button><button type="button" class="chat-chip" onclick="filterByBrand('HIKVISION')">Ver Hikvision</button><button type="button" class="chat-chip" onclick="filterByBrand('UBIQUITI')">Ver Ubiquiti</button></div>`;
        }

        // 2f. Consulta sobre calculadora de discos / almacenamiento / NFPA
        if (q.includes('calcula') || q.includes('cuantos tb') || q.includes('cuanto disco') || q.includes('almacenamiento') || q.includes('ancho de banda')) {
            return `Puedes calcular exactamente cuántos TB y discos WD Purple necesitas en nuestra herramienta interactiva:<div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="VigilixTools.openStorageCalc()">Abrir Calculadora Storage</button><button type="button" class="chat-chip" onclick="VigilixTools.openNfpaCalc()">Calculadora Baterías NFPA</button></div>`;
        }

        // 3. Armar kits compatibles (CCTV, Incendio, Redes, Acceso)
        if (q.includes('armar') || q.includes('combo') || (q.includes('kit') && (q.includes('medida') || q.includes('compatible') || q.includes('incendio') || q.includes('red') || q.includes('acceso')))) {
            return `¡Arma kits 100% compatibles validados técnicamente en <strong>4 verticales</strong> (CCTV IP, Incendio NFPA 72, Redes PoE y Control de Acceso)!<div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder('cctv')">Kit CCTV</button><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder('incendio')">Kit Incendio</button><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder('redes')">Kit Redes</button><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder('acceso')">Kit Acceso</button></div>`;
        }

        // 4. Filtro inteligente por presupuesto (ej: "menos de 300", "hasta 500", "barato")
        const budgetMatch = q.match(/(?:menos de|hasta|maximo|bajo|presupuesto de|de)\s*(?:s\/\.?\s*)?(\d{2,5})/);
        if (budgetMatch || q.includes('barato') || q.includes('economico')) {
            const maxPrice = budgetMatch ? Number(budgetMatch[1]) : 250;
            const affordable = allProducts
                .filter(p => p.price <= maxPrice && p.filterGroup !== 'licencias')
                .sort((a, b) => a.price - b.price);
            if (affordable.length) {
                return renderProductCards(affordable, `Equipos disponibles hasta <strong>${commerce.formatMoney(maxPrice)}</strong>:`);
            }
            return `Nuestros equipos inician desde <strong>${commerce.formatMoney(59.90)}</strong> (Mini Cámara Wi‑Fi A9). ¿Qué categoría buscas?`;
        }

        // 5. Pagos y cupones dinámicos (lee los cupones activos en vivo del Admin)
        if (q.includes('pago') || q.includes('yape') || q.includes('plin') || q.includes('tarjeta') || q.includes('visa') || q.includes('cupon') || q.includes('descuento') || q.includes('contraentrega')) {
            const activeCoupons = Object.values(commerce.COUPONS || {});
            const cupText = activeCoupons.length
                ? activeCoupons.map(c => `<strong>${commerce.escapeHtml(c.code)}</strong> (${commerce.escapeHtml(c.label)})`).join(', ')
                : '<strong>VIGILIX10</strong> (10% dcto. desde S/ 100)';
            return `Aceptamos <strong>Tarjeta (Visa, Mastercard, Amex)</strong>, <strong>Yape</strong>, <strong>Plin</strong> y <strong>Contraentrega</strong>.<br>Cupones vigentes en carrito: ${cupText}.`;
        }

        if (q.includes('envio') || q.includes('delivery') || q.includes('provincia') || q.includes('shalom') || q.includes('olva')) {
            return `<strong>Lima Metropolitana:</strong> S/ 10.00 (<strong>GRATIS</strong> desde S/ 500).<br><strong>Provincias (Shalom / Olva):</strong> S/ 25.00.<br><strong>Recojo coordinado:</strong> Gratis.`;
        }

        if (q.includes('menu') || q.includes('categoria') || q.includes('hola') || q.includes('ayuda')) {
            return `Puedo buscar entre los <strong>${allProducts.length} productos</strong> por SKU, marca o presupuesto, revisar tu carrito o abrir nuestras herramientas:<div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="sendQuickChat('Videovigilancia')">Videovigilancia</button><button type="button" class="chat-chip" onclick="sendQuickChat('Incendios')">Incendios</button><button type="button" class="chat-chip" onclick="sendQuickChat('Acceso')">Acceso</button><button type="button" class="chat-chip" onclick="VigilixTools.openStorageCalc()">Calc. Storage</button><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder()">Armar Kit</button></div>`;
        }

        if (q.includes('cotiza') || q.includes('volumen') || q.includes('licitacion') || q.includes('factura') || q.includes('whatsapp')) {
            return `Para compras por volumen o licitaciones puedes completar el <a href="#cotizar" style="color:var(--accent-amber);font-weight:bold;text-decoration:underline;">Formulario B2B</a> o escribirnos directo por <a href="${commerce.whatsappUrl('Hola Vigilix, deseo una cotización B2B.')}" target="_blank" rel="noopener" style="color:#25d366;font-weight:bold;text-decoration:underline;">WhatsApp Comercial</a>.`;
        }

        // 6. Búsqueda dinámica inteligente con normalización de plurales y relevancia por título/categoría
        const stopwords = new Set([
            'para', 'con', 'una', 'uno', 'unos', 'unas', 'que', 'quiero', 'tienen', 'tienes', 'busco',
            'precio', 'cuesta', 'cuanto', 'vale', 'los', 'las', 'del', 'por', 'me', 'recomiendas',
            'recomienda', 'mejor', 'mejores', 'cual', 'cuales', 'como', 'hay', 'son', 'seguridad',
            'bueno', 'buena', 'buenos', 'buenas', 'necesito', 'comprar', 'ver', 'mostrar', 'muestra',
            'equipo', 'equipos', 'producto', 'productos', 'mas', 'sobre', 'tiene'
        ]);
        const stemToken = t => {
            if (t.length > 4 && t.endsWith('es') && /(or|al|on|ed|uz|ch)es$/.test(t)) return t.slice(0, -2);
            if (t.length > 4 && t.endsWith('s') && !t.endsWith('us') && !t.endsWith('is') && !t.endsWith('ps')) return t.slice(0, -1);
            return t;
        };
        const rawTokens = q.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(t => t.length >= 2 && !stopwords.has(t));
        const tokens = [...new Set(rawTokens.map(stemToken))];
        const wantsLicense = tokens.some(t => ['licencia', 'cloud', 'nube', 'vms', 'hikcentral', 'software', 'respaldo', 'anpr', 'videowall'].includes(t));

        if (tokens.length) {
            const scored = allProducts
                .filter(p => wantsLicense || p.filterGroup !== 'licencias')
                .map(product => {
                    const norm = str => String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                    const skuN = norm(product.sku);
                    const nameN = norm(product.name);
                    const brandN = norm(product.brand);
                    const catN = norm(`${product.category} ${product.filterGroup}`);
                    const descN = norm(`${product.description} ${Object.entries(product.specs || {}).map(([k, v]) => `${k} ${v}`).join(' ')}`);

                    let score = 0;
                    tokens.forEach(token => {
                        if (skuN === token) score += 15;
                        else if (nameN.includes(token)) score += 6;
                        else if (brandN.includes(token)) score += 5;
                        else if (catN.includes(token)) score += 4;
                        else if (descN.includes(token)) score += 1;
                    });
                    if (score > 0 && product.featured) score += 1;
                    return { product, score };
                })
                .filter(entry => entry.score >= 4 || (tokens.length === 1 && entry.score > 0))
                .sort((a, b) => b.score - a.score)
                .map(entry => entry.product);

            if (scored.length) {
                return renderProductCards(scored, `Encontré <strong>${scored.length}</strong> recomendación(es) relevante(s) en nuestro catálogo:`);
            }
        }

        return `No encontré un modelo exacto con eso, pero puedes preguntarme por <strong>presupuesto</strong> (ej. *"menos de 300"*), <strong>marca</strong> (*Hikvision, ZKTeco, Simplex, Notifier*), <strong>pagos con Yape/Plin/Tarjeta</strong> o abrir nuestras herramientas:<div class="chat-quick-btns"><button type="button" class="chat-chip" onclick="VigilixTools.openKitBuilder()">Armar Kit CCTV</button><button type="button" class="chat-chip" onclick="VigilixTools.openStorageCalc()">Calc. Storage</button><a class="chat-chip" href="#cotizar">Cotizar B2B</a></div>`;
    }

    async function askHybridAssistant(userText) {
        const typingNode = appendMessage('<span class="chat-typing">Analizando consulta…</span>', 'bot');

        if (aiAvailable) {
            try {
                const cartItems = commerce.getDetailedCart();
                const cartSummary = cartItems.length
                    ? `${commerce.count()} ítems, subtotal ${commerce.formatMoney(commerce.subtotal())}: ${cartItems.map(i => `${i.quantity}x ${i.sku}`).join(', ')}`
                    : 'Carrito vacío';

                const couponsLive = Object.entries(commerce.COUPONS || {}).map(([code, c]) => ({
                    code,
                    label: c.label || (c.type === 'percent' ? `${c.value}% dcto.` : `S/ ${c.value} dcto.`),
                    minSubtotal: Number(c.minSubtotal || 0)
                }));

                const response = await fetch('asistente_ia.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        message: userText,
                        history: chatHistory.slice(-6),
                        cartSummary,
                        contact: commerce.getSiteContact ? commerce.getSiteContact() : {},
                        coupons: couponsLive,
                        catalog: getProductsList().slice(0, 80).map(p => ({
                            sku: p.sku,
                            name: p.shortName || p.name,
                            brand: p.brand || '',
                            category: p.category,
                            price: p.price,
                            oldPrice: p.oldPrice || null,
                            stock: p.stock ?? p.stockLabel ?? 'disponible'
                        }))
                    })
                });

                const raw = await response.text();
                let data = null;
                try { data = JSON.parse(raw); } catch (e) { data = null; }

                if (data && data.ok && data.reply) {
                    chatHistory.push({ role: 'user', text: userText });
                    chatHistory.push({ role: 'model', text: data.reply });
                    commerce.trackEvent('usar_chatbot', { accion_chatbot: 'consulta', modo_chatbot: 'ia' });
                    if (typingNode) typingNode.innerHTML = formatAiReply(data.reply, data.provider || 'Groq IA', userText);
                    return;
                }
                if (data && data.debug_reason) {
                    console.warn('[Vigilix IA Fallback]:', data.debug_reason);
                } else if (!data) {
                    console.warn('[Vigilix IA Fallback]: El servidor actual no ejecuta PHP (modo estático local).');
                }
                if (!data || data.fallback) aiAvailable = false;
            } catch (error) {
                aiAvailable = false;
            }
        }

        const localReply = localSmartReply(userText);
        commerce.trackEvent('usar_chatbot', { accion_chatbot: 'consulta', modo_chatbot: 'local' });
        if (typingNode) typingNode.innerHTML = localReply;
        const chatBody = document.getElementById('chat-body');
        if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
    }

    function sendQuickChat(text) {
        appendMessage(text, 'user');
        askHybridAssistant(text);
    }

    function handleChatSubmit(event) {
        event.preventDefault();
        const chatInput = document.getElementById('chat-input');
        const text = (chatInput.value || '').trim();
        if (!text) return;
        appendMessage(text, 'user');
        chatInput.value = '';
        askHybridAssistant(text);
    }

    async function copyAssistantEmail(email, btn) {
        try { await navigator.clipboard.writeText(email); } catch (e) {}
        if (btn) {
            const prev = btn.textContent;
            btn.textContent = '✓ Correo copiado';
            setTimeout(() => { btn.textContent = prev; }, 2000);
        }
        if (window.VigilixUI && window.VigilixUI.showToast) {
            window.VigilixUI.showToast('Correo copiado', `<strong>${commerce.escapeHtml(email)}</strong> listo para pegar.`);
        }
    }

    function mountGlobalChatbotIfMissing() {
        if (document.getElementById('chatbot-window')) return;
        const count = getProductsList().length || 67;
        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
            <button type="button" class="chatbot-toggler" onclick="toggleChatbot()" title="Asistente de Ingeniería Vigilix">
                <i class="fa-solid fa-robot" id="chatbot-icon"></i>
            </button>
            <div class="chatbot-window" id="chatbot-window">
                <div class="chat-header">
                    <div class="chat-header-info">
                        <i class="fa-solid fa-microchip"></i>
                        <div>
                            <h4>Vigilix AI Assistant</h4>
                            <span><i class="fa-solid fa-circle" style="font-size: 7px;"></i> Ingeniería en línea</span>
                        </div>
                    </div>
                    <button type="button" class="chat-close" onclick="toggleChatbot()"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="chat-body" id="chat-body">
                    <div class="chat-msg bot">
                        ¡Hola! Soy el asistente de <strong>Vigilix</strong>. Consulta sobre nuestros <strong>${count} productos</strong> (CCTV, Incendios, Intrusión/Alarmas, Acceso, Redes y Licencias VMS):
                        <div class="chat-quick-btns">
                            <button type="button" class="chat-chip" onclick="sendQuickChat('Videovigilancia')"><i class="fa-solid fa-video"></i> Videovigilancia</button>
                            <button type="button" class="chat-chip" onclick="sendQuickChat('Alarmas antirrobo e intrusión DSC AJAX')"><i class="fa-solid fa-shield-halved"></i> Intrusión / Alarmas</button>
                            <button type="button" class="chat-chip" onclick="sendQuickChat('Detección de incendios')"><i class="fa-solid fa-fire-extinguisher"></i> Incendios</button>
                            <button type="button" class="chat-chip" onclick="sendQuickChat('Licencias VMS HikCentral Dahua')"><i class="fa-solid fa-key"></i> Licencias VMS</button>
                            <button type="button" class="chat-chip" onclick="sendQuickChat('Métodos de pago')"><i class="fa-solid fa-credit-card"></i> Pagos</button>
                        </div>
                    </div>
                </div>
                <form class="chat-footer" onsubmit="handleChatSubmit(event)">
                    <input type="text" id="chat-input" placeholder="Pregunta por SKU, DSC, AJAX, HikCentral, Yape..." autocomplete="off">
                    <button type="submit"><i class="fa-solid fa-paper-plane"></i></button>
                </form>
            </div>
        `;
        while (wrapper.firstElementChild) {
            document.body.appendChild(wrapper.firstElementChild);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountGlobalChatbotIfMissing);
    } else {
        mountGlobalChatbotIfMissing();
    }

    window.toggleChatbot = toggleChatbot;
    window.sendQuickChat = sendQuickChat;
    window.handleChatSubmit = handleChatSubmit;
    window.copyAssistantEmail = copyAssistantEmail;
    window.assistantAddToCart = assistantAddToCart;
    window.goToQuoteForm = goToQuoteForm;
})();
