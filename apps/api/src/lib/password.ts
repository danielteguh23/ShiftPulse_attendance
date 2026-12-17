import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

// Valid 12-round bcrypt hash compared when a login email does not exist to equalize response timing.
const DUMMY_PASSWORD_HASH = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj4tbQJ8K1eW';

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export async function consumeDummyPasswordVerify(plainPassword: string): Promise<void> {
  await bcrypt.compare(plainPassword, DUMMY_PASSWORD_HASH);
}
