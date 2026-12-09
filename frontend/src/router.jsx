import { createBrowserRouter } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { AiDetectivePage } from './pages/AiDetectivePage'
import { ClaimPage } from './pages/ClaimPage'
import { MatchDetailPage } from './pages/MatchDetailPage'
import { MatchesPage } from './pages/MatchesPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OverviewPage } from './pages/OverviewPage'
import { ReportDetailPage } from './pages/ReportDetailPage'
import { ReportItemPage } from './pages/ReportItemPage'
import { ReportsPage } from './pages/ReportsPage'
import { VerificationPage } from './pages/VerificationPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'report', element: <ReportItemPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'reports/:reportId', element: <ReportDetailPage /> },
      { path: 'detective', element: <AiDetectivePage /> },
      { path: 'matches', element: <MatchesPage /> },
      { path: 'matches/:matchId', element: <MatchDetailPage /> },
      { path: 'verification', element: <VerificationPage /> },
      { path: 'claims/:claimId', element: <ClaimPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
