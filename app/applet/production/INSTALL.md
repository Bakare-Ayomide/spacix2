# SPACIX cPanel Production Deployment Guide

Follow this guide to deploy SPACIX on any ordinary cPanel shared hosting server with PHP 8.1+ and MySQL.

## Prerequisites
- cPanel hosting account with PHP 8.1 or higher.
- MySQL 8.0+ or MariaDB 10.6+ database.
- Apache web server with `mod_rewrite` enabled.

---

## Deployment Steps

### Step 1: Prepare the Database
1. Log in to cPanel and open **MySQL® Database Wizard**.
2. Create a new database (e.g., `yourcpanel_spacix`).
3. Create a database user with a strong password and assign **All Privileges** to the database.
4. Open **phpMyAdmin** from cPanel, select your newly created database, go to the **Import** tab, and upload `database/schema.sql`.

### Step 2: Configure Database Credentials
1. Open `config/database.php` in a text editor.
2. Update the configuration with your cPanel database details:
   ```php
   return [
       'host' => 'localhost',
       'port' => '3306',
       'database' => 'yourcpanel_spacix',
       'username' => 'yourcpanel_dbuser',
       'password' => 'your_secure_password',
       'charset' => 'utf8mb4',
       ...
   ];
   ```

### Step 3: Upload Files to cPanel
1. Compress the contents of the `production/` folder into a `.zip` archive.
2. Open cPanel **File Manager** and navigate to your public web directory (usually `public_html/`).
3. Upload and extract the `.zip` archive.
4. Ensure `.htaccess` is present in the root of your web directory so API requests route correctly to `public/index.php`.

### Step 4: Set Storage Permissions
1. Ensure `storage/` and its subdirectories (`storage/uploads/`, `storage/history/`) have write permissions (`755` or `777` if required by your cPanel host).

### Step 5: Seed Admin Account
1. Run the admin creation command via SSH or import an initial admin record into the `users` table with `is_admin = 1`.
2. Default Super Admin credentials (`earr.music@gmail.com` / `@f33rinimi`) can be inserted into the database using phpMyAdmin.

### Step 6: Verify Deployment
1. Visit your domain in the browser (e.g., `https://yourdomain.com`).
2. SPACIX cloud creative studio will load and communicate securely with the PHP backend API.
