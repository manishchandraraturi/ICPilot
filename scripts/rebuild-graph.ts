import { getDb, getPool } from '@/lib/db/client';
import { organizations } from '@/lib/db/schema';
import {
  applyGraphConstraints,
  closeNeo4jDriver,
  rebuildGraphForOrg,
} from '@/lib/graph';

async function main() {
  const args = process.argv.slice(2);
  const orgIdx = args.indexOf('--org');
  const targetOrgId = orgIdx >= 0 ? args[orgIdx + 1] : undefined;

  const constraintsRes = await applyGraphConstraints();
  if (!constraintsRes.ok) {
    console.error('Failed to apply graph constraints:', constraintsRes.error.message);
    process.exitCode = 1;
    return;
  }
  console.log(`Applied ${constraintsRes.value.applied} Neo4j constraint/index statements.`);

  const orgIds = targetOrgId
    ? [targetOrgId]
    : (await getDb().select({ id: organizations.id }).from(organizations)).map((r) => r.id);

  for (const orgId of orgIds) {
    const res = await rebuildGraphForOrg(orgId);
    if (!res.ok) {
      console.error(`Failed to rebuild graph for org ${orgId}:`, res.error.message);
      process.exitCode = 1;
      continue;
    }
    console.log(
      `Rebuilt graph for org ${orgId}: ${res.value.nodesSynced} nodes, ${res.value.edgesSynced} edges`,
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeNeo4jDriver();
    await getPool().end();
  });
