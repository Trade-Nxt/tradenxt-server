# TradeNxt Server - Azure Container Registry Deployment

## 📋 Prerequisites

- Azure account with active subscription
- Azure CLI installed
- Docker installed locally
- MongoDB database (Azure Cosmos DB or MongoDB Atlas)

## 🚀 Setup Azure Container Registry

```bash
az login

# Create resource group
az group create --name tradenxt-rg --location eastus

# Create container registry
az acr create --resource-group tradenxt-rg --name tradenxtregistry --sku Basic

# Enable admin access
az acr update --name tradenxtregistry --admin-enabled true

# Get credentials
az acr credential show --name tradenxtregistry
```

## 🐳 Build and Push Docker Image

### Manual Build

```bash
# Login to ACR
az acr login --name tradenxtregistry

# Build image
docker build -t tradenxtregistry.azurecr.io/tradenxt-server:latest .

# Push image
docker push tradenxtregistry.azurecr.io/tradenxt-server:latest
```

### GitHub Actions (Automated)

Add these secrets to GitHub repository:
- `AZURE_CREDENTIALS` - Service principal credentials
- `ACR_USERNAME` - Container registry username
- `ACR_PASSWORD` - Container registry password

Push to main branch triggers automatic build and push.

## 🌐 Deploy to Azure App Service

```bash
# Create App Service Plan
az appservice plan create \
  --name tradenxt-plan \
  --resource-group tradenxt-rg \
  --sku B1 \
  --is-linux

# Create Web App
az webapp create \
  --resource-group tradenxt-rg \
  --plan tradenxt-plan \
  --name tradenxt-api \
  --deployment-container-image-name tradenxtregistry.azurecr.io/tradenxt-server:latest

# Configure registry credentials
az webapp config container set \
  --name tradenxt-api \
  --resource-group tradenxt-rg \
  --docker-custom-image-name tradenxtregistry.azurecr.io/tradenxt-server:latest \
  --docker-registry-server-url https://tradenxtregistry.azurecr.io \
  --docker-registry-server-user <username> \
  --docker-registry-server-password <password>

# Configure environment variables
az webapp config appsettings set \
  --resource-group tradenxt-rg \
  --name tradenxt-api \
  --settings \
    NODE_ENV=production \
    PORT=5000 \
    MONGODB_URI="<your-mongodb-uri>" \
    JWT_SECRET="<your-jwt-secret>" \
    CORS_ORIGIN="https://your-frontend-domain.com"
```

## 🔄 Update Deployment

```bash
# Pull latest image
az webapp restart --name tradenxt-api --resource-group tradenxt-rg
```

## 📊 Monitoring

```bash
# View logs
az webapp log tail --name tradenxt-api --resource-group tradenxt-rg

# Enable Application Insights
az monitor app-insights component create \
  --app tradenxt-insights \
  --location eastus \
  --resource-group tradenxt-rg \
  --application-type web
```

## 💰 Cost Estimation

| Service | Tier | Monthly Cost (INR) |
|---------|------|-------------------|
| Container Registry | Basic | ₹400 |
| App Service | B1 | ₹1,200 |
| MongoDB Atlas | M10 | ₹2,500 |
| **Total** | | **₹4,100** |

## 🗑️ Cleanup

```bash
az group delete --name tradenxt-rg --yes
```
