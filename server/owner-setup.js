const Database = require('better-sqlite3');
const readline = require('readline');

const path = require('path');

const db = new Database(
    path.join(__dirname, 'globaltaskhub.db')
);

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

try {
    const existingOwner = db.prepare(
        "SELECT id FROM users WHERE role = 'owner'"
    ).get();

    if (existingOwner) {
        console.log('A Main Owner account already exists.');
        rl.close();
        db.close();
        process.exit(0);
    }

    rl.question(
        'Enter the phone number used for your new account: ',
        (phone) => {
            try {
                const user = db.prepare(
                    'SELECT id, username, role FROM users WHERE phone = ?'
                ).get(phone.trim());

                if (!user) {
                    console.log('Account not found. Check the number.');
                } else if (user.role !== 'user') {
                    console.log('This account is not an ordinary user.');
                } else {
                    db.prepare(
                        "UPDATE users SET role = 'owner' WHERE id = ?"
                    ).run(user.id);

                    console.log(
                        'Main Owner account successfully configured for: ' +
                        user.username
                    );
                }
            } catch (error) {
                console.error('Setup error:', error.message);
            } finally {
                rl.close();
                db.close();
            }
        }
    );

} catch (error) {
    console.error('Owner setup failed:', error.message);
    rl.close();
    db.close();
}