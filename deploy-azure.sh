#!/bin/bash

# TradeNxt Server - Azure Deployment Script
# This script automates the deployment to Azure App Service

set -e

echo "🚀 TradeNxt Server - Azure Deployment"
echo "======================================"

# Configuration
RESOURCE_GROUP="tradenxt-rg"
LOCATION="eastus"
APP_SERVICE_PLAN="tradenxt-plan"
WEB_APP_NAME="tradenxt-api"
SKU="B1"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Check if Azure CLI is installed
if ! command -v az &> /dev/null; then
    echo -e "${RED}❌ Azure CLI is not installed. Please install it first.${NC}"
    echo "Visit: https://docs.microsoft.com/en-us/cli/azure/install-azure-cli"
    exit 1
fi

# Login to Azure
echo -e "${YELLOW}📝 Logging into Azure...${NC}"
az login

# Create Resource Group
echo -e "${YELLOW}📦 Creating resource group...${NC}"
az group create --name $RESOURCE_GROUP --location $LOCATION || true

# Create App Service Plan
echo -e "${YELLOW}🏗️  Creating App Service Plan...${NC}"
az appservice plan create \
  --name $APP_SERVICE_PLAN \
  --resource-group $RESOURCE_GROUP \
  --sku $SKU \
  --is-linux || true

# Create Web App
echo -e "${YELLOW}🌐 Creating Web App...${NC}"
az webapp create \
  --resource-group $RESOURCE_GROUP \
  --plan $APP_SERVICE_PLAN \
  --name $WEB_APP_NAME \
  --runtime "NODE:20-lts" || true

# Configure App Settings
echo -e "${YELLOW}⚙️  Configuring environment variables...${NC}"
echo "Please enter the following values:"

read -p "MongoDB URI: " MONGODB_URI
read -sp "JWT Secret (min 32 chars): " JWT_SECRET
echo
read -p "Frontend URL (CORS): " CORS_ORIGIN

az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $WEB_APP_NAME \
  --settings \
    NODE_ENV=production \
    PORT=5000 \
    MONGODB_URI="$MONGODB_URI" \
    JWT_SECRET="$JWT_SECRET" \
    JWT_EXPIRES_IN=7d \
    CORS_ORIGIN="$CORS_ORIGIN" \
    RATE_LIMIT_WINDOW_MS=900000 \
    RATE_LIMIT_MAX_REQUESTS=1000

# Deploy code
echo -e "${YELLOW}📤 Deploying application...${NC}"
az webapp up \
  --name $WEB_APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --runtime "NODE:20-lts"

# Enable logging
echo -e "${YELLOW}📊 Enabling logging...${NC}"
az webapp log config \
  --name $WEB_APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --application-logging filesystem \
  --detailed-error-messages true \
  --web-server-logging filesystem

# Get URL
WEB_APP_URL=$(az webapp show --name $WEB_APP_NAME --resource-group $RESOURCE_GROUP --query defaultHostName -o tsv)

echo -e "${GREEN}✅ Deployment completed successfully!${NC}"
echo ""
echo "🌐 Your API is available at: https://$WEB_APP_URL"
echo "🏥 Health check: https://$WEB_APP_URL/health"
echo ""
echo "📝 Next steps:"
echo "1. Run migrations: az webapp ssh --name $WEB_APP_NAME --resource-group $RESOURCE_GROUP"
echo "   Then run: npm run migrate:branch && npm run seed:branch"
echo "2. View logs: az webapp log tail --name $WEB_APP_NAME --resource-group $RESOURCE_GROUP"
echo "3. Configure custom domain (optional)"
echo ""
echo "🎉 Happy deploying!"
