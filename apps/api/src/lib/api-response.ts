import { NextResponse } from 'next/server';
import { ZodError, type ZodType, type ZodTypeDef } from 'zod';
import { ApiError, type ValidationIssueDetail } from '@/lib/errors';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(
    {
      success: true,
      data,
    },
    { status },
  );
}

export function formatZodIssues(error: ZodError): ValidationIssueDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'root',
    message: issue.message,
    code: issue.code,
  }));
}

export async function parseJsonBody<TOutput>(
  req: Request,
  schema: ZodType<TOutput, ZodTypeDef, unknown>,
): Promise<TOutput> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Payload request harus berupa JSON yang valid.');
  }

  return schema.parse(rawBody);
}

export function handleApiError(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validasi data request gagal.',
          details: formatZodIssues(error),
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode },
    );
  }

  console.error('Unhandled API error:', error);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Terjadi kesalahan internal pada server.',
      },
    },
    { status: 500 },
  );
}
