const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isValidEmail,
    isValidInternationalPhone,
    isValidTaskSubmission
} = require('./validation');
const { getAllowedOrigins } = require('./cors-config');

test('international phone validation follows E.164 digit limits', () => {
    assert.equal(isValidInternationalPhone('+254712345678'), true);
    assert.equal(isValidInternationalPhone('+1234567'), false);
    assert.equal(isValidInternationalPhone('254712345678'), false);
});

test('email validation accepts normal addresses and rejects malformed or oversized input', () => {
    assert.equal(isValidEmail('member@example.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail(`${'a'.repeat(245)}@example.com`), false);
});

test('task submissions enforce trimmed character bounds', () => {
    assert.equal(isValidTaskSubmission('x'.repeat(20)), true);
    assert.equal(isValidTaskSubmission(` ${'x'.repeat(20)} `), true);
    assert.equal(isValidTaskSubmission('x'.repeat(19)), false);
    assert.equal(isValidTaskSubmission('x'.repeat(5001)), false);
});

test('CORS origins are explicit in production and include localhost in development', () => {
    assert.deepEqual(
        getAllowedOrigins({
            NODE_ENV: 'production',
            FRONTEND_ORIGINS: 'https://app.example, https://admin.example'
        }),
        ['https://app.example', 'https://admin.example']
    );
    assert.deepEqual(
        getAllowedOrigins({ NODE_ENV: 'development' }),
        ['http://localhost:3000']
    );
});
