console.log("THIS IS THE GLOBAL TASK HUB SERVER FILE");

require('dotenv').config({
    path: require('path').join(__dirname, '.env')
});

const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.get('/check-route', (req, res) => {
    res.send('ROUTING WORKS');
});
console.log("EXPRESS VERSION:", require('express/package.json').version);

app.use(cors());
app.use(express.json());

// DATABASE
const db = new Database(
    require('path').join(__dirname, 'globaltaskhub.db')
);

db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        country TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        activated INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);
// ADD USER ROLES SAFELY

const userColumns = db.prepare(
    "PRAGMA table_info(users)"
).all();

const roleColumnExists = userColumns.some(
    column => column.name === "role"
);

if (!roleColumnExists) {
    db.exec(`
        ALTER TABLE users
        ADD COLUMN role TEXT NOT NULL DEFAULT 'user'
    `);
}

console.log("User roles system ready");
// ADMINISTRATOR ACCOUNT STATUS

const statusColumnExists = db.prepare(
    "PRAGMA table_info(users)"
).all().some(column => column.name === "status");

if (!statusColumnExists) {
    db.exec(`
        ALTER TABLE users
        ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
    `);
}

console.log("Administrator status system ready");
// ADMINISTRATOR PERMISSIONS TABLE

db.exec(`
    CREATE TABLE IF NOT EXISTS admin_permissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        permission TEXT NOT NULL,
        UNIQUE(user_id, permission),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
`);

console.log("Administrator permissions system ready");
console.log('Database connected successfully');
// TASK DATABASE TABLES

db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        instructions TEXT NOT NULL,
        reward_amount INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'KES',
        status TEXT NOT NULL DEFAULT 'draft',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS task_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        task_id INTEGER NOT NULL,
        submission TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        review_note TEXT,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        reviewed_at DATETIME,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (task_id) REFERENCES tasks(id),
        UNIQUE(user_id, task_id)
    );
`);

console.log('Task database tables ready');
db.prepare(`
    INSERT INTO tasks (
        title, description, instructions,
        reward_amount, currency, status
    )
    SELECT ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (
        SELECT 1 FROM tasks WHERE title = ?
    )
`).run(
    'AI Training',
    'Practice task for testing the submission system.',
    'Write a short explanation of how artificial intelligence can help people learn.',
    0,
    'KES',
    'available',
    'AI Training'
);

console.log('Test task record ready');
// TWILIO
console.log('Twilio credentials:', {
    accountSid: !!process.env.TWILIO_ACCOUNT_SID,
    apiKey: !!process.env.TWILIO_API_KEY,
    apiSecret: !!process.env.TWILIO_API_SECRET,
    phoneNumber: !!process.env.TWILIO_PHONE_NUMBER
});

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
        {
            accountSid: process.env.TWILIO_ACCOUNT_SID
        }
    );
}

// HOME ROUTE
app.get('/', (req, res) => {
    res.send('GLOBAL TASK HUB SERVER 5001 - CORRECT FILE');
});
app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: 'Global Task Hub API connection works!'
    });
});

// REGISTER ROUTE
app.post('/api/register', async (req, res) => {
    try {
        const { username, country, phone, password } = req.body;

        if (!username || !country || !phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please complete all fields.'
            });
        }

        if (username.trim().length < 3) {
            return res.status(400).json({
                success: false,
                message: 'Username must have at least 3 characters.'
            });
        }

        if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: 'Enter a valid international phone number.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must have at least 8 characters.'
            });
        }

        const existingUser = db.prepare(
            'SELECT id FROM users WHERE phone = ?'
        ).get(phone);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'This phone number is already registered.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users
            (username, country, phone, password)
            VALUES (?, ?, ?, ?)
        `).run(
            username.trim(),
            country,
            phone,
            hashedPassword
        );

        return res.status(201).json({
            success: true,
            message: 'Account created successfully.',
            userId: result.lastInsertRowid
        });

    } catch (error) {
        console.error('Registration error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Registration failed. Please try again.'
        });
    }
});
// AUTHENTICATION MIDDLEWARE
function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Please log in to continue.'
        });
    }

    const token = authHeader.split(' ')[1];

    if (!process.env.SESSION_SECRET) {
        return res.status(500).json({
            success: false,
            message: 'Login security is not configured.'
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.SESSION_SECRET
        );

        req.userId = decoded.userId;
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Your session has expired. Please log in again.'
        });
    }
}
// MAIN OWNER PROTECTION
function requireOwner(req, res, next) {
    try {
        const user = db.prepare(
            'SELECT role FROM users WHERE id = ?'
        ).get(req.userId);

        if (!user || user.role !== 'owner') {
            return res.status(403).json({
                success: false,
                message: 'Main Owner access required.'
            });
        }

        next();

    } catch (error) {
        console.error('Owner permission error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Could not verify administrator permissions.'
        });
    }
}
// CHECK INDIVIDUAL ADMIN PERMISSIONS
function requirePermission(permission) {
    return (req, res, next) => {
        try {
            const admin = db.prepare(`
                SELECT role, status
                FROM users
                WHERE id = ?
            `).get(req.userId);

            if (!admin) {
                return res.status(403).json({
                    success: false,
                    message: 'Administrator not found.'
                });
            }

            // Main Owner has full access
            if (admin.role === 'owner') {
                return next();
            }

            if (
                admin.role !== 'sub_admin' ||
                admin.status !== 'active'
            ) {
                return res.status(403).json({
                    success: false,
                    message: 'Administrator access denied.'
                });
            }

            const permissionExists = db.prepare(`
                SELECT id
                FROM admin_permissions
                WHERE user_id = ? AND permission = ?
            `).get(req.userId, permission);

            if (!permissionExists) {
                return res.status(403).json({
                    success: false,
                    message: 'You do not have permission for this action.'
                });
            }

            next();

        } catch (error) {
            console.error('Permission check error:', error.message);

            return res.status(500).json({
                success: false,
                message: 'Could not check administrator permissions.'
            });
        }
    };
}
// VERIFY ADMINISTRATOR ACCOUNT
app.get(
    '/api/admin/me',
    authenticateToken,
    requireSubAdmin,
    (req, res) => {
        try {
            const admin = db.prepare(`
                SELECT id, username, role, status
                FROM users
                WHERE id = ?
            `).get(req.userId);

            if (!admin) {
                return res.status(404).json({
                    success: false,
                    message: 'Administrator account not found.'
                });
            }

            return res.json({
                success: true,
                message: 'Administrator access verified.',
                admin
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
// CREATE SUB-ADMIN ACCOUNT
app.post(
    '/api/admin/sub-admins',
    authenticateToken,
    requireOwner,
    async (req, res) => {
        try {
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

            if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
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

            const existingUser = db.prepare(
                'SELECT id FROM users WHERE phone = ?'
            ).get(phone.trim());

            if (existingUser) {
                return res.status(409).json({
                    success: false,
                    message: 'This phone number is already registered.'
                });
            }

            const hashedPassword = await bcrypt.hash(password, 12);

            const createAdmin = db.transaction(() => {
                const result = db.prepare(`
                    INSERT INTO users
                    (username, country, phone, password, role, status)
                    VALUES (?, ?, ?, ?, 'sub_admin', 'active')
                `).run(
                    username.trim(),
                    country.trim(),
                    phone.trim(),
                    hashedPassword
                );

                const insertPermission = db.prepare(`
                    INSERT INTO admin_permissions
                    (user_id, permission)
                    VALUES (?, ?)
                `);

                for (const permission of permissions) {
                    insertPermission.run(
                        result.lastInsertRowid,
                        permission
                    );
                }

                return result.lastInsertRowid;
            });

            const adminId = createAdmin();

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
            if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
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
        }
    }
);
// VIEW ALL SUB-ADMIN ACCOUNTS
app.get(
    '/api/admin/sub-admins',
    authenticateToken,
    requireOwner,
    (req, res) => {
        try {
            const admins = db.prepare(`
                SELECT
                    users.id,
                    users.username,
                    users.country,
                    users.role,
                    users.status,
                    users.created_at,
                    GROUP_CONCAT(
                        admin_permissions.permission
                    ) AS permissions
                FROM users
                LEFT JOIN admin_permissions
                    ON users.id = admin_permissions.user_id
                WHERE users.role = 'sub_admin'
                GROUP BY users.id
                ORDER BY users.id DESC
            `).all();

            return res.json({
                success: true,
                admins
            });

        } catch (error) {
            console.error('Get sub-admins error:', error.message);

            return res.status(500).json({
                success: false,
                message: 'Could not load administrator accounts.'
            });
        }
    }
);
// ACTIVATE OR SUSPEND A SUB-ADMIN
app.patch(
    '/api/admin/sub-admins/:id/status',
    authenticateToken,
    requireOwner,
    (req, res) => {
        try {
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

            const admin = db.prepare(`
                SELECT id, role
                FROM users
                WHERE id = ?
            `).get(adminId);

            if (!admin || admin.role !== 'sub_admin') {
                return res.status(404).json({
                    success: false,
                    message: 'Sub-admin account not found.'
                });
            }

            db.prepare(`
                UPDATE users
                SET status = ?
                WHERE id = ?
            `).run(status, adminId);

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
// SUB-ADMIN PROTECTION
function requireSubAdmin(req, res, next) {
    try {
        const user = db.prepare(
            'SELECT role, status FROM users WHERE id = ?'
        ).get(req.userId);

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

        next();

    } catch (error) {
        console.error('Admin permission error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Could not verify administrator permissions.'
        });
    }
}
// LOGIN ROUTE
app.post('/api/login', async (req, res) => {
    try {
        const { phone, password } = req.body;

        if (!phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Phone number and password are required.'
            });
        }

        const user = db.prepare(
    'SELECT id, username, phone, password, activated, role FROM users WHERE phone = ?'
).get(String(phone).trim());

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password.'
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password.'
            });
        }

        if (!process.env.SESSION_SECRET) {
            return res.status(500).json({
                success: false,
                message: 'Login security is not configured.'
            });
        }

        const token = jwt.sign(
            { userId: user.id },
            process.env.SESSION_SECRET,
            { expiresIn: '1h' }
        );

        return res.json({
    success: true,
    message: 'Login successful.',
    token: token,
    user: {
        id: user.id,
        username: user.username,
        activated: Boolean(user.activated),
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
// GET LOGGED-IN USER ACCOUNT
console.log("REGISTERING API ME ROUTE");
app.get('/api/me', authenticateToken, (req, res) => {
    try {
        const user = db.prepare(`
            SELECT id, username, country, phone, activated, created_at
            FROM users
            WHERE id = ?
        `).get(req.userId);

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
                activated: Boolean(user.activated),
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
app.get('/api/me-test', (req, res) => {
    res.json({
        success: true,
        message: 'ME TEST ROUTE WORKS'
    });
});
// SMS ROUTE
app.post('/send-sms', async (req, res) => {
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
            to: to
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
// GET AVAILABLE TASKS
app.get('/api/tasks', authenticateToken, (req, res) => {
    try {
        const tasks = db.prepare(`
            SELECT id, title, description, instructions,
                   currency, status
            FROM tasks
            WHERE status = 'available'
            ORDER BY id DESC
        `).all();

        return res.json({
            success: true,
            tasks
        });

    } catch (error) {
        console.error('Get tasks error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Could not load tasks.'
        });
    }
});

// SUBMIT A TASK FOR REVIEW
app.post('/api/tasks/:taskId/submissions', authenticateToken, (req, res) => {
    try {
        const taskId = Number(req.params.taskId);
        const submission = req.body.submission;

        if (!Number.isInteger(taskId) || taskId < 1) {
            return res.status(400).json({
                success: false,
                message: 'Invalid task ID.'
            });
        }

        if (
            typeof submission !== 'string' ||
            submission.trim().length < 20 ||
            submission.trim().length > 5000
        ) {
            return res.status(400).json({
                success: false,
                message: 'Your submission must contain 20 to 5000 characters.'
            });
        }

        const task = db.prepare(`
            SELECT id
            FROM tasks
            WHERE id = ? AND status = 'available'
        `).get(taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: 'Task not found or unavailable.'
            });
        }

        const result = db.prepare(`
            INSERT INTO task_submissions
                (user_id, task_id, submission)
            VALUES (?, ?, ?)
        `).run(req.userId, taskId, submission.trim());

        return res.status(201).json({
            success: true,
            message: 'Submission received and is awaiting review.',
            submissionId: result.lastInsertRowid,
            status: 'pending'
        });

    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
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
});
// START SERVER
const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});