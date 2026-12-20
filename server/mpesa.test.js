const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createCallbackUrl,
    createPassword,
    generateTimestamp,
    getCallbackMetadata,
    getMpesaConfig,
    initiateStkPush,
    normalizeMpesaPhone
} = require('./mpesa');

const env = {
    MPESA_ENV: 'sandbox',
    MPESA_CONSUMER_KEY: 'test-key',
    MPESA_CONSUMER_SECRET: 'test-secret',
    MPESA_SHORTCODE: '174379',
    MPESA_PASSKEY: 'test-passkey',
    MPESA_CALLBACK_URL: 'https://api.example.test/api/payments/mpesa/callback'
};

test('M-Pesa configuration rejects missing credentials and non-HTTPS callbacks', () => {
    assert.throws(() => getMpesaConfig({}), /not configured/);
    assert.throws(
        () => getMpesaConfig({ ...env, MPESA_CALLBACK_URL: 'http://localhost/callback' }),
        /HTTPS/
    );
});

test('Kenyan phone numbers are normalized to the Daraja format', () => {
    assert.equal(normalizeMpesaPhone('+254712345678'), '254712345678');
    assert.equal(normalizeMpesaPhone('0712345678'), '254712345678');
    assert.throws(() => normalizeMpesaPhone('+14155550123'), /Kenyan/);
});

test('Daraja password, Nairobi timestamp, and callback correlation are built correctly', () => {
    assert.equal(
        generateTimestamp(new Date('2024-01-01T00:00:00.000Z')),
        '20240101030000'
    );
    assert.equal(
        Buffer.from(createPassword('174379', 'pass', '20240101030000'), 'base64').toString(),
        '174379pass20240101030000'
    );
    assert.equal(
        createCallbackUrl(env.MPESA_CALLBACK_URL, 'payment-123'),
        'https://api.example.test/api/payments/mpesa/callback?paymentId=payment-123'
    );
});

test('STK Push treats acceptance as pending and sends the requested amount and phone', async () => {
    const requests = [];
    const fetchImpl = async (url, options = {}) => {
        requests.push({ url, options });
        if (url.includes('/oauth/')) {
            return {
                ok: true,
                status: 200,
                json: async () => ({ access_token: 'sandbox-token', expires_in: '3600' })
            };
        }
        return {
            ok: true,
            status: 200,
            json: async () => ({
                ResponseCode: '0',
                CheckoutRequestID: 'checkout-1',
                MerchantRequestID: 'merchant-1'
            })
        };
    };

    const result = await initiateStkPush({
        paymentId: '00000000-0000-4000-8000-000000000001',
        kind: 'registration',
        phone: '+254712345678',
        amount: 100
    }, env, fetchImpl);

    assert.deepEqual(result, {
        checkoutRequestId: 'checkout-1',
        merchantRequestId: 'merchant-1'
    });
    assert.equal(requests.length, 2);
    const payload = JSON.parse(requests[1].options.body);
    assert.equal(payload.Amount, 100);
    assert.equal(payload.PhoneNumber, '254712345678');
    assert.match(payload.CallBackURL, /paymentId=00000000-0000-4000-8000-000000000001/);
    assert.equal(payload.TransactionDesc, 'Registration');
});

test('callback metadata is read without treating absent metadata as payment success', () => {
    assert.deepEqual(
        getCallbackMetadata({
            CallbackMetadata: {
                Item: [
                    { Name: 'Amount', Value: 80 },
                    { Name: 'MpesaReceiptNumber', Value: 'ABC123' }
                ]
            }
        }),
        { Amount: 80, MpesaReceiptNumber: 'ABC123' }
    );
    assert.deepEqual(getCallbackMetadata({}), {});
});
