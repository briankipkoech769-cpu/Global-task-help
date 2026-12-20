require('dotenv').config({
    path: require('path').resolve(__dirname, '../.env')
});

const readline = require('node:readline');
const { createMysqlPool, ensureSchema } = require('./database');

async function main() {
    const pool = createMysqlPool();
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    try {
        await ensureSchema(pool);
        const [owners] = await pool.execute(
            "SELECT id FROM users WHERE role = 'owner' LIMIT 1"
        );
        if (owners.length) {
            console.log('A Main Owner account already exists.');
            return;
        }

        const phone = await new Promise(resolve => {
            rl.question('Enter the phone number used for your account: ', resolve);
        });
        const [users] = await pool.execute(
            'SELECT id, username, role FROM users WHERE phone = ?',
            [phone.trim()]
        );
        const user = users[0];
        if (!user) {
            console.log('Account not found. Check the number.');
        } else if (user.role !== 'user') {
            console.log('This account is not an ordinary user.');
        } else {
            await pool.execute(
                "UPDATE users SET role = 'owner', registration_paid = 1 WHERE id = ?",
                [user.id]
            );
            console.log(
                `Main Owner account successfully configured for: ${user.username}`
            );
        }
    } finally {
        rl.close();
        await pool.end();
    }
}

main().catch(error => {
    console.error('Owner setup failed:', error.message);
    process.exitCode = 1;
});
