<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

$conn = apiConnect();
apiStartSession();
$action = trim((string)($_GET['action'] ?? $_POST['action'] ?? 'me'));

if ($action === 'me') {
    $user = apiCurrentUser($conn);
    $conn->close();
    apiJson(['ok' => true, 'user' => $user]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    $conn->close();
    apiJson(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$data = apiReadJsonBody();

if ($action === 'register') {
    $nombre = trim((string)($data['nombre'] ?? ''));
    $correo = strtolower(trim((string)($data['correo'] ?? '')));
    $celular = trim((string)($data['celular'] ?? ''));
    $password = (string)($data['password'] ?? '');

    if (mb_strlen($nombre) < 3) {
        apiJson(['ok' => false, 'mensaje' => 'Ingresa tu nombre y apellido (mínimo 3 caracteres).'], 422);
    }
    if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
        apiJson(['ok' => false, 'mensaje' => 'Ingresa un correo electrónico válido.'], 422);
    }
    if (strlen($password) < 6) {
        apiJson(['ok' => false, 'mensaje' => 'La contraseña debe tener al menos 6 caracteres.'], 422);
    }

    $check = $conn->prepare("SELECT id FROM usuarios WHERE correo = ? LIMIT 1");
    $check->bind_param('s', $correo);
    $check->execute();
    if ($check->get_result()->num_rows > 0) {
        $check->close();
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'Ya existe una cuenta registrada con ese correo. Inicia sesión.'], 409);
    }
    $check->close();

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $conn->prepare("INSERT INTO usuarios (nombre, correo, celular, password_hash, rol, favoritos_json) VALUES (?, ?, ?, ?, 'cliente', '[]')");
    $stmt->bind_param('ssss', $nombre, $correo, $celular, $hash);
    if (!$stmt->execute()) {
        $stmt->close();
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'No se pudo crear la cuenta.'], 500);
    }
    $newId = (int)$stmt->insert_id;
    $stmt->close();

    session_regenerate_id(true);
    $_SESSION['vx_user_id'] = $newId;
    $user = apiCurrentUser($conn);
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Cuenta creada con éxito.', 'user' => $user], 201);
}

if ($action === 'login') {
    $correo = strtolower(trim((string)($data['correo'] ?? '')));
    $password = (string)($data['password'] ?? '');

    if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || $password === '') {
        apiJson(['ok' => false, 'mensaje' => 'Ingresa tu correo y contraseña.'], 422);
    }

    $stmt = $conn->prepare("SELECT id, password_hash FROM usuarios WHERE correo = ? LIMIT 1");
    $stmt->bind_param('s', $correo);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$row || !password_verify($password, (string)$row['password_hash'])) {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'Correo o contraseña incorrectos.'], 401);
    }

    session_regenerate_id(true);
    $_SESSION['vx_user_id'] = (int)$row['id'];
    $user = apiCurrentUser($conn);
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Sesión iniciada.', 'user' => $user]);
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'] ?? '', (bool)$params['secure'], (bool)$params['httponly']);
    }
    session_destroy();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Sesión cerrada.']);
}

if ($action === 'profile') {
    $user = apiRequireUser($conn);
    $nombre = trim((string)($data['nombre'] ?? $user['nombre']));
    $celular = trim((string)($data['celular'] ?? $user['celular']));
    $direccion = trim((string)($data['direccion'] ?? $user['direccion']));
    $distrito = trim((string)($data['distrito'] ?? $user['distrito']));

    if (mb_strlen($nombre) < 3) {
        apiJson(['ok' => false, 'mensaje' => 'El nombre debe tener al menos 3 caracteres.'], 422);
    }

    $stmt = $conn->prepare("UPDATE usuarios SET nombre = ?, celular = ?, direccion = ?, distrito = ? WHERE id = ?");
    $stmt->bind_param('ssssi', $nombre, $celular, $direccion, $distrito, $user['id']);
    $stmt->execute();
    $stmt->close();

    $updated = apiCurrentUser($conn);
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Datos actualizados correctamente.', 'user' => $updated]);
}

if ($action === 'change_password') {
    $user = apiRequireUser($conn);
    $currentPass = (string)($data['current_password'] ?? '');
    $newPass = (string)($data['new_password'] ?? '');

    if ($currentPass === '' || strlen($newPass) < 6) {
        apiJson(['ok' => false, 'mensaje' => 'La nueva contraseña debe tener al menos 6 caracteres.'], 422);
    }

    $stmt = $conn->prepare("SELECT password_hash FROM usuarios WHERE id = ? LIMIT 1");
    $stmt->bind_param('i', $user['id']);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$row || !password_verify($currentPass, (string)$row['password_hash'])) {
        $conn->close();
        apiJson(['ok' => false, 'mensaje' => 'La contraseña actual es incorrecta.'], 401);
    }

    $newHash = password_hash($newPass, PASSWORD_DEFAULT);
    $upd = $conn->prepare("UPDATE usuarios SET password_hash = ? WHERE id = ?");
    $upd->bind_param('si', $newHash, $user['id']);
    $upd->execute();
    $upd->close();
    $conn->close();
    apiJson(['ok' => true, 'mensaje' => 'Contraseña actualizada correctamente.']);
}

if ($action === 'wishlist') {
    $user = apiRequireUser($conn);
    $favoritos = is_array($data['favoritos'] ?? null) ? array_values(array_unique(array_slice(array_map('strval', $data['favoritos']), 0, 50))) : [];
    $json = json_encode($favoritos, JSON_UNESCAPED_UNICODE);
    $stmt = $conn->prepare("UPDATE usuarios SET favoritos_json = ? WHERE id = ?");
    $stmt->bind_param('si', $json, $user['id']);
    $stmt->execute();
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'favoritos' => $favoritos]);
}

if ($action === 'my_orders') {
    $user = apiRequireUser($conn);
    $stmt = $conn->prepare("SELECT codigo_pedido, cliente_nombre, metodo_entrega, direccion, distrito, metodo_pago, detalle_pago, cupon, subtotal, descuento, costo_envio, total, estado, items_json, creado_en FROM pedidos WHERE usuario_id = ? OR cliente_correo = ? ORDER BY id DESC LIMIT 50");
    $stmt->bind_param('is', $user['id'], $user['correo']);
    $stmt->execute();
    $res = $stmt->get_result();
    $orders = [];
    while ($row = $res->fetch_assoc()) {
        $row['items'] = json_decode((string)$row['items_json'], true) ?: [];
        unset($row['items_json']);
        $orders[] = $row;
    }
    $stmt->close();
    $conn->close();
    apiJson(['ok' => true, 'orders' => $orders]);
}

if ($action === 'my_quotes') {
    $user = apiRequireUser($conn);
    $quotes = [];
    $emailLower = strtolower(trim((string)$user['correo']));
    $uid = (int)$user['id'];

    $normalizeQuote = static function (array $row, int $fallbackIdx): array {
        $rid = (int)($row['id'] ?? $row['id_cotizacion'] ?? $row['id_cotizar'] ?? $fallbackIdx);
        return [
            'id' => $rid,
            'codigo_cotizacion' => (string)($row['codigo_cotizacion'] ?: ('COT-' . $rid)),
            'razon_social' => (string)($row['razon_social'] ?? $row['empresa'] ?? 'Empresa'),
            'solucion_proyecto' => (string)($row['solucion_proyecto'] ?? $row['solucion'] ?? 'Proyecto B2B'),
            'descripcion' => (string)($row['descripcion'] ?? $row['mensaje'] ?? ''),
            'total_estimado' => (float)($row['total_estimado'] ?? 0),
            'estado' => (string)($row['estado'] ?: 'recibida'),
            'respuesta_comercial' => (string)($row['respuesta_comercial'] ?? ''),
            'creado_en' => (string)($row['creado_en'] ?? $row['fecha'] ?? $row['fecha_registro'] ?? ''),
            'actualizado_en' => (string)($row['actualizado_en'] ?? ''),
        ];
    };

    $stmt = @$conn->prepare("SELECT * FROM cotizar WHERE usuario_id = ? OR LOWER(TRIM(correo)) = ? ORDER BY id DESC LIMIT 50");
    if ($stmt) {
        $stmt->bind_param('is', $uid, $emailLower);
        $stmt->execute();
        $res = $stmt->get_result();
        $idx = 1;
        while ($row = $res->fetch_assoc()) {
            $quotes[] = $normalizeQuote($row, $idx++);
        }
        $stmt->close();
    } else {
        // Fallback para tablas cotizar heredadas sin columnas usuario_id o id
        if ($r = @$conn->query("SELECT * FROM cotizar LIMIT 200")) {
            $idx = 1;
            while ($row = $r->fetch_assoc()) {
                $rowEmail = strtolower(trim((string)($row['correo'] ?? $row['email'] ?? '')));
                $rowUid = isset($row['usuario_id']) ? (int)$row['usuario_id'] : 0;
                if (($rowUid > 0 && $rowUid === $uid) || ($rowEmail !== '' && $rowEmail === $emailLower)) {
                    $quotes[] = $normalizeQuote($row, $idx);
                }
                $idx++;
            }
            $quotes = array_reverse($quotes);
        }
    }
    $conn->close();
    apiJson(['ok' => true, 'quotes' => $quotes]);
}

$conn->close();
apiJson(['ok' => false, 'mensaje' => 'Acción no reconocida.'], 400);
