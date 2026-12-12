import { Routes } from '@angular/router';

export const adminPortalRoutes: Routes = [
  {
    path: 'dashboard',
    loadComponent: () => import('./dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent),
    title: 'Admin Dashboard | Trademarx',
  },
  {
    path: 'leads',
    loadComponent: () => import('./leads/admin-leads.component').then(m => m.AdminLeadsComponent),
    title: 'Leads | Admin',
  },
  {
    path: 'leads/:id',
    loadComponent: () => import('./leads/admin-lead-detail.component').then(m => m.AdminLeadDetailComponent),
    title: 'Lead | Admin',
  },
  {
    path: 'email-marketing',
    loadComponent: () => import('./email-marketing/admin-email-marketing.component').then(m => m.AdminEmailMarketingComponent),
    title: 'Email Marketing | Admin',
  },
  {
    path: 'trademarks',
    loadComponent: () => import('./trademarks/admin-trademarks.component').then(m => m.AdminTrademarksComponent),
    title: 'Applications | Admin',
  },
  {
    path: 'trademarks/:id',
    loadComponent: () => import('./trademarks/admin-trademark-detail.component').then(m => m.AdminTrademarkDetailComponent),
    title: 'Application | Admin',
  },
  {
    path: 'efiling',
    loadComponent: () => import('./efiling/admin-efiling.component').then(m => m.AdminEfilingComponent),
    title: 'E-filing Queue | Admin',
  },
  {
    path: 'efiling/:id',
    loadComponent: () => import('./efiling/admin-efiling-detail.component').then(m => m.AdminEfilingDetailComponent),
    title: 'File on IP India | Admin',
  },
  {
    path: 'documents',
    loadComponent: () => import('./documents/admin-documents.component').then(m => m.AdminDocumentsComponent),
    title: 'Document Review | Admin',
  },
  {
    path: 'payments',
    loadComponent: () => import('./payments/admin-payments.component').then(m => m.AdminPaymentsComponent),
    title: 'Payments | Admin',
  },
  {
    path: 'service-prices',
    loadComponent: () => import('./service-prices/admin-service-prices.component').then(m => m.AdminServicePricesComponent),
    title: 'Service Prices | Admin',
  },
  {
    path: 'certificate-downloads',
    loadComponent: () => import('./certificate-downloads/admin-certificate-downloads.component').then(m => m.AdminCertificateDownloadsComponent),
    title: 'Certificate Delivery | Admin',
  },
  {
    path: 'agents',
    loadComponent: () => import('./agents/admin-agents.component').then(m => m.AdminAgentsComponent),
    title: 'Agents | Admin',
  },
  {
    path: 'agent-outreach',
    loadComponent: () => import('./agent-outreach/admin-agent-outreach.component').then(m => m.AdminAgentOutreachComponent),
    title: 'Agent Outreach | Admin',
  },
  {
    path: 'agent-outreach/registry-updates',
    loadComponent: () => import('./agent-outreach/admin-outreach-updates.component').then(m => m.AdminOutreachUpdatesComponent),
    title: 'Registry & Portfolio Updates | Admin',
  },
  {
    path: 'agent-outreach/launch-campaign',
    loadComponent: () => import('./agent-outreach/admin-outreach-launch.component').then(m => m.AdminOutreachLaunchComponent),
    title: 'Original Launch Campaign | Admin',
  },
  {
    path: 'agent-outreach/campaign-email',
    loadComponent: () => import('./agent-outreach/admin-outreach-email.component').then(m => m.AdminOutreachEmailComponent),
    title: 'Campaign Email | Admin',
  },
  {
    path: 'iso-certificate-access',
    loadComponent: () => import('./iso-certificate-access/admin-iso-certificate-access.component').then(m => m.AdminIsoCertificateAccessComponent),
    title: 'ISO Certificate Access | Admin',
  },
  {
    path: 'agent-imports',
    loadComponent: () => import('./agent-imports/admin-agent-imports.component').then(m => m.AdminAgentImportsComponent),
    title: 'Agent Imports | Admin',
  },
  {
    path: 'backlinks',
    loadComponent: () => import('./backlinks/admin-backlinks.component').then(m => m.AdminBacklinksComponent),
    title: 'Backlink Opportunities | Admin',
  },
  {
    path: 'api-consumers',
    loadComponent: () => import('./api-consumers/admin-api-consumers.component').then(m => m.AdminApiConsumersComponent),
    title: 'API Consumers | Admin',
  },
  {
    path: 'profile-removals',
    loadComponent: () => import('./profile-removals/admin-profile-removals.component').then(m => m.AdminProfileRemovalsComponent),
    title: 'Public Profile Removals | Admin',
  },
  {
    path: 'scraped-trademarks',
    loadComponent: () =>
      import('./scraped-trademarks/admin-scraped-trademarks.component').then(m => m.AdminScrapedTrademarksComponent),
    title: 'Scraped Trademarks | Admin',
  },
  {
    path: 'scraped-trademarks/:id',
    loadComponent: () =>
      import('./scraped-trademarks/admin-scraped-trademark-detail.component').then(m => m.AdminScrapedTrademarkDetailComponent),
    title: 'Scraped Trademark | Admin',
  },
  {
    path: 'billing',
    loadComponent: () => import('./billing/admin-billing.component').then(m => m.AdminBillingComponent),
    title: 'Billing | Admin',
  },
  {
    path: 'billing/:id',
    loadComponent: () => import('./billing/admin-billing-detail.component').then(m => m.AdminBillingDetailComponent),
    title: 'Subscription | Admin',
  },
  // Any unknown admin path falls back to the dashboard so sidebar links never 404.
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
