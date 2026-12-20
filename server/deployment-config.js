function validateProductionConfig(env = process.env) {
    if (env.NODE_ENV !== 'production') {
        return [];
    }

    const errors = [];
    const required = [
        'MYSQL_HOST',
        'MYSQL_USER',
        'MYSQL_DATABASE',
        'JWT_SECRET',
        'FRONTEND_ORIGINS',
        'MPESA_CONSUMER_KEY',
        'MPESA_CONSUMER_SECRET',
        'MPESA_SHORTCODE',
        'MPESA_PASSKEY',
        'MPESA_CALLBACK_URL',
        'MPESA_ENV'
    ];
    for (const name of required) {
        if (!env[name]?.trim()) {
            errors.push(`${name} is required`);
        }
    }

    const jwtSecret = env.JWT_SECRET || env.SESSION_SECRET || '';
    if (
        Buffer.byteLength(jwtSecret) < 32 ||
        /replace-with|change-me|your-secret/i.test(jwtSecret)
    ) {
        errors.push('JWT_SECRET must contain at least 32 bytes');
    }

    const origins = (env.FRONTEND_ORIGINS || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean);
    if (!origins.length) {
        errors.push('FRONTEND_ORIGINS must contain at least one HTTPS origin');
    }
    for (const origin of origins) {
        try {
            const url = new URL(origin);
            if (
                url.protocol !== 'https:' ||
                url.origin !== origin ||
                url.username ||
                url.password
            ) {
                errors.push(`FRONTEND_ORIGINS contains an invalid HTTPS origin: ${origin}`);
            }
        } catch {
            errors.push(`FRONTEND_ORIGINS contains an invalid URL: ${origin}`);
        }
    }

    if (env.MYSQL_SSL !== 'true' && !env.MYSQL_SSL_CA?.trim()) {
        errors.push('MYSQL_SSL=true or MYSQL_SSL_CA is required in production');
    }

    if (env.MPESA_ENV && !['sandbox', 'production'].includes(env.MPESA_ENV)) {
        errors.push('MPESA_ENV must be sandbox or production');
    }
    if (env.MPESA_SHORTCODE && !/^\d{5,7}$/.test(env.MPESA_SHORTCODE)) {
        errors.push('MPESA_SHORTCODE must contain 5 to 7 digits');
    }
    if (
        env.HOTEL_REVIEW_TASKS_ENABLED &&
        !['true', 'false'].includes(env.HOTEL_REVIEW_TASKS_ENABLED)
    ) {
        errors.push('HOTEL_REVIEW_TASKS_ENABLED must be true or false');
    }
    if (env.MPESA_CALLBACK_URL) {
        try {
            const callback = new URL(env.MPESA_CALLBACK_URL);
            if (
                callback.protocol !== 'https:' ||
                callback.pathname !== '/api/payments/mpesa/callback' ||
                ['localhost', '127.0.0.1'].includes(callback.hostname) ||
                /(^|\.)example\.(com|org|net)$/.test(callback.hostname) ||
                callback.hostname.endsWith('.test') ||
                callback.hostname.endsWith('.example')
            ) {
                errors.push('MPESA_CALLBACK_URL must be the public HTTPS API callback route');
            }
        } catch {
            errors.push('MPESA_CALLBACK_URL must be an absolute HTTPS URL');
        }
    }

    return errors;
}

module.exports = { validateProductionConfig };
