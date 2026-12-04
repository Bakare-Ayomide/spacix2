# SPACIX Manual Deployment Guide for cPanel

## 1. Production Package Location
- Local project path: `/app/applet/production`

## 2. Files & Folders to Upload
Upload the entire contents of the `/production` folder to your cPanel document root.
- `index.html`
- `assets/`
- `data/`
- `fonts/`
- `api/` (containing all PHP endpoints, `db.php`, `config.example.php`, `auth/`, `admin/`)
- `.htaccess`
- `database_schema.sql`
- `migratesql.php`

## 3. Exact cPanel Document Root Destination
- Absolute server path: `/home/aixdqvdz/spacix.ticketplaster.com/`

## 4. Overwriting & Preservation
- Overwrite existing frontend assets (`index.html`, `assets/`) and backend PHP scripts (`api/`).
- Preserve any existing user-uploaded files, `config.php` (if configured), and MySQL database records.

## 5. Running Database Migrations
1. Upload `migratesql.php` to your document root.
2. Open your browser and visit:
   `https://spacix.ticketplaster.com/migratesql.php?token=spacix_secure_migrate_2026`
3. This creates all required tables (`users`, `sessions`, `elements`, `runs`, `projects`, `transactions`, `settings`, `schema_migrations`) on MySQL (`102.203.116.13:3306`, DB `aixdqvdz_spacix`) and seeds the Super Admin account (`earr.music@gmail.com`).
4. **Security Notice**: After successful migration, immediately delete `migratesql.php` from the server via cPanel File Manager.

## 6. Verification
- Frontend: `https://spacix.ticketplaster.com/`
- Health Endpoint: `https://spacix.ticketplaster.com/api/health.php`
- Admin Dashboard (AI API Providers): `https://spacix.ticketplaster.com/#/admin`
