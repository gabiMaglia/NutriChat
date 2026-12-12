<?php
// ============================================================
// NutriChat — envío de mails
// ============================================================
// Si en nutrichat-config.php están los datos de una casilla (SMTP_PASS y,
// si hace falta, SMTP_HOST, SMTP_PORT, SMTP_USER), se manda por SMTP, que
// es lo que menos cae en spam. Si no, se usa mail() del servidor, que en
// Hostinger suele andar pero llega peor.
//
//   define('SMTP_USER', 'nutrichat@tudominio.com');
//   define('SMTP_PASS', 'la clave de esa casilla');
//   define('SMTP_HOST', 'smtp.hostinger.com');   // opcional
//   define('SMTP_PORT', 465);                    // opcional: 465 (SSL) o 587 (STARTTLS)

function mail_configurado(): bool {
    return defined('SMTP_PASS') && SMTP_PASS !== '';
}

/** Manda un mail HTML. Devuelve true si el servidor lo aceptó. */
function enviar_mail(string $para, string $asunto, string $html): bool {
    $asuntoCod = '=?UTF-8?B?' . base64_encode($asunto) . '?=';
    if (mail_configurado()) {
        $host = defined('SMTP_HOST') ? SMTP_HOST : 'smtp.hostinger.com';
        $port = defined('SMTP_PORT') ? (int)SMTP_PORT : 465;
        $user = defined('SMTP_USER') ? SMTP_USER : '';
        $from = defined('SMTP_FROM') ? SMTP_FROM : $user;
        if ($user === '') return false;
        return mail_smtp($host, $port, $user, SMTP_PASS, $from, $para, $asuntoCod, $html);
    }
    $dominio = preg_replace('/^www\./', '', preg_replace('/[^a-zA-Z0-9.\-]/', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost')));
    $headers = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nFrom: NutriChat <noreply@{$dominio}>\r\n";
    return @mail($para, $asuntoCod, $html, $headers);
}

function mail_smtp(string $host, int $port, string $user, string $pass, string $from, string $to, string $subject, string $html): bool {
    try {
        $fp = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 15);
        if (!$fp) return false;
        stream_set_timeout($fp, 15);
        $leer = function () use ($fp) {
            $d = '';
            while (($l = fgets($fp, 515)) !== false) { $d .= $l; if (strlen($l) >= 4 && $l[3] === ' ') break; }
            return $d;
        };
        $cmd = function (string $c) use ($fp, $leer) { fwrite($fp, $c . "\r\n"); return $leer(); };

        $leer();
        $cmd('EHLO ' . $host);
        if ($port === 587) {
            $cmd('STARTTLS');
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) { fclose($fp); return false; }
            $cmd('EHLO ' . $host);
        }
        $cmd('AUTH LOGIN');
        $cmd(base64_encode($user));
        if (strpos($cmd(base64_encode($pass)), '235') === false) { fclose($fp); return false; }
        if (strpos($cmd('MAIL FROM:<' . $from . '>'), '250') === false) { fclose($fp); return false; }
        if (strpos($cmd('RCPT TO:<' . $to . '>'), '25') === false) { fclose($fp); return false; }
        $cmd('DATA');

        $dominio = substr(strrchr($from, '@') ?: '@nutrichat', 1);
        $msg  = 'Date: ' . date('r') . "\r\n";
        $msg .= 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $dominio . ">\r\n";
        $msg .= 'From: NutriChat <' . $from . ">\r\n";
        $msg .= 'To: <' . $to . ">\r\n";
        $msg .= 'Subject: ' . $subject . "\r\n";
        $msg .= "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n";
        $msg .= chunk_split(base64_encode($html));   // base64: ninguna línea empieza con "."
        $r = $cmd($msg . '.');
        $cmd('QUIT');
        fclose($fp);
        return strpos($r, '250') !== false;
    } catch (\Throwable $e) { return false; }
}
