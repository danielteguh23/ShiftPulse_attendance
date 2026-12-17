import { z } from 'zod';

const coordinateSchema = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
};

const photoUrlSchema = z
  .string()
  .trim()
  .min(1, 'Bukti foto selfie wajib disertakan.')
  .max(2_200_000, 'Payload foto selfie terlalu besar (maksimal 1.5 MB).');

export const selfieUploadSchema = z
  .object({
    photoDataUri: photoUrlSchema,
    action: z.enum(['CLOCK_IN', 'CLOCK_OUT']).default('CLOCK_IN'),
  })
  .strict();

export const clockInSchema = z
  .object({
    idempotencyKey: z.string().uuid('idempotencyKey harus berupa UUID v4 yang valid.'),
    branchId: z.string().uuid('branchId harus berupa UUID yang valid.').optional(),
    ...coordinateSchema,
    photoUrl: photoUrlSchema,
    isMockedLocation: z.boolean().default(false),
    gpsAccuracyMeters: z.number().min(0).max(5000).optional(),
    clientCapturedAt: z.string().datetime().optional(),
    isSyncedFromOffline: z.boolean().default(false),
    timezoneOffsetMinutes: z.number().int().min(-720).max(840).default(420),
  })
  .strict();

export const clockOutSchema = z
  .object({
    ...coordinateSchema,
    photoUrl: photoUrlSchema,
    isMockedLocation: z.boolean().default(false),
    gpsAccuracyMeters: z.number().min(0).max(5000).optional(),
    clientCapturedAt: z.string().datetime().optional(),
    timezoneOffsetMinutes: z.number().int().min(-720).max(840).default(420),
  })
  .strict();

export const offlineSyncItemSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('CLOCK_IN'),
      idempotencyKey: z.string().uuid(),
      branchId: z.string().uuid().optional(),
      ...coordinateSchema,
      photoUrl: photoUrlSchema,
      isMockedLocation: z.boolean().default(false),
      clientCapturedAt: z.string().datetime(),
      timezoneOffsetMinutes: z.number().int().min(-720).max(840).default(420),
    })
    .strict(),
  z
    .object({
      action: z.literal('CLOCK_OUT'),
      idempotencyKey: z.string().uuid(),
      ...coordinateSchema,
      photoUrl: photoUrlSchema,
      isMockedLocation: z.boolean().default(false),
      clientCapturedAt: z.string().datetime(),
      timezoneOffsetMinutes: z.number().int().min(-720).max(840).default(420),
    })
    .strict(),
]);

export const offlineSyncBatchSchema = z
  .object({
    items: z
      .array(offlineSyncItemSchema)
      .min(1, 'Minimal 1 item antrean untuk disinkronkan.')
      .max(50, 'Maksimal 50 item per batch sinkronisasi.'),
  })
  .strict();

export const attendanceHistoryQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Format bulan harus YYYY-MM.')
    .optional(),
});

export type ClockInInput = z.infer<typeof clockInSchema>;
export type ClockOutInput = z.infer<typeof clockOutSchema>;
export type OfflineSyncBatchInput = z.infer<typeof offlineSyncBatchSchema>;
