const express = require('express');
const cors = require('cors');
const { randomUUID } = require('node:crypto');
const hotelReviewTasks = require('../shared/hotel-review-tasks.json');
const { isValidInternationalPhone, isValidTaskSubmission } = require('./validation');

const mockCredentials = {
    phone: '+254712345678',
    password: 'mock-pass-123'
};

function createMockApi() {
    const app = express();
    const users = new Map([
        [1, {
            id: 1,
            username: 'API Demo Member',
            country: 'Kenya',
            phone: mockCredentials.phone,
            activated: true,
            registrationPaid: true,
            role: 'user',
            password: mockCredentials.password
        }]
    ]);
    const tasks = [
        {
            id: 1,
            title: 'AI Training',
            description: 'A sample task for exercising the member task API.',
            instructions: 'Describe one way an AI tool could support learning. This is test data only.',
            rewardAmount: 0,
            currency: 'KES',
            category: 'Learning',
            location: null,
            status: 'available'
        },
        ...hotelReviewTasks.map((task, index) => ({
            id: 101 + index,
            title: task.title,
            description: task.description,
            instructions: task.instructions,
            rewardAmount: task.rewardAmount,
            currency: task.currency,
            category: task.category,
            location: task.location,
            status: 'available'
        }))
    ];
    const tokens = new Map();
    const statusTokens = new Map();
    const taskAccess = new Map([[1, new Set([1])]]);
    const submissions = new Map();
    const payments = new Map();
    let nextUserId = 2;

    app.use(cors({
        origin(origin, callback) {
            let isLocalOrigin = false;
            if (origin) {
                try {
                    const parsedOrigin = new URL(origin);
                    isLocalOrigin =
                        parsedOrigin.protocol === 'http:' &&
                        parsedOrigin.hostname === 'localhost';
                } catch {
                    isLocalOrigin = false;
                }
            }
            if (!origin || isLocalOrigin) {
                return callback(null, true);
            }
            return callback(new Error('Origin not allowed by mock API.'));
        }
    }));
    app.use(express.json({ limit: '16kb' }));

    function requireAccount(req, res, next) {
        const [scheme, token] = (req.get('authorization') || '').split(' ');
        const userId = scheme === 'Bearer' ? tokens.get(token) : undefined;
        const user = users.get(userId);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'A valid mock API session is required.'
            });
        }
        req.mockUser = user;
        return next();
    }

    function requireUser(req, res, next) {
        return requireAccount(req, res, () => {
            const user = req.mockUser;
            if (!user.registrationPaid) {
                return res.status(402).json({
                    success: false,
                    message: 'Complete the simulated activation payment before accessing tasks.'
                });
            }
            return next();
        });
    }

    app.get('/api/test', (req, res) => {
        res.json({ success: true, message: 'Mock API is running.' });
    });

    app.get('/api/health', (req, res) => {
        res.json({ success: true, status: 'ready', mode: 'in-memory-mock' });
    });

    app.get('/api/payments/pricing', (req, res) => {
        res.json({
            success: true,
            registrationFee: 100,
            taskAccessFee: 80,
            currency: 'KES',
            demoMode: true
        });
    });

    app.post('/api/register', (req, res) => {
        const {
            username,
            fullName,
            email,
            country,
            phone,
            password,
            referralCode,
            termsAccepted
        } = req.body || {};
        if (
            typeof username !== 'string' ||
            username.trim().length < 3 ||
            username.trim().length > 32 ||
            typeof fullName !== 'string' ||
            !fullName.trim() ||
            typeof email !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            typeof country !== 'string' ||
            !country.trim() ||
            typeof phone !== 'string' ||
            !isValidInternationalPhone(phone.trim()) ||
            typeof password !== 'string' ||
            password.length < 8 ||
            termsAccepted !== true ||
            (referralCode !== undefined && typeof referralCode !== 'string') ||
            (referralCode || '').trim().length > 64
        ) {
            return res.status(400).json({
                success: false,
                message: 'Enter your name, a valid email, username, country, phone number, password, and accept the terms.'
            });
        }
        if ([...users.values()].some(user =>
            user.phone === phone.trim() ||
            (user.email && user.email.toLowerCase() === email.trim().toLowerCase())
        )) {
            return res.status(409).json({
                success: false,
                message: 'This phone number or email address is already registered.'
            });
        }

        const userId = nextUserId++;
        const user = {
            id: userId,
            username: username.trim(),
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            country: country.trim(),
            phone: phone.trim(),
            activated: false,
            registrationPaid: false,
            role: 'user',
            password
        };
        users.set(userId, user);
        const token = `mock-api-${randomUUID()}`;
        tokens.set(token, userId);
        return res.status(201).json({
            success: true,
            message: 'Account created. Continue to activation before accessing tasks.',
            token,
            user: {
                id: userId,
                username: user.username,
                activated: false,
                registrationPaid: false
            },
            demoMode: true
        });
    });

    app.post('/api/activation/payment', requireAccount, (req, res) => {
        const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
        if (!/^\+254[17]\d{8}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid Kenyan M-Pesa phone number.'
            });
        }
        if (req.mockUser.registrationPaid) {
            return res.status(409).json({
                success: false,
                message: 'This mock account is already activated.'
            });
        }
        req.mockUser.activated = true;
        req.mockUser.registrationPaid = true;
        const paymentId = randomUUID();
        const statusToken = randomUUID();
        const payment = {
            paymentId,
            userId: req.mockUser.id,
            purpose: 'registration',
            amount: 100,
            currency: 'KES',
            status: 'paid',
            message: 'Mock account activated. No M-Pesa payment was made.'
        };
        payments.set(paymentId, payment);
        statusTokens.set(statusToken, { paymentId, userId: req.mockUser.id });
        return res.status(202).json({
            success: true,
            message: payment.message,
            paymentId,
            statusToken,
            status: payment.status,
            amount: payment.amount,
            currency: payment.currency,
            demoMode: true
        });
    });

    app.post('/api/login', (req, res) => {
        const { phone, password } = req.body || {};
        const user = [...users.values()].find(account => account.phone === phone);
        if (!user || user.password !== password) {
            return res.status(401).json({
                success: false,
                message: 'Invalid mock phone number or password.'
            });
        }
        const token = `mock-api-${randomUUID()}`;
        tokens.set(token, user.id);
        return res.json({
            success: true,
            message: 'Mock API login successful.',
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                activated: user.activated,
                registrationPaid: user.registrationPaid
            },
            demoMode: true
        });
    });

    app.get('/api/me', requireAccount, (req, res) => {
        const { id, username, country, phone, activated, registrationPaid } = req.mockUser;
        res.json({
            success: true,
            user: {
                id,
                username,
                country,
                phone,
                activated,
                registrationPaid,
                createdAt: new Date().toISOString()
            },
            demoMode: true
        });
    });

    app.get('/api/tasks', requireUser, (req, res) => {
        const accessibleTasks = taskAccess.get(req.mockUser.id) || new Set();
        res.json({
            success: true,
            tasks: tasks
                .filter(task => task.status === 'available')
                .map(task => ({
                    id: task.id,
                    title: task.title,
                    category: task.category,
                    location: task.location,
                    rewardAmount: task.rewardAmount,
                    currency: task.currency,
                    status: task.status,
                    accessFee: 80,
                    unlocked: accessibleTasks.has(task.id)
                })),
            demoMode: true
        });
    });

    app.get('/api/tasks/:taskId', requireUser, (req, res) => {
        const taskId = Number(req.params.taskId);
        const task = tasks.find(item => item.id === taskId && item.status === 'available');
        if (!task) {
            return res.status(404).json({ success: false, message: 'Task not found or unavailable.' });
        }
        const accessibleTasks = taskAccess.get(req.mockUser.id) || new Set();
        if (!accessibleTasks.has(taskId)) {
            return res.status(402).json({
                success: false,
                message: 'Unlock this mock task before viewing its instructions.'
            });
        }
        return res.json({ success: true, task: { ...task, unlocked: true }, demoMode: true });
    });

    app.post('/api/tasks/:taskId/access', requireUser, (req, res) => {
        const taskId = Number(req.params.taskId);
        const task = tasks.find(item => item.id === taskId && item.status === 'available');
        if (!task) {
            return res.status(404).json({ success: false, message: 'Task not found or unavailable.' });
        }
        if (task.category === 'hotel_review' && req.body?.stayAttested !== true) {
            return res.status(400).json({
                success: false,
                message: 'Confirm that you personally stayed at this property before unlocking feedback.'
            });
        }
        const userAccess = taskAccess.get(req.mockUser.id) || new Set();
        userAccess.add(taskId);
        taskAccess.set(req.mockUser.id, userAccess);
        return res.json({
            success: true,
            accessGranted: true,
            message: 'Mock task access granted. No M-Pesa payment was made.',
            demoMode: true
        });
    });

    app.post('/api/tasks/:taskId/submissions', requireUser, (req, res) => {
        const taskId = Number(req.params.taskId);
        const task = tasks.find(item => item.id === taskId && item.status === 'available');
        if (!task) {
            return res.status(404).json({ success: false, message: 'Task not found or unavailable.' });
        }
        const accessibleTasks = taskAccess.get(req.mockUser.id) || new Set();
        if (!accessibleTasks.has(taskId)) {
            return res.status(402).json({
                success: false,
                message: 'Unlock this mock task before submitting work.'
            });
        }
        const { submission, stayAttested } = req.body || {};
        if (!isValidTaskSubmission(submission)) {
            return res.status(400).json({
                success: false,
                message: 'Your submission must contain 20 to 5000 characters.'
            });
        }
        if (task.category === 'hotel_review' && stayAttested !== true) {
            return res.status(400).json({
                success: false,
                message: 'Confirm that you personally stayed at this property before submitting feedback.'
            });
        }
        const submittedTasks = submissions.get(req.mockUser.id) || new Set();
        if (submittedTasks.has(taskId)) {
            return res.status(409).json({
                success: false,
                message: 'You have already submitted this task.'
            });
        }
        submittedTasks.add(taskId);
        submissions.set(req.mockUser.id, submittedTasks);
        return res.status(201).json({
            success: true,
            message: 'Mock submission accepted for preview only; it was not stored or sent to a provider.',
            submissionId: randomUUID(),
            status: 'pending',
            demoMode: true
        });
    });

    app.get('/api/payments/:paymentId/status', (req, res) => {
        const [scheme, token] = (req.get('authorization') || '').split(' ');
        const scope = scheme === 'Bearer' ? statusTokens.get(token) : undefined;
        if (!scope || scope.paymentId !== req.params.paymentId) {
            return res.status(403).json({
                success: false,
                message: 'This mock payment status token is not valid for this payment.'
            });
        }
        const payment = payments.get(scope.paymentId);
        if (!payment || payment.userId !== scope.userId) {
            return res.status(404).json({
                success: false,
                message: 'Mock payment record not found.'
            });
        }
        return res.json({
            success: true,
            paymentId: payment.paymentId,
            purpose: payment.purpose,
            status: payment.status,
            amount: payment.amount,
            currency: payment.currency,
            message: payment.message,
            demoMode: true
        });
    });

    app.use((error, req, res, next) => {
        if (error.message === 'Origin not allowed by mock API.') {
            return res.status(403).json({ success: false, message: 'Origin not allowed.' });
        }
        return next(error);
    });

    return app;
}

if (require.main === module) {
    if (process.env.NODE_ENV === 'production') {
        console.error('The in-memory mock API cannot run in production.');
        process.exitCode = 1;
    } else {
        const port = Number(process.env.MOCK_API_PORT || 5001);
        const server = createMockApi().listen(port, '127.0.0.1', () => {
            console.log(`In-memory mock API running on http://127.0.0.1:${port}`);
            console.log(`Test login: ${mockCredentials.phone} / ${mockCredentials.password}`);
            console.log('No MySQL database or M-Pesa connection is used.');
        });
        server.on('error', error => {
            console.error(`Mock API could not listen on port ${port}:`, error.message);
            process.exitCode = 1;
        });
    }
}

module.exports = { createMockApi, mockCredentials };
