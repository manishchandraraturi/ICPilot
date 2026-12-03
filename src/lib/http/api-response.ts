import { NextResponse } from 'next/server';
import { AppError, errorToJson, toHttpStatus } from '@/lib/errors';
import type { Result } from '@/lib/result';

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(error: AppError): NextResponse {
  return NextResponse.json(errorToJson(error), { status: toHttpStatus(error.code) });
}

export function resultToResponse<T>(result: Result<T, AppError>, okStatus = 200): NextResponse {
  if (result.ok) {
    return jsonOk(result.value, okStatus);
  }
  return jsonError(result.error);
}
