import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    service: 'shiftpulse-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
}
