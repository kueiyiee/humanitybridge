import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, domAnimation } from 'motion/react';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import { LocaleProvider } from '../contexts/LocaleContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { PublicLayout } from '../layouts/PublicLayout';
import { ALL_DASHBOARD_ROLES, DASHBOARD_ROLES } from '../../../packages/shared/types/index';
import { CMS_CONTENT_SECTIONS, type CmsContentType } from '../../../packages/shared/types/index';


const HomePage = lazy(() => import('../features/public-content/pages/HomePage').then((m) => ({ default: m.HomePage })));
const OurStoriesPage = lazy(() => import('../features/public-content/pages/StoriesPages').then((m) => ({ default: m.OurStoriesPage })));
const StoryDetailsPage = lazy(() => import('../features/public-content/pages/StoriesPages').then((m) => ({ default: m.StoryDetailsPage })));
const PeopleInNeedPage = lazy(() => import('../features/public-content/pages/CasesPages').then((m) => ({ default: m.PeopleInNeedPage })));
const CaseDetailsPage = lazy(() => import('../features/public-content/pages/CasesPages').then((m) => ({ default: m.CaseDetailsPage })));
const CampaignsPage = lazy(() => import('../features/public-content/pages/CampaignsPages').then((m) => ({ default: m.CampaignsPage })));
const CampaignDetailsPage = lazy(() => import('../features/public-content/pages/CampaignsPages').then((m) => ({ default: m.CampaignDetailsPage })));
const DonatePage = lazy(() => import('../features/public-content/pages/DonatePage').then((m) => ({ default: m.DonatePage })));
const ImpactCentrePage = lazy(() => import('../features/public-content/pages/ImpactCentrePage').then((m) => ({ default: m.ImpactCentrePage })));
const DocumentVerificationPage = lazy(() => import('../features/public-content/pages/DocumentVerificationPage').then((m) => ({ default: m.DocumentVerificationPage })));
const AboutUsPage = lazy(() => import('../features/public-content/pages/InstitutionalPages').then((m) => ({ default: m.AboutUsPage })));
const FAQPage = lazy(() => import('../features/public-content/pages/InstitutionalPages').then((m) => ({ default: m.FAQPage })));
const GetInvolvedPage = lazy(() => import('../features/public-content/pages/InstitutionalPages').then((m) => ({ default: m.GetInvolvedPage })));
const HowItWorksPage = lazy(() => import('../features/public-content/pages/InstitutionalPages').then((m) => ({ default: m.HowItWorksPage })));
const MissionVisionPage = lazy(() => import('../features/public-content/pages/InstitutionalPages').then((m) => ({ default: m.MissionVisionPage })));
const ContactPage = lazy(() => import('../features/public-content/pages/ParticipationPages').then((m) => ({ default: m.ContactPage })));
const PartnershipPage = lazy(() => import('../features/public-content/pages/ParticipationPages').then((m) => ({ default: m.PartnershipPage })));
const VolunteerPage = lazy(() => import('../features/public-content/pages/ParticipationPages').then((m) => ({ default: m.VolunteerPage })));
const PrivacyPolicyPage = lazy(() => import('../features/public-content/pages/PolicyPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const SafeguardingPolicyPage = lazy(() => import('../features/public-content/pages/PolicyPages').then((m) => ({ default: m.SafeguardingPolicyPage })));
const TermsPage = lazy(() => import('../features/public-content/pages/PolicyPages').then((m) => ({ default: m.TermsPage })));
const TransparencyPolicyPage = lazy(() => import('../features/public-content/pages/PolicyPages').then((m) => ({ default: m.TransparencyPolicyPage })));
const ForgotPasswordPage = lazy(() => import('../features/public-content/pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import('../features/public-content/pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const ResetPasswordPage = lazy(() => import('../features/public-content/pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import('../features/public-content/pages/AuthPages').then((m) => ({ default: m.VerifyEmailPage })));
const CmsContentDetailPage = lazy(() => import('../features/public-content/pages/CmsPublicPages').then((m) => ({ default: m.CmsContentDetailPage })));
const CmsContentListingPage = lazy(() => import('../features/public-content/pages/CmsPublicPages').then((m) => ({ default: m.CmsContentListingPage })));

const AdminDashboard = lazy(() =>
  import('../features/administration/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const CoordinatorDashboard = lazy(() =>
  import('../features/community/pages/CoordinatorDashboard').then((m) => ({ default: m.CoordinatorDashboard })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteLoader() {
  return (
    <div role="status" className="min-h-[60vh] flex items-center justify-center text-sm text-[var(--hb-muted)]">
      Loading page…
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LazyMotion features={domAnimation}>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <LocaleProvider>
              <AuthProvider>
                <BrowserRouter>
                  <Suspense fallback={<RouteLoader />}>
                    <Routes>
                      {/* Public Website Routes */}
                      <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
                      <Route path="/stories" element={<PublicLayout><OurStoriesPage /></PublicLayout>} />
                      <Route path="/stories/:slug" element={<PublicLayout><StoryDetailsPage /></PublicLayout>} />
                      <Route path="/cases" element={<PublicLayout><PeopleInNeedPage /></PublicLayout>} />
                      <Route path="/cases/:reference" element={<PublicLayout><CaseDetailsPage /></PublicLayout>} />
                      <Route path="/campaigns" element={<PublicLayout><CampaignsPage /></PublicLayout>} />
                      <Route path="/campaigns/:slug" element={<PublicLayout><CampaignDetailsPage /></PublicLayout>} />
                      <Route path="/donate" element={<PublicLayout><DonatePage /></PublicLayout>} />
                      <Route path="/impact" element={<PublicLayout><ImpactCentrePage /></PublicLayout>} />
                      <Route path="/verify" element={<PublicLayout><DocumentVerificationPage /></PublicLayout>} />
                      <Route path="/verify/:reference" element={<PublicLayout><DocumentVerificationPage /></PublicLayout>} />
                      <Route path="/about" element={<PublicLayout><AboutUsPage /></PublicLayout>} />
                      <Route path="/mission" element={<PublicLayout><MissionVisionPage /></PublicLayout>} />
                      <Route path="/how-it-works" element={<PublicLayout><HowItWorksPage /></PublicLayout>} />
                      <Route path="/get-involved" element={<PublicLayout><GetInvolvedPage /></PublicLayout>} />
                      <Route path="/volunteer" element={<PublicLayout><VolunteerPage /></PublicLayout>} />
                      <Route path="/partnerships" element={<PublicLayout><PartnershipPage /></PublicLayout>} />
                      <Route path="/news" element={<PublicLayout><CmsContentListingPage type="NEWS_ANNOUNCEMENT" /></PublicLayout>} />
                      <Route path="/news/:slug" element={<PublicLayout><CmsContentDetailPage type="NEWS_ANNOUNCEMENT" /></PublicLayout>} />
                      <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
                      <Route path="/faq" element={<PublicLayout><FAQPage /></PublicLayout>} />
                      <Route path="/policies/privacy" element={<PublicLayout><PrivacyPolicyPage /></PublicLayout>} />
                      <Route path="/policies/terms" element={<PublicLayout><TermsPage /></PublicLayout>} />
                      <Route path="/policies/safeguarding" element={<PublicLayout><SafeguardingPolicyPage /></PublicLayout>} />
                      <Route path="/policies/transparency" element={<PublicLayout><TransparencyPolicyPage /></PublicLayout>} />
                      {(Object.entries(CMS_CONTENT_SECTIONS) as Array<[CmsContentType, { label: string; path: string }]>).map(([type, section]) => (
                        <React.Fragment key={type}>
                          <Route path={`/${section.path}`} element={<PublicLayout><CmsContentListingPage type={type} /></PublicLayout>} />
                          <Route path={`/${section.path}/:slug`} element={<PublicLayout><CmsContentDetailPage type={type} /></PublicLayout>} />
                        </React.Fragment>
                      ))}

                      {/* Authentication Routes */}
                      <Route path="/login" element={<PublicLayout><LoginPage /></PublicLayout>} />
                      <Route path="/forgot-password" element={<PublicLayout><ForgotPasswordPage /></PublicLayout>} />
                      <Route path="/reset-password" element={<PublicLayout><ResetPasswordPage /></PublicLayout>} />
                      <Route path="/verify-email" element={<PublicLayout><VerifyEmailPage /></PublicLayout>} />

                      <Route
                        path="/admin"
                        element={
                          <ProtectedRoute allowedRoles={ALL_DASHBOARD_ROLES.filter(
                            (role) => role !== DASHBOARD_ROLES.COMMUNITY_COORDINATOR,
                          )}>
                            <AdminDashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/coordinator"
                        element={
                          <ProtectedRoute allowedRoles={[DASHBOARD_ROLES.COMMUNITY_COORDINATOR]}>
                            <CoordinatorDashboard />
                          </ProtectedRoute>
                        }
                      />

                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </AuthProvider>
            </LocaleProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </LazyMotion>
    </ErrorBoundary>
  );
}
