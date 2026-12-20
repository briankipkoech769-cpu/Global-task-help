const test = require('node:test');
const assert = require('node:assert/strict');
const { validateProductionConfig } = require('./deployment-config');

const validProductionConfig = {
    NODE_ENV: 'production',
    MYSQL_HOST: 'mysql.internal',
    MYSQL_USER: 'global_task_hub',
    MYSQL_DATABASE: 'global_task_hub',
    MYSQL_SSL: 'true',
    JWT_SECRET: 'a'.repeat(48),
    FRONTEND_ORIGINS: 'https://app.example.org',
    MPESA_ENV: 'sandbox',
    MPESA_CONSUMER_KEY: 'sandbox-key',
    MPESA_CONSUMER_SECRET: 'sandbox-secret',
    MPESA_SHORTCODE: '174379',
    MPESA_PASSKEY: 'sandbox-passkey',
    MPESA_CALLBACK_URL: 'https://api.globaltaskhub.co.ke/api/payments/mpesa/callback'
};

test('production configuration accepts valid HTTPS, TLS, and payment settings', () => {
    assert.deepEqual(validateProductionConfig(validProductionConfig), []);
});

test('production configuration rejects missing secrets, insecure origins, and callback URLs', () => {
    const errors = validateProductionConfig({
        ...validProductionConfig,
        JWT_SECRET: 'short',
        MYSQL_SSL: 'false',
        FRONTEND_ORIGINS: 'http://app.example.org, *',
        MPESA_CALLBACK_URL: 'https://example.com/callback'
    });

    assert.ok(errors.some(error => error.includes('JWT_SECRET')));
    assert.ok(errors.some(error => error.includes('MYSQL_SSL')));
    assert.ok(errors.some(error => error.includes('FRONTEND_ORIGINS')));
    assert.ok(errors.some(error => error.includes('MPESA_CALLBACK_URL')));
});

test('production configuration rejects placeholder secrets and demo callback domains', () => {
    const errors = validateProductionConfig({
        ...validProductionConfig,
        JWT_SECRET: 'replace-with-a-long-random-secret-that-is-not-safe',
        MPESA_CALLBACK_URL: 'https://api.example.org/api/payments/mpesa/callback'
    });

    assert.ok(errors.some(error => error.includes('JWT_SECRET')));
    assert.ok(errors.some(error => error.includes('MPESA_CALLBACK_URL')));
});

test('non-production configurations are not subject to deployment checks', () => {
    assert.deepEqual(validateProductionConfig({ NODE_ENV: 'development' }), []);
});
