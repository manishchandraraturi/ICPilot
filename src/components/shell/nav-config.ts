export interface TopNavTab {
  label: string;
  href: string;
}

export interface SidebarCounts {
  pendingSuggestions?: number;
  newLeads?: number;
  pendingApprovals?: number;
}

export type SidebarIconName =
  | 'intake'
  | 'icp'
  | 'leads'
  | 'competitors'
  | 'graph'
  | 'enrichment'
  | 'outreach'
  | 'pipeline'
  | 'analytics'
  | 'agents'
  | 'usage';

export interface SidebarItem {
  label: string;
  href: string;
  badgeKey?: keyof SidebarCounts;
  iconName: SidebarIconName;
}

export interface SidebarGroup {
  id: string;
  label: string;
  items: SidebarItem[];
}

export interface SavedViewItem {
  id: string;
  label: string;
  href: string;
}

export const TOP_NAV_TABS: readonly TopNavTab[] = [
  { label: 'Project', href: '/' },
  { label: 'Leads', href: '/leads' },
  { label: 'Outreach', href: '/outreach' },
  { label: 'Analytics', href: '/analytics' },
];

export const WORKSPACE_GROUPS: readonly SidebarGroup[] = [
  {
    id: 'setup',
    label: 'Setup',
    items: [
      { label: 'Product Intake', href: '/intake', iconName: 'intake' },
      {
        label: 'ICP & Expansion',
        href: '/icp',
        badgeKey: 'pendingSuggestions',
        iconName: 'icp',
      },
    ],
  },
  {
    id: 'discover',
    label: 'Discover',
    items: [
      { label: 'Leads', href: '/leads', badgeKey: 'newLeads', iconName: 'leads' },
      { label: 'Competitors', href: '/competitors', iconName: 'competitors' },
      { label: 'Knowledge Graph', href: '/graph', iconName: 'graph' },
    ],
  },
  {
    id: 'engage',
    label: 'Engage',
    items: [
      { label: 'Enrichment', href: '/enrichment', iconName: 'enrichment' },
      {
        label: 'Outreach Queue',
        href: '/outreach',
        badgeKey: 'pendingApprovals',
        iconName: 'outreach',
      },
      { label: 'Pipeline', href: '/pipeline', iconName: 'pipeline' },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    items: [
      { label: 'Analytics', href: '/analytics', iconName: 'analytics' },
      { label: 'Agents (Band)', href: '/agents', iconName: 'agents' },
      { label: 'Usage & Credits', href: '/usage', iconName: 'usage' },
    ],
  },
];
