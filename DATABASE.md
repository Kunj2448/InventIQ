# InventIQ 2.0 — Cloud Database & Atlas Operations (`DATABASE.md`)

## 1. Environment Separation
Always use distinct databases:
- **Development:** Local replica set `mongodb://127.0.0.1:27019/inventiq_dev?replicaSet=rs0`
- **Automated Tests:** Local replica set `mongodb://127.0.0.1:27018/inventiq_test?replicaSet=rs0` (enforced by `env.js` — refuses `mongodb+srv://`)
- **Staging:** Dedicated Atlas database `inventiq_staging`
- **Production:** Dedicated Atlas database `inventiq_prod`

## 2. MongoDB Atlas Setup Checklist
1. Create a dedicated Atlas Project (`InventIQ-Prod`) and deploy an **M0 Free** (or M10+) replica-set cluster in your nearest region (e.g., `ap-south-1` Mumbai or `ap-southeast-1` Singapore).
2. Create a **least-privilege Database User** (`inventiq_app`) with `readWrite` scoped strictly to `inventiq_prod` (never use Atlas admin/root credentials in `MONGODB_URI`).
3. Ensure TLS is enabled (default on `mongodb+srv://`).
4. **Network Access:** Prefer explicit hosting outbound IPs. Note: Render Free tier uses dynamic shared egress IPs; if static outbound IPs are unavailable on your plan, obtain explicit approval before allowing broader CIDR ranges or upgrade to a plan with static egress IPs.

## 3. Connection Resilience (`server/src/config/db.js`)
- `maxPoolSize: 20`, `minPoolSize: 2`, `connectTimeoutMS: 10000`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, `retryWrites: true`.
- Readiness endpoint `/api/health/ready` returns HTTP `503` when `mongoose.connection.readyState !== 1`.
