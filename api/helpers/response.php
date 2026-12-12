<?php
// ============================================================
// NutriChat — Response Helper
// ============================================================

function sendSuccess(mixed $data = null, string $message = 'OK', int $code = 200): void {
    http_response_code($code);
    echo json_encode([
        'success' => true,
        'message' => $message,
        'data'    => $data,
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

function sendError(string $message = 'Error', int $code = 400, mixed $errors = null): void {
    http_response_code($code);
    $resp = ['success' => false, 'message' => $message];
    if ($errors !== null) $resp['errors'] = $errors;
    echo json_encode($resp, JSON_UNESCAPED_UNICODE);
    exit();
}

function sendPaginated(array $data, int $total, int $page, int $perPage): void {
    http_response_code(200);
    echo json_encode([
        'success'     => true,
        'data'        => $data,
        'pagination'  => [
            'total'    => $total,
            'page'     => $page,
            'per_page' => $perPage,
            'pages'    => (int)ceil($total / $perPage),
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

function getBody(): array {
    $raw = file_get_contents('php://input');
    return json_decode($raw, true) ?? [];
}
