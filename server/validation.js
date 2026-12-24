function isValidInternationalPhone(phone) {
    return /^\+[1-9]\d{7,14}$/.test(phone);
}

function isValidEmail(email) {
    return typeof email === 'string' &&
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidTaskSubmission(submission) {
    return typeof submission === 'string' &&
        submission.trim().length >= 20 &&
        submission.trim().length <= 5000;
}

module.exports = { isValidEmail, isValidInternationalPhone, isValidTaskSubmission };
