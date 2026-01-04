const jwt = require('jsonwebtoken');

const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { id: userId },
    'TradeNXTSecretKeyForJWTTokenGeneration!@#$%',
    { expiresIn: '7d' }
  );

  const refreshToken = jwt.sign(
    { id: userId },
    'TradeNXTRefreshTokenSecretKeyForRefreshTokens!@#$%',
    { expiresIn: '30d' }
  );

  return { accessToken, refreshToken };
};

const verifyToken = (token, secret = 'TradeNXTSecretKeyForJWTTokenGeneration!@#$%') => {
  return jwt.verify(token, secret);
};

module.exports = {
  generateTokens,
  verifyToken
};