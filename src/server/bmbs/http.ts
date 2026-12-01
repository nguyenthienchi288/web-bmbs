import { NextResponse } from 'next/server';

export function jsonOk<T>(payload: T, status = 200): NextResponse {
  return NextResponse.json(payload, { status });
}

export function jsonError(message: string, status = 200): NextResponse {
  return NextResponse.json({ success: false, message }, { status });
}

export function jsonForbidden(message: string): NextResponse {
  return NextResponse.json({ success: false, message }, { status: 403 });
}

export function handleRouteError(error: unknown): NextResponse {
  const msg = (error as { message?: string })?.message || 'Lỗi máy chủ nội bộ';
  return NextResponse.json({ success: false, message: msg }, { status: 500 });
}
