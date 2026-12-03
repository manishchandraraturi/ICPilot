export type AgentEventType =
  | 'reason'
  | 'search'
  | 'fetch'
  | 'cite_ok'
  | 'cite_reject'
  | 'graph'
  | 'enrich'
  | 'validate'
  | 'meter'
  | 'agent_msg'
  | 'approval'
  | 'error';

export interface AgentEventRecord {
  id: number;
  orgId: string;
  runId: string | null;
  ts: string;
  type: AgentEventType;
  message: string;
  data: Record<string, unknown>;
}
