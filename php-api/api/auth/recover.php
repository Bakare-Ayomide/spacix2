<?php
require_once __DIR__ . '/../db.php';
readJsonBody();
sendJson([
    'success' => true,
    'message' => 'If an account exists with this email, recovery instructions have been sent.'
]);
