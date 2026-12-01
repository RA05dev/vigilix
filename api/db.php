<?php
declare(strict_types=1);

ini_set('display_errors', '0');
error_reporting(E_ALL);
mysqli_report(MYSQLI_REPORT_OFF);

function apiStartSession(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
        session_set_cookie_params([
            'lifetime' => 60 * 60 * 24 * 7,
            'path' => '/',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }
}

function apiJson(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function apiReadJsonBody(): array
{
    $raw = file_get_contents('php://input');
    $decoded = json_decode($raw ?: '{}', true);
    return is_array($decoded) ? $decoded : [];
}

function apiConfig(): array
{
    $configFile = dirname(__DIR__) . '/config.local.php';
    if (!is_file($configFile)) {
        apiJson(['ok' => false, 'mensaje' => 'El servidor aún no tiene configurado config.local.php.'], 503);
    }
    $config = require $configFile;
    foreach (['host', 'user', 'pass', 'db'] as $key) {
        if (!isset($config[$key]) || !is_string($config[$key])) {
            apiJson(['ok' => false, 'mensaje' => 'Configuración de base de datos incompleta.'], 503);
        }
    }
    return $config;
}

function apiConnect(): mysqli
{
    $config = apiConfig();
    $conn = @new mysqli($config['host'], $config['user'], $config['pass'], $config['db']);
    if ($conn->connect_errno) {
        error_log('Vigilix MySQL error: ' . $conn->connect_error);
        apiJson(['ok' => false, 'mensaje' => 'No se pudo conectar con la base de datos.'], 503);
    }
    $conn->set_charset('utf8mb4');
    apiEnsureSchema($conn, $config);
    return $conn;
}

function apiEnsureSchema(mysqli $conn, array $config): void
{
    $conn->query("CREATE TABLE IF NOT EXISTS usuarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(140) NOT NULL,
        correo VARCHAR(160) NOT NULL UNIQUE,
        celular VARCHAR(30) DEFAULT '',
        password_hash VARCHAR(255) NOT NULL,
        rol ENUM('cliente','admin') NOT NULL DEFAULT 'cliente',
        direccion VARCHAR(255) DEFAULT '',
        distrito VARCHAR(120) DEFAULT '',
        favoritos_json TEXT,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $conn->query("CREATE TABLE IF NOT EXISTS productos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        sku VARCHAR(50) NOT NULL UNIQUE,
        name VARCHAR(200) NOT NULL,
        short_name VARCHAR(160) DEFAULT '',
        price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        old_price DECIMAL(10,2) DEFAULT NULL,
        stock INT NOT NULL DEFAULT 10,
        category VARCHAR(100) NOT NULL,
        filter_group VARCHAR(40) NOT NULL DEFAULT 'cctv',
        brand VARCHAR(80) DEFAULT 'VIGILIX',
        image VARCHAR(500) DEFAULT 'assets/camera-bullet.svg',
        fallback_image VARCHAR(500) DEFAULT '',
        featured TINYINT(1) NOT NULL DEFAULT 0,
        new_arrival TINYINT(1) NOT NULL DEFAULT 0,
        arrival_tag VARCHAR(60) DEFAULT '',
        license_badge VARCHAR(60) DEFAULT '',
        license_icon VARCHAR(60) DEFAULT '',
        description TEXT,
        features_json TEXT,
        specs_json TEXT,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $conn->query("CREATE TABLE IF NOT EXISTS cupones (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        type ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
        value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        min_subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        label VARCHAR(160) DEFAULT '',
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $conn->query("CREATE TABLE IF NOT EXISTS pedidos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT DEFAULT NULL,
        codigo_pedido VARCHAR(40) NOT NULL UNIQUE,
        cliente_nombre VARCHAR(150) NOT NULL,
        cliente_celular VARCHAR(30) NOT NULL,
        cliente_correo VARCHAR(150) NOT NULL,
        metodo_entrega VARCHAR(40) NOT NULL,
        direccion VARCHAR(255) DEFAULT '',
        distrito VARCHAR(120) DEFAULT '',
        referencia VARCHAR(255) DEFAULT '',
        metodo_pago VARCHAR(40) NOT NULL,
        detalle_pago VARCHAR(255) DEFAULT '',
        cupon VARCHAR(40) DEFAULT '',
        subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        descuento DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        costo_envio DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        estado VARCHAR(40) NOT NULL DEFAULT 'pending-confirmation',
        items_json TEXT NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Asegurar columna usuario_id si la tabla pedidos ya existía de antes
    $colCheck = $conn->query("SHOW COLUMNS FROM pedidos LIKE 'usuario_id'");
    if ($colCheck && $colCheck->num_rows === 0) {
        $conn->query("ALTER TABLE pedidos ADD COLUMN usuario_id INT DEFAULT NULL AFTER id");
    }

    // Asegurar columna old_price en productos si la tabla ya existía
    $oldPriceCol = $conn->query("SHOW COLUMNS FROM productos LIKE 'old_price'");
    if ($oldPriceCol && $oldPriceCol->num_rows === 0) {
        $conn->query("ALTER TABLE productos ADD COLUMN old_price DECIMAL(10,2) DEFAULT NULL AFTER price");
    }

    // Tabla cotizar (Cotizaciones B2B con código y seguimiento)
    $conn->query("CREATE TABLE IF NOT EXISTS cotizar (
        id INT AUTO_INCREMENT PRIMARY KEY,
        codigo_cotizacion VARCHAR(40) DEFAULT NULL,
        usuario_id INT DEFAULT NULL,
        razon_social VARCHAR(180) NOT NULL,
        ruc_dni VARCHAR(30) NOT NULL,
        correo VARCHAR(160) NOT NULL,
        telefono VARCHAR(40) NOT NULL,
        solucion_proyecto VARCHAR(160) NOT NULL,
        descripcion TEXT NOT NULL,
        total_estimado DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        estado VARCHAR(40) NOT NULL DEFAULT 'recibida',
        respuesta_comercial TEXT DEFAULT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NULL DEFAULT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $cotCols = [
        'codigo_cotizacion' => "ALTER TABLE cotizar ADD COLUMN codigo_cotizacion VARCHAR(40) DEFAULT NULL",
        'usuario_id' => "ALTER TABLE cotizar ADD COLUMN usuario_id INT DEFAULT NULL",
        'total_estimado' => "ALTER TABLE cotizar ADD COLUMN total_estimado DECIMAL(10,2) NOT NULL DEFAULT 0.00",
        'estado' => "ALTER TABLE cotizar ADD COLUMN estado VARCHAR(40) NOT NULL DEFAULT 'recibida'",
        'respuesta_comercial' => "ALTER TABLE cotizar ADD COLUMN respuesta_comercial TEXT DEFAULT NULL",
        'creado_en' => "ALTER TABLE cotizar ADD COLUMN creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
        'actualizado_en' => "ALTER TABLE cotizar ADD COLUMN actualizado_en TIMESTAMP NULL DEFAULT NULL",
    ];
    foreach ($cotCols as $colName => $alterSql) {
        $chk = $conn->query("SHOW COLUMNS FROM cotizar LIKE '{$colName}'");
        if ($chk && $chk->num_rows === 0) {
            $conn->query($alterSql);
        }
    }

    // Tabla Libro de Reclamaciones Virtual (INDECOPI - D.S. N° 011-2011-PCM)
    $conn->query("CREATE TABLE IF NOT EXISTS reclamaciones (
        id INT AUTO_INCREMENT PRIMARY KEY,
        codigo_reclamo VARCHAR(40) NOT NULL UNIQUE,
        tipo ENUM('reclamo','queja') NOT NULL DEFAULT 'reclamo',
        nombre_completo VARCHAR(160) NOT NULL,
        tipo_doc VARCHAR(20) NOT NULL DEFAULT 'DNI',
        num_doc VARCHAR(30) NOT NULL,
        correo VARCHAR(160) NOT NULL,
        telefono VARCHAR(30) NOT NULL,
        domicilio VARCHAR(255) NOT NULL,
        codigo_pedido VARCHAR(40) DEFAULT '',
        monto_reclamado DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        descripcion_bien VARCHAR(255) NOT NULL,
        detalle TEXT NOT NULL,
        pedido_consumidor TEXT NOT NULL,
        estado VARCHAR(30) NOT NULL DEFAULT 'registrado',
        respuesta_empresa TEXT DEFAULT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NULL DEFAULT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Tabla de configuración de tienda (barra promocional, etc.)
    $conn->query("CREATE TABLE IF NOT EXISTS configuracion (
        clave VARCHAR(60) PRIMARY KEY,
        valor TEXT NOT NULL,
        actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $promoDefault = json_encode([
        'enabled' => true,
        'text' => 'Envío GRATIS en Lima desde S/ 500 · Usa el cupón VIGILIX10 (10% dcto.) · Pagos con Tarjeta, Yape y Plin',
        'cta_text' => 'Ver ofertas',
        'cta_url' => 'index.html#equipos'
    ], JSON_UNESCAPED_UNICODE);
    $stmtCfg = $conn->prepare("INSERT IGNORE INTO configuracion (clave, valor) VALUES ('promo_bar', ?)");
    if ($stmtCfg) {
        $stmtCfg->bind_param('s', $promoDefault);
        $stmtCfg->execute();
        $stmtCfg->close();
    }

    $contactDefault = json_encode([
        'empresa' => 'Vigilix Security Distribution S.A.C.',
        'ruc' => '20601234567',
        'whatsapp' => '51987654321',
        'yape_plin' => '987 654 321',
        'telefono' => '+51 (01) 640-9800 / Anexo 104',
        'correo' => 'proyectos@vigilix-security.com',
        'direccion' => 'Av. Javier Prado Este 4200, Santiago de Surco, Lima',
        'horario' => 'L-V 8:30 a 18:30 · Sáb 9:00 a 13:00'
    ], JSON_UNESCAPED_UNICODE);
    $stmtContact = $conn->prepare("INSERT IGNORE INTO configuracion (clave, valor) VALUES ('site_contact', ?)");
    if ($stmtContact) {
        $stmtContact->bind_param('s', $contactDefault);
        $stmtContact->execute();
        $stmtContact->close();
    }

    // Sembrar administrador inicial si aún no existe ningún admin
    $adminRes = $conn->query("SELECT id FROM usuarios WHERE rol = 'admin' LIMIT 1");
    if ($adminRes && $adminRes->num_rows === 0) {
        $adminEmail = strtolower(trim((string)($config['admin_email'] ?? 'admin@vigilix.pe')));
        $adminPass = (string)($config['admin_password'] ?? 'VigilixAdmin2026!');
        $adminName = trim((string)($config['admin_name'] ?? 'Administrador Vigilix'));
        $hash = password_hash($adminPass, PASSWORD_DEFAULT);
        $stmt = $conn->prepare("INSERT IGNORE INTO usuarios (nombre, correo, celular, password_hash, rol, favoritos_json) VALUES (?, ?, '987654321', ?, 'admin', '[]')");
        if ($stmt) {
            $stmt->bind_param('sss', $adminName, $adminEmail, $hash);
            $stmt->execute();
            $stmt->close();
        }
    }

    // Sembrar cupones iniciales si la tabla está vacía
    $cupRes = $conn->query("SELECT id FROM cupones LIMIT 1");
    if ($cupRes && $cupRes->num_rows === 0) {
        $defaults = [
            ['VIGILIX10', 'percent', 10.0, 100.0, '10% de descuento en tu compra'],
            ['PROYECTO5', 'percent', 5.0, 0.0, '5% de descuento para integradores'],
            ['BIENVENIDO', 'fixed', 20.0, 150.0, 'S/ 20.00 de descuento de bienvenida'],
        ];
        $stmt = $conn->prepare("INSERT IGNORE INTO cupones (code, type, value, min_subtotal, label, activo) VALUES (?, ?, ?, ?, ?, 1)");
        if ($stmt) {
            foreach ($defaults as $d) {
                $stmt->bind_param('ssdds', $d[0], $d[1], $d[2], $d[3], $d[4]);
                $stmt->execute();
            }
            $stmt->close();
        }
    }
}

function apiCurrentUser(mysqli $conn): ?array
{
    apiStartSession();
    $uid = (int)($_SESSION['vx_user_id'] ?? 0);
    if ($uid <= 0) return null;

    $stmt = $conn->prepare("SELECT id, nombre, correo, celular, rol, direccion, distrito, favoritos_json, creado_en FROM usuarios WHERE id = ? LIMIT 1");
    if (!$stmt) return null;
    $stmt->bind_param('i', $uid);
    $stmt->execute();
    $res = $stmt->get_result();
    $row = $res ? $res->fetch_assoc() : null;
    $stmt->close();
    if (!$row) return null;

    $favs = json_decode((string)($row['favoritos_json'] ?? '[]'), true);
    return [
        'id' => (int)$row['id'],
        'nombre' => (string)$row['nombre'],
        'correo' => (string)$row['correo'],
        'celular' => (string)$row['celular'],
        'rol' => (string)$row['rol'],
        'direccion' => (string)$row['direccion'],
        'distrito' => (string)$row['distrito'],
        'favoritos' => is_array($favs) ? array_values($favs) : [],
        'creado_en' => (string)$row['creado_en'],
    ];
}

function apiRequireUser(mysqli $conn): array
{
    $user = apiCurrentUser($conn);
    if (!$user) {
        apiJson(['ok' => false, 'mensaje' => 'Debes iniciar sesión para continuar.'], 401);
    }
    return $user;
}

function apiRequireAdmin(mysqli $conn): array
{
    $user = apiRequireUser($conn);
    if ($user['rol'] !== 'admin') {
        apiJson(['ok' => false, 'mensaje' => 'Acceso restringido solo a administradores.'], 403);
    }
    return $user;
}
