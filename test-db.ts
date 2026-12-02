import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

async function runMigration() {
  console.log('Connecting to MySQL at:', process.env.DB_HOST, 'Database:', process.env.DB_NAME);
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || '102.203.116.13',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'aixdqvdz_spacix',
      password: process.env.DB_PASSWORD || '@f33rinimi',
      database: process.env.DB_NAME || 'aixdqvdz_spacix',
      connectTimeout: 15000
    });

    console.log('Successfully connected to MySQL database!');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(100) DEFAULT 'Creator',
        credits INT DEFAULT 1000,
        status VARCHAR(50) DEFAULT 'Active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "users" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS sessions (
        token VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "sessions" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS elements (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        category VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        data LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "elements" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS runs (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        type VARCHAR(100) NOT NULL,
        model VARCHAR(255),
        prompt TEXT,
        result_url LONGTEXT,
        status VARCHAR(50) DEFAULT 'Completed',
        cost INT DEFAULT 5,
        metadata LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "runs" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS projects (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        title VARCHAR(255) NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "projects" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS transactions (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        package_name VARCHAR(255),
        amount VARCHAR(50),
        credits INT,
        status VARCHAR(50) DEFAULT 'Completed',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('Table "transactions" verified/created.');

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS settings (
        config_key VARCHAR(255) PRIMARY KEY,
        config_value LONGTEXT
      )
    `);
    console.log('Table "settings" verified/created.');

    // Seed admin user
    const adminEmail = 'earr.music@gmail.com';
    const [existing] = await connection.query('SELECT id FROM users WHERE email = ?', [adminEmail]);
    if ((existing as any[]).length === 0) {
      const hash = await bcrypt.hash('@f33rinimi', 10);
      await connection.execute(
        'INSERT INTO users (id, name, email, password_hash, role, credits, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ['u_admin', 'Alex Rivers (Admin)', adminEmail, hash, 'Super Admin', 50000, 'Active']
      );
      console.log('Seeded super admin user: earr.music@gmail.com');
    } else {
      console.log('Super admin user already exists.');
    }

    await connection.end();
    console.log('Database migration completed successfully!');
  } catch (err: any) {
    console.error('Database migration failed:', err.message);
    process.exit(1);
  }
}

runMigration();
