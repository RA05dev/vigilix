<?php
declare(strict_types=1);

require_once __DIR__ . '/api/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    apiJson(['exito' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$fields = [
    'razon_social' => trim((string)($_POST['razon_social'] ?? '')),
    'ruc_dni' => trim((string)($_POST['ruc_dni'] ?? '')),
    'correo' => strtolower(trim((string)($_POST['correo'] ?? ''))),
    'telefono' => trim((string)($_POST['telefono'] ?? '')),
    'solucion_proyecto' => trim((string)($_POST['solucion_proyecto'] ?? '')),
    'descripcion' => trim((string)($_POST['descripcion'] ?? '')),
];

if ($fields['razon_social'] === '' || $fields['ruc_dni'] === '' || $fields['telefono'] === '' || $fields['descripcion'] === '') {
    apiJson(['exito' => false, 'mensaje' => 'Completa todos los campos obligatorios.'], 422);
}
if (!filter_var($fields['correo'], FILTER_VALIDATE_EMAIL)) {
    apiJson(['exito' => false, 'mensaje' => 'Ingresa un correo válido.'], 422);
}
foreach ($fields as $value) {
    if (mb_strlen($value) > 2000) {
        apiJson(['exito' => false, 'mensaje' => 'Uno de los campos supera el tamaño permitido.'], 422);
    }
}

$totalEstimado = filter_var($_POST['total_estimado'] ?? 0, FILTER_VALIDATE_FLOAT);
$totalEstimado = $totalEstimado === false ? 0.0 : max(0.0, (float)$totalEstimado);

$conn = apiConnect();
$user = apiCurrentUser($conn);
$usuarioId = $user ? (int)$user['id'] : null;
$codigo = 'COT-' . date('Y') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
$estado = 'recibida';

$sql = 'INSERT INTO cotizar (codigo_cotizacion, usuario_id, razon_social, ruc_dni, correo, telefono, solucion_proyecto, descripcion, total_estimado, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
$stmt = $conn->prepare($sql);
if (!$stmt) {
    error_log('Vigilix cotizar prepare error: ' . $conn->error);
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo registrar la cotización en este momento.'], 500);
}

$stmt->bind_param(
    'sissssssds',
    $codigo,
    $usuarioId,
    $fields['razon_social'],
    $fields['ruc_dni'],
    $fields['correo'],
    $fields['telefono'],
    $fields['solucion_proyecto'],
    $fields['descripcion'],
    $totalEstimado,
    $estado
);

if (!$stmt->execute()) {
    error_log('Vigilix cotizar insert error: ' . $stmt->error);
    $stmt->close();
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo registrar la cotización en este momento.'], 500);
}

$insertId = (int)$stmt->insert_id;
$stmt->close();
$conn->close();

apiJson([
    'exito' => true,
    'mensaje' => 'Cotización B2B registrada con código de seguimiento.',
    'id_generado' => $insertId,
    'codigo_cotizacion' => $codigo,
    'estado' => $estado,
], 201);
