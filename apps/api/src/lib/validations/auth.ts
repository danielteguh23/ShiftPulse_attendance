import { z } from 'zod';

export const roleSchema = z.enum([
  'ADMIN',
  'HR',
  'MANAGER',
  'SUPERVISOR',
  'STAFF',
  'INTERN',
  'EMPLOYEE',
]);

export const loginSchema = z
  .object({
    email: z
      .string({ required_error: 'Email wajib diisi.' })
      .trim()
      .toLowerCase()
      .email('Format email tidak valid.'),
    password: z
      .string({ required_error: 'Password wajib diisi.' })
      .min(8, 'Password minimal 8 karakter.')
      .max(128, 'Password maksimal 128 karakter.'),
    tenantId: z.string().uuid('Format tenantId harus berupa UUID yang valid.').optional(),
  })
  .strict();

export const refreshTokenSchema = z
  .object({
    refreshToken: z
      .string({ required_error: 'Refresh token wajib diisi.' })
      .trim()
      .min(1, 'Refresh token tidak boleh kosong.'),
  })
  .strict();

export const authorizationHeaderSchema = z
  .string({ required_error: 'Header Authorization wajib disertakan.' })
  .trim()
  .regex(/^Bearer\s+(\S+)$/i, 'Format header Authorization harus Bearer <token>.');

export const jwtClaimsSchema = z.object({
  sub: z.string().uuid(),
  tenantId: z.string().uuid(),
  role: roleSchema,
  email: z.string().email(),
  tokenType: z.enum(['access', 'refresh']),
});

export const authUserResponseSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  role: roleSchema,
  isRemoteWorker: z.boolean(),
  createdAt: z.string().datetime(),
  tenant: z.object({
    id: z.string().uuid(),
    name: z.string(),
  }),
  branch: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      address: z.string(),
      latitude: z.number(),
      longitude: z.number(),
      radiusMeters: z.number().int(),
    })
    .nullable(),
  shift: z
    .object({
      id: z.string().uuid(),
      name: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      gracePeriodMins: z.number().int(),
    })
    .nullable(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type JwtClaims = z.infer<typeof jwtClaimsSchema>;
export type AuthUserResponse = z.infer<typeof authUserResponseSchema>;
