const mysql = require('mysql2/promise');

function createMysqlPool(env = process.env) {
    const required = ['MYSQL_HOST', 'MYSQL_USER', 'MYSQL_DATABASE'];
    const missing = required.filter(name => !env[name]);
    if (missing.length) {
        throw new Error(`Missing MySQL configuration: ${missing.join(', ')}`);
    }

    const ssl = env.MYSQL_SSL_CA
        ? { ca: env.MYSQL_SSL_CA.replace(/\\n/g, '\n') }
        : env.MYSQL_SSL === 'true'
            ? {}
            : undefined;

    return mysql.createPool({
        host: env.MYSQL_HOST,
        port: Number(env.MYSQL_PORT || 3306),
        user: env.MYSQL_USER,
        password: env.MYSQL_PASSWORD || '',
        database: env.MYSQL_DATABASE,
        waitForConnections: true,
        connectionLimit: Number(env.MYSQL_CONNECTION_LIMIT || 10),
        charset: 'utf8mb4',
        ...(ssl ? { ssl } : {})
    });
}

async function ensureSchema(pool) {
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(255) NOT NULL,
            full_name VARCHAR(255) NULL,
            email VARCHAR(254) NULL,
            country VARCHAR(100) NOT NULL,
            phone VARCHAR(16) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            referral_code VARCHAR(64) NULL,
            terms_accepted_at DATETIME NULL,
            activated TINYINT(1) NOT NULL DEFAULT 0,
            registration_paid TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            role VARCHAR(32) NOT NULL DEFAULT 'user',
            status VARCHAR(32) NOT NULL DEFAULT 'active',
            UNIQUE KEY unique_users_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    const [userColumns] = await pool.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'users'
          AND COLUMN_NAME IN ('full_name', 'email', 'referral_code', 'terms_accepted_at')
    `);
    const existingUserColumns = new Set(userColumns.map(column => column.COLUMN_NAME));
    if (!existingUserColumns.has('full_name')) {
        await pool.execute(`
            ALTER TABLE users ADD COLUMN full_name VARCHAR(255) NULL
        `);
    }
    if (!existingUserColumns.has('email')) {
        await pool.execute(`
            ALTER TABLE users ADD COLUMN email VARCHAR(254) NULL
        `);
    }
    if (!existingUserColumns.has('referral_code')) {
        await pool.execute(`
            ALTER TABLE users ADD COLUMN referral_code VARCHAR(64) NULL
        `);
    }
    if (!existingUserColumns.has('terms_accepted_at')) {
        await pool.execute(`
            ALTER TABLE users ADD COLUMN terms_accepted_at DATETIME NULL
        `);
    }
    const [emailIndexes] = await pool.execute(`
        SELECT INDEX_NAME
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'users'
          AND INDEX_NAME = 'unique_users_email'
    `);
    if (!emailIndexes.length) {
        await pool.execute(`
            ALTER TABLE users ADD UNIQUE KEY unique_users_email (email)
        `);
    }
    const [registrationPaidColumn] = await pool.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'users'
          AND COLUMN_NAME = 'registration_paid'
    `);
    if (!registrationPaidColumn.length) {
        await pool.execute(`
            ALTER TABLE users
            ADD COLUMN registration_paid TINYINT(1) NOT NULL DEFAULT 0
        `);
    }
    await pool.execute(`
        UPDATE users SET registration_paid = 1
        WHERE role IN ('owner', 'sub_admin') AND registration_paid = 0
    `);
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS admin_permissions (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            permission VARCHAR(64) NOT NULL,
            UNIQUE KEY unique_user_permission (user_id, permission),
            CONSTRAINT fk_admin_permissions_user
                FOREIGN KEY (user_id) REFERENCES users(id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS tasks (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            description TEXT NOT NULL,
            instructions TEXT NOT NULL,
            reward_amount INT NOT NULL,
            currency VARCHAR(8) NOT NULL DEFAULT 'KES',
            category VARCHAR(64) NOT NULL DEFAULT 'General',
            location VARCHAR(255) NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'draft',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    const [taskColumns] = await pool.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'tasks'
          AND COLUMN_NAME IN ('category', 'location')
    `);
    const existingTaskColumns = new Set(taskColumns.map(column => column.COLUMN_NAME));
    if (!existingTaskColumns.has('category')) {
        await pool.execute(`
            ALTER TABLE tasks
            ADD COLUMN category VARCHAR(64) NOT NULL DEFAULT 'General'
        `);
    }
    if (!existingTaskColumns.has('location')) {
        await pool.execute(`
            ALTER TABLE tasks
            ADD COLUMN location VARCHAR(255) NULL
        `);
    }
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS payments (
            payment_id CHAR(36) NOT NULL PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            task_id INT UNSIGNED NULL,
            kind VARCHAR(32) NOT NULL,
            amount INT UNSIGNED NOT NULL,
            currency CHAR(3) NOT NULL DEFAULT 'KES',
            phone VARCHAR(16) NOT NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'initiating',
            merchant_request_id VARCHAR(128) NULL,
            checkout_request_id VARCHAR(128) NULL,
            last_checked_at DATETIME NULL,
            provider_receipt VARCHAR(64) NULL,
            failure_reason VARCHAR(255) NULL,
            paid_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY unique_payment_merchant_request (merchant_request_id),
            UNIQUE KEY unique_payment_checkout_request (checkout_request_id),
            KEY idx_payment_user_kind_status (user_id, kind, status),
            CONSTRAINT fk_payments_user
                FOREIGN KEY (user_id) REFERENCES users(id),
            CONSTRAINT fk_payments_task
                FOREIGN KEY (task_id) REFERENCES tasks(id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    const [lastCheckedColumn] = await pool.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'payments'
          AND COLUMN_NAME = 'last_checked_at'
    `);
    if (!lastCheckedColumn.length) {
        await pool.execute(`
            ALTER TABLE payments
            ADD COLUMN last_checked_at DATETIME NULL
        `);
    }
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS task_access (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            task_id INT UNSIGNED NOT NULL,
            payment_id CHAR(36) NOT NULL,
            granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_user_task_access (user_id, task_id),
            UNIQUE KEY unique_task_access_payment (payment_id),
            CONSTRAINT fk_task_access_user
                FOREIGN KEY (user_id) REFERENCES users(id),
            CONSTRAINT fk_task_access_task
                FOREIGN KEY (task_id) REFERENCES tasks(id),
            CONSTRAINT fk_task_access_payment
                FOREIGN KEY (payment_id) REFERENCES payments(payment_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS task_submissions (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id INT UNSIGNED NOT NULL,
            task_id INT UNSIGNED NOT NULL,
            submission TEXT NOT NULL,
            stay_attested TINYINT(1) NOT NULL DEFAULT 0,
            status VARCHAR(32) NOT NULL DEFAULT 'pending',
            review_note TEXT,
            submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            reviewed_at DATETIME,
            UNIQUE KEY unique_user_task_submission (user_id, task_id),
            CONSTRAINT fk_task_submissions_user
                FOREIGN KEY (user_id) REFERENCES users(id),
            CONSTRAINT fk_task_submissions_task
                FOREIGN KEY (task_id) REFERENCES tasks(id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    const [stayAttestedColumn] = await pool.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'task_submissions'
          AND COLUMN_NAME = 'stay_attested'
    `);
    if (!stayAttestedColumn.length) {
        await pool.execute(`
            ALTER TABLE task_submissions
            ADD COLUMN stay_attested TINYINT(1) NOT NULL DEFAULT 0
        `);
    }
}

module.exports = { createMysqlPool, ensureSchema };
