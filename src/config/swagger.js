const swaggerJsdoc = require('swagger-jsdoc');

const env = process.env.NODE_ENV || 'local';
const port = process.env.PORT || 5000;

const servers = [
  { url: `http://localhost:${port}`, description: 'Local' },
  { url: 'https://api-dev.tradenxt.in', description: 'Development' },
  { url: 'https://api-uat.tradenxt.in', description: 'UAT' },
];

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'TradeNXT API',
      version: '1.0.0',
      description: 'TradeNXT Backend API Documentation - All endpoints support multipart/form-data',
    },
    servers,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./src/swagger/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);
module.exports = swaggerSpec;
