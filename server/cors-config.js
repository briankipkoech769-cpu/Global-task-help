function getAllowedOrigins(env = process.env) {
    const origins = (env.FRONTEND_ORIGINS || '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean);

    if (env.NODE_ENV !== 'production') {
        origins.push('http://localhost:3000');
    }

    return [...new Set(origins)];
}

module.exports = { getAllowedOrigins };
