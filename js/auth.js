// Authentication module for Rodopi Dent PWA

const Auth = {
  // Storage keys
  TOKEN_KEY: 'rodopi_auth_token',
  USER_KEY: 'rodopi_auth_user',
  
  // Allowed admin emails (add your email here)
  // Only these Google accounts may open the admin panel
  // (Gmail ignores dots, so rodopi.dent@gmail.com matches too)
  ALLOWED_ADMINS: [
    'rodopident@gmail.com',
    'georgipiskov@gmail.com'
  ],

  /**
   * Initialize Google OAuth
   */
  init() {
    // Google Identity Services (~285 KB) is needed only for the admin login.
    // Patients never sign in, so load it only once an admin page is opened;
    // this keeps the public pages fast (Google ranks by mobile speed).
    if (!CONFIG.GOOGLE_CLIENT_ID) return;
    const loadIfAdmin = () => {
      if (window.location.hash.startsWith('#/admin')) {
        this.loadGoogleScript();
        window.removeEventListener('hashchange', loadIfAdmin);
      }
    };
    window.addEventListener('hashchange', loadIfAdmin);
    loadIfAdmin();
  },

  /**
   * Load Google Identity Services script (once)
   */
  loadGoogleScript() {
    if (this._googleScriptRequested) return;
    this._googleScriptRequested = true;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => this.initGoogleAuth();
    document.head.appendChild(script);
  },

  /**
   * Initialize Google Auth after script loads
   */
  initGoogleAuth() {
    if (!window.google || !CONFIG.GOOGLE_CLIENT_ID) return;

    window.google.accounts.id.initialize({
      client_id: CONFIG.GOOGLE_CLIENT_ID,
      callback: (response) => this.handleGoogleCallback(response),
      auto_select: false,
      cancel_on_tap_outside: true
    });
    
    console.log('Google Auth initialized');
  },

  /**
   * Trigger Google Sign In - renders the button or prompts
   */
  signInWithGoogle() {
    if (!window.google || !CONFIG.GOOGLE_CLIENT_ID) {
      Utils.showToast('Google вход не е конфигуриран', 'error');
      return;
    }

    // Try to render button in container if exists
    const buttonContainer = document.getElementById('google-signin-container');
    if (buttonContainer) {
      buttonContainer.innerHTML = '';
      window.google.accounts.id.renderButton(buttonContainer, {
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: 280
      });
    } else {
      // Fallback to prompt
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed()) {
          console.log('Prompt not displayed:', notification.getNotDisplayedReason());
          // Show manual button
          this.showManualSignIn();
        }
        if (notification.isSkippedMoment()) {
          console.log('Prompt skipped:', notification.getSkippedReason());
        }
      });
    }
  },
  
  /**
   * Show manual sign in option when prompt fails
   */
  showManualSignIn() {
    const loginCard = document.querySelector('.login-card');
    if (loginCard) {
      // Add container for Google button
      let container = document.getElementById('google-signin-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'google-signin-container';
        container.style.marginTop = '1rem';
        loginCard.appendChild(container);
      }
      
      window.google.accounts.id.renderButton(container, {
        theme: 'filled_blue',
        size: 'large',
        text: 'signin_with',
        shape: 'rectangular',
        width: 280
      });
    }
  },

  /**
   * Handle Google OAuth callback
   */
  async handleGoogleCallback(response) {
    if (!response.credential) return;

    // Quick check in the browser for a friendly message; the server repeats it
    const payload = this.decodeJWT(response.credential);
    if (!payload || !this.isAllowedAdmin(payload.email)) {
      Utils.showToast('Нямате права за достъп до админ панела', 'error');
      return;
    }

    // n8n verifies the Google token and returns our own session (valid 30 days),
    // so the admin is not asked to sign in again every hour.
    const result = await API.adminLogin(response.credential);
    const session = result.success ? result.data : null;
    if (!session || !session.success || !session.token) {
      Utils.showToast((session && session.message) || 'Входът не беше потвърден от сървъра', 'error');
      return;
    }

    this.setToken(session.token);
    this.setUser({
      name: (session.user && session.user.name) || payload.name,
      email: (session.user && session.user.email) || payload.email,
      picture: (session.user && session.user.picture) || payload.picture
    });

    Utils.showToast(`Добре дошли, ${payload.name}!`, 'success');
    Router.navigate('/admin/calendar');
  },

  /**
   * Session expired or rejected by the server: sign out and ask for login again
   */
  handleUnauthorized() {
    if (!this.getToken()) return;
    this.clearAuth();
    Utils.showToast('Сесията изтече. Моля, влезте отново.', 'error');
    Router.navigate('/admin/login');
  },

  /**
   * Check if email is allowed admin
   */
  isAllowedAdmin(email) {
    const normalize = (value) => {
      const [local, domain] = String(value || '').trim().toLowerCase().split('@');
      if (!local || !domain) return '';
      // Gmail treats dots and "+tag" in the local part as the same mailbox
      const isGmail = domain === 'gmail.com' || domain === 'googlemail.com';
      return isGmail ? `${local.split('+')[0].replace(/\./g, '')}@gmail.com` : `${local}@${domain}`;
    };
    const wanted = normalize(email);
    return !!wanted && this.ALLOWED_ADMINS.some(allowed => normalize(allowed) === wanted);
  },

  /**
   * Decode JWT token
   */
  decodeJWT(token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (error) {
      console.error('Error decoding JWT:', error);
      return null;
    }
  },

  /**
   * Sign out
   */
  signOut() {
    this.clearAuth();
    Utils.showToast('Излязохте от профила си', 'info');
    Router.navigate('/');
  },

  /**
   * Check if user is authenticated
   */
  isAuthenticated() {
    // A session saved before the allowlist was enforced must not keep access
    const token = this.getToken();
    const user = this.getUser();
    if (!token || !user || !this.isAllowedAdmin(user.email)) return false;
    // The session token carries its own expiry (old 1-hour Google tokens expire here too)
    const payload = this.decodeJWT(token);
    return !!payload && Number(payload.exp) * 1000 > Date.now();
  },

  /**
   * Get current user
   */
  getUser() {
    return Utils.storage.get(this.USER_KEY);
  },

  /**
   * Set current user
   */
  setUser(user) {
    Utils.storage.set(this.USER_KEY, user);
  },

  /**
   * Get auth token
   */
  getToken() {
    return Utils.storage.get(this.TOKEN_KEY);
  },

  /**
   * Set auth token
   */
  setToken(token) {
    Utils.storage.set(this.TOKEN_KEY, token);
  },

  /**
   * Clear all auth data
   */
  clearAuth() {
    Utils.storage.remove(this.TOKEN_KEY);
    Utils.storage.remove(this.USER_KEY);
  }
};

// Export for use
window.Auth = Auth;
