<?php
/**
 * SPACIX cPanel MySQL Database Configuration (PDO)
 */
return [
    'host' => '102.203.116.13',
    'port' => '3306',
    'database' => 'aixdqvdz_spacix',
    'username' => 'aixdqvdz_spacix',
    'password' => '@f33rinimi',
    'charset' => 'utf8mb4',
    'options' => [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ],
];
