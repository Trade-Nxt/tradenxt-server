# TradeNxt Server - Azure Deployment Guide

## 📋 Prerequisites

- Azure account with active subscription
- Azure CLI installed ([Install Guide](https://docs.microsoft.com/en-us/cli/azure/install-azure-cli))
- MongoDB database (Azure Cosmos DB or MongoDB Atlas)
- Node.js 20+ installed locally

## 🚀 Quick Deployment (Automated)

```bash
chmod +x deploy-azure.sh
./deploy-azure.sh
```

The script will:
1. Login to Azure
2. Create resource group
3. Create App Service Plan
4. Create Web App
5. Configure environment variables
6. Deploy the application

## 📝 Manual Deployment Steps

### Step 1: Login to Azure

```bash
az login
```

### Step 2: Create Resource Group

```bash
az group create --name tradenxt-rg --location eastus
```

### Step 3: Create App Service Plan

```bash
az appservice plan create \
  --name tradenxt-plan \
  --resource-group tradenxt-rg \
  --sku B1 \
  --is-linux
```

**SKU Options:**
- `B1` - Basic (₹1,200/month) - Development/Testing
- `P1V2` - Premium (₹6,000/month) - Production
- `S1` - Standard (₹3,000/month) - Small Production

### Step 4: Create Web App

```bash
az webapp create \
  --resource-group tradenxt-rg \
  --plan tradenxt-plan \
  --name tradenxt-api \
  --runtime "NODE:20-lts"
```

**Note:** Web app name must be globally unique. Try `tradenxt-api-yourname` if taken.

### Step 5: Configure Environment Variables

```bash
az webapp config appsettings set \
  --resource-group tradenxt-rg \
  --name tradenxt-api \
  --settings \
    NODE_ENV=production \
    PORT=5000 \
    MONGODB_URI="<your-mongodb-connection-string>" \
    JWT_SECRET="<generate-strong-secret-min-32-chars>" \
    JWT_EXPIRES_IN=7d \
    CORS_ORIGIN="https://your-frontend-domain.com" \
    RATE_LIMIT_WINDOW_MS=900000 \
    RATE_LIMIT_MAX_REQUESTS=1000
```

**Generate JWT Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 6: Deploy Application

```bash
az webapp up \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --runtime "NODE:20-lts"
```

### Step 7: Enable Logging

```bash
az webapp log config \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --application-logging filesystem \
  --detailed-error-messages true \
  --web-server-logging filesystem
```

### Step 8: Run Database Migrations

```bash
# SSH into the app
az webapp ssh --name tradenxt-api --resource-group tradenxt-rg

# Inside the SSH session
npm run migrate:branch
npm run seed:branch
exit
```

## 🗄️ Database Setup

### Option 1: Azure Cosmos DB (MongoDB API)

```bash
# Create Cosmos DB account
az cosmosdb create \
  --name tradenxt-db \
  --resource-group tradenxt-rg \
  --kind MongoDB \
  --server-version 4.2

# Get connection string
az cosmosdb keys list \
  --name tradenxt-db \
  --resource-group tradenxt-rg \
  --type connection-strings
```

**Pricing:** Starts at ₹2,000/month (400 RU/s)

### Option 2: MongoDB Atlas (Recommended)

1. Go to [MongoDB Atlas](https://cloud.mongodb.com)
2. Create free cluster (M0) or paid cluster
3. Create database user
4. Whitelist Azure App Service IP
5. Get connection string

**Get App Service Outbound IPs:**
```bash
az webapp show \
  --resource-group tradenxt-rg \
  --name tradenxt-api \
  --query outboundIpAddresses \
  --output tsv
```

Add these IPs to MongoDB Atlas Network Access.

## 🔍 Monitoring & Logs

### View Live Logs

```bash
az webapp log tail \
  --name tradenxt-api \
  --resource-group tradenxt-rg
```

### Download Logs

```bash
az webapp log download \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --log-file logs.zip
```

### Enable Application Insights

```bash
# Create Application Insights
az monitor app-insights component create \
  --app tradenxt-insights \
  --location eastus \
  --resource-group tradenxt-rg \
  --application-type web

# Get instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app tradenxt-insights \
  --resource-group tradenxt-rg \
  --query instrumentationKey -o tsv)

# Configure app
az webapp config appsettings set \
  --resource-group tradenxt-rg \
  --name tradenxt-api \
  --settings APPINSIGHTS_INSTRUMENTATIONKEY="$INSTRUMENTATION_KEY"
```

## 🔒 Security Configuration

### Enable HTTPS Only

```bash
az webapp update \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --https-only true
```

### Configure Custom Domain

```bash
# Add custom domain
az webapp config hostname add \
  --webapp-name tradenxt-api \
  --resource-group tradenxt-rg \
  --hostname api.yourdomain.com

# Enable SSL
az webapp config ssl bind \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --certificate-thumbprint <thumbprint> \
  --ssl-type SNI
```

### Enable Managed Identity

```bash
az webapp identity assign \
  --name tradenxt-api \
  --resource-group tradenxt-rg
```

## 📈 Scaling

### Vertical Scaling (Scale Up)

```bash
az appservice plan update \
  --name tradenxt-plan \
  --resource-group tradenxt-rg \
  --sku P1V2
```

### Horizontal Scaling (Scale Out)

```bash
az appservice plan update \
  --name tradenxt-plan \
  --resource-group tradenxt-rg \
  --number-of-workers 3
```

### Auto-scaling

```bash
az monitor autoscale create \
  --resource-group tradenxt-rg \
  --resource tradenxt-plan \
  --resource-type Microsoft.Web/serverfarms \
  --name autoscale-tradenxt \
  --min-count 1 \
  --max-count 5 \
  --count 1

az monitor autoscale rule create \
  --resource-group tradenxt-rg \
  --autoscale-name autoscale-tradenxt \
  --condition "CpuPercentage > 70 avg 5m" \
  --scale out 1
```

## 🔄 CI/CD with GitHub Actions

### Setup GitHub Secrets

1. Get publish profile:
```bash
az webapp deployment list-publishing-profiles \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --xml
```

2. Add to GitHub Secrets:
   - `AZURE_WEBAPP_PUBLISH_PROFILE` - Paste the XML output

3. Push to main branch to trigger deployment

## 🧪 Testing Deployment

```bash
# Get app URL
APP_URL=$(az webapp show \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --query defaultHostName -o tsv)

# Test health endpoint
curl https://$APP_URL/health

# Test API
curl https://$APP_URL/api/v1/products
```

## 🛠️ Troubleshooting

### App not starting

```bash
# Check logs
az webapp log tail --name tradenxt-api --resource-group tradenxt-rg

# Restart app
az webapp restart --name tradenxt-api --resource-group tradenxt-rg
```

### Database connection issues

```bash
# Verify environment variables
az webapp config appsettings list \
  --name tradenxt-api \
  --resource-group tradenxt-rg

# Test MongoDB connection
az webapp ssh --name tradenxt-api --resource-group tradenxt-rg
node -e "require('mongoose').connect(process.env.MONGODB_URI).then(() => console.log('Connected')).catch(e => console.error(e))"
```

### High memory usage

```bash
# Check metrics
az monitor metrics list \
  --resource /subscriptions/<subscription-id>/resourceGroups/tradenxt-rg/providers/Microsoft.Web/sites/tradenxt-api \
  --metric MemoryPercentage

# Scale up if needed
az appservice plan update --name tradenxt-plan --resource-group tradenxt-rg --sku P1V2
```

## 💰 Cost Estimation

**Monthly Costs (Approximate in INR):**

| Service | Tier | Cost |
|---------|------|------|
| App Service | B1 Basic | ₹1,200 |
| App Service | P1V2 Premium | ₹6,000 |
| MongoDB Atlas | M0 Free | ₹0 |
| MongoDB Atlas | M10 | ₹2,500 |
| Cosmos DB | 400 RU/s | ₹2,000 |
| Application Insights | Basic | ₹500 |

**Recommended for Production:**
- App Service: P1V2 (₹6,000)
- MongoDB Atlas: M10 (₹2,500)
- Application Insights: Basic (₹500)
- **Total: ~₹9,000/month**

## 🗑️ Cleanup Resources

```bash
# Delete everything
az group delete --name tradenxt-rg --yes --no-wait
```

## 📞 Support

- Azure Support: https://azure.microsoft.com/support
- MongoDB Atlas Support: https://support.mongodb.com
- TradeNxt Issues: Create issue in repository

## 📚 Additional Resources

- [Azure App Service Docs](https://docs.microsoft.com/azure/app-service/)
- [Node.js on Azure](https://docs.microsoft.com/azure/app-service/quickstart-nodejs)
- [MongoDB Atlas Azure Integration](https://www.mongodb.com/cloud/atlas/azure)
