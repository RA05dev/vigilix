<?php
declare(strict_types=1);

require_once __DIR__ . '/api/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    apiJson(['exito' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$data = apiReadJsonBody();
if (empty($data) && !empty($_POST)) {
    $data = $_POST;
}

$tipo = strtolower(trim((string)($data['tipo'] ?? 'reclamo'))) === 'queja' ? 'queja' : 'reclamo';
$nombre = trim((string)($data['nombre_completo'] ?? ''));
$tipoDoc = strtoupper(trim((string)($data['tipo_doc'] ?? 'DNI')));
if (!in_array($tipoDoc, ['DNI', 'CE', 'RUC', 'PASAPORTE'], true)) $tipoDoc = 'DNI';
$numDoc = trim((string)($data['num_doc'] ?? ''));
$correo = strtolower(trim((string)($data['correo'] ?? '')));
$telefono = trim((string)($data['telefono'] ?? ''));
$domicilio = trim((string)($data['domicilio'] ?? ''));
$codigoPedido = strtoupper(trim((string)($data['codigo_pedido'] ?? '')));
$monto = max(0.0, (float)($data['monto_reclamado'] ?? 0));
$descBien = trim((string)($data['descripcion_bien'] ?? ''));
$detalle = trim((string)($data['detalle'] ?? ''));
$pedidoCons = trim((string)($data['pedido_consumidor'] ?? ''));

if ($nombre === '' || $numDoc === '' || !filter_var($correo, FILTER_VALIDATE_EMAIL) || $telefono === '' || $domicilio === '' || $descBien === '' || $detalle === '' || $pedidoCons === '') {
    apiJson(['exito' => false, 'mensaje' => 'Completa todos los campos obligatorios de la Hoja de Reclamación.'], 422);
}

$conn = apiConnect();
$codigo = 'LR-' . date('Y') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
$estado = 'registrado';

$sql = 'INSERT INTO reclamaciones (codigo_reclamo, tipo, nombre_completo, tipo_doc, num_doc, correo, telefono, domicilio, codigo_pedido, monto_reclamado, descripcion_bien, detalle, pedido_consumidor, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
$stmt = $conn->prepare($sql);
if (!$stmt) {
    error_log('Vigilix reclamaciones prepare error: ' . $conn->error);
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo preparar el registro de la reclamación.'], 500);
}

$stmt->bind_param(
    'sssssssssdssss',
    $codigo,
    $tipo,
    $nombre,
    $tipoDoc,
    $numDoc,
    $correo,
    $telefono,
    $domicilio,
    $codigoPedido,
    $monto,
    $descBien,
    $detalle,
    $pedidoCons,
    $estado
);

if (!$stmt->execute()) {
    error_log('Vigilix reclamaciones insert error: ' . $stmt->error);
    $stmt->close();
    $conn->close();
    apiJson(['exito' => false, 'mensaje' => 'No se pudo registrar tu Hoja de Reclamación en el servidor.'], 500);
}

$insertId = (int)$stmt->insert_id;
$stmt->close();
$conn->close();

apiJson([
    'exito' => true,
    'mensaje' => 'Hoja de Reclamación registrada correctamente conforme al Reglamento del Libro de Reclamaciones.',
    'id_registro' => $insertId,
    'codigo_reclamo' => $codigo,
    'estado' => $estado,
    'fecha' => date('Y-m-d H:i:s'),
], 201);
