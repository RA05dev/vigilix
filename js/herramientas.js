(function () {
    'use strict';

    const commerce = window.VigilixCommerce;
    const ui = window.VigilixUI;
    const compareSkus = [];

    function ensureModalShell() {
        let overlay = document.getElementById('vx-tool-modal');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'vx-tool-modal';
        overlay.className = 'vx-modal-backdrop';
        overlay.innerHTML = `
            <div class="vx-modal" role="dialog" aria-modal="true" aria-labelledby="vx-modal-title">
                <div class="vx-modal-header">
                    <h3 id="vx-modal-title"></h3>
                    <button type="button" class="vx-modal-close" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div id="vx-modal-body" class="vx-modal-body"></div>
            </div>
        `;

        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('.vx-modal-close')) closeModal();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closeModal();
        });

        document.body.appendChild(overlay);
        return overlay;
    }

    function openModal(titleHtml, bodyHtml) {
        const overlay = ensureModalShell();
        document.getElementById('vx-modal-title').innerHTML = titleHtml;
        document.getElementById('vx-modal-body').innerHTML = bodyHtml;
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        const overlay = document.getElementById('vx-tool-modal');
        if (overlay) overlay.classList.remove('open');
        document.body.style.overflow = '';
    }

    // === 1. CALCULADORA INTERACTIVA DE STORAGE & ANCHO DE BANDA CCTV ===
    function openStorageCalc() {
        commerce.trackEvent('usar_herramienta', {
            nombre_herramienta: 'calculadora_storage',
            accion_herramienta: 'abrir'
        });
        openModal(
            '<i class="fa-solid fa-hard-drive"></i> Calculadora de Storage CCTV & Ancho de Banda',
            `
            <p class="tool-modal-lead">Dimensiona la capacidad de disco duro y ancho de banda para tu proyecto IP y agrega el hardware recomendado en un clic.</p>
            <div class="calc-grid">
                <div class="calc-field">
                    <label for="calc-cams">Cantidad de cámaras</label>
                    <input id="calc-cams" type="number" min="1" max="64" value="8">
                </div>
                <div class="calc-field">
                    <label for="calc-res">Resolución</label>
                    <select id="calc-res">
                        <option value="2">2 MP (1080p)</option>
                        <option value="4" selected>4 MP (2K Pro)</option>
                        <option value="8">8 MP (4K UHD)</option>
                    </select>
                </div>
                <div class="calc-field">
                    <label for="calc-codec">Compresión de video</label>
                    <select id="calc-codec">
                        <option value="h265plus" selected>H.265+ (Ahorro óptimo)</option>
                        <option value="h265">H.265 Estándar</option>
                        <option value="h264">H.264 Clásico</option>
                    </select>
                </div>
                <div class="calc-field">
                    <label for="calc-days">Días de retención</label>
                    <select id="calc-days">
                        <option value="7">7 días</option>
                        <option value="15">15 días</option>
                        <option value="30" selected>30 días (Estándar B2B)</option>
                        <option value="60">60 días</option>
                    </select>
                </div>
                <div class="calc-field">
                    <label for="calc-hours">Horas de grabación / día</label>
                    <select id="calc-hours">
                        <option value="24" selected>24 horas (Continuo)</option>
                        <option value="12">12 horas (Por movimiento)</option>
                    </select>
                </div>
            </div>

            <div class="calc-results" id="storage-calc-results"></div>
            `
        );

        const inputs = ['calc-cams', 'calc-res', 'calc-codec', 'calc-days', 'calc-hours'];
        function compute() {
            const cams = Math.max(1, Math.min(64, Number(document.getElementById('calc-cams').value) || 1));
            const res = Number(document.getElementById('calc-res').value);
            const codec = document.getElementById('calc-codec').value;
            const days = Number(document.getElementById('calc-days').value);
            const hours = Number(document.getElementById('calc-hours').value);

            // Bitrate referencial por cámara en Mbps (15-20 fps)
            const baseMbps = { 2: 2.0, 4: 3.5, 8: 6.5 }[res] || 3.5;
            const codecFactor = { h265plus: 0.48, h265: 0.7, h264: 1.0 }[codec] || 0.5;
            const mbpsPerCam = baseMbps * codecFactor;
            const totalMbps = mbpsPerCam * cams;

            // GB por día = Mbps * 3600 * hours / 8 / 1024
            const totalTb = (totalMbps * 3600 * hours * days) / 8 / 1024 / 1024;
            const disks8Tb = Math.max(1, Math.ceil(totalTb / 7.2)); // 7.2 TB útiles por disco de 8TB
            const nvrSku = cams <= 8 ? 'HKV-7608NXI-K2' : 'HKV-7732NI-K4';
            const nvr = commerce.PRODUCTS[nvrSku];
            const hdd = commerce.PRODUCTS['WDP-80PURZ'];

            document.getElementById('storage-calc-results').innerHTML = `
                <div class="calc-kpi-grid">
                    <div class="calc-kpi"><span>Almacenamiento requerido</span><strong>${totalTb.toFixed(2)} TB</strong></div>
                    <div class="calc-kpi"><span>Ancho de banda total</span><strong>${totalMbps.toFixed(1)} Mbps</strong></div>
                    <div class="calc-kpi"><span>Discos WD Purple 8TB</span><strong>${disks8Tb} ${disks8Tb === 1 ? 'unidad' : 'unidades'}</strong></div>
                </div>
                <div class="calc-reco-box">
                    <div>
                        <small>HARDWARE RECOMENDADO PARA ${cams} CÁMARAS</small>
                        <strong>${disks8Tb}× ${commerce.escapeHtml(hdd.shortName)} + 1× ${commerce.escapeHtml(nvr.shortName)}</strong>
                        <span>Total estimado: ${commerce.formatMoney(hdd.price * disks8Tb + nvr.price)}</span>
                    </div>
                    <button type="button" class="btn-primary calc-add-btn" id="btn-add-storage-reco">
                        <i class="fa-solid fa-cart-plus"></i> Agregar al carrito
                    </button>
                </div>
            `;

            document.getElementById('btn-add-storage-reco').addEventListener('click', () => {
                commerce.addItem('WDP-80PURZ', disks8Tb);
                commerce.addItem(nvrSku, 1);
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: 'calculadora_storage',
                    accion_herramienta: 'agregar_recomendacion'
                });
                ui.updateCartCounters(true);
                closeModal();
                ui.showToast('Hardware agregado', `Se añadieron ${disks8Tb}× WD Purple 8TB y ${nvr.shortName} a tu carrito.`, {
                    actionLabel: 'Ver carrito rápido',
                    onAction: () => ui.openCartDrawer()
                });
            });
        }

        inputs.forEach(id => document.getElementById(id).addEventListener('input', compute));
        compute();
    }

    // === 2. CALCULADORA DE BATERÍAS INCENDIO NFPA 72 ===
    function openNfpaCalc() {
        commerce.trackEvent('usar_herramienta', {
            nombre_herramienta: 'calculadora_nfpa',
            accion_herramienta: 'abrir'
        });
        openModal(
            '<i class="fa-solid fa-car-battery"></i> Calculadora de Baterías Incendio (NFPA 72)',
            `
            <p class="tool-modal-lead">Estima el banco de baterías de 24 VDC (2×12V en serie) cumpliendo el factor de seguridad del 20% según norma NFPA 72.</p>
            <div class="calc-grid">
                <div class="calc-field">
                    <label for="nfpa-devices">Detectores / Módulos en lazo</label>
                    <input id="nfpa-devices" type="number" min="5" max="250" value="35">
                </div>
                <div class="calc-field">
                    <label for="nfpa-strobes">Sirenas estroboscópicas</label>
                    <input id="nfpa-strobes" type="number" min="1" max="50" value="6">
                </div>
                <div class="calc-field">
                    <label for="nfpa-standby">Respaldo Standby (horas)</label>
                    <select id="nfpa-standby">
                        <option value="24" selected>24 horas (Estándar NFPA 72)</option>
                        <option value="60">60 horas (Alta criticidad)</option>
                    </select>
                </div>
                <div class="calc-field">
                    <label for="nfpa-alarm">Tiempo en alarma (min)</label>
                    <select id="nfpa-alarm">
                        <option value="5" selected>5 minutos (Estándar)</option>
                        <option value="15">15 minutos (Evacuación voz)</option>
                    </select>
                </div>
            </div>
            <div class="calc-results" id="nfpa-calc-results"></div>
            `
        );

        const ids = ['nfpa-devices', 'nfpa-strobes', 'nfpa-standby', 'nfpa-alarm'];
        function compute() {
            const devices = Math.max(1, Number(document.getElementById('nfpa-devices').value) || 1);
            const strobes = Math.max(1, Number(document.getElementById('nfpa-strobes').value) || 1);
            const standbyH = Number(document.getElementById('nfpa-standby').value);
            const alarmMin = Number(document.getElementById('nfpa-alarm').value);

            // Corrientes típicas en Amperios (panel base 0.14A + 0.0005A por dispositivo)
            const standbyAmps = 0.14 + devices * 0.0005;
            const alarmAmps = 0.25 + devices * 0.002 + strobes * 0.12;
            const ahRaw = (standbyAmps * standbyH) + (alarmAmps * (alarmMin / 60));
            const ahRequired = ahRaw * 1.2; // 20% margen NFPA 72
            const commercialSizes = [7, 12, 18, 26, 33, 40, 55];
            const suggestedAh = commercialSizes.find(size => size >= ahRequired) || Math.ceil(ahRequired);
            const panelSku = devices <= 50 ? 'HON-ES50X' : 'SMP-4007ES-HYB';
            const panel = commerce.PRODUCTS[panelSku];

            document.getElementById('nfpa-calc-results').innerHTML = `
                <div class="calc-kpi-grid">
                    <div class="calc-kpi"><span>Capacidad NFPA (+20%)</span><strong>${ahRequired.toFixed(2)} Ah</strong></div>
                    <div class="calc-kpi"><span>Batería comercial 24V</span><strong>2× 12V ${suggestedAh}Ah</strong></div>
                    <div class="calc-kpi"><span>Panel sugerido</span><strong>${devices <= 50 ? 'ES-50X' : 'Simplex 4007ES'}</strong></div>
                </div>
                <div class="calc-reco-box">
                    <div>
                        <small>PANEL COMPATIBLE PARA ${devices} DISPOSITIVOS</small>
                        <strong>${commerce.escapeHtml(panel.name)}</strong>
                        <span>Precio online: ${commerce.formatMoney(panel.price)}</span>
                    </div>
                    <button type="button" class="btn-primary calc-add-btn" id="btn-add-nfpa-panel">
                        <i class="fa-solid fa-cart-plus"></i> Agregar panel
                    </button>
                </div>
            `;

            document.getElementById('btn-add-nfpa-panel').addEventListener('click', () => {
                commerce.addItem(panelSku, 1);
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: 'calculadora_nfpa',
                    accion_herramienta: 'agregar_recomendacion'
                });
                ui.updateCartCounters(true);
                closeModal();
                ui.showToast('Panel agregado', `<strong>${panel.shortName}</strong> se agregó a tu carrito.`);
            });
        }

        ids.forEach(id => document.getElementById(id).addEventListener('input', compute));
        compute();
    }

    // === 3. ARMADOR DE KITS COMPATIBLES MULTI-VERTICAL (CCTV, INCENDIO, INTRUSIÓN, REDES, ACCESO) ===
    function openKitBuilder(initialTab = 'cctv') {
        const validTabs = ['cctv', 'incendio', 'intrusion', 'redes', 'acceso'];
        let currentTab = validTabs.includes(initialTab) ? initialTab : 'cctv';

        commerce.trackEvent('usar_herramienta', {
            nombre_herramienta: 'armador_kits_compatibles',
            accion_herramienta: `abrir_${currentTab}`
        });

        openModal(
            '<i class="fa-solid fa-cubes"></i> Configurador de Kits Compatibles Vigilix',
            `
            <p class="tool-modal-lead">Arma soluciones técnicas verificadas por vertical. Validamos compatibilidad de puertos, zonas, energía y normativa antes de llevar tu kit al carrito o a cotización B2B.</p>
            <div class="kit-tabs" role="tablist">
                <button type="button" class="kit-tab-btn" data-kit-tab="cctv"><i class="fa-solid fa-video"></i> CCTV IP</button>
                <button type="button" class="kit-tab-btn" data-kit-tab="incendio"><i class="fa-solid fa-fire-extinguisher"></i> Incendio</button>
                <button type="button" class="kit-tab-btn" data-kit-tab="intrusion"><i class="fa-solid fa-shield-halved"></i> Intrusión</button>
                <button type="button" class="kit-tab-btn" data-kit-tab="redes"><i class="fa-solid fa-network-wired"></i> Redes PoE</button>
                <button type="button" class="kit-tab-btn" data-kit-tab="acceso"><i class="fa-solid fa-fingerprint"></i> Acceso</button>
            </div>
            <div id="kit-tab-content"></div>
            <div class="calc-results" id="kit-summary"></div>
            `
        );

        const tabMeta = {
            cctv: { label: 'Kit CCTV IP / PoE', solution: 'Videovigilancia IP / CCTV', toolName: 'armador_kit_cctv' },
            incendio: { label: 'Kit Detección de Incendio NFPA 72', solution: 'Detección de Incendios (NFPA 72)', toolName: 'armador_kit_incendio' },
            intrusion: { label: 'Kit Intrusión & Alarma Antirrobo', solution: 'Intrusión y Alarmas Antirrobo', toolName: 'armador_kit_intrusion' },
            redes: { label: 'Kit Redes & Conectividad Empresarial', solution: 'Redes, PoE y Energía (UPS)', toolName: 'armador_kit_redes' },
            acceso: { label: 'Kit Control de Acceso Biométrico', solution: 'Control de Acceso Biométrico', toolName: 'armador_kit_acceso' }
        };

        function renderTabFields(tab) {
            const box = document.getElementById('kit-tab-content');
            if (!box) return;

            if (tab === 'cctv') {
                box.innerHTML = `
                    <div class="kit-builder-grid">
                        <div class="calc-field">
                            <label for="kit-nvr">1. Grabador NVR PoE</label>
                            <select id="kit-nvr">
                                <option value="HKV-7608NXI-K2">NVR AcuSense 8 Canales / 8 PoE — S/ 420.00</option>
                                <option value="HKV-7732NI-K4">NVR Hikvision 32 Canales / 16 PoE — S/ 650.00</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="kit-cam">2. Modelo de cámara IP</label>
                            <select id="kit-cam">
                                <option value="HKV-BULLET-4MP">Bullet IP 4MP IR AcuSense — S/ 290.00 c/u</option>
                                <option value="HKV-DOMO-COLORVU">Domo IP 4MP ColorVu 24/7 — S/ 310.00 c/u</option>
                                <option value="HKV-DS2DE7A432">Domo PTZ 4MP Zoom 32X — S/ 540.00 c/u</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="kit-cam-qty">3. Cantidad de cámaras</label>
                            <input id="kit-cam-qty" type="number" min="1" max="16" value="4">
                        </div>
                        <div class="calc-field">
                            <label for="kit-hdd">4. Almacenamiento 24/7</label>
                            <select id="kit-hdd">
                                <option value="WDP-80PURZ" selected>Disco WD Purple 8TB — S/ 215.00</option>
                                <option value="">Sin disco duro</option>
                            </select>
                        </div>
                    </div>
                    <div class="kit-extras">
                        <label class="kit-check"><input type="checkbox" id="kit-cable" checked> Cable UTP Cat6 LSZH 305m (S/ 165.00)</label>
                        <label class="kit-check"><input type="checkbox" id="kit-rack"> Gabinete Rack Mural 9U (S/ 340.00)</label>
                        <label class="kit-check"><input type="checkbox" id="kit-ups"> UPS Online 3KVA Rack 2U (S/ 780.00)</label>
                    </div>
                `;
            } else if (tab === 'incendio') {
                box.innerHTML = `
                    <div class="kit-builder-grid">
                        <div class="calc-field">
                            <label for="fire-panel">1. Panel Contra Incendio</label>
                            <select id="fire-panel">
                                <option value="HON-ES50X">Honeywell ES-50X (hasta 50 puntos) — S/ 890.00</option>
                                <option value="SMP-4007ES-HYB">Simplex 4007ES Híbrido (250 puntos) — S/ 1,240.00</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="fire-packs">2. Packs Detectores (10 u. c/u)</label>
                            <input id="fire-packs" type="number" min="1" max="10" value="2">
                        </div>
                        <div class="calc-field">
                            <label for="fire-stations">3. Estaciones Manuales UL</label>
                            <input id="fire-stations" type="number" min="1" max="12" value="2">
                        </div>
                        <div class="calc-field">
                            <label for="fire-strobes">4. Sirenas Estroboscópicas</label>
                            <input id="fire-strobes" type="number" min="1" max="12" value="2">
                        </div>
                    </div>
                    <div class="kit-extras">
                        <label class="kit-check"><input type="checkbox" id="fire-cable" checked> Cable Contra Incendio FPLR 2×18 AWG 305m Rojo UL (S/ 320.00)</label>
                        <label class="kit-check"><input type="checkbox" id="fire-bat" checked> Banco Baterías 24V (2× 12V 7Ah AGM NFPA 72) (S/ 145.00)</label>
                        <label class="kit-check"><input type="checkbox" id="fire-bms"> Gateway BACnet / Modbus & Estación Gráfica BMS (S/ 980.00)</label>
                    </div>
                `;
            } else if (tab === 'intrusion') {
                box.innerHTML = `
                    <div class="kit-builder-grid">
                        <div class="calc-field">
                            <label for="int-panel">1. Central / Panel de Alarma</label>
                            <select id="int-panel">
                                <option value="DSC-HS2032-NK">DSC PowerSeries Neo HS2032 (Cableado/Híbrido) — S/ 385.00</option>
                                <option value="HON-VISTA48LA">Honeywell Vista-48LA (Cableado 48 zonas) — S/ 420.00</option>
                                <option value="PDX-EVO192-KIT">Paradox Digiplex EVO192 (Alta seguridad) — S/ 540.00</option>
                                <option value="AJAX-HUB2-4G">Kit Inalámbrico AJAX Hub 2 (4G + Foto) — S/ 980.00</option>
                                <option value="HKV-AXPRO-KIT">Kit Inalámbrico Hikvision AX PRO — S/ 690.00</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="int-pir-in">2. Sensores PIR 90° Interior</label>
                            <input id="int-pir-in" type="number" min="0" max="16" value="4">
                        </div>
                        <div class="calc-field">
                            <label for="int-pir-out">3. PIR Exterior Wachao (IP65)</label>
                            <input id="int-pir-out" type="number" min="0" max="8" value="2">
                        </div>
                        <div class="calc-field">
                            <label for="int-mags">4. Packs Contactos Magnéticos (4u)</label>
                            <input id="int-mags" type="number" min="0" max="6" value="1">
                        </div>
                    </div>
                    <div class="kit-extras">
                        <label class="kit-check"><input type="checkbox" id="int-keypad" checked> Teclado LCD Alfanumérico DSC HS2LCD (S/ 235.00)</label>
                        <label class="kit-check"><input type="checkbox" id="int-siren" checked> Sirena Exterior 30W 120dB + Estrobo Antitamper (S/ 125.00)</label>
                        <label class="kit-check"><input type="checkbox" id="int-comm" checked> Comunicador Dual IP + 4G LTE DSC TL280LE (S/ 490.00)</label>
                        <label class="kit-check"><input type="checkbox" id="int-mon"> Licencia Monitoreo IP/4G 1 Año SIA DC-09 (S/ 280.00)</label>
                    </div>
                `;
            } else if (tab === 'redes') {
                box.innerHTML = `
                    <div class="kit-builder-grid">
                        <div class="calc-field">
                            <label for="net-switch">1. Switch PoE+ Administrable</label>
                            <select id="net-switch">
                                <option value="UBQ-SW-POE8-150W">Switch PoE+ 8P Gigabit 150W + 2 SFP — S/ 245.00</option>
                                <option value="SW-POE24-380W">Switch PoE+ 24P Gigabit 380W L2+ — S/ 320.00</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="net-aps">2. Access Points Wi‑Fi 6 PoE+</label>
                            <input id="net-aps" type="number" min="1" max="16" value="3">
                        </div>
                        <div class="calc-field">
                            <label for="net-router">3. Router Firewall L3</label>
                            <select id="net-router">
                                <option value="MKT-RB5009-POE" selected>Router Firewall Gigabit + SFP+ 10G — S/ 890.00</option>
                                <option value="">Usar router existente del cliente</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="net-cables">4. Bobinas UTP Cat6 305m</label>
                            <input id="net-cables" type="number" min="0" max="6" value="1">
                        </div>
                    </div>
                    <div class="kit-extras">
                        <label class="kit-check"><input type="checkbox" id="net-patch" checked> Patch Panel Cat6 24P 1U + Organizador Horizontal (S/ 135.00)</label>
                        <label class="kit-check"><input type="checkbox" id="net-rack" checked> Gabinete Mural Rack 9U Puerta Vidrio (S/ 340.00)</label>
                        <label class="kit-check"><input type="checkbox" id="net-ups"> UPS Online 3KVA Rack 2U (S/ 780.00)</label>
                    </div>
                `;
            } else {
                box.innerHTML = `
                    <div class="kit-builder-grid">
                        <div class="calc-field">
                            <label for="acc-term">1. Terminal Biométrico</label>
                            <select id="acc-term">
                                <option value="HKV-K1T671M">Hikvision Facial + Huella DS-K1T671M — S/ 345.00</option>
                                <option value="ZKT-SPEEDFACE-V5L">ZKTeco Facial + Palma + RFID V5L — S/ 460.00</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="acc-doors">2. Cantidad de puertas</label>
                            <input id="acc-doors" type="number" min="1" max="16" value="2">
                        </div>
                        <div class="calc-field">
                            <label for="acc-lock">3. Kit Cerradura Magnética</label>
                            <select id="acc-lock">
                                <option value="HKV-MAGLOCK-600" selected>Incluir 1× Kit Maglock 600 lbs por puerta (S/ 195.00)</option>
                                <option value="">Solo terminales (sin cerradura)</option>
                            </select>
                        </div>
                        <div class="calc-field">
                            <label for="acc-cards">4. Packs 50 Tarjetas + Fuente 12V</label>
                            <input id="acc-cards" type="number" min="0" max="10" value="1">
                        </div>
                    </div>
                    <div class="kit-extras">
                        <label class="kit-check"><input type="checkbox" id="acc-alarm"> Complementar con Kit Alarma Inteligente Wi‑Fi/GSM (S/ 249.00)</label>
                        <label class="kit-check"><input type="checkbox" id="acc-lic"> Licencia Control de Acceso & Asistencia hasta 16 puertas (S/ 490.00)</label>
                    </div>
                `;
            }

            box.querySelectorAll('input, select').forEach(el => {
                el.addEventListener('change', updateKit);
                el.addEventListener('input', updateKit);
            });
            updateKit();
        }

        function buildCurrentKit() {
            const items = [];
            const notes = [];
            let hasWarn = false;

            if (currentTab === 'cctv') {
                const nvrSku = document.getElementById('kit-nvr').value;
                const camSku = document.getElementById('kit-cam').value;
                const camQty = Math.max(1, Math.min(16, Number(document.getElementById('kit-cam-qty').value) || 1));
                const hddSku = document.getElementById('kit-hdd').value;
                items.push({ sku: nvrSku, qty: 1 }, { sku: camSku, qty: camQty });
                if (hddSku) items.push({ sku: hddSku, qty: 1 });
                if (document.getElementById('kit-cable').checked) items.push({ sku: 'CAB-CAT6-LSZH', qty: 1 });
                if (document.getElementById('kit-rack').checked) items.push({ sku: 'RACK-WALL-9U', qty: 1 });
                if (document.getElementById('kit-ups').checked) items.push({ sku: 'PWR-UPS3KVA-RT', qty: 1 });

                const maxCh = nvrSku === 'HKV-7608NXI-K2' ? 8 : 16;
                if (camQty > maxCh) {
                    hasWarn = true;
                    notes.push(`Has elegido ${camQty} cámaras, pero el NVR seleccionado tiene ${maxCh} puertos PoE directos. Cambia al NVR de 32 canales (16 PoE) para conexión directa.`);
                } else {
                    notes.push(`Puertos PoE verificados: ${camQty}/${maxCh} canales disponibles en el NVR.`);
                }
                if (!hddSku) {
                    hasWarn = true;
                    notes.push('Sin disco duro incluido: recuerda que el NVR requiere un HDD WD Purple para almacenar grabaciones.');
                } else {
                    notes.push('Almacenamiento 24/7 WD Purple 8TB compatible con grabación H.265+.');
                }
            } else if (currentTab === 'incendio') {
                const panelSku = document.getElementById('fire-panel').value;
                const packs = Math.max(1, Math.min(10, Number(document.getElementById('fire-packs').value) || 1));
                const stations = Math.max(1, Math.min(12, Number(document.getElementById('fire-stations').value) || 1));
                const strobes = Math.max(1, Math.min(12, Number(document.getElementById('fire-strobes').value) || 1));
                items.push({ sku: panelSku, qty: 1 }, { sku: 'SYS-2W-B', qty: packs }, { sku: 'NOT-BG12LX', qty: stations }, { sku: 'SYS-P2RL-STR', qty: strobes });
                const hasCable = document.getElementById('fire-cable').checked;
                const hasBat = document.getElementById('fire-bat').checked;
                if (hasCable) items.push({ sku: 'FPLR-18AWG-305', qty: 1 });
                if (hasBat) items.push({ sku: 'BAT-12V-7AH-PAR', qty: 1 });
                if (document.getElementById('fire-bms').checked) items.push({ sku: 'LIC-BMS-FIRE-GW', qty: 1 });

                const totalPoints = packs * 10 + stations;
                const maxPoints = panelSku === 'HON-ES50X' ? 50 : 250;
                if (totalPoints > maxPoints) {
                    hasWarn = true;
                    notes.push(`Tu proyecto suma ${totalPoints} dispositivos y supera el límite de ${maxPoints} puntos del panel ES-50X. Selecciona el Simplex 4007ES.`);
                } else {
                    notes.push(`Capacidad de lazo verificada: ${totalPoints}/${maxPoints} puntos direccionables + ${strobes} sirenas NAC.`);
                }
                if (!hasBat) {
                    hasWarn = true;
                    notes.push('Norma NFPA 72 exige banco de baterías 24V (2× 12V) para respaldo de 24h en espera.');
                } else {
                    notes.push('Respaldo 24 VDC NFPA 72 y cableado antiflama compatibles con inspección INDECI.');
                }
            } else if (currentTab === 'intrusion') {
                const panelSku = document.getElementById('int-panel').value;
                const isWirelessKit = panelSku === 'AJAX-HUB2-4G' || panelSku === 'HKV-AXPRO-KIT';
                const pirIn = Math.max(0, Math.min(16, Number(document.getElementById('int-pir-in').value) || 0));
                const pirOut = Math.max(0, Math.min(8, Number(document.getElementById('int-pir-out').value) || 0));
                const magPacks = Math.max(0, Math.min(6, Number(document.getElementById('int-mags').value) || 0));
                items.push({ sku: panelSku, qty: 1 });
                if (pirIn > 0) items.push({ sku: isWirelessKit ? 'AJAX-MOTION-WL' : 'DSC-LC100-PIR', qty: pirIn });
                if (pirOut > 0) items.push({ sku: 'PDX-DG85-EXT', qty: pirOut });
                if (magPacks > 0) items.push({ sku: 'HON-7939WG-CM', qty: magPacks });
                const hasKeypad = document.getElementById('int-keypad').checked;
                const hasSiren = document.getElementById('int-siren').checked;
                const hasComm = document.getElementById('int-comm').checked;
                const hasMon = document.getElementById('int-mon').checked;
                if (hasKeypad && !isWirelessKit) items.push({ sku: 'DSC-HS2LCD-KP', qty: 1 });
                if (hasSiren) items.push({ sku: 'DSC-SIR-30W-EXT', qty: 1 });
                if (hasComm && !isWirelessKit) items.push({ sku: 'DSC-TL280LE-COM', qty: 1 });
                if (hasMon) items.push({ sku: isWirelessKit && panelSku === 'AJAX-HUB2-4G' ? 'LIC-AJAX-PRO-MON' : 'LIC-ALARM-MON-1A', qty: 1 });

                const totalZones = pirIn + pirOut + magPacks * 4;
                notes.push(`Sistema ${isWirelessKit ? 'Inalámbrico 4G/App' : 'Cableado/Híbrido'} con ${totalZones} puntos de protección perimetral e interior.`);
                if (!isWirelessKit && !hasKeypad) {
                    hasWarn = true;
                    notes.push('Un panel cableado DSC/Honeywell/Paradox requiere al menos 1 teclado LCD para programación y armado.');
                } else {
                    notes.push(hasComm || isWirelessKit ? 'Reporte a central de monitoreo IP/4G (SIA DC-09) y aviso móvil habilitados.' : 'Recomendación: añade el comunicador IP/4G para respaldo ante corte de línea.');
                }
            } else if (currentTab === 'redes') {
                const swSku = document.getElementById('net-switch').value;
                const aps = Math.max(1, Math.min(16, Number(document.getElementById('net-aps').value) || 1));
                const routerSku = document.getElementById('net-router').value;
                const cables = Math.max(0, Math.min(6, Number(document.getElementById('net-cables').value) || 0));
                items.push({ sku: swSku, qty: 1 }, { sku: 'UBQ-U6-PRO', qty: aps });
                if (routerSku) items.push({ sku: routerSku, qty: 1 });
                if (cables > 0) items.push({ sku: 'CAB-CAT6-LSZH', qty: cables });
                if (document.getElementById('net-patch').checked) items.push({ sku: 'NET-PATCH24-CAT6', qty: 1 });
                if (document.getElementById('net-rack').checked) items.push({ sku: 'RACK-WALL-9U', qty: 1 });
                if (document.getElementById('net-ups').checked) items.push({ sku: 'PWR-UPS3KVA-RT', qty: 1 });

                const maxPorts = swSku === 'UBQ-SW-POE8-150W' ? 8 : 24;
                const budgetW = swSku === 'UBQ-SW-POE8-150W' ? 150 : 380;
                const usedW = aps * 13;
                if (aps > maxPorts) {
                    hasWarn = true;
                    notes.push(`Has elegido ${aps} Access Points y el switch seleccionado solo tiene ${maxPorts} puertos PoE+. Cambia al Switch de 24 puertos.`);
                } else {
                    notes.push(`Presupuesto PoE+ verificado: ${aps}/${maxPorts} puertos usados · consumo estimado ${usedW}W / ${budgetW}W.`);
                }
                notes.push('Estándar Gigabit + Wi‑Fi 6 802.11ax con VLAN y gestión centralizada.');
            } else {
                const termSku = document.getElementById('acc-term').value;
                const doors = Math.max(1, Math.min(16, Number(document.getElementById('acc-doors').value) || 1));
                const lockSku = document.getElementById('acc-lock').value;
                const cards = Math.max(0, Math.min(10, Number(document.getElementById('acc-cards').value) || 0));
                items.push({ sku: termSku, qty: doors });
                if (lockSku) items.push({ sku: lockSku, qty: doors });
                if (cards > 0) items.push({ sku: 'ACC-PROX-PACK50', qty: cards });
                if (document.getElementById('acc-alarm').checked) items.push({ sku: 'VGX-ALARM-KIT', qty: 1 });
                if (document.getElementById('acc-lic').checked) items.push({ sku: 'LIC-HC-ACS-16D', qty: 1 });

                notes.push(`Arquitectura verificada para ${doors} ${doors === 1 ? 'puerta' : 'puertas'} con biometría facial/RFID.`);
                if (cards === 0 && lockSku) {
                    hasWarn = true;
                    notes.push('Sugerencia: agrega al menos 1 pack con fuente 12V 5A para alimentar las cerraduras electromagnéticas.');
                } else {
                    notes.push('Alimentación 12V, cerraduras 600 lbs y credenciales Mifare 100% compatibles.');
                }
            }

            return { items: items.filter(e => commerce.PRODUCTS[e.sku]), notes, hasWarn };
        }

        function updateKit() {
            const { items, notes, hasWarn } = buildCurrentKit();
            const total = items.reduce((sum, entry) => sum + commerce.PRODUCTS[entry.sku].price * entry.qty, 0);
            const withCoupon = total * 0.9;
            const totalUnits = items.reduce((sum, entry) => sum + entry.qty, 0);
            const meta = tabMeta[currentTab];

            const pills = items.map(entry => {
                const p = commerce.PRODUCTS[entry.sku];
                const fb = p.fallbackImage ? ` data-fb="${commerce.escapeHtml(p.fallbackImage)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}"` : '';
                return `
                    <a class="kit-thumb-card" href="producto.html?sku=${encodeURIComponent(p.sku)}" target="_blank" title="Ver ficha técnica de ${commerce.escapeHtml(p.name)}">
                        <div class="kit-thumb-img">
                            <img src="${commerce.escapeHtml(p.image)}" alt="${commerce.escapeHtml(p.shortName || p.name)}"${fb}>
                            <span class="kit-thumb-qty">${entry.qty}×</span>
                        </div>
                        <div class="kit-thumb-info">
                            <span class="kit-thumb-name">${commerce.escapeHtml(p.shortName || p.name)}</span>
                            <strong class="kit-thumb-price">${commerce.formatMoney(p.price * entry.qty)}</strong>
                        </div>
                    </a>
                `;
            }).join('');

            document.getElementById('kit-summary').innerHTML = `
                <div class="kit-compat-box ${hasWarn ? 'warn' : ''}">
                    <strong><i class="fa-solid ${hasWarn ? 'fa-triangle-exclamation' : 'fa-circle-check'}"></i> ${hasWarn ? 'Revisión técnica sugerida' : 'Compatibilidad técnica 100% verificada'}</strong>
                    ${notes.map(n => `<div>• ${commerce.escapeHtml(n)}</div>`).join('')}
                </div>
                <div class="kit-items-preview">${pills}</div>
                <div class="calc-reco-box">
                    <div>
                        <small>${commerce.escapeHtml(meta.label.toUpperCase())} (${totalUnits} EQUIPOS)</small>
                        <strong>Total: ${commerce.formatMoney(total)}</strong>
                        <span>Con cupón <strong>VIGILIX10</strong> en carrito: ${commerce.formatMoney(withCoupon)} + Envío GRATIS en Lima</span>
                    </div>
                    <div class="kit-actions-row">
                        <button type="button" class="btn-primary calc-add-btn" id="btn-add-full-kit">
                            <i class="fa-solid fa-cart-plus"></i> Agregar Kit
                        </button>
                        <button type="button" class="btn-outline calc-add-btn" id="btn-quote-full-kit">
                            <i class="fa-solid fa-file-signature"></i> Cotizar B2B
                        </button>
                    </div>
                </div>
            `;

            document.getElementById('btn-add-full-kit').addEventListener('click', () => {
                items.forEach(entry => commerce.addItem(entry.sku, entry.qty));
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: meta.toolName,
                    accion_herramienta: 'agregar_kit'
                });
                ui.updateCartCounters(true);
                closeModal();
                ui.showToast(`${meta.label} agregado`, `Se añadieron ${totalUnits} equipos compatibles al carrito.`, {
                    actionLabel: 'Ver carrito rápido',
                    onAction: () => ui.openCartDrawer()
                });
            });

            document.getElementById('btn-quote-full-kit').addEventListener('click', () => {
                const lines = items.map(e => {
                    const p = commerce.PRODUCTS[e.sku];
                    return `• ${e.qty}× [${p.sku}] ${p.name} (${commerce.formatMoney(p.price * e.qty)})`;
                }).join('\n');
                const detailsField = document.getElementById('project-details');
                const solutionField = document.getElementById('solution-type');
                const totalInput = document.getElementById('total-estimado-input');
                if (detailsField) {
                    detailsField.value = `Solicito cotización B2B formal para ${meta.label} verificado:\n${lines}\nTotal referencial web: ${commerce.formatMoney(total)}`;
                }
                if (solutionField) {
                    const matchOpt = Array.from(solutionField.options).find(o => o.value.toLowerCase().includes(currentTab) || o.text.toLowerCase().includes(currentTab));
                    if (matchOpt) solutionField.value = matchOpt.value;
                }
                if (totalInput) totalInput.value = String(total.toFixed(2));
                commerce.trackEvent('usar_herramienta', {
                    nombre_herramienta: meta.toolName,
                    accion_herramienta: 'cotizar_kit_b2b'
                });
                closeModal();
                const quoteSec = document.getElementById('cotizar');
                if (quoteSec) quoteSec.scrollIntoView({ behavior: 'smooth' });
                ui.showToast('Kit cargado en Cotización B2B', 'Completa tus datos empresariales para recibir tu código de seguimiento COT-.');
            });
        }

        document.querySelectorAll('.kit-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                currentTab = btn.dataset.kitTab;
                document.querySelectorAll('.kit-tab-btn').forEach(b => b.classList.toggle('active', b === btn));
                renderTabFields(currentTab);
            });
            btn.classList.toggle('active', btn.dataset.kitTab === currentTab);
        });

        renderTabFields(currentTab);
    }

    // === 4. COMPARADOR DE EQUIPOS (HASTA 3 LADO A LADO) ===
    function ensureCompareBar() {
        let bar = document.getElementById('vx-compare-bar');
        if (bar) return bar;
        bar = document.createElement('div');
        bar.id = 'vx-compare-bar';
        bar.className = 'compare-bar hidden';
        document.body.appendChild(bar);
        return bar;
    }

    function syncCompareButtons() {
        document.querySelectorAll('[data-compare-sku]').forEach(btn => {
            const active = compareSkus.includes(btn.dataset.compareSku);
            btn.classList.toggle('active', active);
            btn.innerHTML = active
                ? '<i class="fa-solid fa-check"></i>'
                : '<i class="fa-solid fa-scale-balanced"></i>';
            btn.title = active ? 'Quitar del comparador' : 'Comparar especificaciones';
        });

        const bar = ensureCompareBar();
        if (!compareSkus.length) {
            bar.classList.add('hidden');
            return;
        }

        bar.classList.remove('hidden');
        const chips = compareSkus.map(sku => {
            const p = commerce.PRODUCTS[sku];
            return `<span class="compare-chip">${commerce.escapeHtml(p.shortName || p.name)} <button type="button" onclick="VigilixTools.toggleCompare('${commerce.escapeHtml(sku)}')" aria-label="Quitar">×</button></span>`;
        }).join('');

        bar.innerHTML = `
            <div class="compare-bar-items">
                <strong><i class="fa-solid fa-scale-balanced"></i> Comparando (${compareSkus.length}/3):</strong>
                ${chips}
            </div>
            <div class="compare-bar-actions">
                <button type="button" class="btn-outline compare-sm-btn" onclick="VigilixTools.clearCompare()">Limpiar</button>
                <button type="button" class="btn-primary compare-sm-btn" onclick="VigilixTools.openCompareModal()" ${compareSkus.length < 2 ? 'disabled' : ''}>
                    Ver tabla (${compareSkus.length})
                </button>
            </div>
        `;
    }

    function toggleCompare(sku) {
        const idx = compareSkus.indexOf(sku);
        if (idx >= 0) {
            compareSkus.splice(idx, 1);
        } else {
            if (compareSkus.length >= 3) {
                ui.showToast('Máximo 3 productos', 'Quita uno del comparador para agregar otro equipo.');
                return;
            }
            compareSkus.push(sku);
        }
        syncCompareButtons();
    }

    function clearCompare() {
        compareSkus.length = 0;
        syncCompareButtons();
    }

    function openCompareModal() {
        if (compareSkus.length < 2) {
            ui.showToast('Elige al menos 2 productos', 'Selecciona 2 o 3 equipos del catálogo para compararlos.');
            return;
        }
        commerce.trackEvent('usar_herramienta', {
            nombre_herramienta: 'comparador_equipos',
            accion_herramienta: 'comparar'
        });
        const products = compareSkus.map(sku => commerce.PRODUCTS[sku]).filter(Boolean);
        const specKeys = [...new Set(products.flatMap(p => Object.keys(p.specs || {})))];

        const headCols = products.map(p => `
            <th>
                <img src="${commerce.escapeHtml(p.image)}" alt="${commerce.escapeHtml(p.name)}" class="cmp-img" ${p.fallbackImage ? `data-fb="${commerce.escapeHtml(p.fallbackImage)}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}"` : ''}>
                <div class="cmp-name">${commerce.escapeHtml(p.shortName || p.name)}</div>
                <div class="cmp-price">${commerce.formatMoney(p.price)}</div>
            </th>
        `).join('');

        const specRows = specKeys.map(key => `
            <tr>
                <th>${commerce.escapeHtml(key)}</th>
                ${products.map(p => `<td>${commerce.escapeHtml((p.specs && p.specs[key]) || '—')}</td>`).join('')}
            </tr>
        `).join('');

        openModal(
            '<i class="fa-solid fa-scale-balanced"></i> Comparación de Especificaciones',
            `
            <div class="compare-table-wrap">
                <table class="compare-table">
                    <thead>
                        <tr><th>Equipo</th>${headCols}</tr>
                    </thead>
                    <tbody>
                        <tr><th>SKU</th>${products.map(p => `<td><code>${commerce.escapeHtml(p.sku)}</code></td>`).join('')}</tr>
                        <tr><th>Marca</th>${products.map(p => `<td>${commerce.escapeHtml(p.brand || 'Vigilix')}</td>`).join('')}</tr>
                        <tr><th>Categoría</th>${products.map(p => `<td>${commerce.escapeHtml(p.category)}</td>`).join('')}</tr>
                        <tr><th>Disponibilidad</th>${products.map(p => `<td style="color:var(--accent-green)">${commerce.escapeHtml(p.stockLabel || 'Disponible')}</td>`).join('')}</tr>
                        ${specRows}
                        <tr>
                            <th>Acción</th>
                            ${products.map(p => `<td><button type="button" class="btn-add" style="width:100%" onclick="addProductToCart('${commerce.escapeHtml(p.sku)}')"><i class="fa-solid fa-cart-plus"></i> Agregar</button></td>`).join('')}
                        </tr>
                    </tbody>
                </table>
            </div>
            `
        );
    }

    window.VigilixTools = {
        openStorageCalc,
        openNfpaCalc,
        openKitBuilder,
        toggleCompare,
        clearCompare,
        openCompareModal,
        syncCompareButtons,
        closeModal
    };
})();
