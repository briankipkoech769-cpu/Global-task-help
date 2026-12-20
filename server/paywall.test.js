const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

process.env.MYSQL_HOST = '127.0.0.1';
process.env.MYSQL_USER = 'test';
process.env.MYSQL_DATABASE = 'test';
process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough';
process.env.NODE_ENV = 'test';
process.env.MPESA_ENV = 'sandbox';
process.env.MPESA_CONSUMER_KEY = 'test-key';
process.env.MPESA_CONSUMER_SECRET = 'test-secret';
process.env.MPESA_SHORTCODE = '174379';
process.env.MPESA_PASSKEY = 'test-passkey';
process.env.MPESA_CALLBACK_URL = 'https://api.example.test/api/payments/mpesa/callback';

const state = {
    registrationPaid: 0,
    taskStatus: 'available',
    taskCategory: 'General',
    taskTitle: 'Sample task',
    taskLocation: null,
    taskReward: 0,
    taskAccess: [],
    payments: new Map(),
    submissions: [],
    databaseReady: true
};

const pool = {
    async execute(sql, params = []) {
        if (sql.includes('SELECT 1')) {
            if (!state.databaseReady) {
                throw new Error('test database unavailable');
            }
            return [[{ 1: 1 }], []];
        }
        if (sql.includes('SELECT registration_paid FROM users WHERE id = ?')) {
            return [[{ registration_paid: state.registrationPaid }], []];
        }
        if (sql.includes('SELECT tasks.id, tasks.title, tasks.category, tasks.location')) {
            return [[{
                id: 1,
                title: state.taskTitle,
                description: 'Private guest feedback.',
                instructions: 'Share honest first-hand feedback.',
                category: state.taskCategory,
                location: state.taskLocation,
                reward_amount: state.taskReward,
                currency: 'KES',
                status: state.taskStatus,
                unlocked: 0
            }], []];
        }
        if (sql.includes('SELECT tasks.id, tasks.title, tasks.description')) {
            return [state.taskAccess.length ? [{
                id: 1,
                title: state.taskTitle,
                category: state.taskCategory,
                location: state.taskLocation,
                reward_amount: state.taskReward,
                currency: 'KES',
                status: state.taskStatus
            }] : [], []];
        }
        if (sql.includes('SELECT id, category FROM tasks')) {
            return [state.taskStatus === 'available'
                ? [{ id: 1, category: state.taskCategory }]
                : [], []];
        }
        if (sql.includes('SELECT id FROM tasks')) {
            return [state.taskStatus === 'available' ? [{ id: 1 }] : [], []];
        }
        if (sql.includes('INSERT INTO task_submissions')) {
            state.submissions.push({
                userId: params[0],
                taskId: params[1],
                submission: params[2],
                stayAttested: params[3]
            });
            return [{ insertId: state.submissions.length }, []];
        }
        if (sql.includes('SELECT id FROM task_access')) {
            return [
                state.taskAccess.some(([userId, taskId]) =>
                    userId === params[0] && taskId === params[1]
                ) ? [{ id: 1 }] : [],
                []
            ];
        }
        if (sql.includes('SELECT payment_id, user_id, task_id, amount, phone, status')) {
            const payment = state.payments.get(params[0]);
            return [payment ? [{ ...payment }] : [], []];
        }
        if (sql.includes("SET status = 'failed'")) {
            const payment = state.payments.get(params[2]);
            if (payment && ['initiating', 'pending'].includes(payment.status)) {
                payment.status = 'failed';
                payment.checkout_request_id ||= params[0];
                payment.failure_reason = params[1];
            }
            return [{ affectedRows: payment ? 1 : 0 }, []];
        }
        throw new Error(`Unexpected pool query in paywall test: ${sql}`);
    },
    async getConnection() {
        return {
            async beginTransaction() {},
            async commit() {},
            async rollback() {},
            release() {},
            async execute(sql, params = []) {
                if (sql.includes('SELECT id, phone FROM users WHERE id = ? FOR UPDATE')) {
                    return [[{ id: 7, phone: '+254712345678' }], []];
                }
                if (sql.includes('SELECT id, category FROM tasks')) {
                    return [state.taskStatus === 'available'
                        ? [{ id: 1, category: state.taskCategory }]
                        : [], []];
                }
                if (sql.includes('SELECT * FROM payments WHERE payment_id = ? FOR UPDATE')) {
                    const payment = state.payments.get(params[0]);
                    return [payment ? [{ ...payment }] : [], []];
                }
                if (sql.includes('SELECT status FROM tasks WHERE id = ? FOR UPDATE')) {
                    return [[{ status: state.taskStatus }], []];
                }
                if (sql.includes('SELECT id FROM task_access WHERE user_id = ? AND task_id = ?')) {
                    return [
                        state.taskAccess.some(([userId, taskId]) =>
                            userId === params[0] && taskId === params[1]
                        ) ? [{ id: 1 }] : [],
                        []
                    ];
                }
                if (sql.includes('INSERT INTO task_access')) {
                    state.taskAccess.push([params[0], params[1]]);
                    return [{ insertId: state.taskAccess.length }, []];
                }
                if (sql.includes('UPDATE users SET registration_paid = 1')) {
                    state.registrationPaid = 1;
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("SET status = 'paid'")) {
                    const payment = state.payments.get(params[2]);
                    payment.status = 'paid';
                    payment.checkout_request_id = params[0];
                    payment.provider_receipt = params[1];
                    return [{ affectedRows: 1 }, []];
                }
                if (sql.includes("SET status = 'refund_requested'")) {
                    const payment = state.payments.get(params[3]);
                    payment.status = 'refund_requested';
                    payment.checkout_request_id = params[0];
                    payment.provider_receipt = params[1];
                    payment.failure_reason = params[2];
                    return [{ affectedRows: 1 }, []];
                }
                throw new Error(`Unexpected connection query in paywall test: ${sql}`);
            }
        };
    }
};

const databasePath = require.resolve('./database');
const databaseModule = new Module(databasePath);
databaseModule.exports = {
    createMysqlPool: () => pool,
    ensureSchema: async () => {}
};
databaseModule.loaded = true;
require.cache[databasePath] = databaseModule;
const { app } = require('./server');

const sessionToken = jwt.sign({ userId: 7 }, process.env.JWT_SECRET);
let server;
let baseUrl;

test('paid-access gates and verified M-Pesa callbacks are enforced server-side', async t => {
    state.registrationPaid = 0;
    state.taskStatus = 'available';
    state.taskCategory = 'General';
    state.taskTitle = 'Sample task';
    state.taskLocation = null;
    state.taskReward = 0;
    state.taskAccess = [];
    state.submissions = [];
    state.databaseReady = true;
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    await t.test('readiness endpoint reports database availability', async () => {
        const ready = await fetch(`${baseUrl}/api/health`);
        assert.equal(ready.status, 200);
        assert.deepEqual(await ready.json(), { success: true, status: 'ready' });

        state.databaseReady = false;
        const unavailable = await fetch(`${baseUrl}/api/health`);
        assert.equal(unavailable.status, 503);
        assert.deepEqual(await unavailable.json(), { success: false, status: 'not_ready' });
        state.databaseReady = true;
    });

    await t.test('unpaid users cannot list tasks; paid users need task access for details/submissions', async () => {
        const unpaid = await fetch(`${baseUrl}/api/tasks`, {
            headers: { Authorization: `Bearer ${sessionToken}` }
        });
        assert.equal(unpaid.status, 402);

        state.registrationPaid = 1;
        const details = await fetch(`${baseUrl}/api/tasks/1`, {
            headers: { Authorization: `Bearer ${sessionToken}` }
        });
        assert.equal(details.status, 402);
        assert.doesNotMatch(await details.text(), /instructions|description/i);

        const submission = await fetch(`${baseUrl}/api/tasks/1/submissions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${sessionToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ submission: 'x'.repeat(20) })
        });
        assert.equal(submission.status, 402);
    });

    await t.test('hotel cards disclose reward details and hotel submissions require self-attestation', async () => {
        state.registrationPaid = 1;
        state.taskCategory = 'hotel_review';
        state.taskTitle = 'The Velvet Room';
        state.taskLocation = 'Kilimani, Nairobi';
        state.taskReward = 500;

        const tasksResponse = await fetch(`${baseUrl}/api/tasks`, {
            headers: { Authorization: `Bearer ${sessionToken}` }
        });
        assert.equal(tasksResponse.status, 200);
        const { tasks } = await tasksResponse.json();
        assert.equal(tasks[0].location, 'Kilimani, Nairobi');
        assert.equal(tasks[0].rewardAmount, 500);
        assert.equal(tasks[0].accessFee, 80);

        const accessWithoutAttestation = await fetch(`${baseUrl}/api/tasks/1/access`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${sessionToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ stayAttested: false })
        });
        assert.equal(accessWithoutAttestation.status, 400);
        assert.equal(state.payments.size, 0);

        state.taskAccess = [[7, 1]];
        const hotelDetails = await fetch(`${baseUrl}/api/tasks/1`, {
            headers: { Authorization: `Bearer ${sessionToken}` }
        });
        assert.equal(hotelDetails.status, 200);
        const { task } = await hotelDetails.json();
        assert.equal(task.category, 'hotel_review');
        assert.equal(task.rewardAmount, 500);
        assert.equal(task.location, 'Kilimani, Nairobi');

        const feedback = 'The room was comfortable and the location worked well for my stay.';
        const missingAttestation = await fetch(`${baseUrl}/api/tasks/1/submissions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${sessionToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ submission: feedback })
        });
        assert.equal(missingAttestation.status, 400);
        assert.equal(state.submissions.length, 0);

        const attestedSubmission = await fetch(`${baseUrl}/api/tasks/1/submissions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${sessionToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ submission: feedback, stayAttested: true })
        });
        assert.equal(attestedSubmission.status, 201);
        assert.equal(state.submissions[0].stayAttested, 1);
        state.taskCategory = 'General';
        const ordinarySubmission = await fetch(`${baseUrl}/api/tasks/1/submissions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${sessionToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ submission: feedback })
        });
        assert.equal(ordinarySubmission.status, 201);
        assert.equal(state.submissions[1].stayAttested, 0);
        state.taskAccess = [];
    });

    const originalFetch = global.fetch;
    global.fetch = async (url, options = {}) => {
        const requestUrl = new URL(String(url));
        if (requestUrl.hostname !== 'sandbox.safaricom.co.ke') {
            return originalFetch(url, options);
        }
        if (requestUrl.pathname.includes('/oauth/')) {
            return {
                ok: true,
                status: 200,
                json: async () => ({ access_token: 'test-token', expires_in: '3600' })
            };
        }
        const request = JSON.parse(options.body);
        const resultCode = request.CheckoutRequestID === 'checkout-failed' ? '1032' : '0';
        return {
            ok: true,
            status: 200,
            json: async () => ({ ResponseCode: '0', ResultCode: resultCode })
        };
    };

    try {
        await t.test('duplicate successful callbacks grant registration once', async () => {
            state.payments.set('payment-registration', {
                payment_id: 'payment-registration',
                user_id: 7,
                task_id: null,
                amount: 100,
                phone: '+254712345678',
                status: 'pending',
                checkout_request_id: 'checkout-registration'
            });
            const callback = {
                Body: {
                    stkCallback: {
                        CheckoutRequestID: 'checkout-registration',
                        ResultCode: 0,
                        CallbackMetadata: {
                            Item: [
                                { Name: 'Amount', Value: 100 },
                                { Name: 'MpesaReceiptNumber', Value: 'RCP100' },
                                { Name: 'PhoneNumber', Value: 254712345678 }
                            ]
                        }
                    }
                }
            };
            const makeRequest = () => fetch(
                `${baseUrl}/api/payments/mpesa/callback?paymentId=payment-registration`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(callback)
                }
            );
            assert.equal((await makeRequest()).status, 200);
            assert.equal(state.registrationPaid, 1);
            assert.equal(state.payments.get('payment-registration').status, 'paid');
            assert.equal((await makeRequest()).status, 200);
            assert.equal(state.payments.get('payment-registration').status, 'paid');
        });

        await t.test('verified failed payments remain locked', async () => {
            state.payments.set('payment-failed', {
                payment_id: 'payment-failed',
                user_id: 7,
                task_id: 1,
                amount: 80,
                phone: '+254712345678',
                status: 'pending',
                checkout_request_id: 'checkout-failed'
            });
            const response = await fetch(
                `${baseUrl}/api/payments/mpesa/callback?paymentId=payment-failed`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        Body: {
                            stkCallback: {
                                CheckoutRequestID: 'checkout-failed',
                                ResultCode: 1032
                            }
                        }
                    })
                }
            );
            assert.equal(response.status, 200);
            assert.equal(state.payments.get('payment-failed').status, 'failed');
            assert.equal(state.taskAccess.length, 0);
        });

        await t.test('confirmed payment for an unavailable task records manual refund review', async () => {
            state.taskStatus = 'closed';
            state.payments.set('payment-refund', {
                payment_id: 'payment-refund',
                user_id: 7,
                task_id: 1,
                amount: 80,
                phone: '+254712345678',
                status: 'pending',
                checkout_request_id: 'checkout-refund'
            });
            const response = await fetch(
                `${baseUrl}/api/payments/mpesa/callback?paymentId=payment-refund`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        Body: {
                            stkCallback: {
                                CheckoutRequestID: 'checkout-refund',
                                ResultCode: 0,
                                CallbackMetadata: {
                                    Item: [
                                        { Name: 'Amount', Value: 80 },
                                        { Name: 'MpesaReceiptNumber', Value: 'RCP80' },
                                        { Name: 'PhoneNumber', Value: 254712345678 }
                                    ]
                                }
                            }
                        }
                    })
                }
            );
            assert.equal(response.status, 200);
            assert.equal(state.payments.get('payment-refund').status, 'refund_requested');
            assert.equal(state.taskAccess.length, 0);
        });
    } finally {
        global.fetch = originalFetch;
        await new Promise(resolve => server.close(resolve));
    }
});
