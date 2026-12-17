import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

// Reuse a single client across Next.js hot reloads in development to prevent pool exhaustion.
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
