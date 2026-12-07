# InventIQ 2.0 — Cloud Database & Atlas Operations (`DATABASE.md`)

## 1. Environment Separation
Always use distinct databases:
- **Development:** Local replica set `mongodb://127.0.0.1:27019/inventiq_dev?replicaSet=rs0`
- **Automated Tests:** Local replica set `mongodb://127.0.0.1:27018/inventiq_test?replicaSet=rs0` (enforced by `env.js` — refuses `mongodb+srv://`)
- **Staging:** Dedicated Atlas database `inventiq_staging`
- **Production:** Dedicated Atlas database **`inventiq`**

## 2. MongoDB Atlas Security & Least-Privilege Access
1. Confirm `MONGODB_URI` in production explicitly includes `/inventiq` in the connection string path (e.g., `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/inventiq?retryWrites=true&w=majority&appName=InventIQ`).
2. **Privilege Separation:**
   - **Runtime Application User (`inventiq_app`):** Grant **`readWrite`** scoped strictly to database **`inventiq`** (Custom/Built-in role `readWrite@inventiq`). Never use `atlasAdmin` or cluster-wide admin credentials in Render `MONGODB_URI`.
   - **Administrative Maintenance User:** Use a separate privileged account only manually or temporarily for schema/index maintenance (`npm run db:init`), then rotate/disable if unused.
3. **TLS & Replica-Set Transactions:** `mongodb+srv://` enables TLS encryption in transit by default and connects to an Atlas replica set required for multi-document ACID transactions (`Sale`, `Purchase`, `InventoryLog`).
4. **Network Access (Render Singapore Region):**
   - Free/standard Render services in `singapore` use **shared dynamic regional outbound CIDR ranges** (exclusive static IPs require Render Pro workspaces).
   - After creating the Render service, open **Render Dashboard → `<service>` → Connect → Outbound**, copy the active Singapore outbound CIDR list, and add only those CIDRs to **MongoDB Atlas → Security → Network Access**.
   - Avoid `0.0.0.0/0`. If shared/dynamic free-tier egress rotates unexpectedly or requires broader temporary access during setup, understand that `0.0.0.0/0` removes network-layer IP filtering (making strong database passwords, `readWrite@inventiq` scoping, TLS, and Atlas alerts mandatory) and upgrade/pin static IPs before handling sensitive traffic.

## 3. Connection Resilience (`server/src/config/db.js`)
- `maxPoolSize: 20`, `minPoolSize: 2`, `connectTimeoutMS: 10000`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, `retryWrites: true`.
- Explicit `dbName: 'inventiq'` fallback if omitted in URI.
- Readiness endpoint `/api/health/ready` returns HTTP `503` when `mongoose.connection.readyState !== 1`.
