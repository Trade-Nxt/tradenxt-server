#!/usr/bin/env bash
# =============================================================================
# TradeNXT — MongoDB Atlas Migration Script
# =============================================================================
# Migrates data from the existing MongoDB instance (AWS/local) to MongoDB Atlas.
#
# Prerequisites:
#   - mongodump and mongorestore installed (MongoDB Database Tools)
#     https://www.mongodb.com/try/download/database-tools
#   - Network access to both source and Atlas cluster
#   - Atlas cluster created, database user created, IP access configured
#
# Usage:
#   1. Fill in the variables below (or export them before running)
#   2. chmod +x migrate-to-atlas.sh
#   3. ./migrate-to-atlas.sh
# =============================================================================

set -euo pipefail

# ─── Configuration ────────────────────────────────────────────────────────────
# Source MongoDB (existing AWS/local instance)
SOURCE_URI="${SOURCE_MONGODB_URI:-mongodb://localhost:27017}"
SOURCE_DB="${SOURCE_DB_NAME:-tradenxt}"

# Target MongoDB Atlas
ATLAS_URI="${ATLAS_MONGODB_URI:-}"
ATLAS_DB="${ATLAS_DB_NAME:-tradenxt}"

# Dump directory
DUMP_DIR="./atlas-migration-dump-$(date +%Y%m%d-%H%M%S)"

# ─── Validation ───────────────────────────────────────────────────────────────
if [ -z "$ATLAS_URI" ]; then
  echo "ERROR: ATLAS_MONGODB_URI is not set."
  echo "Export it before running: export ATLAS_MONGODB_URI='mongodb+srv://...'"
  exit 1
fi

command -v mongodump  >/dev/null 2>&1 || { echo "ERROR: mongodump not found. Install MongoDB Database Tools."; exit 1; }
command -v mongorestore >/dev/null 2>&1 || { echo "ERROR: mongorestore not found. Install MongoDB Database Tools."; exit 1; }

echo "============================================================"
echo "  TradeNXT MongoDB Atlas Migration"
echo "============================================================"
echo "  Source:  $SOURCE_URI / $SOURCE_DB"
echo "  Target:  Atlas / $ATLAS_DB"
echo "  Dump to: $DUMP_DIR"
echo "============================================================"
echo ""
echo "WARNING: This will copy data to Atlas. It will NOT delete or"
echo "         modify the source database."
echo ""
read -p "Continue? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then
  echo "Aborted."
  exit 0
fi

# ─── Step 1: Dump from source ─────────────────────────────────────────────────
echo ""
echo "[1/4] Dumping $SOURCE_DB from source..."
mkdir -p "$DUMP_DIR"

mongodump \
  --uri="$SOURCE_URI" \
  --db="$SOURCE_DB" \
  --out="$DUMP_DIR" \
  --gzip

echo "      Dump complete → $DUMP_DIR/$SOURCE_DB"

# ─── Step 2: Count source documents ───────────────────────────────────────────
echo ""
echo "[2/4] Counting source collections..."
SOURCE_COUNT=$(mongodump --uri="$SOURCE_URI" --db="$SOURCE_DB" --dryRun 2>&1 | grep -c "writing" || true)
echo "      Collections found in dump directory:"
ls -la "$DUMP_DIR/$SOURCE_DB/" | grep -v "^total" | awk '{print "      " $NF}'

# ─── Step 3: Restore to Atlas ─────────────────────────────────────────────────
echo ""
echo "[3/4] Restoring to Atlas ($ATLAS_DB)..."

mongorestore \
  --uri="$ATLAS_URI" \
  --db="$ATLAS_DB" \
  --dir="$DUMP_DIR/$SOURCE_DB" \
  --gzip \
  --preserveUUID \
  --drop

echo "      Restore complete."

# ─── Step 4: Verify ───────────────────────────────────────────────────────────
echo ""
echo "[4/4] Verification — collection document counts on Atlas:"
echo "      (Compare these with your source database counts)"
echo ""

mongosh "$ATLAS_URI/$ATLAS_DB" --quiet --eval "
  const collections = db.getCollectionNames();
  collections.forEach(col => {
    const count = db[col].countDocuments();
    print('  ' + col.padEnd(40) + count + ' documents');
  });
  print('');
  print('Total collections: ' + collections.length);
"

echo ""
echo "============================================================"
echo "  Migration complete."
echo "  Dump saved at: $DUMP_DIR"
echo ""
echo "  NEXT STEPS:"
echo "  1. Verify document counts match your source database."
echo "  2. Run a smoke test against the Atlas connection string."
echo "  3. Update MONGODB_URI in Render environment variables."
echo "  4. Keep the dump directory as a rollback artifact."
echo ""
echo "  ROLLBACK:"
echo "  If anything is wrong, restore from the dump:"
echo "    mongorestore --uri=<source-uri> --db=$SOURCE_DB \\"
echo "      --dir=$DUMP_DIR/$SOURCE_DB --gzip --drop"
echo "============================================================"
