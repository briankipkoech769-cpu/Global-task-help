const accessTokens = new Map();

class MpesaError extends Error {
    constructor(message, definitive = true) {
        super(message);
        this.name = 'MpesaError';
        this.definitive = definitive;
    }
}

function getMpesaConfig(env = process.env) {
    const missing = [
        'MPESA_CONSUMER_KEY',
        'MPESA_CONSUMER_SECRET',
        'MPESA_SHORTCODE',
        'MPESA_PASSKEY',
        'MPESA_CALLBACK_URL'
    ].filter(name => !env[name]);
    if (missing.length) {
        throw new MpesaError(`M-Pesa is not configured: ${missing.join(', ')}.`);
    }

    const mode = env.MPESA_ENV || 'sandbox';
    if (!['sandbox', 'production'].includes(mode)) {
        throw new MpesaError('MPESA_ENV must be sandbox or production.');
    }
    if (!/^\d{5,7}$/.test(env.MPESA_SHORTCODE)) {
        throw new MpesaError('MPESA_SHORTCODE must contain 5 to 7 digits.');
    }
    const transactionType = env.MPESA_TRANSACTION_TYPE || 'CustomerPayBillOnline';
    if (!['CustomerPayBillOnline', 'CustomerBuyGoodsOnline'].includes(transactionType)) {
        throw new MpesaError('MPESA_TRANSACTION_TYPE is not supported.');
    }

    let callbackUrl;
    try {
        callbackUrl = new URL(env.MPESA_CALLBACK_URL);
    } catch {
        throw new MpesaError('MPESA_CALLBACK_URL must be an absolute HTTPS URL.');
    }
    if (callbackUrl.protocol !== 'https:') {
        throw new MpesaError('MPESA_CALLBACK_URL must use HTTPS.');
    }

    return {
        apiBaseUrl: mode === 'production'
            ? 'https://api.safaricom.co.ke'
            : 'https://sandbox.safaricom.co.ke',
        callbackUrl: callbackUrl.toString(),
        consumerKey: env.MPESA_CONSUMER_KEY,
        consumerSecret: env.MPESA_CONSUMER_SECRET,
        passkey: env.MPESA_PASSKEY,
        shortcode: env.MPESA_SHORTCODE,
        transactionType
    };
}

function normalizeMpesaPhone(phone) {
    if (typeof phone !== 'string') {
        throw new MpesaError('A valid Kenyan M-Pesa phone number is required.');
    }
    let digits = phone.replace(/\D/g, '');
    if (digits.startsWith('0')) {
        digits = `254${digits.slice(1)}`;
    }
    if (!/^254[17]\d{8}$/.test(digits)) {
        throw new MpesaError('A valid Kenyan M-Pesa phone number is required.');
    }
    return digits;
}

function generateTimestamp(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`;
}

function createPassword(shortcode, passkey, timestamp) {
    return Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
}

function createCallbackUrl(baseUrl, paymentId) {
    const url = new URL(baseUrl);
    url.searchParams.set('paymentId', paymentId);
    return url.toString();
}

async function readJson(response, message, definitive = false) {
    try {
        return await response.json();
    } catch {
        throw new MpesaError(message, definitive);
    }
}

async function getAccessToken(config, fetchImpl) {
    const cacheKey = `${config.apiBaseUrl}:${config.consumerKey}`;
    const cached = accessTokens.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() + 30_000) {
        return cached.value;
    }

    let response;
    try {
        const credentials = Buffer.from(
            `${config.consumerKey}:${config.consumerSecret}`
        ).toString('base64');
        response = await fetchImpl(
            `${config.apiBaseUrl}/oauth/v1/generate?grant_type=client_credentials`,
            { headers: { Authorization: `Basic ${credentials}` } }
        );
    } catch {
        throw new MpesaError('Could not connect to M-Pesa authentication.', true);
    }
    const result = await readJson(
        response,
        'M-Pesa authentication returned an invalid response.',
        true
    );
    if (!response.ok || typeof result.access_token !== 'string') {
        throw new MpesaError('M-Pesa authentication failed.');
    }

    const expiresIn = Number(result.expires_in) || 300;
    accessTokens.set(cacheKey, {
        value: result.access_token,
        expiresAt: Date.now() + expiresIn * 1000
    });
    return result.access_token;
}

async function initiateStkPush(payment, env = process.env, fetchImpl = fetch) {
    const config = getMpesaConfig(env);
    const accessToken = await getAccessToken(config, fetchImpl);
    const timestamp = generateTimestamp();
    const callbackUrl = createCallbackUrl(config.callbackUrl, payment.paymentId);
    const shortcode = config.shortcode;
    const phone = normalizeMpesaPhone(payment.phone);
    const accountReference = `GTH${payment.paymentId.replace(/-/g, '').slice(0, 8)}`;
    const description = payment.kind === 'registration' ? 'Registration' : 'Task access';
    let response;

    try {
        response = await fetchImpl(
            `${config.apiBaseUrl}/mpesa/stkpush/v1/processrequest`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    BusinessShortCode: Number(shortcode),
                    Password: createPassword(shortcode, config.passkey, timestamp),
                    Timestamp: timestamp,
                    TransactionType: config.transactionType,
                    Amount: payment.amount,
                    PartyA: phone,
                    PartyB: Number(shortcode),
                    PhoneNumber: phone,
                    CallBackURL: callbackUrl,
                    AccountReference: accountReference,
                    TransactionDesc: description
                })
            }
        );
    } catch {
        throw new MpesaError(
            'M-Pesa did not confirm the checkout request. Check your phone before trying again.',
            false
        );
    }

    const result = await readJson(
        response,
        'M-Pesa returned an unclear checkout response. Check your phone before trying again.'
    );
    if (!response.ok || String(result.ResponseCode) !== '0') {
        throw new MpesaError(
            typeof result.ResponseDescription === 'string'
                ? result.ResponseDescription
                : 'M-Pesa could not start the checkout.',
            response.status < 500
        );
    }
    if (
        typeof result.CheckoutRequestID !== 'string' ||
        typeof result.MerchantRequestID !== 'string'
    ) {
        throw new MpesaError(
            'M-Pesa accepted the request without returning checkout identifiers.',
            false
        );
    }
    return {
        checkoutRequestId: result.CheckoutRequestID,
        merchantRequestId: result.MerchantRequestID
    };
}

async function queryStkStatus(checkoutRequestId, env = process.env, fetchImpl = fetch) {
    const config = getMpesaConfig(env);
    const accessToken = await getAccessToken(config, fetchImpl);
    const timestamp = generateTimestamp();
    let response;
    try {
        response = await fetchImpl(
            `${config.apiBaseUrl}/mpesa/stkpushquery/v1/query`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    BusinessShortCode: Number(config.shortcode),
                    Password: createPassword(config.shortcode, config.passkey, timestamp),
                    Timestamp: timestamp,
                    CheckoutRequestID: checkoutRequestId
                })
            }
        );
    } catch {
        throw new MpesaError('Could not verify the M-Pesa checkout.', false);
    }
    const result = await readJson(response, 'M-Pesa status query returned an invalid response.');
    if (!response.ok || String(result.ResponseCode) !== '0') {
        throw new MpesaError('M-Pesa could not verify the checkout.', false);
    }
    return result;
}

function getCallbackMetadata(callback) {
    const items = callback?.CallbackMetadata?.Item;
    if (!Array.isArray(items)) {
        return {};
    }
    return Object.fromEntries(
        items
            .filter(item => item && typeof item.Name === 'string')
            .map(item => [item.Name, item.Value])
    );
}

module.exports = {
    MpesaError,
    createCallbackUrl,
    createPassword,
    generateTimestamp,
    getCallbackMetadata,
    getMpesaConfig,
    initiateStkPush,
    normalizeMpesaPhone,
    queryStkStatus
};
