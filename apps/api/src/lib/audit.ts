import type { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export interface RecordAuditParams {
  tenantId: string;
  actorId: string;
  actorRole: Role;
  action: string;
  targetLabel: string;
  details?: string;
}

export async function recordAuditLog(params: RecordAuditParams): Promise<void> {
  try {
    const actor = await prisma.user.findUnique({
      where: { id: params.actorId },
      select: { fullName: true },
    });
    await prisma.auditLog.create({
      data: {
        tenantId: params.tenantId,
        actorId: params.actorId,
        actorName: actor?.fullName ?? 'Admin',
        actorRole: params.actorRole,
        action: params.action,
        targetLabel: params.targetLabel,
        ...(params.details ? { details: params.details } : {}),
      },
    });
  } catch {
    // Audit logging is best-effort and must never fail the primary business action.
  }
}
