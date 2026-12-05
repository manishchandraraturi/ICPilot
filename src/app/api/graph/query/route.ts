import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/session';
import { meter } from '@/lib/billing/meter';
import { AppError, errorToJson, toHttpStatus } from '@/lib/errors';
import { emitAgentEvent } from '@/lib/events';
import {
  NAMED_CYPHER_QUERIES,
  NAMED_QUERY_NAMES,
  findWarmPathsInProjection,
  isNeo4jConfigured,
  loadOrgGraphProjectionFromPostgres,
  runNamedGraphQuery,
} from '@/lib/graph';

const graphQueryBodySchema = z
  .object({
    name: z.enum(NAMED_QUERY_NAMES),
    params: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

const warmPathParamsSchema = z
  .object({
    founderId: z.string().min(1),
    companyId: z.string().uuid(),
  })
  .strict();

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) {
    return NextResponse.json(errorToJson(auth.error), { status: toHttpStatus(auth.error.code) });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid JSON body' } },
      { status: 400 },
    );
  }

  const parsed = graphQueryBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Invalid graph query payload' } },
      { status: 400 },
    );
  }

  const { name, params } = parsed.data;
  if (isNeo4jConfigured()) {
    const res = await runNamedGraphQuery({
      orgId: auth.value.orgId,
      name,
      params,
    });
    if (!res.ok) {
      return NextResponse.json(errorToJson(res.error), { status: toHttpStatus(res.error.code) });
    }
    return NextResponse.json({ ok: true, data: { mode: 'neo4j', ...res.value } });
  }

  if (name === 'warm_paths') {
    const wpParsed = warmPathParamsSchema.safeParse(params);
    if (!wpParsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: 'Invalid warm_paths parameters' } },
        { status: 400 },
      );
    }

    const projRes = await loadOrgGraphProjectionFromPostgres(auth.value.orgId);
    if (!projRes.ok) {
      return NextResponse.json(errorToJson(projRes.error), {
        status: toHttpStatus(projRes.error.code),
      });
    }

    const rows = findWarmPathsInProjection(projRes.value, wpParsed.data);
    await emitAgentEvent({
      orgId: auth.value.orgId,
      type: 'graph',
      message: `Graph query warm_paths (Postgres projection) returned ${rows.length} row(s)`,
      data: {
        name: 'warm_paths',
        cypher: NAMED_CYPHER_QUERIES.warm_paths,
        params: { ...wpParsed.data, orgId: auth.value.orgId },
        rowCount: rows.length,
        mode: 'postgres_projection',
      },
    });
    await meter(auth.value.orgId, 'graph_queries_evaluated', 1, { queryName: 'warm_paths' });

    return NextResponse.json({
      ok: true,
      data: {
        mode: 'postgres_projection',
        name: 'warm_paths',
        cypher: NAMED_CYPHER_QUERIES.warm_paths,
        rows,
      },
    });
  }

  const notConfigured = new AppError(
    'NOT_CONFIGURED',
    'Neo4j connection is not configured for this query',
  );
  return NextResponse.json(errorToJson(notConfigured), {
    status: toHttpStatus(notConfigured.code),
  });
}
