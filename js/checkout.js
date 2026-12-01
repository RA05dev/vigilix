(function () {
    'use strict';

    const commerce = window.VigilixCommerce;

    function renderOrderSummary(deliveryMethod) {
        const itemsEl = document.getElementById('summary-items');
        const subEl = document.getElementById('subtotal');
        const shippingEl = document.getElementById('shipping-cost');
        const totalEl = document.getElementById('total');
        const discountRow = document.getElementById('summary-discount-row');
        const discountEl = document.getElementById('summary-discount');

        const items = commerce.getDetailedCart();
        const sub = commerce.subtotal();
        const discount = commerce.discountAmount(sub);
        const cost = commerce.shippingCost(deliveryMethod, sub);
        const finalTotal = Number(Math.max(0, sub - discount + cost).toFixed(2));

        if (itemsEl) {
            itemsEl.innerHTML = items.map(item => `
                <div class="summary-line">
                    <span>${item.quantity} × ${commerce.escapeHtml(item.shortName || item.name)}</span>
                    <strong>${commerce.formatMoney(item.subtotal)}</strong>
                </div>
            `).join('');
        }
        if (subEl) subEl.textContent = commerce.formatMoney(sub);
        if (discountRow && discountEl) {
            discountRow.classList.toggle('hidden', discount <= 0);
            discountEl.textContent = `− ${commerce.formatMoney(discount)}`;
        }
        if (shippingEl) shippingEl.textContent = cost ? commerce.formatMoney(cost) : 'Gratis';
        if (totalEl) totalEl.textContent = commerce.formatMoney(finalTotal);

        document.querySelectorAll('[data-order-total]').forEach(node => {
            node.textContent = commerce.formatMoney(finalTotal);
        });

        return { sub, discount, cost, finalTotal };
    }

    // === PASO 2: ENVÍO (HÍBRIDO: CUENTA O INVITADO) ===
    async function initShippingPage() {
        if (window.VigilixAuth) {
            await window.VigilixAuth.ready();
        }
        if (!commerce.count()) {
            location.replace('../carrito.html');
            return;
        }

        const form = document.getElementById('shipping-form');
        const addressFields = document.getElementById('address-fields');
        const address = document.getElementById('address');
        const district = document.getElementById('district');
        const limaLabel = document.getElementById('lima-price-label');

        if (limaLabel) {
            const isFree = commerce.subtotal() >= commerce.FREE_SHIPPING_THRESHOLD;
            limaLabel.textContent = isFree ? 'Envío en Lima Metropolitana — ¡Gratis!' : 'Envío en Lima Metropolitana — S/ 10.00';
        }

        function selectedMethod() {
            return form.elements.deliveryMethod.value;
        }

        function toggleAddress() {
            const needsAddress = selectedMethod() !== 'pickup';
            addressFields.classList.toggle('hidden', !needsAddress);
            address.required = needsAddress;
            district.required = needsAddress;
            renderOrderSummary(selectedMethod());
        }

        const previous = commerce.getShipping();
        const user = window.VigilixAuth ? window.VigilixAuth.getUser() : null;
        const prefill = {
            name: (previous && previous.name) || (user && user.nombre) || '',
            phone: (previous && previous.phone) || (user && user.celular) || '',
            email: (previous && previous.email) || (user && user.correo) || '',
            address: (previous && previous.address) || (user && user.direccion) || '',
            district: (previous && previous.district) || (user && user.distrito) || '',
            reference: (previous && previous.reference) || '',
            deliveryMethod: (previous && previous.deliveryMethod) || 'delivery-lima'
        };

        Object.entries(prefill).forEach(([key, value]) => {
            const field = form.elements[key];
            if (!field || !value) return;
            if (field instanceof RadioNodeList) {
                const radio = [...field].find(item => item.value === value);
                if (radio) radio.checked = true;
            } else {
                field.value = value;
            }
        });

        form.addEventListener('change', event => {
            if (event.target.name === 'deliveryMethod') toggleAddress();
        });

        form.addEventListener('submit', event => {
            event.preventDefault();
            const err = document.getElementById('form-error');
            if (!form.reportValidity()) {
                if (err) err.textContent = 'Completa los campos obligatorios para continuar al pago.';
                return;
            }
            if (err) err.textContent = '';
            const data = Object.fromEntries(new FormData(form).entries());
            commerce.saveShipping(data);
            commerce.trackCartEvent('add_shipping_info', { shipping_tier: data.deliveryMethod });
            location.href = 'pago.html';
        });

        toggleAddress();
    }

    // === PASO 3: PAGO CON ACORDEÓN COLAPSABLE + BOLETA/FACTURA ===
    function detectCardBrand(digits) {
        if (/^4/.test(digits)) return { name: 'Visa', badge: 'VISA' };
        if (/^(5[1-5]|2[2-7])/.test(digits)) return { name: 'Mastercard', badge: 'MASTERCARD' };
        if (/^3[47]/.test(digits)) return { name: 'American Express', badge: 'AMEX' };
        if (/^3(?:0[0-5]|[68])/.test(digits)) return { name: 'Diners Club', badge: 'DINERS' };
        return { name: 'Tarjeta', badge: 'TARJETA' };
    }

    function luhnValid(digits) {
        if (digits.length < 13 || digits.length > 19) return false;
        let sum = 0;
        let alt = false;
        for (let i = digits.length - 1; i >= 0; i--) {
            let n = parseInt(digits[i], 10);
            if (alt) {
                n *= 2;
                if (n > 9) n -= 9;
            }
            sum += n;
            alt = !alt;
        }
        return sum % 10 === 0;
    }

    async function initPaymentPage() {
        if (window.VigilixAuth) {
            await window.VigilixAuth.ready();
        }
        const shipping = commerce.getShipping();
        if (!commerce.count()) {
            location.replace('../carrito.html');
            return;
        }
        if (!shipping) {
            location.replace('envio.html');
            return;
        }

        renderOrderSummary(shipping.deliveryMethod);

        const deliveryText = shipping.deliveryMethod === 'pickup'
            ? 'Recojo coordinado en tienda / almacén'
            : `${commerce.shippingMethodLabel(shipping.deliveryMethod)} — ${shipping.address}, ${shipping.district}${shipping.reference ? ` (Ref.: ${shipping.reference})` : ''}`;

        document.getElementById('shipping-summary').innerHTML = `
            <strong style="color:#f8fafc">${commerce.escapeHtml(shipping.name)}</strong><br>
            ${commerce.escapeHtml(deliveryText)}<br>
            ${commerce.escapeHtml(shipping.phone)} · ${commerce.escapeHtml(shipping.email)}
        `;

        const triggers = document.querySelectorAll('[data-payment-toggle]');
        const panels = document.querySelectorAll('[data-payment-panel]');
        const finishBtn = document.getElementById('finish');
        const errorBox = document.getElementById('error');

        const cardNumber = document.getElementById('card-number');
        const cardName = document.getElementById('card-name');
        const cardExpiry = document.getElementById('card-expiry');
        const cardCvv = document.getElementById('card-cvv');
        const cardBrandBadge = document.getElementById('card-brand-badge');

        const invoiceRadios = document.querySelectorAll('input[name="invoiceType"]');
        const boletaFields = document.getElementById('boleta-fields');
        const facturaFields = document.getElementById('factura-fields');

        let expandedMethod = 'tarjeta';

        function currentMethod() {
            const checked = document.querySelector('input[name="paymentMethod"]:checked');
            return checked ? checked.value : 'tarjeta';
        }

        function currentInvoiceType() {
            const checked = document.querySelector('input[name="invoiceType"]:checked');
            return checked ? checked.value : 'boleta';
        }

        const simPanel = document.getElementById('sim-outcome-panel');
        const codDeliveryLabel = document.getElementById('cod-delivery-label');
        if (codDeliveryLabel && shipping) {
            codDeliveryLabel.textContent = commerce.shippingMethodLabel(shipping.deliveryMethod);
        }

        function autoPaymentOutcome(method) {
            // Flujo automático según método de pago:
            // Tarjeta se valida en línea; Yape/Plin y Contraentrega pasan a confirmación/coordinación
            if (method === 'tarjeta') return 'approved';
            return 'pending';
        }

        function syncAccordionUI(trackSelection = false) {
            const selected = currentMethod();
            panels.forEach(panel => {
                const isOpen = panel.dataset.paymentPanel === expandedMethod;
                panel.classList.toggle('hidden', !isOpen);
            });
            triggers.forEach(trigger => {
                const method = trigger.dataset.paymentToggle;
                const isOpen = method === expandedMethod;
                trigger.setAttribute('aria-expanded', String(isOpen));
                trigger.classList.toggle('is-open', isOpen);
            });

            if (simPanel) {
                simPanel.classList.toggle('hidden', selected === 'cash-on-delivery');
            }

            const ctaLabels = {
                'tarjeta': 'Pagar con tarjeta ahora',
                'yape': 'Confirmar pago con Yape',
                'plin': 'Confirmar pago con Plin',
                'cash-on-delivery': 'Generar pedido contraentrega'
            };
            finishBtn.textContent = ctaLabels[selected] || 'Generar pedido';
            errorBox.textContent = '';

            if (trackSelection) {
                commerce.trackCartEvent('add_payment_info', { payment_type: selected });
            }
        }

        triggers.forEach(trigger => {
            const activate = () => {
                const method = trigger.dataset.paymentToggle;
                const radio = trigger.querySelector('input[name="paymentMethod"]');
                const wasSelected = currentMethod() === method;

                if (wasSelected && expandedMethod === method) {
                    // Volver a hacer clic en el método abierto lo contrae para cambiar cómodamente
                    expandedMethod = null;
                    syncAccordionUI(false);
                    return;
                }

                if (radio) radio.checked = true;
                expandedMethod = method;
                syncAccordionUI(!wasSelected);
            };

            trigger.addEventListener('click', event => {
                if (event.target.tagName === 'INPUT') {
                    event.stopPropagation();
                }
                activate();
            });

            trigger.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    activate();
                }
            });
        });

        // Toggle Boleta / Factura para todos los métodos de pago
        invoiceRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                const isFactura = currentInvoiceType() === 'factura';
                if (boletaFields) boletaFields.classList.toggle('hidden', isFactura);
                if (facturaFields) facturaFields.classList.toggle('hidden', !isFactura);
            });
        });

        // Auto-formato de tarjeta + vista previa 3D en vivo
        const visualNumber = document.getElementById('visual-card-number');
        const visualHolder = document.getElementById('visual-card-holder');
        const visualExpiry = document.getElementById('visual-card-expiry');
        const visualBrand = document.getElementById('visual-card-brand');

        if (cardNumber) {
            cardNumber.addEventListener('input', () => {
                const digits = cardNumber.value.replace(/\D/g, '').slice(0, 16);
                const formatted = digits.replace(/(.{4})/g, '$1 ').trim();
                cardNumber.value = formatted;
                const brand = detectCardBrand(digits);
                if (cardBrandBadge) cardBrandBadge.textContent = brand.badge;
                if (visualBrand) visualBrand.textContent = brand.badge;
                if (visualNumber) {
                    const padded = (digits + '••••••••••••••••').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
                    visualNumber.textContent = padded;
                }
            });
        }

        if (cardName) {
            cardName.addEventListener('input', () => {
                if (visualHolder) visualHolder.textContent = (cardName.value.trim() || 'NOMBRE DEL TITULAR').toUpperCase();
            });
        }

        if (cardExpiry) {
            cardExpiry.addEventListener('input', () => {
                const digits = cardExpiry.value.replace(/\D/g, '').slice(0, 4);
                const formatted = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
                cardExpiry.value = formatted;
                if (visualExpiry) visualExpiry.textContent = formatted || 'MM/AA';
            });
        }

        if (cardCvv) {
            cardCvv.addEventListener('input', () => {
                cardCvv.value = cardCvv.value.replace(/\D/g, '').slice(0, 4);
            });
        }

        // Botones de autocompletado de datos de ejemplo (mantiene campos reales para la demo)
        const fillCardDemo = document.getElementById('fill-card-demo');
        if (fillCardDemo) {
            fillCardDemo.addEventListener('click', () => {
                if (cardNumber) { cardNumber.value = '4532015112830366'; cardNumber.dispatchEvent(new Event('input')); }
                if (cardName) { cardName.value = (shipping && shipping.name) || 'CARLOS MENDOZA'; cardName.dispatchEvent(new Event('input')); }
                if (cardExpiry) { cardExpiry.value = '0829'; cardExpiry.dispatchEvent(new Event('input')); }
                if (cardCvv) { cardCvv.value = '452'; }
                errorBox.textContent = '';
            });
        }
        const fillYapeDemo = document.getElementById('fill-yape-demo');
        if (fillYapeDemo) {
            fillYapeDemo.addEventListener('click', () => {
                const yp = document.getElementById('yape-phone');
                const yc = document.getElementById('yape-code');
                if (yp) yp.value = (shipping && shipping.phone && /^9\d{8}$/.test(shipping.phone)) ? shipping.phone : '987654321';
                if (yc) yc.value = String(Math.floor(100000 + Math.random() * 899999));
                errorBox.textContent = '';
            });
        }
        const fillPlinDemo = document.getElementById('fill-plin-demo');
        if (fillPlinDemo) {
            fillPlinDemo.addEventListener('click', () => {
                const pp = document.getElementById('plin-phone');
                const pc = document.getElementById('plin-code');
                if (pp) pp.value = (shipping && shipping.phone && /^9\d{8}$/.test(shipping.phone)) ? shipping.phone : '987654321';
                if (pc) pc.value = `00${Math.floor(10000 + Math.random() * 89999)}`;
                errorBox.textContent = '';
            });
        }

        const syncWalletContact = () => {
            if (!commerce.getSiteContact) return;
            const c = commerce.getSiteContact();
            const cleanNum = String(c.yape_plin || '987654321').replace(/\D/g, '');
            document.querySelectorAll('.wallet-number').forEach(el => {
                el.textContent = c.yape_plin || '987 654 321';
            });
            document.querySelectorAll('[data-copy-text]').forEach(btn => {
                btn.dataset.copyText = cleanNum || '987654321';
            });
        };
        syncWalletContact();
        window.addEventListener('vigilix:catalog-synced', syncWalletContact);

        document.querySelectorAll('[data-copy-text]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const value = btn.dataset.copyText;
                try { await navigator.clipboard.writeText(value); } catch (e) {}
                const prev = btn.textContent;
                btn.textContent = '✓ Copiado';
                setTimeout(() => { btn.textContent = prev; }, 1600);
            });
        });

        function validateInvoice() {
            const type = currentInvoiceType();
            if (type === 'factura') {
                const ruc = (document.getElementById('invoice-ruc').value || '').replace(/\D/g, '');
                const businessName = (document.getElementById('invoice-business').value || '').trim();
                if (ruc.length !== 11) throw new Error('Ingresa un RUC válido de 11 dígitos para emitir Factura.');
                if (businessName.length < 3) throw new Error('Ingresa la Razón Social para tu Factura.');
                return { type: 'factura', docNumber: ruc, businessName };
            }
            const dni = (document.getElementById('invoice-dni').value || '').replace(/\D/g, '');
            if (dni && dni.length !== 8) throw new Error('El DNI para Boleta debe tener 8 dígitos (o déjalo en blanco).');
            return { type: 'boleta', docNumber: dni, businessName: shipping.name || '' };
        }

        function validateAndBuildPayment() {
            const method = currentMethod();
            const invoice = validateInvoice();
            const invTag = invoice.type === 'factura'
                ? `Factura RUC ${invoice.docNumber}`
                : `Boleta${invoice.docNumber ? ` DNI ${invoice.docNumber}` : ''}`;

            if (method === 'tarjeta') {
                const digits = (cardNumber.value || '').replace(/\D/g, '');
                const holder = (cardName.value || '').trim();
                const expiry = (cardExpiry.value || '').trim();
                const cvv = (cardCvv.value || '').replace(/\D/g, '');

                if (digits.length < 15 || !luhnValid(digits)) {
                    expandedMethod = 'tarjeta'; syncAccordionUI(false);
                    throw new Error('Ingresa un número de tarjeta válido (15 o 16 dígitos).');
                }
                if (holder.length < 3) {
                    expandedMethod = 'tarjeta'; syncAccordionUI(false);
                    throw new Error('Ingresa el nombre del titular tal como figura en la tarjeta.');
                }
                const expMatch = expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
                if (!expMatch) {
                    expandedMethod = 'tarjeta'; syncAccordionUI(false);
                    throw new Error('Ingresa una fecha de vencimiento válida en formato MM/AA.');
                }
                const expMonth = Number(expMatch[1]);
                const expYear = 2000 + Number(expMatch[2]);
                const now = new Date();
                if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
                    expandedMethod = 'tarjeta'; syncAccordionUI(false);
                    throw new Error('La tarjeta ingresada está vencida.');
                }
                if (cvv.length < 3 || cvv.length > 4) {
                    expandedMethod = 'tarjeta'; syncAccordionUI(false);
                    throw new Error('Ingresa un código CVV válido de 3 o 4 dígitos.');
                }

                const brand = detectCardBrand(digits);
                const last4 = digits.slice(-4);
                return {
                    method: 'tarjeta',
                    detail: `${brand.name} •••• ${last4} · ${invTag}`,
                    invoice,
                    meta: { brand: brand.name, last4, holder }
                };
            }

            if (method === 'yape') {
                const phone = (document.getElementById('yape-phone').value || '').replace(/\D/g, '');
                const code = (document.getElementById('yape-code').value || '').trim();
                if (phone.length !== 9 || !phone.startsWith('9')) {
                    expandedMethod = 'yape'; syncAccordionUI(false);
                    throw new Error('Ingresa el celular Yape de 9 dígitos desde el cual realizas el pago.');
                }
                if (code.length < 4) {
                    expandedMethod = 'yape'; syncAccordionUI(false);
                    throw new Error('Ingresa el código de aprobación o N° de operación Yape.');
                }
                return {
                    method: 'yape',
                    detail: `Yape ${phone} · Op. #${code} · ${invTag}`,
                    invoice,
                    meta: { phone, operationCode: code }
                };
            }

            if (method === 'plin') {
                const phone = (document.getElementById('plin-phone').value || '').replace(/\D/g, '');
                const code = (document.getElementById('plin-code').value || '').trim();
                if (phone.length !== 9 || !phone.startsWith('9')) {
                    expandedMethod = 'plin'; syncAccordionUI(false);
                    throw new Error('Ingresa el celular Plin de 9 dígitos desde el cual realizas el pago.');
                }
                if (code.length < 4) {
                    expandedMethod = 'plin'; syncAccordionUI(false);
                    throw new Error('Ingresa el N° de operación Plin para validar tu pago.');
                }
                return {
                    method: 'plin',
                    detail: `Plin ${phone} · Op. #${code} · ${invTag}`,
                    invoice,
                    meta: { phone, operationCode: code }
                };
            }

            const codMode = document.querySelector('input[name="codMode"]:checked');
            const modeText = codMode && codMode.value === 'pos' ? 'POS al recibir' : 'Efectivo al recibir';
            return {
                method: 'cash-on-delivery',
                detail: `Contraentrega (${modeText}) · ${invTag}`,
                invoice,
                meta: { codMode: codMode ? codMode.value : 'efectivo' }
            };
        }

        syncAccordionUI(true);

        // Código de pedido estable por sesión de intento para idempotencia (evita dobles registros)
        let pendingOrderId = null;

        finishBtn.addEventListener('click', () => {
            try {
                const legalConsent = document.getElementById('checkout-legal-consent');
                if (legalConsent && !legalConsent.checked) {
                    throw new Error('Debes aceptar los Términos y Condiciones y la Política de Protección de Datos para continuar.');
                }
                const paymentInfo = validateAndBuildPayment();
                const simOutcome = autoPaymentOutcome(paymentInfo.method);
                paymentInfo.simulationOutcome = simOutcome;
                errorBox.textContent = '';
                finishBtn.disabled = true;

                const overlay = document.getElementById('gateway-overlay');
                const gwTitle = document.getElementById('gateway-title');
                const gwSub = document.getElementById('gateway-subtitle');
                const titles = {
                    tarjeta: 'Validando pago con tu banco…',
                    yape: 'Verificando operación Yape…',
                    plin: 'Verificando operación Plin…',
                    'cash-on-delivery': 'Registrando tu orden contraentrega…'
                };
                if (gwTitle) gwTitle.textContent = titles[paymentInfo.method] || 'Procesando pedido…';
                if (gwSub) gwSub.textContent = 'Confirmando disponibilidad y registrando tu pedido en el servidor…';
                if (overlay) overlay.classList.remove('hidden');

                if (!pendingOrderId) {
                    const now = new Date();
                    pendingOrderId = `VGX-${now.getFullYear()}-${String(Date.now()).slice(-6)}`;
                }

                setTimeout(async () => {
                    try {
                        // 1. Construir borrador sin vaciar carrito ni disparar purchase todavía
                        const draft = commerce.buildOrderDraft(paymentInfo, pendingOrderId);

                        // 2. Enviar primero al servidor PHP/MySQL para validar resultado, stock y guardar 1 sola vez
                        const serverResp = await commerce.syncOrderToServer(draft, '../guardar_pedido.php');

                        // 2a. Pago rechazado (tanto si respondió el servidor con 402 como en modo local offline)
                        if (simOutcome === 'rejected' || serverResp.rejected) {
                            commerce.trackEvent('pago_rechazado_simulado', {
                                payment_type: draft.paymentMethod,
                                value: draft.total,
                                is_test: true
                            });
                            pendingOrderId = null; // Nuevo código para el próximo reintento
                            if (overlay) overlay.classList.add('hidden');
                            errorBox.textContent = serverResp.mensaje || 'Operación rechazada por la entidad financiera (simulación). No se realizó cobro ni descuento de stock. Intenta nuevamente o cambia de método.';
                            finishBtn.disabled = false;
                            return;
                        }

                        // 2b. Error real del servidor PHP/MySQL (ej. stock insuficiente 409 o error 500) -> NO mostrar constancia
                        if (!serverResp.ok && !serverResp.offline) {
                            if (overlay) overlay.classList.add('hidden');
                            errorBox.textContent = serverResp.mensaje || 'El servidor no pudo confirmar tu pedido. Revisa el stock o inténtalo nuevamente.';
                            finishBtn.disabled = false;
                            return;
                        }

                        // 3. Solo cuando el servidor confirma (o en modo local PC sin PHP), finalizar pedido, vaciar carrito y disparar purchase
                        const finalOrder = commerce.finalizeOrder(draft, serverResp.ok ? serverResp.data : null);
                        pendingOrderId = null;

                        if (gwTitle) {
                            gwTitle.textContent = finalOrder.status === 'paid'
                                ? '¡Pago aprobado y pedido confirmado!'
                                : '¡Pedido registrado en servidor!';
                        }
                        if (gwSub) {
                            gwSub.textContent = `Orden ${finalOrder.id} verificada (${finalOrder.statusLabel}). Abriendo constancia…`;
                        }
                        setTimeout(() => {
                            location.href = `gracias.html?codigo=${encodeURIComponent(finalOrder.id)}`;
                        }, 420);
                    } catch (err) {
                        if (overlay) overlay.classList.add('hidden');
                        errorBox.textContent = err.message || 'Ocurrió un error al procesar el pedido.';
                        finishBtn.disabled = false;
                        syncAccordionUI(false);
                    }
                }, 650);
            } catch (error) {
                errorBox.textContent = error.message;
            }
        });
    }

    // === GENERADOR DE COMPROBANTE DESCARGABLE A4 ===
    function buildDownloadableReceiptHtml(order) {
        const inv = order.invoice || { type: 'boleta', docNumber: '', businessName: '' };
        const docTitle = inv.type === 'factura' ? 'CONSTANCIA DE PEDIDO · FACTURA' : 'CONSTANCIA DE PEDIDO · BOLETA';
        const invLine = inv.type === 'factura'
            ? `Factura — RUC: ${inv.docNumber} (${inv.businessName})`
            : `Boleta de Venta${inv.docNumber ? ` — DNI: ${inv.docNumber}` : ''}`;
        const dateStr = new Date(order.createdAt || Date.now()).toLocaleString('es-PE');
        const itemsTotal = Math.max(0, (order.subtotal || 0) - (order.discount || 0));
        const base = itemsTotal / 1.18;
        const igv = itemsTotal - base;
        const s = order.shipping || {};
        const addr = s.deliveryMethod === 'pickup' ? 'Recojo coordinado' : `${s.address || ''}, ${s.district || ''}`;

        const rows = (order.items || []).map(item => `
            <tr>
                <td>${commerce.escapeHtml(item.sku)}</td>
                <td>${commerce.escapeHtml(item.name)}</td>
                <td style="text-align:right">${item.quantity}</td>
                <td style="text-align:right">${commerce.formatMoney(item.price)}</td>
                <td style="text-align:right"><strong>${commerce.formatMoney(item.subtotal)}</strong></td>
            </tr>
        `).join('');

        const siteC = commerce.getSiteContact ? commerce.getSiteContact() : {
            empresa: 'Vigilix Security Distribution S.A.C.',
            ruc: '20601234567',
            direccion: 'Av. Javier Prado Este 4200, Surco, Lima',
            correo: 'proyectos@vigilix-security.com',
            telefono: '+51 (01) 640-9800'
        };

        return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Comprobante ${commerce.escapeHtml(order.id)} - Vigilix</title>
<style>body{font-family:Arial,sans-serif;background:#f4f6f9;color:#0f172a;margin:0;padding:28px}.sheet{max-width:780px;margin:auto;background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:32px}.top{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #0f172a;padding-bottom:18px;margin-bottom:20px}.brand h1{margin:0 0 6px;font-size:22px;letter-spacing:1px}.brand p{margin:2px 0;color:#475569;font-size:13px}.doc{border:2px solid #0f172a;border-radius:8px;padding:12px 16px;text-align:center}.doc small{display:block;font-size:11px;font-weight:700;color:#0369a1;margin-bottom:4px}.doc strong{display:block;font-size:18px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;font-size:13px}.meta div{background:#f8fafc;border:1px solid #e2e8f0;padding:10px 12px;border-radius:6px}.meta span{display:block;font-size:11px;color:#64748b;font-weight:700;margin-bottom:3px}table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px}th,td{padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:left}th{background:#0f172a;color:#fff}.totals{margin-left:auto;max-width:300px;font-size:13px}.totals div{display:flex;justify-content:space-between;padding:5px 0}.grand{border-top:2px solid #0f172a;margin-top:6px;padding-top:10px;font-size:17px;font-weight:800}.foot{margin-top:22px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:11px;color:#64748b;text-align:center}</style></head>
<body><div class="sheet"><div class="top"><div class="brand"><h1>◆ ${commerce.escapeHtml(siteC.empresa)}</h1><p>RUC: ${commerce.escapeHtml(siteC.ruc)} · ${commerce.escapeHtml(siteC.direccion)}</p><p>${commerce.escapeHtml(siteC.correo)} · ${commerce.escapeHtml(siteC.telefono)}</p></div><div class="doc"><small>${docTitle}</small><strong>${commerce.escapeHtml(order.id)}</strong><span style="font-size:11px;color:#475569">${commerce.escapeHtml(dateStr)}</span></div></div>
<div class="meta"><div><span>CLIENTE Y ENTREGA</span>${commerce.escapeHtml(s.name || '')}<br>${commerce.escapeHtml(addr)}<br>${commerce.escapeHtml(s.phone || '')} · ${commerce.escapeHtml(s.email || '')}</div><div><span>COMPROBANTE Y PAGO</span>${commerce.escapeHtml(invLine)}<br>Método: ${commerce.escapeHtml(order.paymentLabel || '')}<br>${commerce.escapeHtml(order.paymentDetail || '')}</div></div>
<table><thead><tr><th>SKU</th><th>Descripción</th><th style="text-align:right">Cant.</th><th style="text-align:right">P. Unit.</th><th style="text-align:right">Importe</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals"><div><span>Op. Gravada (Base)</span><strong>${commerce.formatMoney(base)}</strong></div><div><span>IGV (18% incluido)</span><strong>${commerce.formatMoney(igv)}</strong></div>${order.discount > 0 ? `<div><span>Descuento (${commerce.escapeHtml(order.coupon || '')})</span><strong>− ${commerce.formatMoney(order.discount)}</strong></div>` : ''}<div><span>Envío</span><strong>${order.shippingCost ? commerce.formatMoney(order.shippingCost) : 'Gratis'}</strong></div><div class="grand"><span>TOTAL</span><span>${commerce.formatMoney(order.total)}</span></div></div>
<div class="foot">Constancia comercial generada por Vigilix. El comprobante electrónico SUNAT (Boleta o Factura) será enviado a tu correo al validar el pago y despacho.</div></div></body></html>`;
    }

    // === PASO 4: CONFIRMACIÓN / GRACIAS ===
    function initThanksPage() {
        const order = commerce.getLastOrder();
        const success = document.getElementById('success');
        const missing = document.getElementById('missing');

        if (!order) {
            missing.classList.remove('hidden');
            return;
        }

        success.classList.remove('hidden');
        document.getElementById('order-id').textContent = order.id;
        document.getElementById('order-total').textContent = commerce.formatMoney(order.total);

        const dateEl = document.getElementById('order-date');
        if (dateEl) dateEl.textContent = new Date(order.createdAt || Date.now()).toLocaleString('es-PE');

        const inv = order.invoice || { type: 'boleta', docNumber: '', businessName: '' };
        const docTitleEl = document.getElementById('order-doc-title');
        const invoiceInfoEl = document.getElementById('order-invoice-info');
        if (docTitleEl) {
            docTitleEl.textContent = inv.type === 'factura'
                ? 'CONSTANCIA DE PEDIDO · FACTURA'
                : 'CONSTANCIA DE PEDIDO · BOLETA';
        }
        if (invoiceInfoEl) {
            invoiceInfoEl.textContent = inv.type === 'factura'
                ? `Factura · RUC ${inv.docNumber} (${inv.businessName})`
                : `Boleta de Venta${inv.docNumber ? ` · DNI ${inv.docNumber}` : ''}`;
        }

        const methodEl = document.getElementById('order-payment-method');
        const detailEl = document.getElementById('order-payment-detail');
        const statusEl = document.getElementById('order-status');
        const itemsEl = document.getElementById('order-items-list');
        const shippingEl = document.getElementById('order-shipping-info');
        const nextStepEl = document.getElementById('order-next-step');

        const meta = commerce.PAYMENT_METHODS[order.paymentMethod] || commerce.PAYMENT_METHODS['cash-on-delivery'];
        if (methodEl) methodEl.textContent = order.paymentLabel || meta.label;
        if (detailEl) detailEl.textContent = order.paymentDetail || meta.description;
        if (statusEl) {
            statusEl.textContent = order.statusLabel || meta.statusLabel;
            statusEl.style.color = meta.statusColor;
        }

        if (itemsEl && Array.isArray(order.items)) {
            itemsEl.innerHTML = order.items.map(item => `
                <tr>
                    <td><code>${commerce.escapeHtml(item.sku)}</code></td>
                    <td>${commerce.escapeHtml(item.shortName || item.name)}</td>
                    <td class="num">${item.quantity}</td>
                    <td class="num">${commerce.formatMoney(item.price)}</td>
                    <td class="num"><strong>${commerce.formatMoney(item.subtotal)}</strong></td>
                </tr>
            `).join('');
        }

        const netItems = Math.max(0, (order.subtotal || 0) - (order.discount || 0));
        const base = netItems / 1.18;
        const igv = netItems - base;
        const baseEl = document.getElementById('order-base');
        const igvEl = document.getElementById('order-igv');
        const discLine = document.getElementById('order-discount-line');
        const discEl = document.getElementById('order-discount');
        const shipCostEl = document.getElementById('order-shipping-cost');

        if (baseEl) baseEl.textContent = commerce.formatMoney(base);
        if (igvEl) igvEl.textContent = commerce.formatMoney(igv);
        if (discLine && discEl && order.discount > 0) {
            discLine.classList.remove('hidden');
            discEl.textContent = `− ${commerce.formatMoney(order.discount)}`;
        }
        if (shipCostEl) shipCostEl.textContent = order.shippingCost ? commerce.formatMoney(order.shippingCost) : 'Gratis';

        if (shippingEl && order.shipping) {
            const s = order.shipping;
            const addr = s.deliveryMethod === 'pickup'
                ? 'Recojo coordinado'
                : `${s.address}, ${s.district}${s.reference ? ` — Ref.: ${s.reference}` : ''}`;
            shippingEl.textContent = `${s.name} · ${addr} · ${s.phone}`;
        }

        const statusColors = {
            paid: '#34d399',
            preparing: '#38bdf8',
            shipped: '#a78bfa',
            delivered: '#22c55e',
            cancelled: '#fb7185',
            'pending-confirmation': '#fbbf24'
        };

        const syncBadge = document.getElementById('order-sync-badge');
        if (syncBadge) {
            syncBadge.classList.remove('hidden');
            if (order.serverSaved) {
                syncBadge.className = 'sync-badge';
                syncBadge.textContent = '✓ Pedido confirmado en servidor MySQL · Estado sincronizado con administración';
            } else {
                syncBadge.className = 'sync-badge local';
                syncBadge.textContent = '⚡ Modo demostración local (sin servidor PHP/MySQL activo)';
            }
        }

        const applyStatusUI = (st) => {
            if (!statusEl) return;
            statusEl.textContent = commerce.statusLabelFor(st, order.paymentMethod);
            statusEl.style.color = statusColors[st] || meta.statusColor;
        };
        applyStatusUI(order.status);

        // Sincronizar estado en tiempo real desde MySQL (para que cliente y admin vean siempre exactamente lo mismo)
        fetch(`../api/catalogo.php?action=track&codigo=${encodeURIComponent(order.id)}`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data && data.ok && data.order && data.order.estado) {
                    applyStatusUI(data.order.estado);
                    if (syncBadge) {
                        syncBadge.className = 'sync-badge';
                        syncBadge.textContent = '✓ Pedido verificado en vivo en MySQL · Mismo estado que el panel de administración';
                    }
                }
            })
            .catch(() => {});

        if (nextStepEl) {
            if (order.status === 'paid') {
                nextStepEl.innerHTML = '<strong>Pago confirmado:</strong> tu pedido ya ingresó a despacho y el inventario fue actualizado. Puedes seguir su progreso en vivo desde <strong>Rastrear pedido</strong>.';
            } else if (order.paymentMethod === 'cash-on-delivery') {
                nextStepEl.innerHTML = `<strong>Entrega por coordinar (Contraentrega):</strong> nuestro equipo se comunicará contigo para agendar tu entrega (${commerce.escapeHtml(commerce.shippingMethodLabel(order.shipping && order.shipping.deliveryMethod))}) por un total de <strong>${commerce.formatMoney(order.total)}</strong>.`;
            } else if (order.paymentMethod === 'yape' || order.paymentMethod === 'plin') {
                nextStepEl.innerHTML = `<strong>Pendiente de validación (${commerce.escapeHtml(order.paymentLabel)}):</strong> verificaremos tu operación y actualizaremos el estado desde el panel de administración.`;
            }
        }

        const downloadBtn = document.getElementById('download-receipt-btn');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', () => {
                const html = buildDownloadableReceiptHtml(order);
                const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `Comprobante-${order.id}.html`;
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: 'comprobante_pedido',
                    accion_herramienta: 'descargar'
                });
            });
        }

        const printBtn = document.getElementById('print-receipt-btn');
        if (printBtn) {
            printBtn.addEventListener('click', () => {
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: 'comprobante_pedido',
                    accion_herramienta: 'imprimir_pdf'
                });
                window.print();
            });
        }

        const trackBtn = document.getElementById('order-track-btn');
        if (trackBtn) {
            trackBtn.href = `../rastreo.html?codigo=${encodeURIComponent(order.id)}`;
        }

        const waBtn = document.getElementById('order-whatsapp-btn');
        if (waBtn) {
            const lines = (order.items || []).map(i => `• ${i.quantity}x ${i.shortName || i.name} (${commerce.formatMoney(i.subtotal)})`).join('\n');
            const trackUrl = new URL(`../rastreo.html?codigo=${encodeURIComponent(order.id)}`, window.location.href).href;
            const msg = [
                `Comprobante de pedido Vigilix — ${order.id}`,
                lines,
                `Total: ${commerce.formatMoney(order.total)}`,
                `Pago: ${order.paymentLabel}${order.paymentDetail ? ` (${order.paymentDetail})` : ''}`,
                order.shipping ? `Entrega: ${order.shipping.name} · ${order.shipping.deliveryLabel || ''}` : '',
                `Seguimiento: ${trackUrl}`
            ].filter(Boolean).join('\n');
            waBtn.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
            waBtn.addEventListener('click', () => {
                commerce.trackEvent('contacto_whatsapp', {
                    ubicacion: 'compartir_comprobante',
                    sku: '',
                    numero_pedido: order.id
                });
            });
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const page = document.body.dataset.checkoutPage;
        if (page === 'envio') initShippingPage();
        else if (page === 'pago') initPaymentPage();
        else if (page === 'gracias') initThanksPage();
    });
})();
