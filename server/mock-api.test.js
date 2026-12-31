const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockApi, mockCredentials } = require('./mock-api');

test('in-memory mock API exercises member flows without a database or payment provider', async t => {
    const app = createMockApi();
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const request = (path, options = {}) => fetch(`${baseUrl}${path}`, options);
    const pricing = await request('/api/payments/pricing');
    assert.equal((await pricing.json()).taskAccessFee, 80);

    const invalidLogin = await request('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...mockCredentials, password: 'wrong-password' })
    });
    assert.equal(invalidLogin.status, 401);

    const login = await request('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mockCredentials)
    });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const authorization = { Authorization: `Bearer ${token}` };

    const ready = await request('/api/health');
    assert.equal(ready.status, 200);
    assert.deepEqual(await ready.json(), {
        success: true,
        status: 'ready',
        mode: 'in-memory-mock'
    });
    const localCors = await request('/api/test', {
        headers: { Origin: 'http://localhost:3001' }
    });
    assert.equal(localCors.headers.get('access-control-allow-origin'), 'http://localhost:3001');
    const remoteCors = await request('/api/test', {
        headers: { Origin: 'https://untrusted.example' }
    });
    assert.equal(remoteCors.status, 403);

    const tasksResponse = await request('/api/tasks', { headers: authorization });
    assert.equal(tasksResponse.status, 200);
    const { tasks } = await tasksResponse.json();
    const hotel = tasks.find(task => task.category === 'hotel_review');
    assert.ok(hotel);
    assert.equal(hotel.rewardAmount, 500);
    assert.equal(hotel.accessFee, 80);

    const lockedDetails = await request(`/api/tasks/${hotel.id}`, {
        headers: authorization
    });
    assert.equal(lockedDetails.status, 402);
    assert.doesNotMatch(await lockedDetails.text(), /Share an honest account|Kilimani/);

    const rejectedAccess = await request(`/api/tasks/${hotel.id}/access`, {
        method: 'POST',
        headers: { ...authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ stayAttested: false })
    });
    assert.equal(rejectedAccess.status, 400);

    const access = await request(`/api/tasks/${hotel.id}/access`, {
        method: 'POST',
        headers: { ...authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ stayAttested: true })
    });
    assert.equal(access.status, 200);
    assert.match((await access.json()).message, /No M-Pesa payment was made/);

    const details = await request(`/api/tasks/${hotel.id}`, { headers: authorization });
    assert.equal(details.status, 200);
    assert.match((await details.json()).task.instructions, /private feedback/i);

    const submission = {
        submission: 'My stay was comfortable and check-in went smoothly.',
        stayAttested: true
    };
    const submitted = await request(`/api/tasks/${hotel.id}/submissions`, {
        method: 'POST',
        headers: { ...authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify(submission)
    });
    assert.equal(submitted.status, 201);

    const duplicate = await request(`/api/tasks/${hotel.id}/submissions`, {
        method: 'POST',
        headers: { ...authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify(submission)
    });
    assert.equal(duplicate.status, 409);

    const registration = await request('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fullName: 'New Mock User',
            username: 'newmockuser',
            email: 'new.mock.user@example.com',
            country: 'Kenya',
            phone: '+254712345679',
            password: 'mock-password-123',
            referralCode: 'WELCOME',
            termsAccepted: true
        })
    });
    assert.equal(registration.status, 201);
    const duplicateEmail = await request('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fullName: 'Another Member',
            username: 'anothermember',
            email: 'new.mock.user@example.com',
            country: 'Kenya',
            phone: '+254712345670',
            password: 'mock-password-456',
            termsAccepted: true
        })
    });
    assert.equal(duplicateEmail.status, 409);
    const createdAccount = await registration.json();
    assert.equal(createdAccount.demoMode, true);
    assert.ok(createdAccount.token);
    assert.equal(createdAccount.user.registrationPaid, false);

    const unpaidTasks = await request('/api/tasks', {
        headers: { Authorization: `Bearer ${createdAccount.token}` }
    });
    assert.equal(unpaidTasks.status, 402);

    const activation = await request('/api/activation/payment', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${createdAccount.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ phone: '+254712345679' })
    });
    assert.equal(activation.status, 202);
    const payment = await activation.json();
    assert.equal(payment.demoMode, true);
    assert.equal(payment.status, 'paid');
    assert.equal(payment.amount, 100);
    const status = await request(`/api/payments/${payment.paymentId}/status`, {
        headers: { Authorization: `Bearer ${payment.statusToken}` }
    });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, 'paid');

    const registeredLogin = await request('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            phone: '+254712345679',
            password: 'mock-password-123'
        })
    });
    assert.equal(registeredLogin.status, 200);
    const activatedSession = await registeredLogin.json();
    const activatedTasks = await request('/api/tasks', {
        headers: { Authorization: `Bearer ${activatedSession.token}` }
    });
    assert.equal(activatedTasks.status, 200);
});
