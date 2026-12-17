import { SignJWT, errors as joseErrors, jwtVerify } from 'jose';
import type { Role } from '@prisma/client';
import { ApiError } from '@/lib/errors';
import { jwtClaimsSchema, type JwtClaims } from '@/lib/validations/auth';

const JWT_ISSUER = 'shiftpulse-api';
const JWT_AUDIENCE = 'shiftpulse-mobile';

export interface TokenSubject {
  userId: string;
  tenantId: string;
  role: Role;
  email: string;
}

export interface IssuedTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

function getSecretBytes(envName: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET'): Uint8Array {
  const secret = process.env[envName];
  if (!secret || secret.length < 32) {
    throw new Error(`${envName} must be configured and at least 32 characters long.`);
  }
  return new TextEncoder().encode(secret);
}

function parseDurationToSeconds(duration: string, fallbackSeconds: number): number {
  const match = /^(\d+)\s*([smhd])$/i.exec(duration.trim());
  if (!match) {
    return fallbackSeconds;
  }
  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();
  switch (unit) {
    case 's':
      return amount;
    case 'm':
      return amount * 60;
    case 'h':
      return amount * 3600;
    case 'd':
      return amount * 86400;
    default:
      return fallbackSeconds;
  }
}

export async function issueTokenPair(subject: TokenSubject): Promise<IssuedTokenPair> {
  const accessDuration = process.env.JWT_ACCESS_EXPIRES_IN ?? '15m';
  const refreshDuration = process.env.JWT_REFRESH_EXPIRES_IN ?? '7d';
  const expiresIn = parseDurationToSeconds(accessDuration, 900);

  const [accessToken, refreshToken] = await Promise.all([
    new SignJWT({
      tenantId: subject.tenantId,
      role: subject.role,
      email: subject.email,
      tokenType: 'access',
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(subject.userId)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(accessDuration)
      .sign(getSecretBytes('JWT_ACCESS_SECRET')),

    new SignJWT({
      tenantId: subject.tenantId,
      role: subject.role,
      email: subject.email,
      tokenType: 'refresh',
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(subject.userId)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(refreshDuration)
      .sign(getSecretBytes('JWT_REFRESH_SECRET')),
  ]);

  return {
    accessToken,
    refreshToken,
    expiresIn,
  };
}

async function verifyTokenWithType(
  token: string,
  expectedType: 'access' | 'refresh',
): Promise<JwtClaims> {
  const secretEnv = expectedType === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET';

  try {
    const { payload } = await jwtVerify(token, getSecretBytes(secretEnv), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ['HS256'],
    });

    const parsed = jwtClaimsSchema.safeParse(payload);
    if (!parsed.success || parsed.data.tokenType !== expectedType) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Token autentikasi tidak valid.');
    }

    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof joseErrors.JWTExpired) {
      throw new ApiError(401, 'TOKEN_EXPIRED', 'Sesi token telah kedaluwarsa.');
    }
    throw new ApiError(401, 'UNAUTHORIZED', 'Token autentikasi tidak valid.');
  }
}

export async function verifyAccessToken(token: string): Promise<JwtClaims> {
  return verifyTokenWithType(token, 'access');
}

export async function verifyRefreshToken(token: string): Promise<JwtClaims> {
  return verifyTokenWithType(token, 'refresh');
}
