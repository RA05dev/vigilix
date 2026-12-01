<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$conn = apiConnect();
$admin = apiRequireAdmin($conn);
$action = trim((string)($_GET['action'] ?? $_POST['action'] ?? 'dashboard'));

// === DASHBOARD + LISTADOS ===
if ($action === 'dashboard') {
    $stats = [
        'ventas_totales' => 0.0,
        'pedidos_totales' => 0,
        'pedidos_pendientes' => 0,
        'productos_activos' => 0,
        'stock_bajo' => 0,
        'clientes_totales' => 0,
        'cotizaciones_totales' => 0,
        'reclamos_totales' => 0,
        'reclamos_abiertos' => 0,
    ];

    if ($r = $conn->query("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN estado != 'cancelled' THEN total ELSE 0 END),0) AS ventas, SUM(CASE WHEN estado = 'pending-confirmation' THEN 1 ELSE 0 END) AS pendientes FROM pedidos")) {
        $row = $r->fetch_assoc();
        $stats['pedidos_totales'] = (int)$row['total'];
        $stats['ventas_totales'] = (float)$row['ventas'];
        $stats['pedidos_pendientes'] = (int)$row['pendientes'];
    }
    if ($r = $conn->query("SELECT COUNT(*) AS activos, SUM(CASE WHEN stock <= 5 THEN 1 ELSE 0 END) AS bajo FROM productos WHERE activo = 1")) {
        $row = $r->fetch_assoc();
        $stats['productos_activos'] = (int)$row['activos'];
        $stats['stock_bajo'] = (int)$row['bajo'];
    }
    if ($r = $conn->query("SELECT COUNT(*) AS c FROM usuarios WHERE rol = 'cliente'")) {
        $stats['clientes_totales'] = (int)$r->fetch_assoc()['c'];
    }

    $products = [];
    if ($r = $conn->query("SELECT * FROM productos ORDER BY id DESC")) {
        while ($row = $r->fetch_assoc()) {
            $row['id'] = (int)$row['id'];
            $row['price'] = (float)$row['price'];
            $row['old_price'] = isset($row['old_price']) && $row['old_price'] !== null ? (float)$row['old_price'] : null;
            $row['stock'] = (int)$row['stock'];
            $row['featured'] = (bool)$row['featured'];
            $row['new_arrival'] = (bool)$row['new_arrival'];
            $row['activo'] = (bool)$row['activo'];
            $row['features'] = json_decode((string)$row['features_json'], true) ?: [];
            $row['specs'] = json_decode((string)$row['specs_json'], true) ?: [];
            $products[] = $row;
        }
    }

    $orders = [];
    if ($r = $conn->query("SELECT * FROM pedidos ORDER BY id DESC LIMIT 100")) {
        while ($row = $r->fetch_assoc()) {
            $row['id'] = (int)$row['id'];
            $row['total'] = (float)$row['total'];
            $row['subtotal'] = (float)$row['subtotal'];
            $row['descuento'] = (float)$row['descuento'];
            $row['costo_envio'] = (float)$row['costo_envio'];
            $row['items'] = json_decode((string)$row['items_json'], true) ?: [];
            $orders[] = $row;
        }
    }

    $quotes = [];
    $qRes = @$conn->query("SELECT * FROM cotizar ORDER BY id DESC LIMIT 100");
    if (!$qRes) {
        // Fallback para tablas heredadas sin columna `id`
        $qRes = @$conn->query("SELECT * FROM cotizar LIMIT 100");
    }
    if ($qRes) {
        $fallbackIdx = 1;
        while ($row = $qRes->fetch_assoc()) {
            $rowId = (int)($row['id'] ?? $row['id_cotizacion'] ?? $row['id_cotizar'] ?? $fallbackIdx);
            $quotes[] = [
                'id' => $rowId,
                'codigo_cotizacion' => (string)($row['codigo_cotizacion'] ?? ('COT-' . $rowId)),
                'razon_social' => (string)($row['razon_social'] ?? $row['empresa'] ?? $row['nombre'] ?? 'Empresa'),
                'ruc_dni' => (string)($row['ruc_dni'] ?? $row['ruc'] ?? $row['dni'] ?? '—'),
                'correo' => (string)($row['correo'] ?? $row['email'] ?? ''),
                'telefono' => (string)($row['telefono'] ?? $row['celular'] ?? ''),
                'solucion_proyecto' => (string)($row['solucion_proyecto'] ?? $row['solucion'] ?? $row['proyecto'] ?? 'Proyecto B2B'),
                'descripcion' => (string)($row['descripcion'] ?? $row['mensaje'] ?? $row['detalle'] ?? ''),
                'total_estimado' => (float)($row['total_estimado'] ?? 0),
                'estado' => (string)($row['estado'] ?? 'recibida'),
                'respuesta_comercial' => (string)($row['respuesta_comercial'] ?? ''),
                'creado_en' => (string)($row['creado_en'] ?? $row['fecha'] ?? $row['fecha_registro'] ?? ''),
            ];
            $fallbackIdx++;
        }
    }
    $stats['cotizaciones_totales'] = count($quotes);

    $claims = [];
    if ($r = @$conn->query("SELECT * FROM reclamaciones ORDER BY id DESC LIMIT 100")) {
        while ($row = $r->fetch_assoc()) {
            $row['id'] = (int)$row['id'];
            $row['monto_reclamado'] = (float)$row['monto_reclamado'];
            $claims[] = $row;
        }
    }
    $stats['reclamos_totales'] = count($claims);
    $stats['reclamos_abiertos'] = count(array_filter($claims, static fn($c) => ($c['estado'] ?? '') !== 'atendido'));

    $coupons = [];
    if ($r = $conn->query("SELECT * FROM cupones ORDER BY id DESC")) {
        while ($row = $r->fetch_assoc()) {
            $row['id'] = (int)$row['id'];
            $row['value'] = (float)$row['value'];
            $row['min_subtotal'] = (float)$row['min_subtotal'];
            $row['activo'] = (bool)$row['activo'];
            $coupons[] = $row;
        }
    }

    $users = [];
    if ($r = $conn->query("SELECT u.id, u.nombre, u.correo, u.celular, u.rol, u.distrito, u.creado_en, (SELECT COUNT(*) FROM pedidos p WHERE p.usuario_id = u.id OR p.cliente_correo = u.correo) AS pedidos_count FROM usuarios u ORDER BY u.id DESC LIMIT 100")) {
        while ($row = $r->fetch_assoc()) {
            $row['id'] = (int)$row['id'];
            $row['pedidos_count'] = (int)$row['pedidos_count'];
            $users[] = $row;
        }
    }

    $promoBar = null;
    if ($r = $conn->query("SELECT valor FROM configuracion WHERE clave = 'promo_bar' LIMIT 1")) {
        if ($row = $r->fetch_assoc()) {
            $promoBar = json_decode((string)$row['valor'], true);
        }
    }

    $siteContact = null;
    if ($r = $conn->query("SELECT valor FROM configuracion WHERE clave = 'site_contact' LIMIT 1")) {
        if ($row = $r->fetch_assoc()) {
            $siteContact = json_decode((string)$row['valor'], true);
        }
    }

    $cfgLocal = apiConfig();
    $groqActive = trim((string)($cfgLocal['groq_api_key'] ?? '')) !== '';
    $geminiActive = trim((string)($cfgLocal['gemini_api_key'] ?? '')) !== '';
    $aiConfigured = $groqActive || $geminiActive;
    $aiProvider = $groqActive ? 'Groq IA' : ($geminiActive ? 'Gemini IA' : '');
    $aiModel = $groqActive
        ? trim((string)($cfgLocal['groq_model'] ?? 'llama-3.3-70b-versatile'))
        : trim((string)($cfgLocal['gemini_model'] ?? 'gemini-2.5-flash'));

    $conn->close();
    apiJson([
        'ok' => true,
        'admin' => $admin,
        'stats' => $stats,
        'products' => $products,
        'orders' => $orders,
        'quotes' => $quotes,
        'claims' => $claims,
        'coupons' => $coupons,
        'users' => $users,
        'promoBar' => $promoBar,
        'siteContact' => $siteContact,
        'geminiConfigured' => $aiConfigured,
        'aiProvider' => $aiProvider,
        'geminiModel' => $aiModel,
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    $conn->close();
    apiJson(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

// === SUBIR IMAGEN DE PRODUCTO ===
if ($action === 'upload_image') {
    if (empty($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
        apiJson(['ok' => false, 'mensaje' => 'No se recibió una imagen válida.'], 422);
    }
    $file = $_FILES['image'];
    if ($file['size'] > 2 * 1024 * 1024) {
        apiJson(['ok' => false, 'mensaje' => 'La imagen supera el límite de 2 MB.'], 422);
    }
    $ext = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'svg'], true)) {
        apiJson(['ok' => false, 'mensaje' => 'Formato permitido: JPG, PNG, WEBP o SVG.'], 422);
    }
    $safeName = 'prod-' . date('YmdHis') . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
    $destPath = dirname(__DIR__) . '/assets/' . $safeName;
    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        apiJson(['ok' => false, 'mensaje' => 'No se pudo guardar la imagen en assets/.'], 500);
    }
    $conn->close();
    apiJson(['ok' => true, 'path' => 'assets/' . $safeName]);
}

$data = apiReadJsonBody();

// === CREAR O EDITAR PRODUCTO ===
if ($action === 'save_product') {
    $id = (int)($data['id'] ?? 0);
    $sku = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($data['sku'] ?? '')));
    $name = trim((string)($data['name'] ?? ''));
    $shortName = trim((string)($data['short_name'] ?? $name));
    $price = max(0.0, (float)($data['price'] ?? 0));
    $oldPriceRaw = isset($data['old_price']) && $data['old_price'] !== '' && $data['old_price'] !== null ? (float)$data['old_price'] : null;
    $oldPrice = ($oldPriceRaw !== null && $oldPriceRaw > $price) ? $oldPriceRaw : null;
    $stock = max(0, (int)($data['stock'] ?? 0));
    $filterGroup = trim((string)($data['filter_group'] ?? 'cctv'));
    $categoryMap = [
        'residencial' => 'Videovigilancia residencial',
        'cctv' => 'Videovigilancia IP',
        'incendio' => 'Detección de incendios',
        'intrusion' => 'Intrusión y alarmas',
        'acceso' => 'Control de acceso',
        'redes' => 'Redes y energía',
        'licencias' => 'Licencias VMS',
    ];
    $category = trim((string)($data['category'] ?? ($categoryMap[$filterGroup] ?? 'Seguridad electrónica')));
    $brand = strtoupper(trim((string)($data['brand'] ?? 'VIGILIX')));
    $image = trim((string)($data['image'] ?? 'assets/camera-bullet.svg')) ?: 'assets/camera-bullet.svg';
    $featured = !empty($data['featured']) ? 1 : 0;
    $newArrival = !empty($data['new_arrival']) ? 1 : 0;
    $arrivalTag = trim((string)($data['arrival_tag'] ?? ($newArrival ? 'Nuevo Ingreso' : '')));
    $activo = isset($data['activo']) ? (!empty($data['activo']) ? 1 : 0) : 1;
    $description = trim((string)($data['description'] ?? ''));

    $features = is_array($data['features'] ?? null)
        ? array_values(array_filter(array_map('trim', $data['features'])))
        : [];
    $specs = is_array($data['specs'] ?? null) ? $data['specs'] : [];
    $featJson = json_encode($features, JSON_UNESCAPED_UNICODE);
    $specsJson = json_encode($specs, JSON_UNESCAPED_UNICODE);
    $licBadge = $filterGroup === 'licencias' ? 'Licencia Oficial' : '';
    $licIcon = $filterGroup === 'licencias' ? 'fa-key' : '';

    if ($sku === '' || mb_strlen($name) < 3 || $price <= 0) {
        apiJson(['ok' => false, 'mensaje' => 'SKU, nombre y precio (> 0) son obligatorios.'], 422);
    }

    if ($id > 0) {
        $stmt = $conn->prepare("UPDATE productos SET sku=?, name=?, short_name=?, price=?, old_price=?, stock=?, category=?, filter_group=?, brand=?, image=?, featured=?, new_arrival=?, arrival_tag=?, license_badge=?, license_icon=?, description=?, features_json=?, specs_json=?, activo=? WHERE id=?");
        if (!$stmt) {
            $conn->close();
            apiJson(['ok' => false, 'mensaje' => 'Error preparando actualización en BD: ' . $conn->error], 500);
        }
        $stmt->bind_param('sssddissssiissssssii', $sku, $name, $shortName, $price, $oldPrice, $stock, $category, $filterGroup, $brand, $image, $featured, $newArrival, $arrivalTag, $licBadge, $licIcon, $description, $featJson, $specsJson, $activo, $id);
    } else {
        $stmt = $conn->prepare("INSERT INTO productos (sku, name, short_name, price, old_price, stock, category, filter_group, brand, image, featured, new_arrival, arrival_tag, license_badge, license_icon, description, features_json, specs_json, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        if (!$stmt) {
            $conn->close();
            apiJson(['ok' => false, 'mensaje' => 'Error preparando inserción en BD: ' . $conn->error], 500);
        }
        $stmt->bind_param('sssddissssiissssssi', $sku, $name, $shortName, $price, $oldPrice, $stock, $category, $filterGroup, $brand, $image, $featured, $newArrival, $arrivalTag, $licBadge, $licIcon, $description, $featJson, $specsJson, $activo);
    }

    if (!$stmt->execute()) {
        $err = $stmt->errno === 1062 ? 'Ya existe otro producto con ese SKU.' : 'No se pudo guardar el producto.';
        $stmt->close();
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => $err], 409);
    }
    $savedId = $id > 0 ? $id : (int)$stmt->insert_id;
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Producto guardado correctamente.', 'id' => $savedId]);
}

// === ACTUALIZAR STOCK RÁPIDO ===
if ($action === 'update_stock') {
    $id = (int)($data['id'] ?? 0);
    $stock = max(0, (int)($data['stock'] ?? 0));
    $stmt = $conn->prepare("UPDATE productos SET stock = ? WHERE id = ?");
    $stmt->bind_param('ii', $stock, $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Stock actualizado.', 'stock' => $stock]);
}

// === ELIMINAR PRODUCTO ===
if ($action === 'delete_product') {
    $id = (int)($data['id'] ?? 0);
    $stmt = $conn->prepare("DELETE FROM productos WHERE id = ?");
    $stmt->bind_param('i', $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Publicación eliminada correctamente.']);
}

// === ACTUALIZAR ESTADO DE PEDIDO (CON REPOSICIÓN AUTOMÁTICA DE STOCK AL CANCELAR) ===
if ($action === 'update_order_status') {
    $id = (int)($data['id'] ?? 0);
    $estado = trim((string)($data['estado'] ?? ''));
    $allowed = ['pending-confirmation', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled'];
    if (!in_array($estado, $allowed, true)) {
        apiJson(['ok' => false, 'mensaje' => 'Estado de pedido no válido.'], 422);
    }

    // Consultar estado anterior e items para ajustar inventario de forma coherente
    $prevStmt = $conn->prepare("SELECT estado, items_json FROM pedidos WHERE id = ? LIMIT 1");
    $prevRow = null;
    if ($prevStmt) {
        $prevStmt->bind_param('i', $id);
        $prevStmt->execute();
        $prevRow = $prevStmt->get_result()->fetch_assoc();
        $prevStmt->close();
    }

    $stmt = $conn->prepare("UPDATE pedidos SET estado = ? WHERE id = ?");
    $stmt->bind_param('si', $estado, $id);
    $stmt->execute();
    $stmt->close();

    $stockNote = '';
    if ($prevRow) {
        $oldEstado = (string)$prevRow['estado'];
        $items = json_decode((string)$prevRow['items_json'], true) ?: [];
        if ($oldEstado !== 'cancelled' && $estado === 'cancelled' && !empty($items)) {
            $restStmt = $conn->prepare("UPDATE productos SET stock = stock + ? WHERE sku = ?");
            if ($restStmt) {
                foreach ($items as $it) {
                    $qty = max(1, (int)($it['qty'] ?? $it['quantity'] ?? 1));
                    $sku = (string)($it['sku'] ?? '');
                    if ($sku !== '') {
                        $restStmt->bind_param('is', $qty, $sku);
                        $restStmt->execute();
                    }
                }
                $restStmt->close();
                $stockNote = ' Stock repuesto automáticamente.';
            }
        } elseif ($oldEstado === 'cancelled' && $estado !== 'cancelled' && !empty($items)) {
            $dedStmt = $conn->prepare("UPDATE productos SET stock = GREATEST(0, stock - ?) WHERE sku = ?");
            if ($dedStmt) {
                foreach ($items as $it) {
                    $qty = max(1, (int)($it['qty'] ?? $it['quantity'] ?? 1));
                    $sku = (string)($it['sku'] ?? '');
                    if ($sku !== '') {
                        $dedStmt->bind_param('is', $qty, $sku);
                        $dedStmt->execute();
                    }
                }
                $dedStmt->close();
                $stockNote = ' Stock descontado nuevamente.';
            }
        }
    }

    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Estado de pedido actualizado.' . $stockNote]);
}

// === ACTUALIZAR ESTADO Y RESPUESTA DE COTIZACIÓN B2B ===
if ($action === 'update_quote') {
    $id = (int)($data['id'] ?? 0);
    $estado = trim((string)($data['estado'] ?? 'recibida'));
    $respuesta = trim((string)($data['respuesta_comercial'] ?? ''));
    $allowed = ['recibida', 'en_evaluacion', 'cotizada', 'aprobada', 'cerrada'];
    if (!in_array($estado, $allowed, true)) {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'Estado de cotización no válido.'], 422);
    }
    $pkCol = 'id';
    if ($colRes = @$conn->query("SHOW COLUMNS FROM cotizar")) {
        $cols = [];
        while ($c = $colRes->fetch_assoc()) {
            $cols[] = $c['Field'];
        }
        if (!in_array('id', $cols, true)) {
            foreach (['id_cotizacion', 'id_cotizar'] as $cand) {
                if (in_array($cand, $cols, true)) {
                    $pkCol = $cand;
                    break;
                }
            }
        }
    }
    $stmt = $conn->prepare("UPDATE cotizar SET estado = ?, respuesta_comercial = ?, actualizado_en = NOW() WHERE `{$pkCol}` = ?");
    if (!$stmt) {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'No se pudo actualizar la cotización en BD.'], 500);
    }
    $stmt->bind_param('ssi', $estado, $respuesta, $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Seguimiento de cotización B2B actualizado.']);
}

// === ACTUALIZAR ESTADO Y RESPUESTA DE LIBRO DE RECLAMACIONES ===
if ($action === 'update_claim') {
    $id = (int)($data['id'] ?? 0);
    $estado = trim((string)($data['estado'] ?? 'registrado'));
    $respuesta = trim((string)($data['respuesta_empresa'] ?? ''));
    $allowed = ['registrado', 'en_proceso', 'atendido'];
    if (!in_array($estado, $allowed, true)) {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'Estado de reclamación no válido.'], 422);
    }
    $stmt = $conn->prepare("UPDATE reclamaciones SET estado = ?, respuesta_empresa = ?, actualizado_en = NOW() WHERE id = ?");
    $stmt->bind_param('ssi', $estado, $respuesta, $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Hoja de Reclamación actualizada correctamente.']);
}

// === GUARDAR / ELIMINAR CUPÓN ===
if ($action === 'save_coupon') {
    $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($data['code'] ?? '')));
    $type = ($data['type'] ?? '') === 'fixed' ? 'fixed' : 'percent';
    $value = max(1.0, (float)($data['value'] ?? 0));
    $minSub = max(0.0, (float)($data['min_subtotal'] ?? 0));
    $label = trim((string)($data['label'] ?? ($type === 'percent' ? "{$value}% de descuento" : "S/ {$value} de descuento")));
    if ($code === '') apiJson(['ok' => false, 'mensaje' => 'Ingresa un código de cupón válido.'], 422);

    $stmt = $conn->prepare("INSERT INTO cupones (code, type, value, min_subtotal, label, activo) VALUES (?, ?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE type=VALUES(type), value=VALUES(value), min_subtotal=VALUES(min_subtotal), label=VALUES(label), activo=1");
    $stmt->bind_param('ssdds', $code, $type, $value, $minSub, $label);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => "Cupón {$code} guardado."]);
}

if ($action === 'toggle_coupon') {
    $id = (int)($data['id'] ?? 0);
    $activo = !empty($data['activo']) ? 1 : 0;
    $stmt = $conn->prepare("UPDATE cupones SET activo = ? WHERE id = ?");
    $stmt->bind_param('ii', $activo, $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Cupón actualizado.']);
}

if ($action === 'delete_coupon') {
    $id = (int)($data['id'] ?? 0);
    $stmt = $conn->prepare("DELETE FROM cupones WHERE id = ?");
    $stmt->bind_param('i', $id);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Cupón eliminado.']);
}

// === GUARDAR BARRA PROMOCIONAL ===
if ($action === 'save_promo_bar') {
    $promo = [
        'enabled' => !empty($data['enabled']),
        'text' => trim((string)($data['text'] ?? '')),
        'cta_text' => trim((string)($data['cta_text'] ?? 'Ver catálogo')),
        'cta_url' => trim((string)($data['cta_url'] ?? 'index.html#equipos')),
    ];
    $json = json_encode($promo, JSON_UNESCAPED_UNICODE);
    $stmt = $conn->prepare("INSERT INTO configuracion (clave, valor) VALUES ('promo_bar', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)");
    $stmt->bind_param('s', $json);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Barra promocional actualizada.', 'promoBar' => $promo]);
}

// === GUARDAR DATOS DE CONTACTO GLOBALES DE LA EMPRESA ===
if ($action === 'save_site_contact') {
    $waRaw = preg_replace('/\D/', '', (string)($data['whatsapp'] ?? '51987654321'));
    if ($waRaw !== '' && strlen($waRaw) === 9 && str_starts_with($waRaw, '9')) {
        $waRaw = '51' . $waRaw;
    }
    $contact = [
        'empresa' => trim((string)($data['empresa'] ?? 'Vigilix Security Distribution S.A.C.')),
        'ruc' => trim((string)($data['ruc'] ?? '20601234567')),
        'whatsapp' => $waRaw ?: '51987654321',
        'yape_plin' => trim((string)($data['yape_plin'] ?? '987 654 321')),
        'telefono' => trim((string)($data['telefono'] ?? '+51 (01) 640-9800 / Anexo 104')),
        'correo' => trim((string)($data['correo'] ?? 'proyectos@vigilix-security.com')),
        'direccion' => trim((string)($data['direccion'] ?? 'Av. Javier Prado Este 4200, Santiago de Surco, Lima')),
        'horario' => trim((string)($data['horario'] ?? 'L-V 8:30 a 18:30 · Sáb 9:00 a 13:00')),
    ];
    $json = json_encode($contact, JSON_UNESCAPED_UNICODE);
    $stmt = $conn->prepare("INSERT INTO configuracion (clave, valor) VALUES ('site_contact', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)");
    $stmt->bind_param('s', $json);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Datos de contacto actualizados en toda la web.', 'siteContact' => $contact]);
}

// === GESTIÓN DE ROLES DE USUARIO ===
if ($action === 'update_user_role') {
    $targetId = (int)($data['id'] ?? 0);
    $newRole = ($data['rol'] ?? '') === 'admin' ? 'admin' : 'cliente';
    if ($targetId === (int)$admin['id'] && $newRole !== 'admin') {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'No puedes quitarte el rol de administrador a ti mismo.'], 422);
    }
    $stmt = $conn->prepare("UPDATE usuarios SET rol = ? WHERE id = ?");
    $stmt->bind_param('si', $newRole, $targetId);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => "Rol actualizado a {$newRole}."]);
}

// === PROBAR CONEXIÓN CON IA (GROQ / AUTO-DESCUBRIMIENTO DE MODELO) ===
if ($action === 'test_ai') {
    $cfgLocal = apiConfig();
    $groqKey = trim((string)($cfgLocal['groq_api_key'] ?? ''));
    $groqModel = preg_replace('/[^a-zA-Z0-9._\/-]/', '', (string)($cfgLocal['groq_model'] ?? 'llama-3.1-8b-instant')) ?: 'llama-3.1-8b-instant';
    $conn->close();

    if ($groqKey === '') {
        apiJson(['ok' => false, 'mensaje' => 'No hay groq_api_key configurada en config.local.php.'], 422);
    }
    if (!function_exists('curl_init')) {
        apiJson(['ok' => false, 'mensaje' => 'La extensión cURL no está habilitada en este servidor PHP.'], 500);
    }

    $tryModel = static function (string $modelId) use ($groqKey): array {
        $body = json_encode([
            'model' => $modelId,
            'messages' => [['role' => 'user', 'content' => 'Responde solo: OK Vigilix']],
            'max_tokens' => 15,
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
            CURLOPT_TIMEOUT => 12,
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        return ['resp' => $resp, 'code' => $code, 'err' => $err];
    };

    $r1 = $tryModel($groqModel);
    if ($r1['resp'] !== false && $r1['code'] >= 200 && $r1['code'] < 300) {
        $j = json_decode($r1['resp'], true);
        $txt = trim((string)($j['choices'][0]['message']['content'] ?? 'OK'));
        $_SESSION['vx_groq_model'] = $groqModel;
        apiJson(['ok' => true, 'model' => $groqModel, 'mensaje' => "✓ Conexión exitosa con Groq ({$groqModel}): \"{$txt}\""]);
    }

    // Si el modelo configurado dio 404/400, consultar /openai/v1/models y probar automáticamente el mejor disponible
    if ($r1['code'] === 404 || $r1['code'] === 400) {
        $chM = curl_init('https://api.groq.com/openai/v1/models');
        curl_setopt_array($chM, [
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'Authorization: Bearer ' . $groqKey],
            CURLOPT_USERAGENT => 'VigilixStore/1.0 (+https://vigilix.infinityfree.me)',
            CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
        ]);
        $mResp = curl_exec($chM);
        $mCode = (int)curl_getinfo($chM, CURLINFO_HTTP_CODE);
        curl_close($chM);

        $available = [];
        if ($mResp !== false && $mCode >= 200 && $mCode < 300) {
            $mj = json_decode($mResp, true);
            $excluded = ['whisper', 'tts', 'guard', 'playai', 'orpheus', 'embed', 'rerank', 'moderation', 'speech', 'transcrib'];
            $preferred = [
                'llama-3.3-70b-versatile', 'llama-3.1-8b-instant',
                'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct',
                'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'gemma2-9b-it'
            ];
            foreach ((array)($mj['data'] ?? []) as $m) {
                $id = trim((string)($m['id'] ?? ''));
                if ($id === '' || (isset($m['active']) && !$m['active'])) continue;
                $low = strtolower($id);
                $skip = false;
                foreach ($excluded as $ex) {
                    if (str_contains($low, $ex)) { $skip = true; break; }
                }
                if (!$skip) $available[] = $id;
            }
            usort($available, static function (string $a, string $b) use ($preferred): int {
                $ia = array_search($a, $preferred, true);
                $ib = array_search($b, $preferred, true);
                return ($ia === false ? 999 : $ia) <=> ($ib === false ? 999 : $ib);
            });
            $tries = 0;
            foreach ($available as $cand) {
                if ($cand === $groqModel) continue;
                $tries++;
                $r2 = $tryModel($cand);
                if ($r2['resp'] !== false && $r2['code'] >= 200 && $r2['code'] < 300) {
                    $j2 = json_decode($r2['resp'], true);
                    $txt2 = trim((string)($j2['choices'][0]['message']['content'] ?? 'OK'));
                    $_SESSION['vx_groq_model'] = $cand;
                    apiJson([
                        'ok' => true,
                        'model' => $cand,
                        'available' => array_slice($available, 0, 5),
                        'mensaje' => "✓ Conexión exitosa con Groq auto-detectado ({$cand}): \"{$txt2}\""
                    ]);
                }
                if ($tries >= 3) break;
            }
        }
        $availText = !empty($available) ? (' Modelos disponibles en tu cuenta: ' . implode(', ', array_slice($available, 0, 5))) : ' Ningún modelo de chat habilitado en tu proyecto Groq (revisa Groq Console → Limits / Settings).';
        apiJson(['ok' => false, 'mensaje' => "Modelo '{$groqModel}' no disponible (HTTP {$r1['code']}).{$availText}"], 502);
    }

    $j = is_string($r1['resp']) ? json_decode($r1['resp'], true) : null;
    $detail = is_array($j) ? (string)($j['error']['message'] ?? '') : $r1['err'];
    apiJson(['ok' => false, 'mensaje' => "Error conectando con Groq (HTTP {$r1['code']}): {$detail}"], 502);
}

$conn->close();
apiJson(['ok' => false, 'mensaje' => 'Acción no reconocida.'], 400);
