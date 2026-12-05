import neo4j, { type Driver, type ManagedTransaction } from 'neo4j-driver';
import { getServerEnv, type ServerEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { err, ok, type Result } from '@/lib/result';

let driverInstance: Driver | null = null;
let driverKey = '';

function resolveNeo4jConfig(envOverride?: Partial<ServerEnv>) {
  const base = getServerEnv();
  const uri = envOverride?.NEO4J_URI ?? base.NEO4J_URI;
  const username = envOverride?.NEO4J_USERNAME ?? base.NEO4J_USERNAME;
  const password = envOverride?.NEO4J_PASSWORD ?? base.NEO4J_PASSWORD;
  return { uri, username, password };
}

export function isNeo4jConfigured(envOverride?: Partial<ServerEnv>): boolean {
  const { uri, username, password } = resolveNeo4jConfig(envOverride);
  return Boolean(uri && username && password);
}

export function getNeo4jDriver(envOverride?: Partial<ServerEnv>): Result<Driver, AppError> {
  const { uri, username, password } = resolveNeo4jConfig(envOverride);
  if (!uri || !username || !password) {
    return err(new AppError('NOT_CONFIGURED', 'Neo4j connection is not configured'));
  }

  const nextKey = `${uri}|${username}`;
  if (!driverInstance || driverKey !== nextKey) {
    driverInstance = neo4j.driver(uri, neo4j.auth.basic(username, password), {
      connectionTimeout: 15_000,
      maxTransactionRetryTime: 15_000,
    });
    driverKey = nextKey;
  }

  return ok(driverInstance);
}

export async function withNeo4jReadSession<T>(
  fn: (tx: ManagedTransaction) => Promise<T>,
  envOverride?: Partial<ServerEnv>,
): Promise<Result<T, AppError>> {
  const driverRes = getNeo4jDriver(envOverride);
  if (!driverRes.ok) return err(driverRes.error);

  const session = driverRes.value.session({ defaultAccessMode: neo4j.session.READ });
  try {
    const value = await session.executeRead(fn);
    return ok(value);
  } catch (error) {
    return err(new AppError('INTERNAL', `Neo4j read failed: ${String(error)}`));
  } finally {
    await session.close();
  }
}

export async function withNeo4jWriteSession<T>(
  fn: (tx: ManagedTransaction) => Promise<T>,
  envOverride?: Partial<ServerEnv>,
): Promise<Result<T, AppError>> {
  const driverRes = getNeo4jDriver(envOverride);
  if (!driverRes.ok) return err(driverRes.error);

  const session = driverRes.value.session({ defaultAccessMode: neo4j.session.WRITE });
  try {
    const value = await session.executeWrite(fn);
    return ok(value);
  } catch (error) {
    return err(new AppError('INTERNAL', `Neo4j write failed: ${String(error)}`));
  } finally {
    await session.close();
  }
}

export async function runParameterizedCypher(
  cypher: string,
  params: Record<string, unknown> = {},
  envOverride?: Partial<ServerEnv>,
): Promise<Result<Record<string, unknown>[], AppError>> {
  return withNeo4jReadSession(async (tx) => {
    const result = await tx.run(cypher, params);
    return result.records.map((r) => r.toObject() as Record<string, unknown>);
  }, envOverride);
}

export async function checkNeo4jConnectivity(
  envOverride?: Partial<ServerEnv>,
): Promise<Result<boolean, AppError>> {
  const driverRes = getNeo4jDriver(envOverride);
  if (!driverRes.ok) return err(driverRes.error);
  try {
    await driverRes.value.verifyConnectivity();
    return ok(true);
  } catch (error) {
    return err(new AppError('INTERNAL', `Neo4j connectivity check failed: ${String(error)}`));
  }
}

export async function closeNeo4jDriver(): Promise<void> {
  if (driverInstance) {
    await driverInstance.close();
    driverInstance = null;
    driverKey = '';
  }
}
