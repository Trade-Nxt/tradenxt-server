const jwt = require('jsonwebtoken');

const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET || 'TradeNXTSecretKeyForJWTTokenGeneration!@#$%',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  const refreshToken = jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET || 'TradeNXTRefreshTokenSecretKeyForRefreshTokens!@#$%',
    { expiresIn: '30d' }
  );

  return { accessToken, refreshToken };
};

const verifyToken = (token, secret = process.env.JWT_SECRET || 'TradeNXTSecretKeyForJWTTokenGeneration!@#$%') => {
  return jwt.verify(token, secret);
};

module.exports = {
  generateTokens,
  verifyToken
};