#!/bin/sh

# Azure App Service startup script
# This runs after deployment to initialize the database

echo "Starting TradeNxt Server..."

# Run migrations if needed (only on first deployment)
if [ "$RUN_MIGRATIONS" = "true" ]; then
  echo "Running database migrations..."
  npm run migrate:branch
  
  echo "Seeding initial data..."
  npm run seed:branch
fi

# Start the application
echo "Starting Node.js application..."
npm start
