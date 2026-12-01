<?php
declare(strict_types=1);

require_once __DIR__ . '/api/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    apiJson(['exito' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$conn = apiConnect();
$user = apiCurrentUser($conn);
$order = apiReadJsonBody();

$orderCode = trim((string)($order['id'] ?? ''));
$shipping = is_array($order['shipping'] ?? null) ? $order['shipping'] : [];
$items = is_array($order['items'] ?? null) ? $order['items'] : [];
$simOutcome = strtolower(trim((string)($order['simulationOutcome'] ?? '')));

$clienteNombre = trim((string)($shipping['name'] ?? ($user['nombre'] ?? '')));
$clienteCelular = trim((string)($shipping['phone'] ?? ($user['celular'] ?? '')));
$clienteCorreo = strtolower(trim((string)($shipping['email'] ?? ($user['correo'] ?? ''))));
$metodoEntrega = trim((string)($shipping['deliveryMethod'] ?? 'delivery-lima'));
$direccion = trim((string)($shipping['address'] ?? ''));
$distrito = trim((string)($shipping['district'] ?? ''));
$referencia = trim((string)($shipping['reference'] ?? ''));

$metodoPago = trim((string)($order['paymentMethod'] ?? 'cash-on-delivery'));
$detallePago = trim((string)($order['paymentDetail'] ?? ''));
$cupon = trim((string)($order['coupon'] ?? ''));

$subtotal = max(0.0, (float)($order['subtotal'] ?? 0));
$descuento = max(0.0, (float)($order['discount'] ?? 0));
$costoEnvio = max(0.0, (float)($order['shippingCost'] ?? 0));
$total = max(0.0, (float)($order['total'] ?? 0));
$usuarioId = $user ? (int)$user['id'] : null;

if ($orderCode === '' || $clienteNombre === '' || $clienteCelular === '' || !filter_var($clienteCorreo, FILTER_VALIDATE_EMAIL) || empty($items)) {
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'Faltan datos obligatorios del pedido.'], 422);
}

// Simulación de pago rechazado: no registra pedido ni descuenta stock
if ($metodoPago !== 'cash-on-delivery' && $simOutcome === 'rejected') {
    $conn->close();
    apiJson([
        'exito' => false,
        'rechazado' => true,
        'mensaje' => 'Operación rechazada por la entidad financiera (simulación). No se realizó ningún cobro ni descuento de stock. Puedes reintentar o elegir otro método.'
    ], 402);
}

// Determinar estado canónico según método de pago y escenario simulado
if ($metodoPago === 'cash-on-delivery') {
    $estado = 'pending-confirmation';
} elseif ($simOutcome === 'pending') {
    $estado = 'pending-confirmation';
} elseif ($simOutcome === 'approved') {
    $estado = 'paid';
} else {
    $estado = $metodoPago === 'tarjeta' ? 'paid' : 'pending-confirmation';
}

// Idempotencia: evitar guardar dos veces el mismo código de pedido
$dupStmt = $conn->prepare('SELECT id, codigo_pedido, estado FROM pedidos WHERE codigo_pedido = ? LIMIT 1');
if ($dupStmt) {
    $dupStmt->bind_param('s', $orderCode);
    $dupStmt->execute();
    $dupRes = $dupStmt->get_result();
    $existing = $dupRes ? $dupRes->fetch_assoc() : null;
    $dupStmt->close();
    if ($existing) {
        $conn->close();
        apiJson([
            'exito' => true,
            'duplicado' => true,
            'server_verified' => true,
            'mensaje' => 'El pedido ya había sido registrado anteriormente.',
            'id_registro' => (int)$existing['id'],
            'codigo_pedido' => (string)$existing['codigo_pedido'],
            'estado' => (string)$existing['estado'],
        ], 200);
    }
}

$safeItems = [];
foreach (array_slice($items, 0, 50) as $it) {
    if (!is_array($it)) continue;
    $safeItems[] = [
        'sku' => substr((string)($it['sku'] ?? ''), 0, 50),
        'name' => substr((string)($it['name'] ?? ''), 0, 140),
        'qty' => max(1, (int)($it['quantity'] ?? 1)),
        'price' => max(0.0, (float)($it['price'] ?? 0)),
        'subtotal' => max(0.0, (float)($it['subtotal'] ?? 0)),
    ];
}
$itemsJson = json_encode($safeItems, JSON_UNESCAPED_UNICODE);

// Validar disponibilidad real de stock antes de guardar el pedido
$checkStock = $conn->prepare('SELECT name, stock FROM productos WHERE sku = ? LIMIT 1');
if ($checkStock) {
    foreach ($safeItems as $it) {
        $checkStock->bind_param('s', $it['sku']);
        $checkStock->execute();
        $stRes = $checkStock->get_result();
        $row = $stRes ? $stRes->fetch_assoc() : null;
        if ($row && (int)$row['stock'] < $it['qty']) {
            $avail = (int)$row['stock'];
            $pName = (string)$row['name'];
            $checkStock->close();
            $conn->close();
            apiJson([
                'exito' => false,
                'mensaje' => "Stock insuficiente para {$pName} (disponible: {$avail}, solicitado: {$it['qty']}). Ajusta la cantidad en tu carrito."
            ], 409);
        }
    }
    $checkStock->close();
}

$sql = 'INSERT INTO pedidos (usuario_id, codigo_pedido, cliente_nombre, cliente_celular, cliente_correo, metodo_entrega, direccion, distrito, referencia, metodo_pago, detalle_pago, cupon, subtotal, descuento, costo_envio, total, estado, items_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
$stmt = $conn->prepare($sql);
if (!$stmt) {
    error_log('Vigilix pedidos prepare error: ' . $conn->error);
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo preparar el registro del pedido.'], 500);
}

$stmt->bind_param(
    'isssssssssssddddss',
    $usuarioId,
    $orderCode,
    $clienteNombre,
    $clienteCelular,
    $clienteCorreo,
    $metodoEntrega,
    $direccion,
    $distrito,
    $referencia,
    $metodoPago,
    $detallePago,
    $cupon,
    $subtotal,
    $descuento,
    $costoEnvio,
    $total,
    $estado,
    $itemsJson
);

if (!$stmt->execute()) {
    error_log('Vigilix pedidos insert error: ' . $stmt->error);
    $stmt->close();
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo guardar el pedido en el servidor.'], 500);
}

$insertId = (int)$stmt->insert_id;
$stmt->close();

// Descontar stock automáticamente de la tabla productos (solo para pedidos confirmados o pendientes válidos)
if (in_array($estado, ['paid', 'pending-confirmation'], true)) {
    $stockStmt = $conn->prepare("UPDATE productos SET stock = GREATEST(0, stock - ?) WHERE sku = ?");
    if ($stockStmt) {
        foreach ($safeItems as $it) {
            $stockStmt->bind_param('is', $it['qty'], $it['sku']);
            $stockStmt->execute();
        }
        $stockStmt->close();
    }
}

$conn->close();
apiJson([
    'exito' => true,
    'server_verified' => true,
    'mensaje' => 'Pedido registrado y verificado en servidor.',
    'id_registro' => $insertId,
    'codigo_pedido' => $orderCode,
    'estado' => $estado,
], 201);
