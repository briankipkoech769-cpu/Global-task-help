require('dotenv').config({
    path: require('path').resolve(__dirname, '../.env')
});

const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { createMysqlPool, ensureSchema } = require('./database');
const { getAllowedOrigins } = require('./cors-config');
const hotelReviewTasks = require('../shared/hotel-review-tasks.json');
const { validateProductionConfig } = require('./deployment-config');
const {
    isValidEmail,
    isValidInternationalPhone,
    isValidTaskSubmission
} = require('./validation');
const {
    MpesaError,
    getCallbackMetadata,
    getMpesaConfig,
    initiateStkPush,
    normalizeMpesaPhone,
    queryStkStatus
} = require('./mpesa');

const app = express();
const deploymentErrors = validateProductionConfig(process.env);
if (deploymentErrors.length) {
    throw new Error(`Invalid production configuration:\n- ${deploymentErrors.join('\n- ')}`);
}
const allowedOrigins = getAllowedOrigins();
const jwtSecret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
const accountActivationFeeKes = 100;
const taskAccessFeeKes = 80;
const hotelReviewTasksEnabled =
    process.env.NODE_ENV !== 'production' ||
    process.env.HOTEL_REVIEW_TASKS_ENABLED === 'true';

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Origin not allowed by CORS.'));
    }
}));
app.use(express.json());

const pool = createMysqlPool();

let client = null;
if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_API_KEY &&
    process.env.TWILIO_API_SECRET &&
    process.env.TWILIO_PHONE_NUMBER
) {
    client = twilio(
        process.env.TWILIO_API_KEY,
        process.env.TWILIO_API_SECRET,
        { accountSid: process.env.TWILIO_ACCOUNT_SID }
    );
}

app.get('/', (req, res) => {
    res.send('GLOBAL TASK HUB API');
});

app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: 'Global Task Hub API connection works!'
    });
});

app.get('/api/health', async (req, res) => {
    try {
        await pool.execute('SELECT 1');
        return res.json({ success: true, status: 'ready' });
    } catch (error) {
        console.error('Readiness check failed:', error.message);
        return res.status(503).json({
            success: false,
            status: 'not_ready'
        });
    }
});

app.get('/api/payments/pricing', (req, res) => {
    return res.json({
        success: true,
        registrationFee: accountActivationFeeKes,
        taskAccessFee: taskAccessFeeKes,
        currency: 'KES'
    });
});

app.post('/api/register', async (req, res) => {
    try {
        const {
            username,
            fullName,
            email,
            country,
            phone,
            password,
            referralCode,
            termsAccepted
        } = req.body;

        if (
            typeof username !== 'string' ||
            typeof fullName !== 'string' ||
            typeof email !== 'string' ||
            typeof country !== 'string' ||
            typeof phone !== 'string' ||
            typeof password !== 'string' ||
            !username.trim() ||
            !fullName.trim() ||
            !email.trim() ||
            !country.trim() ||
            !phone.trim() ||
            !password ||
            termsAccepted !== true ||
            (referralCode !== undefined && typeof referralCode !== 'string')
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please complete all fields.'
            });
        }

        if (username.trim().length < 3 || username.trim().length > 32) {
            return res.status(400).json({
                success: false,
                message: 'Username must be between 3 and 32 characters.'
            });
        }

        if (fullName.trim().length > 255) {
            return res.status(400).json({
                success: false,
                message: 'Full name must be 255 characters or fewer.'
            });
        }
        if (!isValidEmail(email.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid email address.'
            });
        }
        if ((referralCode || '').trim().length > 64) {
            return res.status(400).json({
                success: false,
                message: 'Referral code must be 64 characters or fewer.'
            });
        }

        if (!isValidInternationalPhone(phone.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid international phone number.'
            });
        }
        try {
            normalizeMpesaPhone(phone.trim());
        } catch {
            return res.status(400).json({
                success: false,
                message: 'Account activation requires a valid Kenyan M-Pesa phone number.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must have at least 8 characters.'
            });
        }
        if (!jwtSecret) {
            return res.status(500).json({
                success: false,
                message: 'Login security is not configured.'
            });
        }
        const normalizedPhone = phone.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedReferralCode = referralCode?.trim() || null;
        const [existingUsers] = await pool.execute(
            'SELECT id, password, registration_paid FROM users WHERE phone = ?',
            [normalizedPhone]
        );
        let userId;
        if (existingUsers.length) {
            const existing = existingUsers[0];
            if (Boolean(existing.registration_paid)) {
                return res.status(409).json({
                    success: false,
                    message: 'This phone number is already registered. Please sign in.'
                });
            }
            if (!(await bcrypt.compare(password, existing.password))) {
                return res.status(409).json({
                    success: false,
                    message: 'This phone has a pending registration. Use its original password or contact support.'
                });
            }
            userId = Number(existing.id);
            await pool.execute(
                `UPDATE users
                 SET username = ?, full_name = ?, email = ?, country = ?,
                     referral_code = ?, terms_accepted_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [
                    username.trim(),
                    fullName.trim(),
                    normalizedEmail,
                    country.trim(),
                    normalizedReferralCode,
                    userId
                ]
            );
        } else {
            const hashedPassword = await bcrypt.hash(password, 12);
            const [result] = await pool.execute(
                `INSERT INTO users
                 (username, full_name, email, country, phone, password,
                  referral_code, terms_accepted_at, registration_paid)
                 VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 0)`,
                [
                    username.trim(),
                    fullName.trim(),
                    normalizedEmail,
                    country.trim(),
                    normalizedPhone,
                    hashedPassword,
                    normalizedReferralCode
                ]
            );
            userId = Number(result.insertId);
        }

        const token = jwt.sign(
            { userId },
            jwtSecret,
            { expiresIn: '1h' }
        );
        return res.status(201).json({
            success: true,
            message: 'Account created. Activate it with the one-time KSh 100 fee to access tasks.',
            token,
            user: {
                id: userId,
                username: username.trim(),
                activated: false,
                registrationPaid: false
            }
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'This phone number or email address is already registered.'
            });
        }
        console.error('Registration error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Registration failed. Please try again.'
        });
    }
});

function createPaymentStatusToken(paymentId, userId) {
    return jwt.sign(
        { scope: 'payment_status', paymentId, userId },
        jwtSecret,
        { expiresIn: '30m' }
    );
}

async function startPaymentCheckout(payment) {
    let checkout;
    try {
        checkout = await initiateStkPush(payment);
    } catch (error) {
        if (error instanceof MpesaError && error.definitive) {
            await pool.execute(
                `UPDATE payments SET status = 'failed', failure_reason = ?
                 WHERE payment_id = ? AND status = 'initiating'`,
                [error.message.slice(0, 255), payment.paymentId]
            );
            return { status: 'failed', message: error.message };
        }
        console.error('M-Pesa checkout status is uncertain:', error.message);
        return {
            status: 'initiating',
            message: 'We could not confirm the prompt request. Check your phone before trying again.'
        };
    }

    try {
        await pool.execute(
            `UPDATE payments
             SET status = 'pending', merchant_request_id = ?, checkout_request_id = ?
             WHERE payment_id = ? AND status = 'initiating'`,
            [checkout.merchantRequestId, checkout.checkoutRequestId, payment.paymentId]
        );
        return { status: 'pending' };
    } catch (error) {
        console.error('Could not save M-Pesa checkout identifiers:', error.message);
        return {
            status: 'initiating',
            message: 'The prompt may have been sent. Check your phone before trying again.'
        };
    }
}

async function authenticateToken(req, res, next, allowUnpaid = false) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Please log in to continue.'
        });
    }

    if (!jwtSecret) {
        return res.status(500).json({
            success: false,
            message: 'Login security is not configured.'
        });
    }

    let decoded;
    try {
        decoded = jwt.verify(authHeader.slice(7), jwtSecret);
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Your session has expired. Please log in again.'
        });
    }
    if (!Number.isSafeInteger(decoded.userId) || decoded.scope) {
        return res.status(401).json({
            success: false,
            message: 'Your session has expired. Please log in again.'
        });
    }
    try {
        const [users] = await pool.execute(
            'SELECT registration_paid FROM users WHERE id = ?',
            [decoded.userId]
        );
        if (!users.length) {
            return res.status(401).json({
                success: false,
                message: 'This account no longer exists.'
            });
        }
        if (!allowUnpaid && !Boolean(users[0].registration_paid)) {
            return res.status(402).json({
                success: false,
                message: 'Complete the one-time activation payment before continuing.'
            });
        }
        req.userId = decoded.userId;
        return next();
    } catch (error) {
        console.error('Session account check error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not verify your account.'
        });
    }
}

app.post(
    '/api/activation/payment',
    (req, res, next) => authenticateToken(req, res, next, true),
    async (req, res) => {
        let phone;
        try {
            phone = normalizeMpesaPhone(req.body?.phone);
        } catch {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid Kenyan M-Pesa phone number.'
            });
        }

        try {
            const [users] = await pool.execute(
                'SELECT registration_paid FROM users WHERE id = ?',
                [req.userId]
            );
            if (!users.length) {
                return res.status(404).json({
                    success: false,
                    message: 'Account not found.'
                });
            }
            if (Boolean(users[0].registration_paid)) {
                return res.status(409).json({
                    success: false,
                    message: 'Your account is already activated.'
                });
            }

            try {
                getMpesaConfig();
            } catch (error) {
                return res.status(503).json({
                    success: false,
                    message: error.message
                });
            }

            const [pendingPayments] = await pool.execute(
                `SELECT payment_id, amount, status
                 FROM payments
                 WHERE user_id = ? AND kind = 'registration'
                   AND status IN ('initiating', 'pending')
                 ORDER BY created_at DESC LIMIT 1`,
                [req.userId]
            );
            if (pendingPayments.length) {
                const payment = pendingPayments[0];
                return res.status(202).json({
                    success: true,
                    message: 'An activation payment is already in progress. Approve the existing M-Pesa prompt.',
                    paymentId: payment.payment_id,
                    statusToken: createPaymentStatusToken(payment.payment_id, req.userId),
                    status: payment.status,
                    amount: Number(payment.amount),
                    currency: 'KES'
                });
            }

            const paymentId = randomUUID();
            await pool.execute(
                `INSERT INTO payments
                 (payment_id, user_id, kind, amount, currency, phone, status)
                 VALUES (?, ?, 'registration', ?, 'KES', ?, 'initiating')`,
                [paymentId, req.userId, accountActivationFeeKes, phone]
            );
            const checkout = await startPaymentCheckout({
                paymentId,
                userId: req.userId,
                kind: 'registration',
                amount: accountActivationFeeKes,
                phone
            });
            if (checkout.status === 'failed') {
                return res.status(502).json({
                    success: false,
                    message: checkout.message
                });
            }
            return res.status(202).json({
                success: true,
                message: checkout.status === 'pending'
                    ? 'Check your phone and approve the KSh 100 activation prompt.'
                    : checkout.message,
                paymentId,
                statusToken: createPaymentStatusToken(paymentId, req.userId),
                status: checkout.status,
                amount: accountActivationFeeKes,
                currency: 'KES'
            });
        } catch (error) {
            console.error('Activation payment error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not start activation payment. Please try again.'
            });
        }
    }
);

async function completeConfirmedPayment(paymentId, checkoutRequestId, providerReceipt) {
    const connection = await pool.getConnection();
    let transactionStarted = false;
    try {
        await connection.beginTransaction();
        transactionStarted = true;
        const [payments] = await connection.execute(
            'SELECT * FROM payments WHERE payment_id = ? FOR UPDATE',
            [paymentId]
        );
        const payment = payments[0];
        if (
            !payment ||
            !['initiating', 'pending'].includes(payment.status) ||
            (payment.checkout_request_id &&
                payment.checkout_request_id !== checkoutRequestId)
        ) {
            await connection.commit();
            transactionStarted = false;
            return;
        }

        if (payment.task_id) {
            const [tasks] = await connection.execute(
                'SELECT status FROM tasks WHERE id = ? FOR UPDATE',
                [payment.task_id]
            );
            const task = tasks[0];
            const [existingAccess] = await connection.execute(
                'SELECT id FROM task_access WHERE user_id = ? AND task_id = ?',
                [payment.user_id, payment.task_id]
            );
            if (!task || task.status !== 'available' || existingAccess.length) {
                await connection.execute(
                    `UPDATE payments
                     SET status = 'refund_requested', checkout_request_id = ?,
                         provider_receipt = ?, paid_at = CURRENT_TIMESTAMP,
                         failure_reason = ?
                     WHERE payment_id = ?`,
                    [
                        checkoutRequestId,
                        providerReceipt || null,
                        !task || task.status !== 'available'
                            ? 'Task unavailable when payment was confirmed; manual refund review required.'
                            : 'Task access already existed when payment was confirmed; manual refund review required.',
                        paymentId
                    ]
                );
            } else {
                await connection.execute(
                    `INSERT INTO task_access (user_id, task_id, payment_id)
                     VALUES (?, ?, ?)`,
                    [payment.user_id, payment.task_id, paymentId]
                );
                await connection.execute(
                    `UPDATE payments
                     SET status = 'paid', checkout_request_id = ?,
                         provider_receipt = ?, paid_at = CURRENT_TIMESTAMP,
                         failure_reason = NULL
                     WHERE payment_id = ?`,
                    [checkoutRequestId, providerReceipt || null, paymentId]
                );
            }
        } else {
            await connection.execute(
                'UPDATE users SET registration_paid = 1, activated = 1 WHERE id = ?',
                [payment.user_id]
            );
            await connection.execute(
                `UPDATE payments
                 SET status = 'paid', checkout_request_id = ?,
                     provider_receipt = ?, paid_at = CURRENT_TIMESTAMP,
                     failure_reason = NULL
                 WHERE payment_id = ?`,
                [checkoutRequestId, providerReceipt || null, paymentId]
            );
        }
        await connection.commit();
        transactionStarted = false;
    } catch (error) {
        if (transactionStarted) {
            await connection.rollback();
        }
        throw error;
    } finally {
        connection.release();
    }
}

async function markPaymentFailed(paymentId, checkoutRequestId, resultCode) {
    await pool.execute(
        `UPDATE payments
         SET status = 'failed', checkout_request_id = COALESCE(checkout_request_id, ?),
             failure_reason = ?
         WHERE payment_id = ? AND status IN ('initiating', 'pending')
           AND (checkout_request_id IS NULL OR checkout_request_id = ?)`,
        [
            checkoutRequestId,
            `M-Pesa did not complete the payment (result ${String(resultCode)}).`,
            paymentId,
            checkoutRequestId
        ]
    );
}

async function reconcilePaymentStatus(payment) {
    if (!payment.checkout_request_id || !['initiating', 'pending'].includes(payment.status)) {
        return;
    }
    const [claimed] = await pool.execute(
        `UPDATE payments SET last_checked_at = CURRENT_TIMESTAMP
         WHERE payment_id = ? AND status IN ('initiating', 'pending')
           AND checkout_request_id = ?
           AND (last_checked_at IS NULL
                OR last_checked_at < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 15 SECOND))`,
        [payment.payment_id, payment.checkout_request_id]
    );
    if (!claimed.affectedRows) {
        return;
    }

    try {
        const result = await queryStkStatus(payment.checkout_request_id);
        const resultCode = String(result.ResultCode);
        if (resultCode === '0') {
            await completeConfirmedPayment(
                payment.payment_id,
                payment.checkout_request_id,
                null
            );
        } else if (/^\d+$/.test(resultCode)) {
            await markPaymentFailed(
                payment.payment_id,
                payment.checkout_request_id,
                resultCode
            );
        }
    } catch (error) {
        console.error('M-Pesa payment status reconciliation failed:', error.message);
    }
}

app.get('/api/payments/:paymentId/status', async (req, res) => {
    if (!jwtSecret) {
        return res.status(500).json({
            success: false,
            message: 'Login security is not configured.'
        });
    }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'A payment status token is required.'
        });
    }

    let token;
    try {
        token = jwt.verify(authHeader.slice(7), jwtSecret);
    } catch {
        return res.status(401).json({
            success: false,
            message: 'This payment status link has expired. Start by signing in or registering again.'
        });
    }
    if (
        token.scope !== 'payment_status' ||
        token.paymentId !== req.params.paymentId ||
        !Number.isSafeInteger(token.userId)
    ) {
        return res.status(403).json({
            success: false,
            message: 'This payment status link is not valid for this payment.'
        });
    }

    try {
        const [payments] = await pool.execute(
            `SELECT payment_id, kind, amount, currency, status,
                    checkout_request_id
             FROM payments WHERE payment_id = ? AND user_id = ?`,
            [req.params.paymentId, token.userId]
        );
        let payment = payments[0];
        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Payment record not found.'
            });
        }
        await reconcilePaymentStatus(payment);
        const [updatedPayments] = await pool.execute(
            `SELECT payment_id, kind, amount, currency, status
             FROM payments WHERE payment_id = ? AND user_id = ?`,
            [req.params.paymentId, token.userId]
        );
        payment = updatedPayments[0];
        const statusMessages = {
            initiating: 'M-Pesa is preparing the prompt. Check your phone before trying again.',
            pending: 'Waiting for M-Pesa to confirm your payment.',
            paid: 'Payment confirmed.',
            failed: 'Payment was not completed. You can try again.',
            refund_requested: 'Payment received, but access could not be granted. A manual refund review has been recorded.'
        };
        return res.json({
            success: true,
            paymentId: payment.payment_id,
            purpose: payment.kind,
            status: payment.status,
            amount: Number(payment.amount),
            currency: payment.currency,
            message: statusMessages[payment.status] || 'Payment status is being checked.'
        });
    } catch (error) {
        console.error('Payment status error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not load payment status.'
        });
    }
});

app.post('/api/payments/mpesa/callback', async (req, res) => {
    const paymentId = req.query.paymentId;
    const callback = req.body?.Body?.stkCallback;
    const checkoutRequestId = callback?.CheckoutRequestID;
    if (
        typeof paymentId !== 'string' ||
        typeof checkoutRequestId !== 'string' ||
        !Number.isInteger(Number(callback?.ResultCode))
    ) {
        return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
    }

    try {
        const [payments] = await pool.execute(
            `SELECT payment_id, user_id, task_id, amount, phone, status,
                    checkout_request_id
             FROM payments WHERE payment_id = ?`,
            [paymentId]
        );
        const payment = payments[0];
        if (
            !payment ||
            !['initiating', 'pending'].includes(payment.status) ||
            (payment.checkout_request_id &&
                payment.checkout_request_id !== checkoutRequestId)
        ) {
            return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
        }

        const metadata = getCallbackMetadata(callback);
        const callbackResultCode = String(callback.ResultCode);
        if (callbackResultCode === '0') {
            let callbackPhone;
            try {
                callbackPhone = normalizeMpesaPhone(String(metadata.PhoneNumber || ''));
            } catch {
                return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
            }
            if (
                Number(metadata.Amount) !== Number(payment.amount) ||
                callbackPhone !== normalizeMpesaPhone(payment.phone) ||
                typeof metadata.MpesaReceiptNumber !== 'string'
            ) {
                console.error('M-Pesa callback metadata did not match the pending payment.');
                return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
            }
        }

        const verification = await queryStkStatus(checkoutRequestId);
        if (
            String(verification.ResultCode) !== callbackResultCode ||
            String(verification.ResponseCode) !== '0'
        ) {
            return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
        }
        if (callbackResultCode === '0') {
            await completeConfirmedPayment(
                paymentId,
                checkoutRequestId,
                metadata.MpesaReceiptNumber
            );
        } else {
            await markPaymentFailed(paymentId, checkoutRequestId, callbackResultCode);
        }
        return res.status(200).json({ ResultCode: 0, ResultDesc: 'Callback received.' });
    } catch (error) {
        console.error('M-Pesa callback processing error:', error.message);
        return res.status(503).json({
            ResultCode: 1,
            ResultDesc: 'Payment callback could not be processed.'
        });
    }
});

async function requireOwner(req, res, next) {
    try {
        const [users] = await pool.execute(
            'SELECT role FROM users WHERE id = ?',
            [req.userId]
        );
        if (!users.length || users[0].role !== 'owner') {
            return res.status(403).json({
                success: false,
                message: 'Main Owner access required.'
            });
        }
        return next();
    } catch (error) {
        console.error('Owner permission error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not verify administrator permissions.'
        });
    }
}

async function requireSubAdmin(req, res, next) {
    try {
        const [users] = await pool.execute(
            'SELECT role, status FROM users WHERE id = ?',
            [req.userId]
        );
        const user = users[0];
        if (!user || !['owner', 'sub_admin'].includes(user.role)) {
            return res.status(403).json({
                success: false,
                message: 'Administrator access required.'
            });
        }
        if (user.role === 'sub_admin' && user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Administrator account is inactive.'
            });
        }
        req.adminRole = user.role;
        return next();
    } catch (error) {
        console.error('Admin permission error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not verify administrator permissions.'
        });
    }
}

app.get(
    '/api/admin/me',
    authenticateToken,
    requireSubAdmin,
    async (req, res) => {
        try {
            const [admins] = await pool.execute(
                'SELECT id, username, role, status FROM users WHERE id = ?',
                [req.userId]
            );
            if (!admins.length) {
                return res.status(404).json({
                    success: false,
                    message: 'Administrator account not found.'
                });
            }
            return res.json({
                success: true,
                message: 'Administrator access verified.',
                admin: admins[0]
            });
        } catch (error) {
            console.error('Admin verification error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not verify administrator account.'
            });
        }
    }
);

app.post(
    '/api/admin/sub-admins',
    authenticateToken,
    requireOwner,
    async (req, res) => {
        const {
            username,
            country,
            phone,
            password,
            permissions
        } = req.body;
        const allowedPermissions = [
            'users',
            'tasks',
            'referrals',
            'reviews',
            'reports'
        ];

        if (
            typeof username !== 'string' ||
            typeof country !== 'string' ||
            typeof phone !== 'string' ||
            typeof password !== 'string' ||
            !username.trim() ||
            !country.trim() ||
            !phone.trim() ||
            password.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: 'Complete all fields. Password must have at least 8 characters.'
            });
        }
        if (!isValidInternationalPhone(phone.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid international phone number.'
            });
        }
        if (
            !Array.isArray(permissions) ||
            permissions.some(
                permission => !allowedPermissions.includes(permission)
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid administrator permissions.'
            });
        }

        let connection;
        try {
            const hashedPassword = await bcrypt.hash(password, 12);
            connection = await pool.getConnection();
            await connection.beginTransaction();
            const [result] = await connection.execute(
                `INSERT INTO users
                 (username, country, phone, password, role, status, registration_paid)
                 VALUES (?, ?, ?, ?, 'sub_admin', 'active', 1)`,
                [username.trim(), country.trim(), phone.trim(), hashedPassword]
            );
            const adminId = Number(result.insertId);
            for (const permission of permissions) {
                await connection.execute(
                    'INSERT INTO admin_permissions (user_id, permission) VALUES (?, ?)',
                    [adminId, permission]
                );
            }
            await connection.commit();
            return res.status(201).json({
                success: true,
                message: 'Sub-admin account created successfully.',
                admin: {
                    id: adminId,
                    username: username.trim(),
                    role: 'sub_admin',
                    status: 'active',
                    permissions
                }
            });
        } catch (error) {
            if (connection) {
                await connection.rollback();
            }
            if (error.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({
                    success: false,
                    message: 'This phone number is already registered.'
                });
            }
            console.error('Create sub-admin error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not create sub-admin account.'
            });
        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

app.get(
    '/api/admin/sub-admins',
    authenticateToken,
    requireOwner,
    async (req, res) => {
        try {
            const [admins] = await pool.execute(`
                SELECT users.id, users.username, users.country, users.role,
                       users.status, users.created_at,
                       GROUP_CONCAT(admin_permissions.permission) AS permissions
                FROM users
                LEFT JOIN admin_permissions ON users.id = admin_permissions.user_id
                WHERE users.role = 'sub_admin'
                GROUP BY users.id
                ORDER BY users.id DESC
            `);
            return res.json({ success: true, admins });
        } catch (error) {
            console.error('Get sub-admins error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not load administrator accounts.'
            });
        }
    }
);

app.patch(
    '/api/admin/sub-admins/:id/status',
    authenticateToken,
    requireOwner,
    async (req, res) => {
        const adminId = Number(req.params.id);
        const { status } = req.body;
        if (
            !Number.isInteger(adminId) ||
            adminId < 1 ||
            !['active', 'suspended'].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid administrator ID or status.'
            });
        }

        try {
            const [admins] = await pool.execute(
                'SELECT id FROM users WHERE id = ? AND role = ?',
                [adminId, 'sub_admin']
            );
            if (!admins.length) {
                return res.status(404).json({
                    success: false,
                    message: 'Sub-admin account not found.'
                });
            }
            await pool.execute(
                'UPDATE users SET status = ? WHERE id = ?',
                [status, adminId]
            );
            return res.json({
                success: true,
                message: 'Sub-admin account updated successfully.',
                adminId,
                status
            });
        } catch (error) {
            console.error('Update sub-admin status error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not update administrator status.'
            });
        }
    }
);

app.post('/api/login', async (req, res) => {
    try {
        const { phone, password } = req.body;
        if (typeof phone !== 'string' || typeof password !== 'string' || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Phone number and password are required.'
            });
        }
        const [users] = await pool.execute(
            `SELECT id, username, phone, password, activated, role, registration_paid
             FROM users WHERE phone = ?`,
            [phone.trim()]
        );
        const user = users[0];
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password.'
            });
        }
        if (!jwtSecret) {
            return res.status(500).json({
                success: false,
                message: 'Login security is not configured.'
            });
        }
        const token = jwt.sign(
            { userId: user.id },
            jwtSecret,
            { expiresIn: '1h' }
        );
        return res.json({
            success: true,
            message: 'Login successful.',
            token,
            user: {
                id: user.id,
                username: user.username,
                activated: Boolean(user.activated) || Boolean(user.registration_paid),
                registrationPaid: Boolean(user.registration_paid),
                role: user.role
            }
        });
    } catch (error) {
        console.error('Login error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Login failed. Please try again.'
        });
    }
});

app.get('/api/me', (req, res, next) => authenticateToken(req, res, next, true), async (req, res) => {
    try {
        const [users] = await pool.execute(
            `SELECT id, username, country, phone, activated, registration_paid, created_at
             FROM users WHERE id = ?`,
            [req.userId]
        );
        const user = users[0];
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Account not found.'
            });
        }
        return res.json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                country: user.country,
                phone: user.phone,
                activated: Boolean(user.activated) || Boolean(user.registration_paid),
                registrationPaid: Boolean(user.registration_paid),
                createdAt: user.created_at
            }
        });
    } catch (error) {
        console.error('Account error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not load account details.'
        });
    }
});

app.post('/send-sms', authenticateToken, requireOwner, async (req, res) => {
    try {
        if (!client) {
            return res.status(503).json({
                success: false,
                message: 'SMS service is not configured.'
            });
        }
        const { to, message } = req.body;
        if (!to || !message) {
            return res.status(400).json({
                success: false,
                message: 'Phone number and message are required.'
            });
        }
        const sms = await client.messages.create({
            body: message,
            from: process.env.TWILIO_PHONE_NUMBER,
            to
        });
        return res.json({
            success: true,
            message: 'SMS submitted successfully.',
            sid: sms.sid
        });
    } catch (error) {
        console.error('Twilio error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'SMS could not be sent.'
        });
    }
});

app.get('/api/tasks', authenticateToken, async (req, res) => {
    try {
        const [tasks] = await pool.execute(`
            SELECT tasks.id, tasks.title, tasks.category, tasks.location,
                   tasks.reward_amount, tasks.currency, tasks.status,
                   IF(task_access.id IS NULL, 0, 1) AS unlocked
            FROM tasks
            LEFT JOIN task_access
                ON task_access.task_id = tasks.id
               AND task_access.user_id = ?
            WHERE tasks.status = 'available'
              AND (tasks.category <> 'hotel_review' OR ? = 1)
            ORDER BY tasks.id DESC
        `, [req.userId, hotelReviewTasksEnabled ? 1 : 0]);
        return res.json({
            success: true,
            tasks: tasks.map(task => ({
                id: Number(task.id),
                title: task.title,
                category: task.category,
                location: task.location,
                rewardAmount: Number(task.reward_amount),
                currency: task.currency,
                status: task.status,
                unlocked: Boolean(task.unlocked),
                accessFee: taskAccessFeeKes
            }))
        });
    } catch (error) {
        console.error('Get tasks error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not load tasks.'
        });
    }
});

app.get('/api/tasks/:taskId', authenticateToken, async (req, res) => {
    const taskId = Number(req.params.taskId);
    if (!Number.isInteger(taskId) || taskId < 1) {
        return res.status(400).json({
            success: false,
            message: 'Invalid task ID.'
        });
    }

    try {
        const [tasks] = await pool.execute(
            `SELECT tasks.id, tasks.title, tasks.description, tasks.instructions,
                    tasks.category, tasks.location, tasks.reward_amount,
                    tasks.currency, tasks.status
             FROM tasks
             INNER JOIN task_access
                ON task_access.task_id = tasks.id
               AND task_access.user_id = ?
             WHERE tasks.id = ? AND tasks.status = 'available'
               AND (tasks.category <> 'hotel_review' OR ? = 1)`,
            [req.userId, taskId, hotelReviewTasksEnabled ? 1 : 0]
        );
        if (!tasks.length) {
            const [availableTasks] = await pool.execute(
                `SELECT id FROM tasks
                 WHERE id = ? AND status = 'available'`,
                [taskId]
            );
            return res.status(availableTasks.length ? 402 : 404).json({
                success: false,
                message: availableTasks.length
                    ? 'Pay the task-access fee before viewing task details.'
                    : 'Task not found or unavailable.'
            });
        }
        return res.json({
            success: true,
            task: {
                ...tasks[0],
                id: Number(tasks[0].id),
                rewardAmount: Number(tasks[0].reward_amount)
            }
        });
    } catch (error) {
        console.error('Get task details error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not load task details.'
        });
    }
});

app.post('/api/tasks/:taskId/access', authenticateToken, async (req, res) => {
    const taskId = Number(req.params.taskId);
    if (!Number.isInteger(taskId) || taskId < 1) {
        return res.status(400).json({
            success: false,
            message: 'Invalid task ID.'
        });
    }
    if (!jwtSecret) {
        return res.status(500).json({
            success: false,
            message: 'Login security is not configured.'
        });
    }

    let connection;
    let payment;
    let paymentNeedsStart = false;
    let transactionOpen = false;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();
        transactionOpen = true;
        const [users] = await connection.execute(
            'SELECT id, phone FROM users WHERE id = ? FOR UPDATE',
            [req.userId]
        );
        if (!users.length) {
            await connection.rollback();
            transactionOpen = false;
            return res.status(401).json({
                success: false,
                message: 'Please sign in again.'
            });
        }
        const [tasks] = await connection.execute(
            `SELECT id, category FROM tasks
             WHERE id = ? AND status = 'available' FOR UPDATE`,
            [taskId]
        );
        if (!tasks.length) {
            await connection.rollback();
            transactionOpen = false;
            return res.status(404).json({
                success: false,
                message: 'Task not found or unavailable.'
            });
        }
        if (tasks[0].category === 'hotel_review' && !hotelReviewTasksEnabled) {
            await connection.rollback();
            transactionOpen = false;
            return res.status(404).json({
                success: false,
                message: 'Task not found or unavailable.'
            });
        }
        if (tasks[0].category === 'hotel_review' && req.body?.stayAttested !== true) {
            await connection.rollback();
            transactionOpen = false;
            return res.status(400).json({
                success: false,
                message: 'Confirm that you personally stayed at this property before unlocking feedback.'
            });
        }
        const [accessRows] = await connection.execute(
            'SELECT id FROM task_access WHERE user_id = ? AND task_id = ?',
            [req.userId, taskId]
        );
        if (accessRows.length) {
            await connection.commit();
            transactionOpen = false;
            return res.json({
                success: true,
                accessGranted: true,
                message: 'You already have access to this task.'
            });
        }
        const [pendingPayments] = await connection.execute(
            `SELECT payment_id, amount, status FROM payments
             WHERE user_id = ? AND task_id = ?
               AND kind = 'task_access'
               AND status IN ('initiating', 'pending')
             ORDER BY created_at DESC LIMIT 1`,
            [req.userId, taskId]
        );
        if (pendingPayments.length) {
            const existing = pendingPayments[0];
            payment = {
                paymentId: existing.payment_id,
                userId: req.userId,
                kind: 'task_access',
                amount: Number(existing.amount),
                phone: users[0].phone
            };
            await connection.commit();
            transactionOpen = false;
        } else {
            try {
                getMpesaConfig();
            } catch (error) {
                await connection.rollback();
                transactionOpen = false;
                return res.status(503).json({
                    success: false,
                    message: error.message
                });
            }
            const paymentId = randomUUID();
            await connection.execute(
                `INSERT INTO payments
                 (payment_id, user_id, task_id, kind, amount, currency, phone, status)
                 VALUES (?, ?, ?, 'task_access', ?, 'KES', ?, 'initiating')`,
                [
                    paymentId,
                    req.userId,
                    taskId,
                    taskAccessFeeKes,
                    users[0].phone
                ]
            );
            payment = {
                paymentId,
                userId: req.userId,
                taskId,
                kind: 'task_access',
                amount: taskAccessFeeKes,
                phone: users[0].phone
            };
            paymentNeedsStart = true;
            await connection.commit();
            transactionOpen = false;
        }

        const [latestPaymentRows] = await pool.execute(
            'SELECT status FROM payments WHERE payment_id = ?',
            [payment.paymentId]
        );
        const existingStatus = latestPaymentRows[0]?.status;
        const checkout = paymentNeedsStart
            ? await startPaymentCheckout(payment)
            : {
                status: existingStatus || 'initiating',
                message: existingStatus === 'initiating'
                    ? 'The prompt request is still being checked. Check your phone before trying again.'
                    : undefined
            };
        if (checkout.status === 'failed') {
            return res.status(502).json({
                success: false,
                message: checkout.message
            });
        }
        return res.status(202).json({
            success: true,
            message: checkout.message || 'Check your phone and approve the M-Pesa prompt.',
            paymentId: payment.paymentId,
            statusToken: createPaymentStatusToken(payment.paymentId, req.userId),
            status: checkout.status,
            amount: payment.amount,
            currency: 'KES'
        });
    } catch (error) {
        if (connection && transactionOpen) {
            await connection.rollback();
        }
        console.error('Task access checkout error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Could not start task access checkout.'
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});

app.post(
    '/api/tasks/:taskId/submissions',
    authenticateToken,
    async (req, res) => {
        const taskId = Number(req.params.taskId);
        const { submission, stayAttested } = req.body;
        if (!Number.isInteger(taskId) || taskId < 1) {
            return res.status(400).json({
                success: false,
                message: 'Invalid task ID.'
            });
        }
        if (!isValidTaskSubmission(submission)) {
            return res.status(400).json({
                success: false,
                message: 'Your submission must contain 20 to 5000 characters.'
            });
        }

        try {
            const [tasks] = await pool.execute(
                `SELECT id, category FROM tasks
                 WHERE id = ? AND status = 'available'`,
                [taskId]
            );
            if (!tasks.length) {
                return res.status(404).json({
                    success: false,
                    message: 'Task not found or unavailable.'
                });
            }
            const isHotelReview = tasks[0].category === 'hotel_review';
            if (isHotelReview && !hotelReviewTasksEnabled) {
                return res.status(404).json({
                    success: false,
                    message: 'Task not found or unavailable.'
                });
            }
            if (isHotelReview && stayAttested !== true) {
                return res.status(400).json({
                    success: false,
                    message: 'Confirm that you personally stayed at this property before submitting feedback.'
                });
            }
            const [accessRows] = await pool.execute(
                'SELECT id FROM task_access WHERE user_id = ? AND task_id = ?',
                [req.userId, taskId]
            );
            if (!accessRows.length) {
                return res.status(402).json({
                    success: false,
                    message: 'Pay the task-access fee before submitting work.'
                });
            }
            const [result] = await pool.execute(
                `INSERT INTO task_submissions
                    (user_id, task_id, submission, stay_attested)
                 VALUES (?, ?, ?, ?)`,
                [req.userId, taskId, submission.trim(), isHotelReview ? 1 : 0]
            );
            return res.status(201).json({
                success: true,
                message: 'Submission received and is awaiting review.',
                submissionId: Number(result.insertId),
                status: 'pending'
            });
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({
                    success: false,
                    message: 'You have already submitted this task.'
                });
            }
            console.error('Task submission error:', error.message);
            return res.status(500).json({
                success: false,
                message: 'Could not save your submission.'
            });
        }
    }
);

app.use((error, req, res, next) => {
    if (error.message === 'Origin not allowed by CORS.') {
        return res.status(403).json({
            success: false,
            message: 'Origin not allowed.'
        });
    }
    return next(error);
});

async function startServer() {
    await ensureSchema(pool);
    await pool.execute(`
        INSERT INTO tasks
            (title, description, instructions, reward_amount, currency, status, category)
        SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE title = ?)
    `, [
        'AI Training',
        'Practice task for testing the submission system.',
        'Write a short explanation of how artificial intelligence can help people learn.',
        0,
        'KES',
        'available',
        'Learning',
        'AI Training'
    ]);
    if (hotelReviewTasksEnabled) {
        for (const task of hotelReviewTasks) {
            await pool.execute(`
                INSERT INTO tasks
                    (title, description, instructions, reward_amount, currency, status, category, location)
                SELECT ?, ?, ?, ?, ?, ?, ?, ?
                WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE title = ?)
            `, [
                task.title,
                task.description,
                task.instructions,
                task.rewardAmount,
                task.currency,
                'available',
                task.category,
                task.location,
                task.title
            ]);
        }
    }

    const port = Number(process.env.PORT || 5001);
    const server = app.listen(port, () => {
        console.log(`Server running on port ${port}`);
    });
    return server;
}

if (require.main === module) {
    startServer().catch(error => {
        console.error('API startup failed:', error.message);
        process.exitCode = 1;
    });
}

module.exports = { app, startServer };
