import { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  LayoutGrid,
  LogIn,
  LogOut,
  Settings2,
  ShoppingBasket,
  Store,
  Truck,
  Wheat,
} from 'lucide-react';
import { AuthProvider } from './auth';
import { useAuth } from './auth-context';
import RoleSwitcher from './components/RoleSwitcher';
import SellerDashboard from './components/SellerDashboard';
import BuyerDashboard from './components/BuyerDashboard';
import TransporterDashboard from './components/TransporterDashboard';
import MarketplacePage from './components/MarketplacePage';
import ContactSettingsModal from './components/ContactSettingsModal';
import GoogleSignInLink from './components/GoogleSignInLink';
import { getContactSettings, listDsDivisions } from './api';
import { hasMarketplaceContact, type ContactVisibility } from './contact-visibility';
import {
  buildIntentReturnPath,
  createIntentForRole,
  parseIntent,
  readIntentFromSearch,
  removeIntentFromUrl,
  workspaceIntentForRole,
} from './intent';
import './App.css';
import type { ContactSettings, Role } from './types';
import type { MarketplaceListing } from './types';
import type { AppIntentId, CreateIntentId } from './intent';
import { buildAppViewPath, readAppViewFromSearch, type AppView } from './app-navigation';

const ROLE_LABELS: Record<Role, string> = {
  seller: 'Seller',
  buyer: 'Buyer',
  transporter: 'Transporter',
};

const CREATE_AUTH_CONTENT: Record<CreateIntentId, { title: string; description: string }> = {
  create_offer: {
    title: 'Sign in to start selling',
    description: 'Publish your offer, choose delivery areas, and start matching with buyers.',
  },
  create_request: {
    title: 'Sign in to post a request',
    description: 'Publish what you need, choose collection areas, and find suitable sellers.',
  },
  create_service: {
    title: 'Sign in to offer transport',
    description: 'Publish your pickup and drop-off coverage, schedule, and service route.',
  },
};

const WORKSPACE_AUTH_DESCRIPTIONS: Record<Role, string> = {
  seller: 'Sign in to manage offers, delivery locations, and buyer matches.',
  buyer: 'Sign in to manage requests, collection locations, and seller matches.',
  transporter: 'Sign in to manage transport services, schedules, and coverage areas.',
};

function googleSignInHref(redirectTo = '/') {
  return `/api/auth/google/start?redirect_to=${encodeURIComponent(redirectTo)}`;
}

function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <path
        d="M6.5 23.5C6.5 13.5 13.5 6.5 25.5 6.5C25.5 17 18.5 24.5 8 24.5H6.5V23.5Z"
        fill="currentColor"
        fillOpacity="0.94"
      />
      <path d="M10.5 21.5L22 10" stroke="#d97706" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M16.5 10H22V15.5"
        stroke="#d97706"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10.5" cy="21.5" r="2.2" fill="#0f4c45" />
    </svg>
  );
}

function AppContent() {
  const [initialJourney] = useState(() => readIntentFromSearch(window.location.search));
  const [initialView] = useState(() => readAppViewFromSearch(window.location.search));
  const initialDestination: AppView = initialJourney.intent
    ? initialJourney.intent.role
    : (initialView.view ?? 'marketplace');
  const [inputModality, setInputModality] = useState<'keyboard' | 'pointer'>('keyboard');
  const [role, setRole] = useState<Role>(
    initialDestination === 'marketplace' ? 'seller' : initialDestination
  );
  const [tab, setTab] = useState<'marketplace' | 'workspace'>(
    initialDestination === 'marketplace' ? 'marketplace' : 'workspace'
  );
  const [marketplaceVisited, setMarketplaceVisited] = useState(tab === 'marketplace');
  const [journeyIntent, setJourneyIntent] = useState<AppIntentId | null>(
    initialJourney.intent?.id ?? null
  );
  const [pendingCreateIntent, setPendingCreateIntent] = useState<CreateIntentId | null>(() =>
    initialJourney.intent?.creates ? initialJourney.intent.id : null
  );
  const [pendingEdit, setPendingEdit] = useState<{ id: string; role: Role } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contactSettingsOpen, setContactSettingsOpen] = useState(false);
  const [contactVisibility, setContactVisibility] = useState<ContactVisibility>('unknown');
  const [contactReminderDismissed, setContactReminderDismissed] = useState(false);
  const [dsNameMap, setDsNameMap] = useState<Record<string, string>>({});
  const dsMapRequestUserRef = useRef<string | null>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileAvatarRef = useRef<HTMLButtonElement>(null);
  const contactSettingsReturnFocusRef = useRef<HTMLElement | null>(null);
  const mainContentRef = useRef<HTMLElement>(null);
  const marketplaceScrollTopRef = useRef(0);
  const pendingScrollTopRef = useRef<number | null>(tab === 'workspace' ? 0 : null);
  const tabRef = useRef(tab);
  const roleRef = useRef(role);
  const { user, authConfig, loading, devLogin, logout } = useAuth();
  const userId = user?.id;
  // Authentication updates marketplace actions in place, so Browse keeps its point of regard.
  const workspaceSurface =
    tab === 'marketplace'
      ? 'marketplace'
      : loading
        ? `workspace-loading:${role}`
        : userId
          ? `workspace-dashboard:${role}:${userId}`
          : `workspace-auth:${role}`;
  const previousWorkspaceSurfaceRef = useRef(workspaceSurface);

  useLayoutEffect(() => {
    const surfaceChanged = previousWorkspaceSurfaceRef.current !== workspaceSurface;
    previousWorkspaceSurfaceRef.current = workspaceSurface;

    if (tab === 'workspace' && surfaceChanged && pendingScrollTopRef.current === null) {
      pendingScrollTopRef.current = 0;
    }

    const top = pendingScrollTopRef.current;
    if (top !== null) {
      pendingScrollTopRef.current = null;
      window.scrollTo({ top, left: 0, behavior: 'auto' });
    }

    if (tab === 'workspace' && surfaceChanged && !loading) {
      mainContentRef.current
        ?.querySelector<HTMLElement>('.page-title, .auth-title')
        ?.focus({ preventScroll: true });
    }
  }, [loading, tab, workspaceSurface]);

  useEffect(() => {
    const withoutIntent = initialJourney.present
      ? removeIntentFromUrl(window.location.href)
      : window.location.href;
    const canonicalPath = buildAppViewPath(initialDestination, withoutIntent);
    const currentState =
      window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    window.history.replaceState({ ...currentState, view: initialDestination }, '', canonicalPath);
  }, [initialDestination, initialJourney.present]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    if (profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileOpen]);

  useEffect(() => {
    let active = true;
    setContactVisibility('unknown');
    setContactReminderDismissed(false);

    if (!userId) return;

    getContactSettings()
      .then((response) => {
        if (active) {
          setContactVisibility(hasMarketplaceContact(response.data) ? 'public' : 'private');
        }
      })
      .catch(() => {
        if (active) setContactVisibility('unknown');
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      dsMapRequestUserRef.current = null;
      setDsNameMap({});
      return;
    }
    if (tab !== 'workspace') return;
    if (dsMapRequestUserRef.current === userId) return;
    const requestUserId = userId;
    dsMapRequestUserRef.current = requestUserId;
    setDsNameMap({});
    listDsDivisions()
      .then((res) => {
        if (dsMapRequestUserRef.current !== requestUserId) return;
        setDsNameMap(Object.fromEntries(res.data.map((d) => [d.id, d.name_en])));
      })
      .catch(() => {
        if (dsMapRequestUserRef.current === requestUserId) {
          dsMapRequestUserRef.current = null;
        }
      });
  }, [tab, userId]);

  async function handleDevLogin(userId: string) {
    await devLogin(userId);
  }

  const transitionToView = useCallback(
    (nextView: AppView, historyMode: 'push' | 'traverse' = 'push') => {
      const currentTab = tabRef.current;
      const currentView: AppView = currentTab === 'marketplace' ? 'marketplace' : roleRef.current;
      const nextTab = nextView === 'marketplace' ? 'marketplace' : 'workspace';

      if (currentTab === 'marketplace' && nextTab === 'workspace') {
        marketplaceScrollTopRef.current = window.scrollY;
      }
      pendingScrollTopRef.current = nextTab === 'marketplace' ? marketplaceScrollTopRef.current : 0;

      if (historyMode === 'push' && currentView !== nextView) {
        window.history.pushState(
          { view: nextView },
          '',
          buildAppViewPath(nextView, window.location.href)
        );
      }

      if (nextView === 'marketplace') {
        setMarketplaceVisited(true);
      } else {
        roleRef.current = nextView;
        setRole(nextView);
      }
      tabRef.current = nextTab;
      setTab(nextTab);
    },
    []
  );

  useEffect(() => {
    function handleHistoryTraversal() {
      const requestedView = readAppViewFromSearch(window.location.search);
      const nextView = requestedView.view ?? 'marketplace';

      if (requestedView.present && !requestedView.view) {
        const currentState =
          window.history.state && typeof window.history.state === 'object'
            ? window.history.state
            : {};
        window.history.replaceState(
          { ...currentState, view: nextView },
          '',
          buildAppViewPath(nextView, window.location.href)
        );
      }

      transitionToView(nextView, 'traverse');
      setJourneyIntent(null);
      setPendingCreateIntent(null);
      setPendingEdit(null);
    }

    window.addEventListener('popstate', handleHistoryTraversal);
    return () => window.removeEventListener('popstate', handleHistoryTraversal);
  }, [transitionToView]);

  const handleBrowse = useCallback(() => {
    transitionToView('marketplace');
    setJourneyIntent(null);
    setPendingCreateIntent(null);
    setPendingEdit(null);
  }, [transitionToView]);

  const handleEnterWorkspace = useCallback(
    (nextRole: Role) => {
      transitionToView(nextRole);
      setJourneyIntent(workspaceIntentForRole(nextRole));
      setPendingCreateIntent(null);
      setPendingEdit(null);
    },
    [transitionToView]
  );

  const handleCreateIntent = useCallback(
    (nextIntent: CreateIntentId) => {
      const intent = parseIntent(nextIntent);
      if (!intent) return;

      transitionToView(intent.role);
      setJourneyIntent(nextIntent);
      setPendingCreateIntent(nextIntent);
      setPendingEdit(null);
    },
    [transitionToView]
  );

  const handlePersonaNavigation = useCallback(
    (nextRole: Role) => {
      if (!userId && !loading) {
        handleCreateIntent(createIntentForRole(nextRole));
        return;
      }
      handleEnterWorkspace(nextRole);
    },
    [handleCreateIntent, handleEnterWorkspace, loading, userId]
  );

  const handleCreateIntentConsumed = useCallback(() => {
    setPendingCreateIntent(null);
    setJourneyIntent(null);
  }, []);

  const handleManageListing = useCallback(
    (listing: MarketplaceListing) => {
      const nextRole: Role =
        listing.mode === 'sell' ? 'seller' : listing.mode === 'buy' ? 'buyer' : 'transporter';
      transitionToView(nextRole);
      setJourneyIntent(workspaceIntentForRole(nextRole));
      setPendingCreateIntent(null);
      setPendingEdit({ id: listing.id, role: nextRole });
    },
    [transitionToView]
  );

  const handleEditFormOpened = useCallback(() => {
    setPendingEdit(null);
  }, []);

  const handleOpenContactSettings = useCallback((trigger: HTMLButtonElement | null) => {
    contactSettingsReturnFocusRef.current = trigger ?? profileAvatarRef.current;
    setContactSettingsOpen(true);
  }, []);

  const handleContactSettingsSaved = useCallback(
    (settings: ContactSettings) => {
      const nextVisibility = hasMarketplaceContact(settings) ? 'public' : 'private';
      if (contactVisibility === 'public' && nextVisibility === 'private') {
        setContactReminderDismissed(false);
      }
      if (nextVisibility === 'public') {
        contactSettingsReturnFocusRef.current = profileAvatarRef.current;
      }
      setContactVisibility(nextVisibility);
    },
    [contactVisibility]
  );

  const contactReadiness = {
    visibility: contactVisibility,
    dismissed: contactReminderDismissed,
    onOpen: handleOpenContactSettings,
    onDismiss: () => setContactReminderDismissed(true),
  };

  const selectedIntent = journeyIntent ? parseIntent(journeyIntent) : null;
  const createAuthContent = selectedIntent?.creates ? CREATE_AUTH_CONTENT[selectedIntent.id] : null;
  const authReturnPath = buildIntentReturnPath(journeyIntent ?? workspaceIntentForRole(role));

  const initials = user?.display_name
    ? user.display_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : '??';

  return (
    <div
      className="app-container"
      data-input-modality={inputModality}
      onKeyDownCapture={() => setInputModality('keyboard')}
      onPointerDownCapture={() => setInputModality('pointer')}
    >
      <header className="app-header-nav">
        <div className="nav-container">
          <div className="logo-section">
            <div className="logo-icon" aria-hidden="true">
              <BrandMark />
            </div>
            <div className="logo-text">
              <h1 className="logo-name">FreshTrade</h1>
              <span className="logo-sub">Direct from farm to buyer</span>
            </div>
          </div>

          <div className="nav-right-section">
            {tab === 'workspace' && (
              <button
                type="button"
                aria-label="Marketplace"
                className="btn btn-secondary btn-sm nav-context-btn"
                onClick={handleBrowse}
              >
                <Store size={16} aria-hidden="true" />
                <span className="nav-context-label">Marketplace</span>
              </button>
            )}

            {tab === 'marketplace' && (
              <button
                type="button"
                aria-label="Workspace"
                className="btn btn-secondary btn-sm nav-context-btn"
                onClick={() => handleEnterWorkspace(role)}
              >
                <LayoutGrid size={16} aria-hidden="true" />
                <span className="nav-context-label">Workspace</span>
              </button>
            )}

            <div className="auth-profile-section" ref={profileRef}>
              {loading ? (
                <span className="loading-text">Loading...</span>
              ) : user ? (
                <div className="profile-dropdown-wrapper">
                  <button
                    ref={profileAvatarRef}
                    type="button"
                    className="profile-avatar-btn"
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-haspopup="true"
                    aria-expanded={profileOpen}
                    aria-label={`Account menu for ${user.display_name}`}
                  >
                    <span className="profile-avatar-text">{initials}</span>
                    <span className="profile-avatar-name">{user.display_name}</span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                  {profileOpen && (
                    <div className="profile-dropdown-menu">
                      <div className="profile-dropdown-header">
                        <span className="profile-dropdown-name">{user.display_name}</span>
                        <span className="profile-dropdown-email">{user.email}</span>
                        <span className="profile-dropdown-role">{ROLE_LABELS[role]} Workspace</span>
                      </div>
                      <div className="profile-dropdown-divider" />
                      <button
                        type="button"
                        className="profile-dropdown-item"
                        onClick={() => {
                          setProfileOpen(false);
                          handleOpenContactSettings(profileAvatarRef.current);
                        }}
                      >
                        <Settings2 size={17} aria-hidden="true" />
                        Contact settings
                      </button>
                      <button
                        type="button"
                        className="profile-dropdown-item danger"
                        onClick={() => {
                          logout();
                          setProfileOpen(false);
                        }}
                      >
                        <LogOut size={17} aria-hidden="true" />
                        Log out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="signin-actions-nav">
                  {authConfig.google_enabled && (
                    <GoogleSignInLink href={googleSignInHref('/')} placement="header" />
                  )}
                  {authConfig.dev_auth_enabled && (
                    <button
                      type="button"
                      className="btn btn-dev btn-sm dev-signin-btn"
                      onClick={() => handleDevLogin('user_seller')}
                      aria-label="Developer sign in"
                      title="Developer sign in"
                    >
                      <LogIn size={18} aria-hidden="true" />
                      <span>Developer sign in</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {contactSettingsOpen && (
        <ContactSettingsModal
          onClose={() => setContactSettingsOpen(false)}
          onSaved={handleContactSettingsSaved}
          returnFocusRef={contactSettingsReturnFocusRef}
        />
      )}

      {tab === 'workspace' && (
        <div className="workspace-subnav">
          <div className="workspace-subnav-inner">
            <RoleSwitcher
              role={role}
              onChange={(r) => {
                handleEnterWorkspace(r);
              }}
            />
          </div>
        </div>
      )}

      <main
        ref={mainContentRef}
        className={`main-content-area${tab === 'workspace' && !user ? ' auth-main-content' : ''}`}
      >
        {marketplaceVisited && (
          <div className="workspace-view animate-fade-in" hidden={tab !== 'marketplace'}>
            <MarketplacePage
              active={tab === 'marketplace'}
              onCreateIntent={handleCreateIntent}
              onManageListing={handleManageListing}
            />
          </div>
        )}

        {tab === 'workspace' && !user && loading && (
          <section className="auth-required-panel" aria-live="polite">
            <div className="auth-card">
              <p className="auth-desc">Preparing your workspace...</p>
            </div>
          </section>
        )}

        {tab === 'workspace' && !user && !loading && (
          <section className="auth-required-panel" aria-live="polite">
            <div className="auth-card">
              <div className="auth-card-icon">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <h2 className="auth-title" tabIndex={-1}>
                {createAuthContent?.title ?? `${ROLE_LABELS[role]} Workspace`}
              </h2>
              <p className="auth-desc">
                {createAuthContent?.description ?? WORKSPACE_AUTH_DESCRIPTIONS[role]}
              </p>

              <div className="auth-quick-login">
                {authConfig.google_enabled && (
                  <GoogleSignInLink href={googleSignInHref(authReturnPath)} placement="panel" />
                )}
                {authConfig.dev_auth_enabled && (
                  <button
                    type="button"
                    className="btn btn-dev auth-provider-action"
                    onClick={() => handleDevLogin('user_seller')}
                  >
                    Developer sign in
                  </button>
                )}
                {!authConfig.google_enabled && !authConfig.dev_auth_enabled && (
                  <p className="auth-desc">Sign-in is not configured for this environment.</p>
                )}
              </div>

              <ul className="auth-benefits" aria-label="Included with FreshTrade">
                <li>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Direct farmer-to-buyer contact via phone &amp; WhatsApp</span>
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Automatic price, quantity, date &amp; location matching</span>
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>Islandwide coverage across 332 DS divisions · 0% commission</span>
                </li>
              </ul>
            </div>
          </section>
        )}

        {tab === 'workspace' && user && (
          <div className="workspace-view animate-fade-in">
            {role === 'seller' && (
              <SellerDashboard
                openCreateForm={pendingCreateIntent === 'create_offer'}
                onCreateFormOpened={handleCreateIntentConsumed}
                openEditId={pendingEdit?.role === 'seller' ? pendingEdit.id : null}
                onEditFormOpened={handleEditFormOpened}
                contactReadiness={contactReadiness}
                dsNameMap={dsNameMap}
              />
            )}
            {role === 'buyer' && (
              <BuyerDashboard
                openCreateForm={pendingCreateIntent === 'create_request'}
                onCreateFormOpened={handleCreateIntentConsumed}
                openEditId={pendingEdit?.role === 'buyer' ? pendingEdit.id : null}
                onEditFormOpened={handleEditFormOpened}
                contactReadiness={contactReadiness}
                dsNameMap={dsNameMap}
              />
            )}
            {role === 'transporter' && (
              <TransporterDashboard
                openCreateForm={pendingCreateIntent === 'create_service'}
                onCreateFormOpened={handleCreateIntentConsumed}
                openEditId={pendingEdit?.role === 'transporter' ? pendingEdit.id : null}
                onEditFormOpened={handleEditFormOpened}
                contactReadiness={contactReadiness}
                dsNameMap={dsNameMap}
              />
            )}
          </div>
        )}
      </main>

      <nav className="mobile-primary-nav" aria-label="Primary navigation">
        <button
          type="button"
          className={`mobile-primary-nav-item ${tab === 'marketplace' ? 'active' : ''}`}
          aria-label="Browse marketplace"
          aria-current={tab === 'marketplace' ? 'page' : undefined}
          onClick={handleBrowse}
        >
          <Store size={22} aria-hidden="true" />
          <span className="mobile-primary-nav-label">Browse</span>
        </button>
        <button
          type="button"
          className={`mobile-primary-nav-item ${tab === 'workspace' && role === 'seller' ? 'active' : ''}`}
          aria-label="Seller workspace"
          aria-current={tab === 'workspace' && role === 'seller' ? 'page' : undefined}
          onClick={() => handlePersonaNavigation('seller')}
        >
          <Wheat size={22} aria-hidden="true" />
          <span className="mobile-primary-nav-label">Sell</span>
        </button>
        <button
          type="button"
          className={`mobile-primary-nav-item ${tab === 'workspace' && role === 'buyer' ? 'active' : ''}`}
          aria-label="Buyer workspace"
          aria-current={tab === 'workspace' && role === 'buyer' ? 'page' : undefined}
          onClick={() => handlePersonaNavigation('buyer')}
        >
          <ShoppingBasket size={22} aria-hidden="true" />
          <span className="mobile-primary-nav-label">Buy</span>
        </button>
        <button
          type="button"
          className={`mobile-primary-nav-item ${tab === 'workspace' && role === 'transporter' ? 'active' : ''}`}
          aria-label="Transporter workspace"
          aria-current={tab === 'workspace' && role === 'transporter' ? 'page' : undefined}
          onClick={() => handlePersonaNavigation('transporter')}
        >
          <Truck size={22} aria-hidden="true" />
          <span className="mobile-primary-nav-label">Transport</span>
        </button>
      </nav>

      <footer className="app-footer-bar">
        <div className="footer-container">
          <div className="footer-brand-row">
            <div className="footer-brand">
              <span className="footer-brand-mark" aria-hidden="true">
                <BrandMark size={16} />
              </span>
              <span className="footer-brand-name">FreshTrade</span>
              <span className="footer-brand-tagline">
                Direct farm-to-buyer trade across Sri Lanka
              </span>
            </div>
            <div className="footer-meta-pills" aria-label="Platform coverage">
              <span>332 DS Divisions</span>
              <span>25 Districts</span>
              <span>0% Commission</span>
            </div>
          </div>
          <p className="footer-copy">
            © 2026 FreshTrade. Connecting Sri Lankan producers, buyers, and transporters directly.
          </p>
        </div>
      </footer>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
