const jwt = require('jsonwebtoken');

const generateTokens = (userId) => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET environment variable is not set');
  if (!process.env.JWT_REFRESH_SECRET) throw new Error('JWT_REFRESH_SECRET environment variable is not set');

  const accessToken = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  const refreshToken = jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '30d' }
  );

  return { accessToken, refreshToken };
};

const verifyToken = (token, secret = process.env.JWT_SECRET) => {
  if (!secret) throw new Error('JWT secret is not configured');
  return jwt.verify(token, secret);
};

module.exports = {
  generateTokens,
  verifyToken
};