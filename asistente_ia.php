<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function chatRespond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Método no permitido'], 405);
}

$configFile = __DIR__ . '/config.local.php';
if (!is_file($configFile)) {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Configuración no disponible']);
}

$config = require $configFile;
$groqKey = trim((string)($config['groq_api_key'] ?? ''));
$geminiKey = trim((string)($config['gemini_api_key'] ?? ''));
if (($groqKey === '' && $geminiKey === '') || !function_exists('curl_init')) {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'IA no configurada']);
}

// Límite simple por sesión para evitar abuso
session_start();
$now = time();
$window = $_SESSION['vx_chat_ts'] ?? [];
$window = array_values(array_filter($window, static fn($ts) => ($now - (int)$ts) < 60));
if (count($window) >= 12) {
    chatRespond(['ok' => false, 'fallback' => false, 'reply' => 'Has enviado varias consultas seguidas. Espera unos segundos e intenta de nuevo.'], 429);
}
$window[] = $now;
$_SESSION['vx_chat_ts'] = $window;

$raw = file_get_contents('php://input');
$data = json_decode($raw ?: '{}', true);
if (!is_array($data)) {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Payload inválido'], 400);
}

$message = trim((string)($data['message'] ?? ''));
if ($message === '' || mb_strlen($message) > 600) {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Mensaje inválido'], 422);
}

$catalog = is_array($data['catalog'] ?? null) ? array_slice($data['catalog'], 0, 80) : [];
$cartSummary = trim((string)($data['cartSummary'] ?? 'Carrito vacío'));
$history = is_array($data['history'] ?? null) ? array_slice($data['history'], -6) : [];
$contact = is_array($data['contact'] ?? null) ? $data['contact'] : [];

$waNum = (string)($contact['whatsapp'] ?? '51987654321');
$emailCorp = (string)($contact['correo'] ?? 'proyectos@vigilix-security.com');
$phoneCorp = (string)($contact['telefono'] ?? '+51 (01) 640-9800');
$addressCorp = (string)($contact['direccion'] ?? 'Av. Javier Prado Este 4200, Santiago de Surco, Lima');
$scheduleCorp = (string)($contact['horario'] ?? 'L-V 8:30 a 18:30 · Sáb 9:00 a 13:00');
$walletCorp = (string)($contact['yape_plin'] ?? '987 654 321');

$couponsInput = is_array($data['coupons'] ?? null) ? array_slice($data['coupons'], 0, 12) : [];
$couponParts = [];
foreach ($couponsInput as $c) {
    if (!is_array($c) || empty($c['code'])) continue;
    $minStr = !empty($c['minSubtotal']) ? " desde S/ {$c['minSubtotal']}" : '';
    $couponParts[] = "{$c['code']} ({$c['label']}{$minStr})";
}
$couponsText = !empty($couponParts)
    ? implode(', ', $couponParts)
    : 'VIGILIX10 (10% dcto desde S/ 100), PROYECTO5 (5% dcto), BIENVENIDO (S/ 20 desde S/ 150)';

$catalogLines = [];
foreach ($catalog as $item) {
    if (!is_array($item)) continue;
    $sku = (string)($item['sku'] ?? '');
    $name = (string)($item['name'] ?? '');
    $brand = (string)($item['brand'] ?? '');
    $price = (string)($item['price'] ?? '');
    $oldPrice = isset($item['oldPrice']) && (float)$item['oldPrice'] > (float)$price ? (string)$item['oldPrice'] : '';
    $stock = isset($item['stock']) ? (string)$item['stock'] : 'disponible';
    $cat = (string)($item['category'] ?? '');
    if ($sku && $name) {
        $offerTag = $oldPrice !== '' ? " (OFERTA antes S/ {$oldPrice})" : '';
        $brandTag = $brand !== '' ? " | {$brand}" : '';
        $catalogLines[] = "- [{$sku}] {$name}{$brandTag} | {$cat} | S/ {$price}{$offerTag} | Stock: {$stock}";
    }
}

$systemInstruction = implode("\n", [
    "Eres el asistente comercial y de ingeniería de Vigilix Security Distribution S.A.C. (Perú).",
    "Responde en español claro, profesional, conciso (máx. 115 palabras) y orientado a ayudar a elegir equipos, armar kits compatibles o cerrar compra/cotización.",
    "No inventes productos, stock ni precios fuera del catálogo proporcionado. Si un producto tiene stock 0, indícalo y sugiere alternativa.",
    "Marcas líderes disponibles: Hikvision, Dahua, DSC, Honeywell, Paradox, AJAX, Optex, Vigilix Smart, Simplex, Notifier, System Sensor, ZKTeco, Western Digital (WD Purple), Ubiquiti, MikroTik, APC/Vertiv y Panduit.",
    "5 Soluciones principales: Videovigilancia IP & NVR, Detección de Incendios (NFPA 72 / UL), Intrusión & Alarmas Antirrobo (cableadas/híbridas DSC PowerSeries Neo, Honeywell Vista, Paradox EVO192 e inalámbricas AJAX Hub 2 / Hikvision AX PRO / Kits Wi-Fi GSM; PIR 90° interior, PIR exterior doble óptica tipo wachao DG85, PIR cortina Optex, contactos magnéticos pesados, teclados LCD, sirenas 30W y comunicadores IP/4G), Control de Acceso Biométrico y Redes & Energía PoE.",
    "En la tienda el cliente dispone de Filtros Avanzados (marca, precio en S/, Cableado/Híbrido vs Inalámbrico/Wi-Fi, solo Kits completos, ofertas, stock y nuevos ingresos) y banda clicable de marcas.",
    "Licencias VMS y Monitoreo: HikCentral Professional, Hik-Connect Team/Partner Pro, Dahua DSS Pro V8, Monitoreo de Alarmas IP/4G SIA DC-09 (DSC/Honeywell/Paradox), AJAX PRO Desktop y Vigilix Cloud. Aclara que iVMS-4200 (Hikvision) y SmartPSS Lite (Dahua) son clientes PC gratuitos disponibles en la sección Soporte junto a HiTools Delivery, SADP Tool, Dahua ConfigTool, DSC DLS 5, Honeywell Compass y Paradox BabyWare.",
    "Medios de pago: Tarjeta (Visa, Mastercard, Amex), Yape/Plin (+51 {$walletCorp}) y Pago contraentrega. Se emite Boleta o Factura electrónica (precios incluyen IGV 18%).",
    "Modalidad de compra: Checkout en 3 pasos (Carrito → Envío → Pago) híbrido (invitado o con cuenta en cuenta.html). Al finalizar, el cliente recibe su comprobante descargable/imprimible y puede compartirlo con cualquier contacto por WhatsApp.",
    "Envíos: Lima Metropolitana S/ 10 (GRATIS desde S/ 500), Provincias vía Shalom/Olva S/ 25, Recojo coordinado Gratis.",
    "Cupones vigentes en vivo: {$couponsText}.",
    "Nota importante sobre Vigilix Cloud: es un plan de almacenamiento y respaldo de video en la nube para cámaras compatibles (NO es una cámara física ni un kit físico). Si el cliente pide cámaras físicas, recomienda primero equipos/kits físicos.",
    "Herramientas en la web: Configurador de Kits Compatibles con miniaturas en vivo (5 verticales: CCTV IP, Incendio NFPA 72, Intrusión/Alarmas, Redes PoE y Control de Acceso), Calculadora Storage CCTV, Calculadora Baterías NFPA 72 y Comparador de hasta 3 equipos.",
    "Seguimiento en vivo: https://vigilix.infinityfree.me/rastreo.html (permite rastrear Pedidos VGX-, Cotizaciones B2B COT- y Reclamaciones LR-).",
    "URLS REALES Y ÚNICAS DEL SITIO (PROHIBIDO inventar vigilix-security.com u otras rutas que no existan): Tienda https://vigilix.infinityfree.me/index.html#equipos | Formulario de Cotización B2B y por volumen https://vigilix.infinityfree.me/index.html#cotizar | Licencias https://vigilix.infinityfree.me/index.html#licencias | Soporte y Software https://vigilix.infinityfree.me/index.html#soporte | Carrito https://vigilix.infinityfree.me/carrito.html | Mi Cuenta https://vigilix.infinityfree.me/cuenta.html | Seguimiento https://vigilix.infinityfree.me/rastreo.html | Libro de Reclamaciones https://vigilix.infinityfree.me/reclamaciones.html | Marco Legal https://vigilix.infinityfree.me/legal.html.",
    "Cuando el cliente pida cotización formal, descuento por volumen o proyecto B2B, SIEMPRE indícale primero nuestro formulario web de cotización (https://vigilix.infinityfree.me/index.html#cotizar) donde puede incluso cargar su carrito y recibir un código de seguimiento COT-, además de nuestro WhatsApp y correo.",
    "Legal y atención: Protección de Datos (Ley N° 29733 en https://vigilix.infinityfree.me/legal.html), Preguntas Frecuentes (#faq) y Libro de Reclamaciones Virtual (https://vigilix.infinityfree.me/reclamaciones.html).",
    "Contacto oficial: WhatsApp +{$waNum}, Correo {$emailCorp}, Central {$phoneCorp}, Horario {$scheduleCorp}, Dirección {$addressCorp}.",
    "Si recomiendas productos específicos, menciona su SKU exacto entre corchetes para que la interfaz muestre sus tarjetas interactivas.",
    "Estado actual del carrito del cliente: {$cartSummary}",
    "Catálogo disponible en vivo (" . count($catalogLines) . " productos):",
    implode("\n", $catalogLines),
]);

// === PROVEEDOR 1: GROQ IA (auto-descubre modelo activo en tu cuenta si el configurado no está disponible) ===
if ($groqKey !== '') {
    $groqModelCfg = preg_replace('/[^a-zA-Z0-9._\/-]/', '', (string)($config['groq_model'] ?? 'llama-3.1-8b-instant')) ?: 'llama-3.1-8b-instant';
    $cachedModel = preg_replace('/[^a-zA-Z0-9._\/-]/', '', (string)($_SESSION['vx_groq_model'] ?? ''));

    $messages = [
        ['role' => 'system', 'content' => $systemInstruction],
    ];
    foreach ($history as $turn) {
        if (!is_array($turn)) continue;
        $role = ($turn['role'] ?? '') === 'model' ? 'assistant' : 'user';
        $text = trim((string)($turn['text'] ?? ''));
        if ($text !== '') {
            $messages[] = ['role' => $role, 'content' => mb_substr($text, 0, 400)];
        }
    }
    $messages[] = ['role' => 'user', 'content' => $message];

    $callGroq = static function (string $modelId) use ($groqKey, $messages): array {
        $body = json_encode([
            'model' => $modelId,
            'messages' => $messages,
            'temperature' => 0.4,
            'max_tokens' => 380,
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Accept: application/json',
                'Authorization: Bearer ' . $groqKey,
            ],
            CURLOPT_USERAGENT => 'VigilixStore/1.0 (+https://vigilix.infinityfree.me)',
            CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_CONNECTTIMEOUT => 8,
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        return ['resp' => $resp, 'code' => $code, 'err' => $err];
    };

    $discoverGroqModels = static function () use ($groqKey): array {
        $ch = curl_init('https://api.groq.com/openai/v1/models');
        curl_setopt_array($ch, [
            CURLOPT_HTTPHEADER => [
                'Accept: application/json',
                'Authorization: Bearer ' . $groqKey,
            ],
            CURLOPT_USERAGENT => 'VigilixStore/1.0 (+https://vigilix.infinityfree.me)',
            CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($resp === false || $code < 200 || $code >= 300) return [];
        $j = json_decode($resp, true);
        $list = is_array($j['data'] ?? null) ? $j['data'] : [];
        $excluded = ['whisper', 'tts', 'guard', 'playai', 'orpheus', 'embed', 'rerank', 'moderation', 'speech', 'transcrib'];
        $preferred = [
            'llama-3.3-70b-versatile',
            'llama-3.1-8b-instant',
            'meta-llama/llama-4-scout-17b-16e-instruct',
            'meta-llama/llama-4-maverick-17b-128e-instruct',
            'openai/gpt-oss-120b',
            'openai/gpt-oss-20b',
            'qwen/qwen3-32b',
            'gemma2-9b-it',
            'llama3-70b-8192',
            'llama3-8b-8192',
        ];
        $ids = [];
        foreach ($list as $m) {
            $id = trim((string)($m['id'] ?? ''));
            if ($id === '' || (isset($m['active']) && !$m['active'])) continue;
            $low = strtolower($id);
            $skip = false;
            foreach ($excluded as $ex) {
                if (str_contains($low, $ex)) { $skip = true; break; }
            }
            if (!$skip) $ids[] = $id;
        }
        usort($ids, static function (string $a, string $b) use ($preferred): int {
            $ia = array_search($a, $preferred, true);
            $ib = array_search($b, $preferred, true);
            $ia = $ia === false ? 999 : $ia;
            $ib = $ib === false ? 999 : $ib;
            return $ia <=> $ib;
        });
        return $ids;
    };

    $candidates = array_values(array_unique(array_filter([$cachedModel, $groqModelCfg])));
    $lastReason = '';
    $tried = [];

    foreach ($candidates as $cand) {
        $tried[$cand] = true;
        $res = $callGroq($cand);
        if ($res['resp'] !== false && $res['code'] >= 200 && $res['code'] < 300) {
            $decoded = json_decode($res['resp'], true);
            $replyText = trim((string)($decoded['choices'][0]['message']['content'] ?? ''));
            if ($replyText !== '') {
                $_SESSION['vx_groq_model'] = $cand;
                chatRespond(['ok' => true, 'ai' => true, 'provider' => 'Groq IA', 'model' => $cand, 'reply' => $replyText]);
            }
        }
        $errJson = is_string($res['resp']) ? json_decode($res['resp'], true) : null;
        $apiMsg = is_array($errJson) ? (string)($errJson['error']['message'] ?? '') : '';
        $lastReason = $res['resp'] === false
            ? "cURL error: {$res['err']}"
            : "Groq HTTP {$res['code']}" . ($apiMsg !== '' ? " ({$apiMsg})" : '');

        // Si el modelo no existe o no tiene acceso (404/400), descubrir modelos activos de esta API key
        if ($res['code'] === 404 || $res['code'] === 400) {
            unset($_SESSION['vx_groq_model']);
            $available = $discoverGroqModels();
            $attempts = 0;
            foreach ($available as $autoModel) {
                if (isset($tried[$autoModel])) continue;
                $tried[$autoModel] = true;
                $attempts++;
                $res2 = $callGroq($autoModel);
                if ($res2['resp'] !== false && $res2['code'] >= 200 && $res2['code'] < 300) {
                    $decoded2 = json_decode($res2['resp'], true);
                    $replyText2 = trim((string)($decoded2['choices'][0]['message']['content'] ?? ''));
                    if ($replyText2 !== '') {
                        $_SESSION['vx_groq_model'] = $autoModel;
                        chatRespond(['ok' => true, 'ai' => true, 'provider' => 'Groq IA', 'model' => $autoModel, 'reply' => $replyText2]);
                    }
                }
                if ($attempts >= 3) break;
            }
        }
        break;
    }

    error_log("Vigilix Groq API error: {$lastReason}");
    if ($geminiKey === '') {
        chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Fallback local activado', 'debug_reason' => $lastReason ?: 'Groq sin respuesta']);
    }
}

// === PROVEEDOR 2: GEMINI IA ===
$contents = [];
foreach ($history as $turn) {
    if (!is_array($turn)) continue;
    $role = ($turn['role'] ?? '') === 'model' ? 'model' : 'user';
    $text = trim((string)($turn['text'] ?? ''));
    if ($text !== '') {
        $contents[] = ['role' => $role, 'parts' => [['text' => mb_substr($text, 0, 400)]]];
    }
}
$contents[] = ['role' => 'user', 'parts' => [['text' => $message]]];

$model = preg_replace('/[^a-zA-Z0-9._-]/', '', (string)($config['gemini_model'] ?? 'gemini-2.5-flash')) ?: 'gemini-2.5-flash';
$url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key=" . rawurlencode($geminiKey);

$body = json_encode([
    'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
    'contents' => $contents,
    'generationConfig' => [
        'temperature' => 0.4,
        'maxOutputTokens' => 360,
    ],
], JSON_UNESCAPED_UNICODE);

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $body,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 12,
    CURLOPT_CONNECTTIMEOUT => 6,
]);

$response = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($response === false || $httpCode < 200 || $httpCode >= 300) {
    error_log("Vigilix Gemini API fallback: HTTP {$httpCode} {$curlErr}");
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Fallback local activado']);
}

$decoded = json_decode($response, true);
$replyText = trim((string)($decoded['candidates'][0]['content']['parts'][0]['text'] ?? ''));
if ($replyText === '') {
    chatRespond(['ok' => false, 'fallback' => true, 'error' => 'Respuesta vacía']);
}

chatRespond(['ok' => true, 'ai' => true, 'provider' => 'Gemini IA', 'model' => $model, 'reply' => $replyText]);
