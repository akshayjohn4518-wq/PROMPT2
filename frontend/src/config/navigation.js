import { Bell, ClipboardList, FilePlus2, GitCompareArrows, LayoutDashboard, ScanSearch, ShieldCheck } from 'lucide-react'

// `path: null` marks sections that are planned but not built yet.
export const NAV_ITEMS = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Report Item', path: '/report', icon: FilePlus2 },
  { label: 'Reports', path: '/reports', icon: ClipboardList },
  { label: 'AI Detective', path: '/detective', icon: ScanSearch },
  { label: 'Matches', path: '/matches', icon: GitCompareArrows },
  { label: 'Verification', path: '/verification', icon: ShieldCheck, aliases: ['/claims'] },
  { label: 'Notifications', path: null, icon: Bell },
]
