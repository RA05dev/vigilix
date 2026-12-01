<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$conn = apiConnect();

// GET ?action=track&codigo=VGX-... o COT-... : rastreo público de pedido o cotización B2B
if (($_GET['action'] ?? '') === 'track') {
    $code = strtoupper(trim((string)($_GET['codigo'] ?? '')));
    if ($code === '') {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'Ingresa un código de pedido (VGX-...) o cotización (COT-...).'], 422);
    }

    // 1. Buscar en pedidos
    $stmt = $conn->prepare("SELECT codigo_pedido, cliente_nombre, metodo_entrega, distrito, metodo_pago, detalle_pago, total, estado, items_json, creado_en FROM pedidos WHERE UPPER(codigo_pedido) = ? LIMIT 1");
    $stmt->bind_param('s', $code);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if ($row) {
        $conn->close();
        $parts = preg_split('/\s+/', trim((string)$row['cliente_nombre']));
        $maskedName = $parts[0] . (isset($parts[1]) ? ' ' . mb_substr($parts[1], 0, 1) . '.' : '');
        apiJson([
            'ok' => true,
            'type' => 'order',
            'order' => [
                'codigo_pedido' => $row['codigo_pedido'],
                'cliente' => $maskedName,
                'metodo_entrega' => $row['metodo_entrega'],
                'distrito' => $row['distrito'],
                'metodo_pago' => $row['metodo_pago'],
                'total' => (float)$row['total'],
                'estado' => $row['estado'],
                'items' => json_decode((string)$row['items_json'], true) ?: [],
                'creado_en' => $row['creado_en'],
            ]
        ]);
    }

    // 2. Buscar en cotizaciones B2B (COT-2026-XXXXXX)
    $qStmt = $conn->prepare("SELECT id, codigo_cotizacion, razon_social, solucion_proyecto, descripcion, total_estimado, estado, respuesta_comercial, creado_en, actualizado_en FROM cotizar WHERE UPPER(codigo_cotizacion) = ? LIMIT 1");
    if ($qStmt) {
        $qStmt->bind_param('s', $code);
        $qStmt->execute();
        $qRow = $qStmt->get_result()->fetch_assoc();
        $qStmt->close();
        if ($qRow) {
            $conn->close();
            apiJson([
                'ok' => true,
                'type' => 'quote',
                'quote' => [
                    'codigo_cotizacion' => $qRow['codigo_cotizacion'] ?: ('COT-' . $qRow['id']),
                    'empresa' => $qRow['razon_social'],
                    'solucion_proyecto' => $qRow['solucion_proyecto'],
                    'descripcion' => $qRow['descripcion'],
                    'total_estimado' => (float)$qRow['total_estimado'],
                    'estado' => $qRow['estado'] ?: 'recibida',
                    'respuesta_comercial' => (string)($qRow['respuesta_comercial'] ?? ''),
                    'creado_en' => (string)($qRow['creado_en'] ?? ''),
                    'actualizado_en' => (string)($qRow['actualizado_en'] ?? ''),
                ]
            ]);
        }
    }

    // 3. Buscar en Libro de Reclamaciones (LR-2026-XXXXXX)
    $cStmt = $conn->prepare("SELECT codigo_reclamo, tipo, nombre_completo, codigo_pedido, monto_reclamado, descripcion_bien, estado, respuesta_empresa, creado_en, actualizado_en FROM reclamaciones WHERE UPPER(codigo_reclamo) = ? LIMIT 1");
    if ($cStmt) {
        $cStmt->bind_param('s', $code);
        $cStmt->execute();
        $cRow = $cStmt->get_result()->fetch_assoc();
        $cStmt->close();
        if ($cRow) {
            $conn->close();
            $parts = preg_split('/\s+/', trim((string)$cRow['nombre_completo']));
            $maskedName = $parts[0] . (isset($parts[1]) ? ' ' . mb_substr($parts[1], 0, 1) . '.' : '');
            apiJson([
                'ok' => true,
                'type' => 'claim',
                'claim' => [
                    'codigo_reclamo' => $cRow['codigo_reclamo'],
                    'tipo' => $cRow['tipo'],
                    'consumidor' => $maskedName,
                    'codigo_pedido' => (string)($cRow['codigo_pedido'] ?? ''),
                    'monto_reclamado' => (float)$cRow['monto_reclamado'],
                    'descripcion_bien' => (string)$cRow['descripcion_bien'],
                    'estado' => $cRow['estado'] ?: 'registrado',
                    'respuesta_empresa' => (string)($cRow['respuesta_empresa'] ?? ''),
                    'creado_en' => (string)($cRow['creado_en'] ?? ''),
                    'actualizado_en' => (string)($cRow['actualizado_en'] ?? ''),
                ]
            ]);
        }
    }

    $conn->close();
    apiJson(['ok' => false, 'mensaje' => "No encontramos ningún pedido, cotización ni reclamación con el código {$code}."], 404);
}

// POST opcional para sembrar productos faltantes del catálogo base (INSERT IGNORE no sobrescribe ediciones)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_GET['action'] ?? '') === 'seed') {
    $body = apiReadJsonBody();
    $items = is_array($body['products'] ?? null) ? $body['products'] : [];
    $stmt = $conn->prepare("INSERT IGNORE INTO productos (sku, name, short_name, price, old_price, stock, category, filter_group, brand, image, fallback_image, featured, new_arrival, arrival_tag, license_badge, license_icon, description, features_json, specs_json, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)");
    foreach (array_slice($items, 0, 120) as $p) {
        if (!is_array($p) || empty($p['sku']) || empty($p['name'])) continue;
        $sku = substr((string)$p['sku'], 0, 50);
        $name = substr((string)$p['name'], 0, 200);
        $shortName = substr((string)($p['shortName'] ?? $name), 0, 160);
        $price = max(0.0, (float)($p['price'] ?? 0));
        $oldPrice = max(0.0, (float)($p['oldPrice'] ?? 0));
        $stock = max(0, (int)($p['stock'] ?? 15));
        $category = substr((string)($p['category'] ?? 'Seguridad electrónica'), 0, 100);
        $filterGroup = substr((string)($p['filterGroup'] ?? 'cctv'), 0, 40);
        $brand = substr((string)($p['brand'] ?? 'VIGILIX'), 0, 80);
        $image = substr((string)($p['image'] ?? 'assets/camera-bullet.svg'), 0, 500);
        $fallback = substr((string)($p['fallbackImage'] ?? ''), 0, 500);
        $featured = !empty($p['featured']) ? 1 : 0;
        $newArrival = !empty($p['newArrival']) ? 1 : 0;
        $arrivalTag = substr((string)($p['arrivalTag'] ?? ''), 0, 60);
        $licBadge = substr((string)($p['licenseBadge'] ?? ''), 0, 60);
        $licIcon = substr((string)($p['licenseIcon'] ?? ''), 0, 60);
        $desc = (string)($p['description'] ?? '');
        $featJson = json_encode(is_array($p['features'] ?? null) ? $p['features'] : [], JSON_UNESCAPED_UNICODE);
        $specsJson = json_encode(is_array($p['specs'] ?? null) ? $p['specs'] : [], JSON_UNESCAPED_UNICODE);
        $stmt->bind_param('sssddisssssiissssss', $sku, $name, $shortName, $price, $oldPrice, $stock, $category, $filterGroup, $brand, $image, $fallback, $featured, $newArrival, $arrivalTag, $licBadge, $licIcon, $desc, $featJson, $specsJson);
        $stmt->execute();
    }
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'seeded' => true]);
}

// GET: devolver productos activos + cupones activos para sincronizar la tienda en vivo
$products = [];
$res = $conn->query("SELECT * FROM productos WHERE activo = 1 ORDER BY id ASC");
if ($res) {
    while ($row = $res->fetch_assoc()) {
        $stock = (int)$row['stock'];
        $isLicense = $row['filter_group'] === 'licencias';
        $stockLabel = $isLicense
            ? ($stock > 0 ? 'Entrega Digital' : 'Sin stock')
            : ($stock > 0 ? "En Stock ({$stock} uds)" : 'Agotado');

        $products[$row['sku']] = [
            'sku' => $row['sku'],
            'name' => $row['name'],
            'shortName' => $row['short_name'] ?: $row['name'],
            'price' => (float)$row['price'],
            'oldPrice' => isset($row['old_price']) && (float)$row['old_price'] > (float)$row['price'] ? (float)$row['old_price'] : null,
            'stock' => $stock,
            'stockLabel' => $stockLabel,
            'currency' => 'PEN',
            'category' => $row['category'],
            'filterGroup' => $row['filter_group'],
            'brand' => $row['brand'],
            'image' => $row['image'],
            'fallbackImage' => $row['fallback_image'] ?: 'assets/camera-bullet.svg',
            'featured' => (bool)$row['featured'],
            'newArrival' => (bool)$row['new_arrival'],
            'arrivalTag' => $row['arrival_tag'],
            'licenseBadge' => $row['license_badge'],
            'licenseIcon' => $row['license_icon'],
            'description' => $row['description'],
            'features' => json_decode((string)$row['features_json'], true) ?: [],
            'specs' => json_decode((string)$row['specs_json'], true) ?: [],
        ];
    }
}

$coupons = [];
$cRes = $conn->query("SELECT code, type, value, min_subtotal, label FROM cupones WHERE activo = 1 ORDER BY id ASC");
if ($cRes) {
    while ($c = $cRes->fetch_assoc()) {
        $coupons[$c['code']] = [
            'code' => $c['code'],
            'type' => $c['type'],
            'value' => (float)$c['value'],
            'minSubtotal' => (float)$c['min_subtotal'],
            'label' => $c['label'],
        ];
    }
}

$promoBar = null;
if ($pRes = $conn->query("SELECT valor FROM configuracion WHERE clave = 'promo_bar' LIMIT 1")) {
    if ($pRow = $pRes->fetch_assoc()) {
        $promoBar = json_decode((string)$pRow['valor'], true);
    }
}

$siteContact = null;
if ($cCfg = $conn->query("SELECT valor FROM configuracion WHERE clave = 'site_contact' LIMIT 1")) {
    if ($cRow = $cCfg->fetch_assoc()) {
        $siteContact = json_decode((string)$cRow['valor'], true);
    }
}

$conn->close();
apiJson(['ok' => true, 'empty' => count($products) === 0, 'products' => $products, 'coupons' => $coupons, 'promoBar' => $promoBar, 'siteContact' => $siteContact]);
