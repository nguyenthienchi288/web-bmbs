import { NextResponse } from 'next/server';

export const UNAUTHORIZED_MESSAGE =
  'Phiên đăng nhập đã hết hạn hoặc cần xác thực lại. Vui lòng đăng nhập lại!';

export function jsonOk<T>(payload: T, status = 200): NextResponse {
  return NextResponse.json(payload, { status });
}

export function jsonError(message: string, status = 200): NextResponse {
  return NextResponse.json({ success: false, message }, { status });
}

export function jsonUnauthorized(message = UNAUTHORIZED_MESSAGE): NextResponse {
  return NextResponse.json(
    { success: false, code: 'SESSION_EXPIRED', message },
    { status: 401 }
  );
}

export function jsonForbidden(message: string): NextResponse {
  return NextResponse.json({ success: false, message }, { status: 403 });
}

export function handleRouteError(error: unknown): NextResponse {
  const msg = (error as { message?: string })?.message || 'Lỗi máy chủ nội bộ';
  return NextResponse.json({ success: false, message: msg }, { status: 500 });
}
