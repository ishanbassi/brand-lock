import { Routes } from '@angular/router';
import { isoCertificateAccessGuard } from '../guards/iso-certificate-access.guard';
import { agentEntitlementGuard } from '../guards/agent-entitlement.guard';

export const agentPortalRoutes: Routes = [
  {
    path: 'dashboard',
    loadComponent: () => import('./agent-dashboard/agent-dashboard.component').then(m => m.AgentDashboardComponent),
    title: 'Agent Dashboard | Trademarx',
  },
  {
    path: 'portfolio',
    loadComponent: () => import('./agent-portfolio/agent-portfolio.component').then(m => m.AgentPortfolioComponent),
    title: 'My Portfolio | Agent Portal',
  },
{
path: 'iso-certificates',
loadComponent: () => import('./agent-iso-certificates/agent-iso-certificates.component').then(m => m.AgentIsoCertificatesComponent),
title: 'ISO Certificates | Agent Portal',
canActivate: [isoCertificateAccessGuard],
},
  {
    // Target of the nightly watch digest email — the whole portfolio's conflicts on one screen.
    path: 'watch/conflicts',
    loadComponent: () => import('./agent-conflicts/agent-conflicts.component').then(m => m.AgentConflictsComponent),
    title: 'New Filings | Agent Portal',
    canActivate: [agentEntitlementGuard],
    data: { entitlementFeature: 'NEW_FILING_WATCH' },
  },
  {
    path: 'watch/journal',
    loadComponent: () => import('./agent-journal-watch/agent-journal-watch.component').then(m => m.AgentJournalWatchComponent),
    title: 'Trademark Watch | Agent Portal',
  },
  {
    path: 'watch/journal/marks/:id',
    loadComponent: () =>
      import('./agent-journal-mark-detail/agent-journal-mark-detail.component').then(m => m.AgentJournalMarkDetailComponent),
    title: 'Journal Trademark | Agent Portal',
  },
  {
    path: 'watch/journal/:journalNo',
    loadComponent: () => import('./agent-journal-watch/agent-journal-watch.component').then(m => m.AgentJournalWatchComponent),
    title: 'Trademark Journal Watch | Agent Portal',
  },
  {
    // Rival firms an agent follows. Sits under watch/ with the other two: all three answer "what
    // is the register doing that affects me".
    path: 'watch/competitors',
    loadComponent: () => import('./agent-competitors/agent-competitors.component').then(m => m.AgentCompetitorsComponent),
    title: 'Trademark Agents | Agent Portal',
  },
  {
    path: 'portfolio/claim',
    loadComponent: () => import('./agent-portfolio-claim/agent-portfolio-claim.component').then(m => m.AgentPortfolioClaimComponent),
    title: 'Find Your Trademarks | Agent Portal',
  },
  {
    path: 'portfolio/upload',
    loadComponent: () => import('./agent-portfolio-upload/agent-portfolio-upload.component').then(m => m.AgentPortfolioUploadComponent),
    title: 'Import Portfolio | Agent Portal',
  },
  {
    // Must stay below the literal 'portfolio/...' paths above, or 'add' / 'claim' / 'upload'
    // would each match :id and route to the detail screen instead.
    path: 'portfolio/:id',
    loadComponent: () =>
      import('./agent-trademark-detail/agent-trademark-detail.component').then(m => m.AgentTrademarkDetailComponent),
    title: 'Trademark | Agent Portal',
  },
  {
    path: 'portfolio/:id/edit',
    loadComponent: () => import('./agent-portfolio-form/agent-portfolio-form.component').then(m => m.AgentPortfolioFormComponent),
    title: 'Edit Trademark | Agent Portal',
  },
  {
    path: 'reports/search',
    loadComponent: () => import('./agent-search-report/agent-search-report.component').then(m => m.AgentSearchReportComponent),
    title: 'Search Report | Agent Portal',
  },
  {
    path: 'reports/application-number',
    loadComponent: () => import('./agent-search-report/agent-search-report.component').then(m => m.AgentSearchReportComponent),
    data: { searchMode: 'application-number' },
    title: 'Search Report | Agent Portal',
  },
  {
    // Search-report results are registry records, not necessarily portfolio marks. This route uses
    // the portal's read-only record view rather than sending an agent to the public website.
    path: 'trademarks/:id',
    loadComponent: () =>
      import('./agent-journal-mark-detail/agent-journal-mark-detail.component').then(m => m.AgentJournalMarkDetailComponent),
    title: 'Trademark Detail | Agent Portal',
  },
  // Hearing notices created before the dedicated docket existed point here. Keep historic
  // in-app, email and browser-push links actionable instead of falling through to the portal 404.
  {
    path: 'deadlines',
    redirectTo: 'deadlines/hearings',
    pathMatch: 'full',
  },
  // Renewals are a statutory filing docket. They deliberately have a dedicated component rather
  // than sharing the hearing calendar: filters, fees and statutory windows are renewal-only facts.
  {
    path: 'deadlines/renewals',
    loadComponent: () => import('./agent-renewals/agent-renewals.component').then(m => m.AgentRenewalsComponent),
    title: 'Trademark Renewals | Agent Portal',
    canActivate: [agentEntitlementGuard],
    data: { scope: 'renewals', entitlementFeature: 'DEADLINES' },
  },
  {
    path: 'deadlines/renewals/upcoming',
    loadComponent: () => import('./agent-renewals/agent-renewals.component').then(m => m.AgentRenewalsComponent),
    data: { scope: 'renewals-upcoming', entitlementFeature: 'DEADLINES' },
    title: 'Upcoming Renewals | Agent Portal',
    canActivate: [agentEntitlementGuard],
  },
  {
    path: 'deadlines/renewals/overdue',
    loadComponent: () => import('./agent-renewals/agent-renewals.component').then(m => m.AgentRenewalsComponent),
    data: { scope: 'renewals-overdue', entitlementFeature: 'DEADLINES' },
    title: 'Overdue Renewals | Agent Portal',
    canActivate: [agentEntitlementGuard],
  },
  {
    path: 'deadlines/hearings',
    loadComponent: () => import('./agent-hearings/agent-hearings.component').then(m => m.AgentHearingsComponent),
    title: 'Hearings | Agent Portal',
    canActivate: [agentEntitlementGuard],
    data: { entitlementFeature: 'DEADLINES' },
  },
  {
    path: 'documents',
    loadComponent: () => import('./agent-documents/agent-documents.component').then(m => m.AgentDocumentsComponent),
    title: 'Documents | Agent Portal',
  },
  {
    path: 'notifications',
    loadComponent: () =>
      import('./agent-notifications/agent-notifications.component').then(m => m.AgentNotificationsComponent),
    title: 'Notifications | Agent Portal',
  },
  {
    path: 'profile',
    loadComponent: () => import('./agent-profile/agent-profile.component').then(m => m.AgentProfileComponent),
    title: 'My Profile | Agent Portal',
  },
  {
    // Deliberately free of any entitlement guard: this is where a lapsed agent goes to stop being
    // lapsed, and every upgrade prompt points here. The backend keeps the same promise - nothing
    // under /api/agent-portal/billing is gated. Only ROLE_AGENT, inherited from the portal route.
    path: 'billing',
    loadComponent: () => import('./agent-billing/agent-billing.component').then(m => m.AgentBillingComponent),
    title: 'Billing | Agent Portal',
  },
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
  {
    path: '**',
    loadComponent: () => import('./agent-not-found/agent-not-found.component').then(m => m.AgentNotFoundComponent),
    title: 'Page Not Found | Agent Portal',
  },
];

export const agentPublicRoutes: Routes = [
  {
    path: 'agent/:agentCode',
    loadComponent: () =>
      import('./agent-public-profile/agent-public-profile.component').then(
        m => m.AgentPublicProfileComponent
      ),
    title: 'Agent Profile | Trademarx',
  },
];
