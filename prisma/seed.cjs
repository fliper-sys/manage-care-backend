require('dotenv/config');

const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

const sampleProfiles = [
  { email: 'alex.morgan@example.test', full_name: 'Alex Morgan' },
  { email: 'jamie.chen@example.test', full_name: 'Jamie Chen' },
  { email: 'taylor.reed@example.test', full_name: 'Taylor Reed' },
  { email: 'casey.patel@example.test', full_name: 'Casey Patel' },
  { email: 'sam.rivera@example.test', full_name: 'Sam Rivera' },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed sample profiles in production');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL must be set to seed the database');
  }

  const seedPassword = process.env.SEED_USER_PASSWORD;
  if (!seedPassword || seedPassword.length < 12) {
    throw new Error(
      'Set SEED_USER_PASSWORD to a password of at least 12 characters',
    );
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const passwordHash = await hash(seedPassword, 10);

    for (const profile of sampleProfiles) {
      await prisma.profiles.upsert({
        where: { email: profile.email },
        update: {},
        create: {
          ...profile,
          password_hash: passwordHash,
          is_active: true,
          is_deleted: false,
        },
      });
    }

    console.log(`Seeded ${sampleProfiles.length} sample profiles.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Database seeding failed:', error);
  process.exitCode = 1;
});
