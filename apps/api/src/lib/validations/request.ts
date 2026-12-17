import { z } from 'zod';

export const leaveTypeSchema = z.enum([
  'SICK',
  'ANNUAL_LEAVE',
  'CLOCK_CORRECTION',
  'OVERTIME',
]);

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createLeaveRequestSchema = z
  .object({
    type: leaveTypeSchema,
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format startDate harus YYYY-MM-DD.'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format endDate harus YYYY-MM-DD.'),
    reason: z.string().trim().min(5, 'Alasan pengajuan minimal 5 karakter.').max(500),
    correctedClockIn: z
      .string()
      .regex(HHMM_REGEX, 'Format jam masuk koreksi harus HH:mm.')
      .optional(),
    correctedClockOut: z
      .string()
      .regex(HHMM_REGEX, 'Format jam pulang koreksi harus HH:mm.')
      .optional(),
  })
  .strict()
  .refine((data) => data.endDate >= data.startDate, {
    message: 'endDate tidak boleh lebih awal dari startDate.',
    path: ['endDate'],
  });

export const reviewLeaveRequestSchema = z
  .object({
    status: z.enum(['APPROVED', 'REJECTED']),
    reviewNote: z.string().trim().max(300).optional(),
  })
  .strict();

export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type ReviewLeaveRequestInput = z.infer<typeof reviewLeaveRequestSchema>;
