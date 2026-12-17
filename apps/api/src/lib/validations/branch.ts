import { z } from 'zod';

export const createBranchSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama cabang minimal 2 karakter.').max(100),
    address: z.string().trim().min(5, 'Alamat cabang minimal 5 karakter.').max(255),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    radiusMeters: z.number().int().min(30, 'Radius minimal 30 meter.').max(500, 'Radius maksimal 500 meter.').default(100),
  })
  .strict();

export const updateBranchSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    address: z.string().trim().min(5).max(255).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    radiusMeters: z.number().int().min(30, 'Radius minimal 30 meter.').max(500, 'Radius maksimal 500 meter.').optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus dikirim untuk memperbarui cabang.',
  });

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
