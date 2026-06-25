// c:\Users\Admin\Desktop\Nueva proj\backend\src\scripts\verify-db.ts
/**
 * Database Verification Script
 * Ejecutar: npx ts-node src/scripts/verify-db.ts
 * Solo lectura — no modifica nada en la base de datos.
 */

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verifyDatabase(): Promise<void> {
  console.log('\n🔍 Verificando conexión a la base de datos dbs4165998...\n');

  try {
    await prisma.$connect();
    console.log('✅ Conexión establecida con MySQL\n');

    // ── App Booths (Fotomatones) ───────────────────────────────────────────────
    const boothCount = await prisma.app_booths.count();
    console.log(`📸 App Booths (Fotomatones): ${boothCount} registros`);

    // ── Events ────────────────────────────────────────────────────────────────
    const eventCount = await prisma.events.count();
    console.log(`🎉 Events: ${eventCount} registros`);

    // ── Photos ────────────────────────────────────────────────────────────────
    const photoCount = await prisma.photos.count();
    console.log(`🖼️  Photos: ${photoCount} registros`);

    // ── Rentals (Dueños) ──────────────────────────────────────────────────────
    const rentalCount = await prisma.rentals.count();
    console.log(`🏢 Rentals (Dueños): ${rentalCount} registros`);

    // ── App Users ─────────────────────────────────────────────────────────────
    const userCount = await prisma.appusr_user.count();
    console.log(`👤 Users (appusr_user): ${userCount} registros`);

    console.log('\n✅ ¡Conexión exitosa! Base de datos dbs4165998 lista para usar.\n');

  } catch (error) {
    console.error('❌ Error de verificación:', error);
    console.error('\nRevisa el DATABASE_URL en tu archivo .env');
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

verifyDatabase();
