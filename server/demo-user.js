if (process.env.NODE_ENV === 'production') {
    console.error('Local demo credentials are not available in production.');
    process.exitCode = 1;
} else {
    console.log('Frontend-only demo credentials; no database or backend account is created.');
    console.log('Login ID: DEMO-7A31C9F2');
    console.log('Password: demo-access');
}
