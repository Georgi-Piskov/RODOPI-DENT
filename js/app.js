// Main Application for Rodopi Dent PWA

const App = {
  /**
   * Initialize the application
   */
  init() {
    console.log(`${CONFIG.APP_NAME} v${CONFIG.APP_VERSION} initializing...`);
    
    // Initialize modules
    Auth.init();
    this.setupRoutes();
    this.setupEventListeners();
    this.setupOfflineDetection();
    
    // The installed app must open on the schedule, never on the money dashboard
    // (patients can see the screen). Any admin page on launch -> calendar.
    this.redirectLaunchToCalendar();

    // Start router
    Router.init();
    
    console.log('App initialized successfully');
  },

  /**
   * On launch, send a signed-in user to the calendar instead of the last
   * opened admin page (the installed PWA restores e.g. #/admin/dashboard).
   */
  redirectLaunchToCalendar() {
    if (!Auth.isAuthenticated()) return;
    const hash = window.location.hash;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isAdmin = hash.startsWith('#/admin');
    const isStart = hash === '' || hash === '#' || hash === '#/';
    if ((isAdmin || (standalone && isStart)) && hash !== '#/admin/calendar') {
      history.replaceState(null, '', '#/admin/calendar');
    }
  },

  /**
   * Admin navigation bar (single source for every admin page)
   */
  adminNavHtml() {
    return `
        <nav class="admin-nav">
          <a href="#/admin/calendar" class="admin-nav__link">📆 Календар</a>
          <a href="#/admin/patients" class="admin-nav__link">👥 Пациенти</a>
          <a href="#/admin/workday" class="admin-nav__link">Работен ден</a>
          <a href="#/admin/dashboard" class="admin-nav__link">Табло</a>
        </nav>`;
  },

  /**
   * Setup all routes
   */
  setupRoutes() {
    // Public routes
    Router.register('/', () => this.renderHome());
    Router.register('/about', () => this.renderAbout());
    Router.register('/booking', () => this.renderBooking());
    Router.register('/eu-projects', () => this.renderEuProjects());
    Router.register('/privacy', () => this.renderPrivacy());
    
    // Admin routes
    Router.register('/admin', () => this.renderAdminLogin());
    Router.register('/admin/login', () => this.renderAdminLogin());
    Router.register('/admin/dashboard', Router.requireAuth(async () => await this.renderDashboard()));
    Router.register('/admin/workday', Router.requireAuth(async (ctx) => await this.renderWorkday(ctx)));
    Router.register('/admin/calendar', Router.requireAuth(async (ctx) => await this.renderCalendarPage(ctx)));
    Router.register('/admin/finance', Router.requireAuth(async () => await this.renderWorkday())); // Redirect to workday
    Router.register('/admin/patients', Router.requireAuth(async () => await this.renderPatientsPage()));
    // Settings page was never wired to a backend - send old links to the calendar
    Router.register('/admin/settings', Router.requireAuth(async () => Router.navigate('/admin/calendar')));
  },

  /**
   * Setup global event listeners
   */
  setupEventListeners() {
    // Esc closes the top-most open modal (admin forms)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = [...document.querySelectorAll('.modal')].filter(m => !m.hidden && getComputedStyle(m).display !== 'none');
      const modal = open[open.length - 1];
      if (!modal) return;
      if (modal.id === 'event-modal' && window.Calendar) Calendar.closeEventModal();
      else if (modal.id === 'patient-search-modal' && window.Calendar) Calendar.closePatientSearch();
      else if (modal.id === 'duration-modal' || modal.id === 'edit-finance-modal') modal.remove();
      else this.closeModal(modal.id);
    });

    // Mobile menu toggle
    const menuToggle = document.getElementById('menu-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    
    if (menuToggle && mobileNav) {
      const setMenuOpen = (open, { restoreFocus = true } = {}) => {
        mobileNav.hidden = !open;
        menuToggle.setAttribute('aria-expanded', String(open));
        menuToggle.setAttribute('aria-label', open ? 'Затвори менюто' : 'Отвори менюто');
        document.body.classList.toggle('is-menu-open', open);
        if (open) {
          mobileNav.querySelector('.nav-link')?.focus();
        } else if (restoreFocus) {
          menuToggle.focus();
        }
      };

      menuToggle.addEventListener('click', () => setMenuOpen(mobileNav.hidden));

      // Close on backdrop click or the close button
      mobileNav.querySelector('.mobile-nav__backdrop')?.addEventListener('click', () => setMenuOpen(false));
      mobileNav.querySelector('[data-close-menu]')?.addEventListener('click', () => setMenuOpen(false));

      // Close on any link click (the new page takes focus)
      mobileNav.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => setMenuOpen(false, { restoreFocus: false }));
      });

      // Esc closes the menu; Tab stays inside the open drawer
      mobileNav.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setMenuOpen(false);
          return;
        }
        if (e.key !== 'Tab') return;
        const focusable = [...mobileNav.querySelectorAll('a, button')];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      });

      // Drawer is mobile-only: close it if the window grows to desktop width
      window.matchMedia('(min-width: 769px)').addEventListener?.('change', (mq) => {
        if (mq.matches && !mobileNav.hidden) setMenuOpen(false, { restoreFocus: false });
      });
    }

    // Skip link: the router owns the URL hash, so move focus without changing it
    document.querySelector('[data-skip-link]')?.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('main-content')?.focus();
    });

    // Keep the footer year current
    document.querySelectorAll('[data-year]').forEach(el => {
      el.textContent = new Date().getFullYear();
    });
  },

  /**
   * Setup offline detection
   */
  setupOfflineDetection() {
    const indicator = document.getElementById('offline-indicator');
    
    const updateStatus = () => {
      if (indicator) {
        indicator.hidden = navigator.onLine;
      }
    };
    
    window.addEventListener('online', () => {
      updateStatus();
      Utils.showToast('Връзката е възстановена', 'success');
      // TODO: Sync pending changes
    });
    
    window.addEventListener('offline', () => {
      updateStatus();
      Utils.showToast('Работите офлайн', 'warning');
    });
    
    updateStatus();
  },

  // ============================================
  // Page Renderers
  // ============================================

  /**
   * Render home page
   */
  renderHome() {
    Router.render('page-home');
  },

  /**
   * Render about page
   */
  renderAbout() {
    Router.render('page-about');
  },

  /**
   * Render EU projects page (публичност по Стратегическия план 2023-2027)
   */
  renderEuProjects() {
    Router.render('page-eu-projects');
    window.scrollTo(0, 0);
  },

  /**
   * Render privacy policy page (ОРЗД / GDPR)
   */
  renderPrivacy() {
    Router.render('page-privacy');
    window.scrollTo(0, 0);
  },

  /**
   * Render booking page
   */
  renderBooking() {
    Router.render('page-booking');
    this.initBookingCalendar();
  },

  /**
   * Initialize booking calendar
   */
  initBookingCalendar() {
    const calendarEl = document.getElementById('booking-calendar');
    if (!calendarEl) return;

    // Simple calendar implementation
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    this.renderCalendarMonth(calendarEl, currentYear, currentMonth);
  },

  /**
   * Render calendar month
   * Public booking is limited to a 1-month window from today.
   */
  renderCalendarMonth(container, year, month) {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay() || 7; // Monday = 1

    const monthNames = [
      'Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни',
      'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'
    ];

    // Compute booking window: today .. today + 1 calendar month (inclusive)
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    const maxDate = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, todayDate.getDate());
    const todayStr = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;
    const maxStr = `${maxDate.getFullYear()}-${String(maxDate.getMonth() + 1).padStart(2, '0')}-${String(maxDate.getDate()).padStart(2, '0')}`;

    // Disable nav arrows that would leave the booking window
    const isCurrentMonth = (year === todayDate.getFullYear() && month === todayDate.getMonth());
    const isMaxMonth = (year === maxDate.getFullYear() && month === maxDate.getMonth());

    let html = `
      <div class="calendar">
        <div class="calendar__header">
          <button type="button" class="calendar__nav" data-action="prev" aria-label="Предишен месец"${isCurrentMonth ? ' disabled' : ''}>&lt;</button>
          <span class="calendar__title" aria-live="polite">${monthNames[month]} ${year}</span>
          <button type="button" class="calendar__nav" data-action="next" aria-label="Следващ месец"${isMaxMonth ? ' disabled' : ''}>&gt;</button>
        </div>
        <div class="calendar__weekdays" aria-hidden="true">
          <span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Нд</span>
        </div>
        <div class="calendar__days">
    `;

    // Empty cells before first day
    for (let i = 1; i < startingDay; i++) {
      html += '<span class="calendar__day calendar__day--empty"></span>';
    }

    // Days of month
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = date === todayStr;
      const isPast = date < todayStr;
      const isBeyondLimit = date > maxStr;
      const isWorkingDay = Utils.isWorkingDay(date);
      const isBookable = isWorkingDay && !isPast && !isBeyondLimit;

      let classes = 'calendar__day';
      if (isToday) classes += ' calendar__day--today';
      if (isPast) classes += ' calendar__day--past';
      if (isBeyondLimit) classes += ' calendar__day--past'; // visually treated like unavailable
      if (!isWorkingDay) classes += ' calendar__day--disabled';

      // Real buttons so the calendar works with keyboard and screen readers
      let label = Utils.formatDateBG(date);
      if (!isWorkingDay) label += ' – почивен ден';
      else if (!isBookable) label += ' – не е налична';
      html += `<button type="button" class="${classes}" data-date="${date}" aria-label="${label}"${isToday ? ' aria-current="date"' : ''}${isBookable ? ' aria-pressed="false"' : ' disabled'}>${day}</button>`;
    }

    html += '</div></div>';
    container.innerHTML = html;

    // Add event listeners
    container.querySelectorAll('.calendar__day:not(.calendar__day--disabled):not(.calendar__day--past):not(.calendar__day--empty)').forEach(day => {
      day.addEventListener('click', () => {
        this.selectBookingDate(day.dataset.date);
      });
    });

    container.querySelectorAll('.calendar__nav').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const action = btn.dataset.action;
        let newMonth = month;
        let newYear = year;

        if (action === 'prev') {
          // Don't navigate before today's month
          if (isCurrentMonth) return;
          newMonth--;
          if (newMonth < 0) {
            newMonth = 11;
            newYear--;
          }
        } else {
          // Don't navigate past the max booking month
          if (isMaxMonth) return;
          newMonth++;
          if (newMonth > 11) {
            newMonth = 0;
            newYear++;
          }
        }

        this.renderCalendarMonth(container, newYear, newMonth);
      });
    });
  },

  /**
   * Select a date for booking
   */
  async selectBookingDate(date) {
    const slotsEl = document.getElementById('booking-slots');
    if (!slotsEl) return;

    // Highlight selected date
    document.querySelectorAll('#booking-calendar .calendar__day').forEach(day => {
      day.classList.remove('calendar__day--selected');
      if (day.hasAttribute('aria-pressed')) day.setAttribute('aria-pressed', 'false');
    });
    const dayEl = document.querySelector(`#booking-calendar [data-date="${date}"]`);
    dayEl?.classList.add('calendar__day--selected');
    dayEl?.setAttribute('aria-pressed', 'true');

    // A new date invalidates an earlier time choice
    const form = document.getElementById('booking-form');
    if (form) form.hidden = true;

    // Show loading state
    slotsEl.innerHTML = '<p class="text-muted slots-loading">Зареждане на свободни часове...</p>';

    // On phones the slots are below the calendar - bring them into view
    if (window.matchMedia('(max-width: 768px)').matches) {
      slotsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // Get available slots from API (already filtered for booked appointments)
    try {
      const response = await API.getSlots(date);
      if (response.success && response.data && response.data.slots) {
        // API returns pre-filtered available slots
        this.renderTimeSlots(slotsEl, date, response.data.slots);
      } else if (response.success && response.data && response.data.message) {
        // Non-working day or other message
        slotsEl.innerHTML = `<p class="text-muted">${response.data.message}</p>`;
      } else {
        // API error - show message, don't show all slots (prevents double booking)
        this.renderSlotsError(slotsEl, date);
      }
    } catch (error) {
      console.error('Error loading slots:', error);
      this.renderSlotsError(slotsEl, date);
    }
  },

  /**
   * Slots could not be loaded: offer a retry and the phone as a fallback
   */
  renderSlotsError(container, date) {
    container.innerHTML = `
      <div class="slots-error">
        <p class="text-error">Не успяхме да заредим свободните часове.</p>
        <div class="slots-error__actions">
          <button type="button" class="btn btn--primary" data-retry>Опитайте отново</button>
          <a href="tel:+359876442777" class="btn btn--ghost">Обадете се: 087 644 2777</a>
        </div>
      </div>`;
    container.querySelector('[data-retry]')?.addEventListener('click', () => this.selectBookingDate(date));
  },

  /**
   * Render available time slots
   */
  renderTimeSlots(container, date, slots) {
    if (!slots || slots.length === 0) {
      container.innerHTML = '<p class="text-muted">Няма свободни часове за тази дата. Изберете друг ден или се обадете на <a href="tel:+359876442777">087 644 2777</a>.</p>';
      return;
    }

    let html = `<h3>Свободни часове за ${Utils.formatDateBG(date)}</h3><div class="time-slots">`;
    
    slots.forEach(slot => {
      const time = typeof slot === 'string' ? slot : slot.time;
      html += `<button type="button" class="time-slot" data-time="${time}" aria-pressed="false">${Utils.formatTime(time)}</button>`;
    });
    
    html += '</div>';
    container.innerHTML = html;

    // Add click handlers
    container.querySelectorAll('.time-slot').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectTimeSlot(date, btn.dataset.time);
      });
    });
  },

  /**
   * Select a time slot
   */
  selectTimeSlot(date, time) {
    // Highlight selected slot
    document.querySelectorAll('.time-slot').forEach(slot => {
      slot.classList.remove('time-slot--selected');
      slot.setAttribute('aria-pressed', 'false');
    });
    const slotEl = document.querySelector(`.time-slot[data-time="${time}"]`);
    slotEl?.classList.add('time-slot--selected');
    slotEl?.setAttribute('aria-pressed', 'true');

    // Show booking form
    const form = document.getElementById('booking-form');
    if (form) {
      form.hidden = false;
      form.dataset.date = date;
      form.dataset.time = time;
      
      // Update booking summary based on duration selection
      const updateSummary = () => {
        const durationSelect = document.getElementById('appointment-duration');
        const duration = durationSelect ? durationSelect.value : CONFIG.DEFAULT_DURATION;
        const summary = document.getElementById('booking-summary');
        if (summary) {
          summary.innerHTML = `
            <p><strong>Дата:</strong> ${Utils.formatDateBG(date)}</p>
            <p><strong>Час:</strong> ${Utils.formatTime(time)}</p>
            <p><strong>Продължителност:</strong> ${duration} минути</p>
          `;
        }
      };
      
      updateSummary();
      
      // Listen for duration changes
      const durationSelect = document.getElementById('appointment-duration');
      if (durationSelect) {
        durationSelect.onchange = updateSummary;
      }
      
      // Scroll to form
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      
      // Setup form submission
      form.onsubmit = (e) => this.handleBookingSubmit(e);
    }
  },

  /**
   * Handle booking form submission
   */
  async handleBookingSubmit(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    
    // Collect selected notification channels (sms / email / viber / telegram)
    const notify = formData.getAll('notify');
    const email = (formData.get('patientEmail') || '').trim();

    const bookingData = {
      patientName: formData.get('patientName'),
      // "0888-123-456" / "(0888) 123 456" -> "0888 123 456" (the format the backend already accepts)
      patientPhone: String(formData.get('patientPhone') || '').replace(/[-().]/g, ' ').replace(/\s+/g, ' ').trim(),
      patientEmail: email,
      reason: formData.get('reason') || '',
      date: form.dataset.date,
      startTime: form.dataset.time,
      duration: parseInt(formData.get('duration')) || CONFIG.DEFAULT_DURATION,
      notify: notify,
      consent: formData.get('consent') === 'yes',
      consentAt: new Date().toISOString()
    };

    // Require consent to the privacy policy (ОРЗД)
    if (!bookingData.consent) {
      Utils.showToast('Моля, потвърдете, че сте съгласни с Политиката за поверителност', 'error');
      document.getElementById('patient-consent')?.focus();
      return;
    }

    // Validate phone
    const phoneInput = document.getElementById('patient-phone');
    if (!Utils.validatePhone(bookingData.patientPhone)) {
      Utils.showToast('Невалиден телефонен номер. Пример: 0888 123 456', 'error');
      phoneInput?.setAttribute('aria-invalid', 'true');
      phoneInput?.focus();
      return;
    }
    phoneInput?.removeAttribute('aria-invalid');

    // Require at least one notification channel
    if (notify.length === 0) {
      Utils.showToast('Изберете поне един начин за известяване (SMS, имейл и т.н.)', 'error');
      return;
    }

    // If Email channel is selected, email must be provided & valid
    if (notify.includes('email')) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        Utils.showToast('За имейл известия моля въведете валиден имейл адрес', 'error');
        document.getElementById('patient-email')?.focus();
        return;
      }
    }

    // Submit booking
    const submitBtn = form.querySelector('[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Изпращане...';

    const response = await API.createBooking(bookingData);

    if (response.success) {
      // Show confirmation message
      this.showBookingConfirmation(bookingData);
      form.reset();
      form.hidden = true;
    } else {
      Utils.showToast(response.message || 'Грешка при резервацията', 'error');
      if (response.error === 'TIMEOUT') {
        // The booking may already exist on the server — don't invite a second submit.
        submitBtn.textContent = 'Заявката може да е приета — обадете се в кабинета';
        return;
      }
      submitBtn.disabled = false;
      submitBtn.textContent = 'Потвърди резервацията';
    }
  },

  /**
   * Show booking confirmation message to patient
   */
  showBookingConfirmation(bookingData) {
    const container = document.querySelector('.booking-page') || document.querySelector('.page');
    if (!container) {
      Utils.showToast('Заявката е приета и чака одобрение от доктора!', 'success');
      setTimeout(() => Router.navigate('/'), 3000);
      return;
    }
    
    const esc = Utils.escapeHtml;
    const channels = bookingData.notify || [];
    const channelText = channels.includes('sms') && channels.includes('email')
      ? 'SMS и имейл'
      : (channels.includes('email') ? 'имейл' : 'SMS');

    // Format date nicely
    const dateObj = new Date(bookingData.date);
    const formattedDate = dateObj.toLocaleDateString('bg-BG', { 
      weekday: 'long', 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    });
    
    container.innerHTML = `
      <div class="booking-confirmation">
        <div class="booking-confirmation__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="52" height="52"><circle cx="12" cy="12" r="10"/><path d="m8 12.5 2.5 2.5L16 9.5"/></svg></div>
        <h2>Заявката е приета!</h2>
        <p class="booking-confirmation__subtitle">Чака одобрение от доктора</p>
        
        <div class="booking-confirmation__details">
          <div class="booking-confirmation__row">
            <span class="label">Дата:</span>
            <span class="value">${formattedDate}</span>
          </div>
          <div class="booking-confirmation__row">
            <span class="label">Час:</span>
            <span class="value">${esc(Utils.formatTime(bookingData.startTime))}</span>
          </div>
          <div class="booking-confirmation__row">
            <span class="label">Име:</span>
            <span class="value">${esc(bookingData.patientName)}</span>
          </div>
          <div class="booking-confirmation__row">
            <span class="label">Телефон:</span>
            <span class="value">${esc(bookingData.patientPhone)}</span>
          </div>
        </div>
        
        <div class="booking-confirmation__note">
          <p><strong>Ще получите ${channelText}</strong>, когато докторът потвърди Вашия час.</p>
          <p>Ако не получите отговор до края на работния ден, ще се свържем с Вас по телефона. При въпроси: <a href="tel:+359876442777">087 644 2777</a>.</p>
        </div>
        
        <a href="#/" class="btn btn--primary btn--lg">
          ← Назад към началото
        </a>
      </div>
    `;

    // Old validation errors no longer apply
    document.getElementById('toast-container')?.replaceChildren();

    // The form was far down the page: show the result from the top and announce it
    window.scrollTo(0, 0);
    const heading = container.querySelector('h2');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  },

  /**
   * Render admin login page
   */
  renderAdminLogin() {
    if (Auth.isAuthenticated()) {
      Router.navigate('/admin/calendar');
      return;
    }

    Router.render('page-admin-login');

    const loginBtn = document.getElementById('google-login-btn');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => Auth.signInWithGoogle());
    }
  },

  /**
   * Render admin dashboard
   */
  async renderDashboard() {
    Router.render('page-admin-dashboard');
    this.setupAdminNav();
    this.setupLogout();
    this.setupDashboardListeners();
    
    // Load data for today by default
    this.dashboardPeriod = 'today';
    await this.loadDashboardData('today');
  },

  /**
   * Setup dashboard event listeners
   */
  setupDashboardListeners() {
    // Period buttons - with inline style updates
    const activeStyle = 'padding:16px 28px;font-size:16px;font-weight:600;border-radius:16px;border:2px solid #0B5653;background:linear-gradient(135deg,#16837A,#0B5653);color:white;cursor:pointer;box-shadow:0 6px 20px rgba(14, 107, 102,0.4);';
    const inactiveStyle = 'padding:16px 28px;font-size:16px;font-weight:600;border-radius:16px;border:2px solid #DFE6E4;background:white;color:#465451;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.06);';
    
    document.querySelectorAll('.period-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const button = e.target.closest('.period-btn');
        if (!button) return;
        
        const period = button.dataset.period;
        if (!period) return;
        
        // Update active state and styles
        document.querySelectorAll('.period-btn').forEach(b => {
          b.classList.remove('active');
          b.style.cssText = inactiveStyle;
        });
        button.classList.add('active');
        button.style.cssText = activeStyle;
        
        // Show/hide custom date range
        const customRange = document.getElementById('custom-date-range');
        if (period === 'custom') {
          customRange.hidden = false;
          customRange.style.display = 'flex';
        } else {
          customRange.hidden = true;
          customRange.style.display = 'none';
          this.dashboardPeriod = period;
          await this.loadDashboardData(period);
        }
      });
    });
    
    // Apply custom date range
    document.getElementById('apply-date-range')?.addEventListener('click', async () => {
      const fromDate = document.getElementById('date-from').value;
      const toDate = document.getElementById('date-to').value;
      
      if (fromDate && toDate) {
        this.dashboardPeriod = 'custom';
        await this.loadDashboardData('custom', fromDate, toDate);
      } else {
        Utils.showToast('Моля въведете и двете дати', 'warning');
      }
    });
    
    // Set default dates for custom range
    const dateFrom = document.getElementById('date-from');
    const dateTo = document.getElementById('date-to');
    if (dateFrom && dateTo) {
      dateFrom.value = Utils.today();
      dateTo.value = Utils.today();
    }
    
    // Patient search functionality
    const searchInput = document.getElementById('patient-search');
    const searchBtn = document.getElementById('search-patient-btn');
    const clearBtn = document.getElementById('clear-search-btn');
    
    const performSearch = async () => {
      const query = searchInput?.value?.trim();
      if (!query) {
        Utils.showToast('Моля въведете име на пациент', 'warning');
        return;
      }
      
      try {
        Utils.showLoading();
        // Fetch ALL records (no date filter) to search through all history
        const response = await API.getFinance({ startDate: '2020-01-01', endDate: Utils.today() });
        const allRecords = response.data?.records || [];
        const allPatients = response.data?.patients || [];
        
        // Filter by patient name (case insensitive)
        const queryLower = query.toLowerCase();
        const patientRecords = allRecords.filter(r => 
          r.patientName && r.patientName.toLowerCase().includes(queryLower)
        );
        
        // Find ALL matching patients from Patients sheet (not just the first one)
        const matchedPatients = allPatients.filter(p => 
          p.name && p.name.toLowerCase().includes(queryLower)
        );
        
        Utils.hideLoading();
        
        // Show results
        this.isPatientSearch = true;
        clearBtn.hidden = false;
        
        // Build patient info display with full names and phones
        const titleEl = document.getElementById('records-title');
        if (titleEl) {
          if (matchedPatients.length > 0) {
            const patientLines = matchedPatients.map(p => {
              const date = p.phone && p.createdAt ? ` · от ${Utils.formatPatientDate(p.createdAt)}` : '';
              const phone = p.phone ? ` 📞 ${p.phone}${date}` : '';
              return `${p.name}${phone}`;
            });
            titleEl.innerHTML = `🔍 Резултати за "${query}" (${patientRecords.length} записа)<br>` +
              patientLines.map(line => `<span style="display:block;font-size:0.9em;margin-top:4px;">👤 ${line}</span>`).join('');
          } else {
            titleEl.textContent = `🔍 Резултати за "${query}" (${patientRecords.length} записа)`;
          }
        }
        
        // Calculate patient totals
        let totalPaid = 0;
        patientRecords.forEach(r => {
          if (r.type === 'income') {
            totalPaid += parseFloat(r.amount) || 0;
          }
        });
        
        // Update stats to show patient info
        document.getElementById('stat-income').textContent = `${totalPaid.toFixed(2)} €`;
        document.getElementById('stat-expense').textContent = '-';
        document.getElementById('stat-balance').textContent = '-';
        document.getElementById('stat-patients').textContent = matchedPatients.length || (patientRecords.length > 0 ? '1' : '0');
        
        // Render patient records
        this.allDashboardRecords = patientRecords;
        this.renderRecentRecords(patientRecords);
        
        if (patientRecords.length === 0 && matchedPatients.length > 0) {
          Utils.showToast('Пациентът е намерен, но няма финансови записи', 'info');
        } else if (patientRecords.length === 0) {
          Utils.showToast('Няма намерени записи за този пациент', 'info');
        }
        
      } catch (error) {
        Utils.hideLoading();
        console.error('Patient search error:', error);
        Utils.showToast('❌ Грешка при търсене', 'error');
      }
    };
    
    searchBtn?.addEventListener('click', performSearch);
    searchInput?.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') performSearch();
    });
    
    clearBtn?.addEventListener('click', async () => {
      searchInput.value = '';
      clearBtn.hidden = true;
      this.isPatientSearch = false;
      this.isExpenseFilter = false;
      await this.loadDashboardData(this.dashboardPeriod);
    });
    
    // Expenses-only filter button
    const expensesBtn = document.getElementById('show-expenses-btn');
    expensesBtn?.addEventListener('click', async () => {
      try {
        Utils.showLoading();
        
        // Determine date range from current period or custom dates
        const today = Utils.today();
        let startDate, endDate;
        const period = this.dashboardPeriod || 'today';
        
        switch (period) {
          case 'today':
            startDate = endDate = today;
            break;
          case 'week':
            const d = new Date(today);
            const dow = d.getDay();
            const diff = d.getDate() - dow + (dow === 0 ? -6 : 1);
            startDate = new Date(d.setDate(diff)).toISOString().split('T')[0];
            endDate = today;
            break;
          case 'month':
            startDate = today.substring(0, 7) + '-01';
            endDate = today;
            break;
          case 'custom':
            startDate = document.getElementById('date-from')?.value || today;
            endDate = document.getElementById('date-to')?.value || today;
            break;
        }
        
        const response = await API.getFinance({ startDate, endDate });
        const allRecords = response.data?.records || [];
        
        // Filter only expenses
        const expenseRecords = allRecords.filter(r => r.type === 'expense');
        
        Utils.hideLoading();
        
        // Show results
        this.isExpenseFilter = true;
        this.isPatientSearch = false;
        clearBtn.hidden = false;
        
        // Calculate expense totals by category
        let totalExpense = 0;
        const expenseByCategory = {};
        const vendors = new Set();
        
        expenseRecords.forEach(r => {
          const amount = Math.abs(parseFloat(r.amount) || 0);
          totalExpense += amount;
          const cat = r.category || 'other';
          expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amount;
          if (r.patientName) vendors.add(r.patientName);
        });
        
        // Update title
        const titleEl = document.getElementById('records-title');
        if (titleEl) {
          titleEl.innerHTML = `💸 Само разходи за периода (${expenseRecords.length} записа) — Общо: <strong style="color:#D64545">${totalExpense.toFixed(2)} €</strong>`;
        }
        
        // Update stats
        document.getElementById('stat-income').textContent = '-';
        document.getElementById('stat-expense').textContent = `-${totalExpense.toFixed(2)} €`;
        document.getElementById('stat-balance').textContent = '-';
        document.getElementById('stat-patients').textContent = vendors.size;
        
        // Render expense breakdown only
        this.renderCategoryBreakdown('income-breakdown', {}, 'income');
        this.renderCategoryBreakdown('expense-breakdown', expenseByCategory, 'expense');
        
        // Render expense records
        this.allDashboardRecords = expenseRecords;
        this.renderRecentRecords(expenseRecords);
        
        if (expenseRecords.length === 0) {
          Utils.showToast('Няма разходи за избрания период', 'info');
        }
        
      } catch (error) {
        Utils.hideLoading();
        console.error('Expense filter error:', error);
        Utils.showToast('❌ Грешка при зареждане на разходи', 'error');
      }
    });
  },

  /**
   * Load dashboard data for a period
   */
  async loadDashboardData(period, customFrom = null, customTo = null) {
    const today = Utils.today();
    let startDate, endDate;
    
    switch (period) {
      case 'today':
        startDate = endDate = today;
        break;
      case 'week':
        // Get Monday of current week
        const date = new Date(today);
        const day = date.getDay();
        const diff = date.getDate() - day + (day === 0 ? -6 : 1);
        startDate = new Date(date.setDate(diff)).toISOString().split('T')[0];
        endDate = today;
        break;
      case 'month':
        startDate = today.substring(0, 7) + '-01'; // First day of month
        endDate = today;
        break;
      case 'custom':
        startDate = customFrom;
        endDate = customTo;
        break;
    }
    
    try {
      // Fetch finance data
      const response = await API.getFinance({ startDate, endDate });
      const records = response.data?.records || [];
      
      // Calculate totals
      let totalIncome = 0, totalExpense = 0;
      const incomeByCategory = {};
      const expenseByCategory = {};
      const patients = new Set();
      
      records.forEach(r => {
        const amount = Math.abs(parseFloat(r.amount) || 0); // Use absolute value
        
        if (r.type === 'income') {
          totalIncome += amount;
          const cat = r.category || 'other';
          incomeByCategory[cat] = (incomeByCategory[cat] || 0) + amount;
          if (r.patientName) patients.add(r.patientName);
        } else if (r.type === 'expense') {
          totalExpense += amount;
          const cat = r.category || 'other';
          expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amount;
        }
      });
      
      // Update stats
      document.getElementById('stat-income').textContent = `${totalIncome.toFixed(2)} €`;
      document.getElementById('stat-expense').textContent = `-${totalExpense.toFixed(2)} €`;
      
      const balance = totalIncome - totalExpense;
      const balanceEl = document.getElementById('stat-balance');
      balanceEl.textContent = `${balance.toFixed(2)} €`;
      balanceEl.style.color = balance >= 0 ? 'var(--color-success)' : 'var(--color-danger)';
      
      document.getElementById('stat-patients').textContent = patients.size;
      
      // Render breakdowns
      this.renderCategoryBreakdown('income-breakdown', incomeByCategory, 'income');
      this.renderCategoryBreakdown('expense-breakdown', expenseByCategory, 'expense');
      
      // Store all records and render ALL of them (not just last 10)
      this.allDashboardRecords = records;
      this.renderRecentRecords(records);
      
      // Update records title with count
      const titleEl = document.getElementById('records-title');
      if (titleEl) {
        titleEl.textContent = `📋 Записи за периода (${records.length})`;
      }
      
    } catch (error) {
      console.error('Dashboard load error:', error);
      document.getElementById('stat-income').textContent = '0.00 €';
      document.getElementById('stat-expense').textContent = '0.00 €';
      document.getElementById('stat-balance').textContent = '0.00 €';
      document.getElementById('stat-patients').textContent = '0';
    }
  },

  /**
   * Render category breakdown
   */
  renderCategoryBreakdown(containerId, data, type) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    const categoryLabels = {
      nhif: '🏥 НЗОК',
      private: '💎 Частни',
      materials: '🧪 Материали',
      lab: '🔬 Лаборатория',
      utilities: '💡 Комунални',
      rent: '🏢 Наем',
      salary: '👤 Заплати',
      training: '🎓 Обучения',
      other: '📦 Други'
    };
    
    const entries = Object.entries(data);
    if (entries.length === 0) {
      container.innerHTML = '<p class="text-muted">Няма данни</p>';
      return;
    }
    
    // Sort by amount descending
    entries.sort((a, b) => b[1] - a[1]);
    
    const total = entries.reduce((sum, [, val]) => sum + val, 0);
    
    let html = '';
    entries.forEach(([cat, amount]) => {
      const percent = total > 0 ? (amount / total * 100).toFixed(0) : 0;
      html += `
        <div class="breakdown-item">
          <div class="breakdown-label">${categoryLabels[cat] || cat}</div>
          <div class="breakdown-bar">
            <div class="breakdown-fill ${type}" style="width: ${percent}%"></div>
          </div>
          <div class="breakdown-value">${amount.toFixed(2)} € (${percent}%)</div>
        </div>
      `;
    });
    
    container.innerHTML = html;
  },

  /**
   * Render recent finance records
   */
  renderRecentRecords(records) {
    const container = document.getElementById('recent-records');
    if (!container) return;
    
    // Store records for editing
    this.dashboardRecords = records;
    
    if (records.length === 0) {
      container.innerHTML = '<p class="text-muted">Няма записи</p>';
      return;
    }
    
    let html = '<table class="records-table"><thead><tr><th>Дата</th><th>Описание</th><th>Категория</th><th>Сума</th><th style="width:90px">Действия</th></tr></thead><tbody>';
    
    records.forEach((r, index) => {
      const isIncome = r.type === 'income';
      const icon = isIncome ? '💰' : '💸';
      const amountClass = isIncome ? 'amount--positive' : 'amount--negative';
      const categoryIcon = this.getCategoryIcon(r.category);
      
      html += `
        <tr>
          <td>${Utils.formatDateBG(r.date)}</td>
          <td>${icon} ${r.description || 'Без описание'} ${r.patientName ? `<small>(${r.patientName})</small>` : ''}</td>
          <td>${categoryIcon} ${r.category || '-'}</td>
          <td class="${amountClass}">${isIncome ? '+' : '-'}${parseFloat(r.amount).toFixed(2)} €</td>
          <td style="text-align:center">
            <button type="button" class="btn btn--icon edit-record-btn" data-index="${index}" title="Редактирай">
              ✏️
            </button>
            <button type="button" class="btn btn--icon delete-record-btn" data-index="${index}" data-id="${r.id}" title="Изтрий" style="color:#D64545">
              🗑️
            </button>
          </td>
        </tr>
      `;
    });
    
    html += '</tbody></table>';
    container.innerHTML = html;
    
    // Add edit button listeners
    container.querySelectorAll('.edit-record-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.closest('.edit-record-btn').dataset.index);
        this.openEditFinanceModal(this.dashboardRecords[index]);
      });
    });
    
    // Add delete button listeners
    container.querySelectorAll('.delete-record-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const target = e.target.closest('.delete-record-btn');
        const index = parseInt(target.dataset.index);
        const record = this.dashboardRecords[index];
        await this.confirmDeleteFinance(record);
      });
    });
  },

  /**
   * Confirm and delete finance record
   */
  async confirmDeleteFinance(record) {
    const isIncome = record.type === 'income';
    const typeText = isIncome ? 'приход' : 'разход';
    const confirmed = confirm(`Сигурни ли сте, че искате да изтриете този ${typeText}?\n\n${record.description || 'Без описание'}\nСума: ${parseFloat(record.amount).toFixed(2)} €`);
    
    if (!confirmed) return;
    
    try {
      Utils.showLoading();
      await API.deleteFinanceRecord(record.id);
      Utils.hideLoading();
      Utils.showToast('✅ Записът е изтрит успешно!', 'success');
      
      // Reload data
      await this.loadDashboardData(this.dashboardPeriod);
      
    } catch (error) {
      Utils.hideLoading();
      console.error('Delete finance error:', error);
      Utils.showToast('❌ Грешка при изтриване', 'error');
    }
  },

  /**
   * Confirm and delete finance record from Workday view
   */
  async confirmDeleteFinanceWorkday(recordId) {
    // Find record from stored records
    const record = this.financeRecords?.find(r => r.id === recordId);
    if (!record) {
      Utils.showToast('❌ Записът не е намерен', 'error');
      return;
    }
    
    const isIncome = record.type === 'income';
    const typeText = isIncome ? 'приход' : 'разход';
    const confirmed = confirm(`Сигурни ли сте, че искате да изтриете този ${typeText}?\n\n${record.patientName || 'Без име'}\n${record.description || record.procedureName || 'Без описание'}\nСума: ${parseFloat(record.amount).toFixed(2)} €`);
    
    if (!confirmed) return;
    
    try {
      Utils.showLoading();
      await API.deleteFinanceRecord(recordId);
      Utils.hideLoading();
      Utils.showToast('✅ Записът е изтрит успешно!', 'success');
      
      // Reload workday finance data
      await this.loadWorkdayFinance(this.selectedDate);
      
    } catch (error) {
      Utils.hideLoading();
      console.error('Delete finance error:', error);
      Utils.showToast('❌ Грешка при изтриване', 'error');
    }
  },

  /**
   * Show edit finance modal (for workday view)
   */
  async showEditFinanceModal(recordId) {
    // Find record from stored records
    const record = this.financeRecords?.find(r => r.id === recordId);
    if (!record) {
      Utils.showToast('❌ Записът не е намерен', 'error');
      return;
    }
    
    // Use the existing openEditFinanceModal
    this.openEditFinanceModal(record);
  },

  /**
   * Open edit finance modal
   */
  openEditFinanceModal(record) {
    // Remove existing modal if any
    document.getElementById('edit-finance-modal')?.remove();
    
    const isIncome = record.type === 'income';
    const categoryOptions = isIncome ? `
      <option value="nhif" ${record.category === 'nhif' ? 'selected' : ''}>🏥 НЗОК</option>
      <option value="private" ${record.category === 'private' ? 'selected' : ''}>💎 Частни</option>
      <option value="other" ${record.category === 'other' ? 'selected' : ''}>📦 Други</option>
    ` : `
      <option value="materials" ${record.category === 'materials' ? 'selected' : ''}>🧪 Материали</option>
      <option value="lab" ${record.category === 'lab' ? 'selected' : ''}>🔬 Лаборатория</option>
      <option value="utilities" ${record.category === 'utilities' ? 'selected' : ''}>💡 Комунални</option>
      <option value="rent" ${record.category === 'rent' ? 'selected' : ''}>🏢 Наем</option>
      <option value="salary" ${record.category === 'salary' ? 'selected' : ''}>👤 Заплати</option>
      <option value="training" ${record.category === 'training' ? 'selected' : ''}>🎓 Обучения</option>
      <option value="other" ${record.category === 'other' ? 'selected' : ''}>📦 Други</option>
    `;
    
    const serviceCategoryOptions = isIncome ? `
      <div class="form-group">
        <label class="form-group__label">Категория услуга</label>
        <select id="edit-serviceCategory" class="form-group__input">
          <option value="" ${!record.serviceCategory ? 'selected' : ''}>-- Без --</option>
          <option value="Прегледи" ${record.serviceCategory === 'Прегледи' ? 'selected' : ''}>Прегледи</option>
          <option value="Терапия" ${record.serviceCategory === 'Терапия' ? 'selected' : ''}>Терапия</option>
          <option value="Протетика" ${record.serviceCategory === 'Протетика' ? 'selected' : ''}>Протетика</option>
          <option value="Хирургия" ${record.serviceCategory === 'Хирургия' ? 'selected' : ''}>Хирургия</option>
          <option value="Ортодонтия" ${record.serviceCategory === 'Ортодонтия' ? 'selected' : ''}>Ортодонтия</option>
          <option value="Профилактика" ${record.serviceCategory === 'Профилактика' ? 'selected' : ''}>Профилактика</option>
          <option value="Други" ${record.serviceCategory === 'Други' ? 'selected' : ''}>Други</option>
        </select>
      </div>
    ` : '';
    
    const remainingPaymentField = isIncome ? `
      <div class="form-group">
        <label class="form-group__label">Остатък за плащане (дълг)</label>
        <input type="number" id="edit-remainingPayment" class="form-group__input" 
               value="${record.remainingPayment || 0}" min="0" step="0.01">
      </div>
    ` : '';
    
    const modalHtml = `
      <div id="edit-finance-modal" class="modal" style="display:flex">
        <div class="modal__backdrop"></div>
        <div class="modal__content" style="max-width:500px">
          <div class="modal__header">
            <h2 class="modal__title">${isIncome ? '💰 Редакция на приход' : '💸 Редакция на разход'}</h2>
            <button type="button" class="modal__close" id="close-edit-modal">&times;</button>
          </div>
          <form id="edit-finance-form" class="modal__body">
            <input type="hidden" id="edit-record-id" value="${record.id}">
            <input type="hidden" id="edit-record-type" value="${record.type}">
            
            <div class="form-group">
              <label class="form-group__label">Дата</label>
              <input type="text" class="form-group__input" value="${Utils.formatDateBG(record.date)}" readonly disabled>
            </div>
            
            <div class="form-group">
              <label class="form-group__label">Пациент</label>
              <input type="text" id="edit-patientName" class="form-group__input" value="${record.patientName || ''}">
            </div>
            
            <div class="form-group">
              <label class="form-group__label">Категория</label>
              <select id="edit-category" class="form-group__input">
                ${categoryOptions}
              </select>
            </div>
            
            ${serviceCategoryOptions}
            
            <div class="form-group">
              <label class="form-group__label">Описание</label>
              <input type="text" id="edit-description" class="form-group__input" value="${record.description || ''}">
            </div>
            
            <div class="form-group">
              <label class="form-group__label">Сума (€)</label>
              <input type="number" id="edit-amount" class="form-group__input" 
                     value="${record.amount || 0}" min="0" step="0.01" required>
            </div>
            
            ${remainingPaymentField}
            
            <div class="form-group">
              <label class="form-group__label">Начин на плащане</label>
              <select id="edit-paymentMethod" class="form-group__input">
                <option value="cash" ${record.paymentMethod === 'cash' ? 'selected' : ''}>💵 В брой</option>
                <option value="bank" ${record.paymentMethod === 'bank' ? 'selected' : ''}>🏦 Банка</option>
              </select>
            </div>
            
            <div class="modal__footer" style="margin-top:1.5rem;display:flex;gap:1rem;justify-content:flex-end">
              <button type="button" class="btn btn--secondary" id="cancel-edit-btn">Отказ</button>
              <button type="submit" class="btn btn--primary">💾 Запази</button>
            </div>
          </form>
        </div>
      </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    // Close modal handlers
    const closeModal = () => document.getElementById('edit-finance-modal')?.remove();
    document.getElementById('close-edit-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-edit-btn').addEventListener('click', closeModal);
    document.getElementById('edit-finance-modal').addEventListener('click', (e) => {
      if (e.target.id === 'edit-finance-modal') closeModal();
    });
    
    // Form submit handler
    document.getElementById('edit-finance-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleEditFinanceSubmit(record);
    });
  },

  /**
   * Handle edit finance form submission
   */
  async handleEditFinanceSubmit(originalRecord) {
    const id = document.getElementById('edit-record-id').value;
    const isIncome = document.getElementById('edit-record-type').value === 'income';
    
    const updates = {
      patientName: document.getElementById('edit-patientName')?.value || '',
      category: document.getElementById('edit-category').value,
      description: document.getElementById('edit-description').value,
      amount: parseFloat(document.getElementById('edit-amount').value) || 0,
      paymentMethod: document.getElementById('edit-paymentMethod').value
    };
    
    // Add income-specific fields
    if (isIncome) {
      const serviceCategory = document.getElementById('edit-serviceCategory')?.value;
      const remainingPayment = document.getElementById('edit-remainingPayment')?.value;
      if (serviceCategory !== undefined) updates.serviceCategory = serviceCategory;
      if (remainingPayment !== undefined) updates.remainingPayment = parseFloat(remainingPayment) || 0;
    }
    
    try {
      Utils.showLoading();
      await API.updateFinanceRecord(id, updates);
      Utils.hideLoading();
      Utils.showToast('✅ Записът е обновен успешно!', 'success');
      
      // Close modal and reload data
      document.getElementById('edit-finance-modal')?.remove();
      
      // Reload appropriate view
      const currentPath = window.location.hash.slice(1);
      if (currentPath === '/admin/workday' && this.selectedDate) {
        await this.loadWorkdayFinance(this.selectedDate);
      } else {
        await this.loadDashboardData(this.dashboardPeriod);
      }
      
    } catch (error) {
      Utils.hideLoading();
      console.error('Edit finance error:', error);
      Utils.showToast('❌ Грешка при обновяване', 'error');
    }
  },

  /**
   * Setup admin navigation
   */
  setupAdminNav() {
    const currentPath = window.location.hash.slice(1).split('?')[0];
    document.querySelectorAll('.admin-nav__link').forEach(link => {
      const href = link.getAttribute('href')?.replace('#', '');
      link.classList.toggle('active', href === currentPath);
    });
  },

  /**
   * Setup logout button
   */
  setupLogout() {
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => Auth.signOut());
    }
  },

  /**
   * Render appointments list
   */
  renderAppointmentsList(container, appointments) {
    if (!appointments || appointments.length === 0) {
      container.innerHTML = '<p class="text-muted" style="padding: 1rem;">Няма записи</p>';
      return;
    }

    let html = '';
    appointments.forEach(apt => {
      html += `
        <div class="appointment-item" style="padding: 1rem; border-bottom: 1px solid var(--color-gray-200);">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong>${apt.patientName}</strong>
              <span style="color: var(--color-gray-500); margin-left: 0.5rem;">${Utils.formatTime(apt.startTime)}</span>
            </div>
            <span style="background: ${Utils.getStatusColor(apt.status)}; color: white; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem;">
              ${Utils.getStatusLabel(apt.status)}
            </span>
          </div>
          ${apt.reason ? `<p style="color: var(--color-gray-500); margin-top: 0.25rem; font-size: 0.875rem;">${apt.reason}</p>` : ''}
        </div>
      `;
    });
    
    container.innerHTML = html;
  },

  // ============================================
  // GOOGLE CALENDAR PAGE - Full Calendar View
  // ============================================

  /**
   * Render Google Calendar page with day/week/month views
   */
  async renderCalendarPage({ query = {} } = {}) {
    const main = document.getElementById('main-content');
    
    main.innerHTML = `
      <div class="page page--admin page--calendar">
        <div class="admin-header">
          <h1>📆 Календар</h1>
          <div class="header-actions">
            <button id="logout-btn" class="btn btn--outline">Изход</button>
          </div>
        </div>
        ${this.adminNavHtml()}
        
        <div id="calendar-container" class="calendar-page-container">
          <p class="text-muted">Зареждане на календар...</p>
        </div>
      </div>
    `;
    
    this.setupLogout();
    this.setupAdminNav();
    
    // Initialize full calendar view
    const container = document.getElementById('calendar-container');
    if (container && window.Calendar) {
      // Deep link from another page, e.g. "📅 Нов час" on a patient card
      if (query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
        const [y, m, d] = query.date.split('-').map(Number);
        Calendar.currentDate = new Date(y, m - 1, d);
      }
      await Calendar.render(container);
      if (query.new) {
        Calendar.openEventModal(null, query.date || null, null, 0, {
          patientName: query.name || '',
          patientPhone: query.phone || ''
        });
        // Drop the query so a refresh does not reopen the form
        history.replaceState(null, '', '#/admin/calendar');
      }
    }
  },

  // ============================================
  // PATIENTS PAGE - searchable alphabetical list
  // ============================================

  /**
   * Render the Patients page: every patient from the Patients sheet,
   * alphabetical, with all phones (newest first), live search, edit and delete.
   */
  async renderPatientsPage() {
    const main = document.getElementById('main-content');

    main.innerHTML = `
      <div class="page page--admin page--patients">
        <div class="admin-header">
          <h1>👥 Пациенти</h1>
          <div class="header-actions">
            <button id="logout-btn" class="btn btn--outline">Изход</button>
          </div>
        </div>
        ${this.adminNavHtml()}

        <div class="patients-page">
          <input type="search" id="patients-filter" class="patients-page__search"
                 placeholder="🔍 Търси по име или телефон..." autocomplete="off">
          <p id="patients-count" class="patients-page__count">Зареждане...</p>
          <div id="patients-list" class="patients-page__list"></div>
        </div>
      </div>
    `;

    this.setupLogout();
    this.setupAdminNav();

    const filterEl = document.getElementById('patients-filter');
    let timer = null;
    filterEl.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.renderPatientsList(), 150);
    });

    await this.loadPatients();
  },

  /**
   * Fetch the Patients sheet and group rows by name (one card per patient)
   */
  async loadPatients() {
    const countEl = document.getElementById('patients-count');
    const res = await API.getAllPatients();
    const payload = res?.data || {};
    if (!res.success || !Array.isArray(payload.patients)) {
      if (countEl) countEl.textContent = '❌ Грешка при зареждане на пациентите. Опитайте отново.';
      return;
    }

    const byName = new Map();
    payload.patients.forEach(p => {
      const name = String(p.name || '').trim();
      if (!name) return;
      const key = name.toLowerCase().replace(/\s+/g, ' ');
      if (!byName.has(key)) byName.set(key, { name, rows: [] });
      byName.get(key).rows.push({ row: p.row, phone: p.phone || '', createdAt: p.createdAt || '' });
    });
    this.patients = [...byName.values()]
      .map(p => ({ ...p, rows: p.rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'bg', { sensitivity: 'base' }));

    this.renderPatientsList();
  },

  /**
   * Render the (filtered) patient cards
   */
  renderPatientsList() {
    const listEl = document.getElementById('patients-list');
    const countEl = document.getElementById('patients-count');
    const filterEl = document.getElementById('patients-filter');
    if (!listEl || !this.patients) return;

    const esc = Utils.escapeHtml;
    const phoneKey = v => String(v || '').replace(/\D/g, '').replace(/^359/, '').replace(/^0/, '');
    const q = filterEl.value.trim().toLowerCase();
    const qDigits = phoneKey(q);
    const shown = !q ? this.patients : this.patients.filter(p =>
      p.name.toLowerCase().includes(q) ||
      (qDigits.length >= 3 && p.rows.some(r => phoneKey(r.phone).includes(qDigits)))
    );

    countEl.textContent = q
      ? `Намерени: ${shown.length} от ${this.patients.length}`
      : `Общо пациенти: ${this.patients.length}`;

    if (!shown.length) {
      listEl.innerHTML = '<p class="patients-page__empty">Няма намерени пациенти.</p>';
      return;
    }

    listEl.innerHTML = shown.map((p, i) => {
      const phones = p.rows.filter(r => r.phone);
      return `
        <div class="patients-page__item" data-index="${i}">
          <div class="patients-page__name">${esc(p.name)}</div>
          <div class="patients-page__phones">
            ${phones.length ? phones.map(r => `
              <div class="patients-page__phone-row">
                <a class="patients-page__phone" href="tel:${esc(r.phone)}">📞 ${esc(r.phone)}</a>
                ${r.createdAt ? `<span class="patients-page__date">от ${esc(Utils.formatPatientDate(r.createdAt))}</span>` : ''}
              </div>
            `).join('') : '<span class="patients-page__date">няма телефон</span>'}
          </div>
          <div class="patients-page__actions">
            <button type="button" class="patients-page__btn patients-page__btn--primary" data-action="book">➕ Нов час</button>
            <button type="button" class="patients-page__btn" data-action="visits">📅 Часове</button>
            <button type="button" class="patients-page__btn" data-action="edit">✏️ Редактирай</button>
            <button type="button" class="patients-page__btn patients-page__btn--danger" data-action="delete">🗑️ Изтрий</button>
          </div>
          <div class="patients-page__visits" hidden></div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.patients-page__btn').forEach(btn => {
      const card = btn.closest('.patients-page__item');
      const patient = shown[Number(card.dataset.index)];
      btn.addEventListener('click', () => {
        if (btn.dataset.action === 'book') {
          const params = new URLSearchParams({ new: '1', name: patient.name, phone: patient.rows.find(r => r.phone)?.phone || '' });
          Router.navigate(`/admin/calendar?${params.toString()}`);
        }
        if (btn.dataset.action === 'visits') this.togglePatientVisits(btn, patient.name);
        if (btn.dataset.action === 'edit') this.openPatientEditor(card, patient);
        if (btn.dataset.action === 'delete') this.deletePatientCard(patient);
      });
    });
  },

  /**
   * Turn a patient card into an edit form: name, every phone (removable), add phone
   */
  openPatientEditor(card, patient) {
    const esc = Utils.escapeHtml;
    const phoneRow = (r) => `
      <div class="patients-edit__phone" data-row="${r ? r.row : ''}">
        <input type="tel" class="patients-edit__input" value="${r ? esc(r.phone) : ''}" placeholder="0888 123 456">
        <button type="button" class="patients-page__btn patients-page__btn--danger" data-remove title="Премахни телефона">✕</button>
      </div>`;

    card.innerHTML = `
      <div class="patients-edit">
        <label class="patients-edit__label">Име</label>
        <input type="text" class="patients-edit__input" id="patients-edit-name" value="${esc(patient.name)}">
        <label class="patients-edit__label">Телефони</label>
        <div id="patients-edit-phones">${patient.rows.map(phoneRow).join('')}</div>
        <button type="button" class="patients-page__btn" id="patients-edit-add">➕ Добави телефон</button>
        <div class="patients-edit__buttons">
          <button type="button" class="btn btn--primary" id="patients-edit-save">Запази</button>
          <button type="button" class="btn btn--outline" id="patients-edit-cancel">Отказ</button>
        </div>
      </div>
    `;

    const phonesEl = card.querySelector('#patients-edit-phones');
    const bindRemove = (el) => el.querySelector('[data-remove]').addEventListener('click', () => {
      // Existing rows are only marked; they are deleted on save
      if (el.dataset.row) { el.hidden = true; el.dataset.removed = '1'; } else { el.remove(); }
    });
    phonesEl.querySelectorAll('.patients-edit__phone').forEach(bindRemove);

    card.querySelector('#patients-edit-add').addEventListener('click', () => {
      phonesEl.insertAdjacentHTML('beforeend', phoneRow(null));
      bindRemove(phonesEl.lastElementChild);
      phonesEl.lastElementChild.querySelector('input').focus();
    });
    card.querySelector('#patients-edit-cancel').addEventListener('click', () => this.renderPatientsList());
    card.querySelector('#patients-edit-save').addEventListener('click', (e) => this.savePatientEdits(card, patient, e.target));
  },

  /**
   * Apply the edit form: update changed rows, delete removed ones, add new phones
   */
  async savePatientEdits(card, patient, saveBtn) {
    const newName = card.querySelector('#patients-edit-name').value.trim();
    if (!newName) { Utils.showToast('Името не може да е празно', 'warning'); return; }

    const updates = [];
    const deletes = [];
    const adds = [];
    card.querySelectorAll('.patients-edit__phone').forEach(el => {
      const phone = el.querySelector('input').value.trim();
      const original = patient.rows.find(r => String(r.row) === el.dataset.row);
      if (!original) {
        if (phone) adds.push(phone);
      } else if (el.dataset.removed) {
        deletes.push(original);
      } else if (newName !== patient.name || phone !== original.phone) {
        updates.push({ original, phone });
      }
    });

    if (!updates.length && !deletes.length && !adds.length) { this.renderPatientsList(); return; }
    if (deletes.length && !confirm(`Да се изтрият ли ${deletes.length} телефон(а) на ${patient.name}?`)) return;

    saveBtn.disabled = true;
    saveBtn.textContent = 'Запазване...';
    const errors = [];
    const check = (res) => {
      if (!res.success || res.data?.success === false) errors.push(res.data?.error || res.message || 'Грешка');
    };

    for (const u of updates) {
      check(await API.updatePatient({
        rowNumber: u.original.row, originalName: patient.name, originalPhone: u.original.phone,
        name: newName, phone: u.phone
      }));
    }
    // Bottom-up so earlier row numbers stay valid (the server re-checks anyway)
    for (const d of deletes.sort((a, b) => b.row - a.row)) {
      check(await API.deletePatient({ rowNumber: d.row, originalName: patient.name, originalPhone: d.phone }));
    }
    for (const phone of adds) check(await API.addPatient({ name: newName, phone }));

    if (errors.length) Utils.showToast(errors[0], 'error');
    else Utils.showToast('Пациентът е обновен', 'success');
    await this.loadPatients();
  },

  /**
   * Delete a patient with all their phones (after confirmation)
   */
  async deletePatientCard(patient) {
    const phones = patient.rows.map(r => r.phone).filter(Boolean).join(', ');
    if (!confirm(`Изтриване на пациент:\n\n${patient.name}\n${phones}\n\nСигурни ли сте?`)) return;

    let failed = 0;
    for (const r of [...patient.rows].sort((a, b) => b.row - a.row)) {
      const res = await API.deletePatient({ rowNumber: r.row, originalName: patient.name, originalPhone: r.phone });
      if (!res.success || res.data?.success === false) failed++;
    }
    Utils.showToast(failed ? 'Част от записите не бяха изтрити. Опитайте отново.' : 'Пациентът е изтрит', failed ? 'error' : 'success');
    await this.loadPatients();
  },

  /**
   * Show/hide a patient's appointments (past + upcoming) under their card
   */
  async togglePatientVisits(btn, name) {
    const box = btn.closest('.patients-page__item').querySelector('.patients-page__visits');
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<p class="patients-page__date">⏳ Зареждане...</p>';

    const res = await API.searchPatientAppointments(name);
    const appointments = (res?.data || {}).appointments || [];
    if (!appointments.length) {
      box.innerHTML = '<p class="patients-page__date">Няма часове в календара.</p>';
      return;
    }
    box.innerHTML = appointments.map(a => `
      <div class="patients-page__visit${a.isPast ? '' : ' patients-page__visit--upcoming'}">
        ${Utils.escapeHtml(Utils.formatPatientDate(a.date))} · ${Utils.escapeHtml(a.startTime || '')}
        ${a.procedure ? ` · 🦷 ${Utils.escapeHtml(a.procedure)}` : ''}
      </div>
    `).join('');
  },

  // ============================================
  // WORKDAY PAGE - Combined Calendar + Finance
  // ============================================

  /**
   * Render combined Workday page (Calendar + Finance)
   */
  async renderWorkday({ query = {} } = {}) {
    const main = document.getElementById('main-content');
    const today = Utils.today();
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') ? query.date : today;
    
    main.innerHTML = `
      <div class="page page--admin page--workday">
        <div class="admin-header">
          <h1>📅 Работен ден</h1>
          <div class="header-actions">
            <button id="add-income-btn" class="btn btn--success">💰 Приход</button>
            <button id="add-expense-btn" class="btn btn--danger">💸 Разход</button>
            <button id="logout-btn" class="btn btn--outline">Изход</button>
          </div>
        </div>
        ${this.adminNavHtml()}
        
        <div class="workday-layout">
          <!-- Left: Calendar -->
          <div class="workday-calendar">
            <div id="admin-calendar" class="admin-calendar"></div>
            
            <!-- Patients with outstanding debt panel -->
            <div id="debt-panel" style="margin-top:16px;background:#FBF0D9;border:2px solid #D98A1C;border-radius:10px;padding:12px;">
              <h4 style="margin:0 0 10px 0;font-size:14px;color:#92400e;display:flex;align-items:center;gap:6px;">
                💳 Пациенти с дължими суми
              </h4>
              <div id="debt-list" style="max-height:200px;overflow-y:auto;">
                <p style="color:#a16207;font-size:12px;text-align:center;">Зареждане...</p>
              </div>
            </div>
          </div>
          
          <!-- Center: Day Appointments -->
          <div class="workday-appointments">
            <div class="workday-section-header workday-day-nav">
              <button type="button" class="workday-day-nav__btn" id="workday-prev-day" title="Предишен работен ден">◀</button>
              <h3 id="appointments-date-title">Пациенти за ${Utils.formatDateBG(startDate)}</h3>
              <button type="button" class="workday-day-nav__btn" id="workday-next-day" title="Следващ работен ден">▶</button>
              <button type="button" class="workday-day-nav__today" id="workday-today">Днес</button>
            </div>
            <div id="day-appointments-list" class="appointments-list">
              <p class="text-muted">Зареждане...</p>
            </div>
          </div>
          
          <!-- Right: Day Finance -->
          <div class="workday-finance">
            <div class="workday-section-header">
              <h3>💰 Финанси за деня</h3>
            </div>
            
            <!-- Search by patient name -->
            <div style="margin-bottom:10px;">
              <input type="text" id="finance-search-input" placeholder="🔍 Търси по име на пациент..." style="width:100%;padding:8px 12px;border:1px solid #DFE6E4;border-radius:6px;font-size:13px;">
            </div>
            
            <!-- Filter buttons -->
            <div style="display:flex;gap:4px;margin-bottom:10px;">
              <button type="button" class="finance-filter-btn active" data-filter="all" style="flex:1;padding:6px 8px;background:#DFE6E4;border:none;border-radius:4px;cursor:pointer;font-size:11px;font-weight:600;">Всички</button>
              <button type="button" class="finance-filter-btn" data-filter="nhif" style="flex:1;padding:6px 8px;background:#EEF2F1;border:none;border-radius:4px;cursor:pointer;font-size:11px;">🏥 НЗОК</button>
              <button type="button" class="finance-filter-btn" data-filter="patient" style="flex:1;padding:6px 8px;background:#EEF2F1;border:none;border-radius:4px;cursor:pointer;font-size:11px;">💎 Доплащане</button>
            </div>
            
            <div class="finance-day-summary">
              <div class="finance-mini-stat income">
                <span class="label">Приходи:</span>
                <span class="value" id="day-income">0.00 €</span>
              </div>
              <div class="finance-mini-stat expense">
                <span class="label">Разходи:</span>
                <span class="value" id="day-expense">0.00 €</span>
              </div>
              <div class="finance-mini-stat total">
                <span class="label">Баланс:</span>
                <span class="value" id="day-balance">0.00 €</span>
              </div>
            </div>
            <div id="day-finance-list" class="finance-day-list">
              <p class="text-muted">Няма записи</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Income Modal with NHIF services + Custom entry -->
      <div id="income-modal" class="modal" hidden>
        <div class="modal__backdrop"></div>
        <div class="modal__content modal__content--wide">
          <h2>💰 Добави приход</h2>
          
          <!-- Patient Name Display (from appointment) or Input (manual) -->
          <div id="income-patient-display" style="background:linear-gradient(135deg,#D8EEEA,#e0e7ff);border:2px solid #16837A;border-radius:10px;padding:12px;margin-bottom:12px;display:none;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:24px;">👤</span>
              <div>
                <div id="income-patient-name" style="font-weight:700;font-size:16px;color:#0A4543;"></div>
                <div id="income-patient-phone" style="font-size:12px;color:#6b7280;"></div>
              </div>
            </div>
          </div>
          
          <div id="income-patient-input-group" class="form-group" style="margin-bottom:12px;">
            <label style="font-weight:600;">👤 Име на пациент</label>
            <div class="name-autocomplete">
              <input type="text" id="income-patient-input" name="patientNameInput" placeholder="Въведете име на пациент..." autocomplete="off" style="width:100%;padding:10px 12px;border:2px solid #DFE6E4;border-radius:8px;font-size:14px;">
              <div class="name-autocomplete__list" id="income-name-suggestions" hidden></div>
            </div>
          </div>
          
          <!-- Tabs for NHIF / Custom -->
          <div class="income-tabs" style="display:flex;gap:4px;margin-bottom:12px;">
            <button type="button" class="income-tab active" data-tab="nhif" style="flex:1;padding:10px 16px;background:#0E6B66;border:2px solid #0E6B66;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;color:white;">🏥 НЗОК услуга</button>
            <button type="button" class="income-tab" data-tab="custom" style="flex:1;padding:10px 16px;background:#EEF2F1;border:2px solid #DFE6E4;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;color:#5F6E6B;">✏️ Ръчно въвеждане</button>
          </div>
          
          <form id="income-form">
            <!-- NHIF Tab Content -->
            <div id="nhif-tab" class="income-tab-content active">
              <div class="form-group">
                <label>Възрастова група</label>
                <div class="age-toggle" style="display:flex;gap:4px;">
                  <button type="button" class="age-btn active" data-age="under18" style="flex:1;padding:8px 12px;background:#D8EEEA;border:2px solid #0E6B66;border-radius:6px;cursor:pointer;font-size:14px;font-weight:600;color:#0E6B66;">Под 18 г.</button>
                  <button type="button" class="age-btn" data-age="over18" style="flex:1;padding:8px 12px;background:#EEF2F1;border:2px solid #DFE6E4;border-radius:6px;cursor:pointer;font-size:14px;font-weight:600;color:#5F6E6B;">Над 18 г.</button>
                </div>
              </div>
              
              <div class="form-group">
                <label>НЗОК Услуги <small>(изберете една или повече)</small></label>
                <input type="search" id="nhif-services-filter" class="nhif-filter" placeholder="🔍 Код или име (напр. 301, екстракция)..." autocomplete="off">
                <div id="nhif-recent-services" class="quick-chips"></div>
                <div id="nhif-services-container" class="nhif-services-list">
                  <p class="text-muted">Зареждане на услуги...</p>
                </div>
              </div>
              
              <div style="background:#f0fdf4;border:2px solid #2E9D6A;border-radius:8px;padding:12px;margin:12px 0;">
                <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;color:#465451;">
                  <span>НЗОК плаща:</span>
                  <strong id="nhif-fund-price" style="color:#374151;">0.00 €</strong>
                </div>
                <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;color:#465451;border-bottom:1px dashed #C5D0CD;">
                  <span>Пациент доплаща (НЗОК):</span>
                  <strong id="nhif-patient-price" style="color:#374151;">0.00 €</strong>
                </div>
                
                <!-- Допълнително доплащане - ръчно въвеждане -->
                <div style="margin-top:10px;padding-top:10px;border-top:1px solid #d1fae5;">
                  <div style="font-size:12px;color:#059669;font-weight:600;margin-bottom:6px;">➕ Допълнително доплащане:</div>
                  <div style="display:flex;gap:8px;margin-bottom:6px;">
                    <input type="number" id="extra-patient-pay" name="extraPatientPay" step="0.01" min="0" placeholder="0.00" style="width:90px;padding:6px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;">
                    <span style="color:#6b7280;font-size:13px;line-height:32px;">€</span>
                  </div>
                  <input type="text" id="extra-patient-desc" name="extraPatientDesc" placeholder="Какво е доплатено..." style="width:100%;padding:6px 10px;border:1px solid #d1d5db;border-radius:6px;font-size:12px;">
                </div>
                
                <div style="display:flex;justify-content:space-between;padding:8px 0 0;font-size:16px;font-weight:700;color:#2E9D6A;margin-top:8px;border-top:2px solid #2E9D6A;">
                  <span>Общо:</span>
                  <strong id="nhif-total-price" style="font-size:18px;">0.00 €</strong>
                </div>
              </div>
            </div>
            
            <!-- Custom Tab Content -->
            <div id="custom-tab" class="income-tab-content" hidden>
              <div class="form-group">
                <label>Сума (€)</label>
                <input type="number" name="customAmount" step="0.01" min="0" placeholder="0.00">
              </div>
              <div class="form-group">
                <label>Описание</label>
                <input type="text" name="customDescription" placeholder="Процедура, услуга...">
              </div>
            </div>
            
            <!-- Service Category Dropdown -->
            <div class="form-group">
              <label>📁 Категория услуга</label>
              <select name="serviceCategory" style="width:100%;padding:10px 12px;border:2px solid #DFE6E4;border-radius:8px;font-size:14px;cursor:pointer;">
                <option value="">-- Изберете категория --</option>
                <option value="Прегледи">🔍 Прегледи</option>
                <option value="Терапия">💊 Терапия</option>
                <option value="Протетика">🦷 Протетика</option>
                <option value="Ортодонтия">📐 Ортодонтия</option>
                <option value="Пародонтология">🩺 Пародонтология</option>
                <option value="Деца Терапия">👶 Деца Терапия</option>
                <option value="Деца Ортодонтия">👶 Деца Ортодонтия</option>
              </select>
            </div>
            
            <!-- Common fields -->
            <div class="form-group">
              <label>Плащане</label>
              <div class="payment-toggle" style="display:flex;gap:4px;">
                <button type="button" class="payment-btn active" data-method="cash" style="flex:1;padding:8px 12px;background:#DDF3E7;border:2px solid #2E9D6A;border-radius:6px;cursor:pointer;font-size:14px;font-weight:600;color:#2E9D6A;">💵 В брой</button>
                <button type="button" class="payment-btn" data-method="bank" style="flex:1;padding:8px 12px;background:#EEF2F1;border:2px solid #DFE6E4;border-radius:6px;cursor:pointer;font-size:14px;font-weight:600;color:#5F6E6B;">🏦 По банков път</button>
              </div>
            </div>
            
            <!-- Remaining Payment - Expandable -->
            <div class="form-group">
              <button type="button" id="toggle-remaining-payment" onclick="App.toggleRemainingPayment()" style="display:flex;align-items:center;gap:6px;background:none;border:1px dashed #8E9C99;border-radius:6px;padding:8px 12px;cursor:pointer;font-size:13px;color:#5F6E6B;width:100%;justify-content:center;">
                <span id="remaining-payment-icon">➕</span> Остатък за доплащане
              </button>
              <div id="remaining-payment-section" style="display:none;margin-top:8px;padding:10px;background:#FBF0D9;border:1px solid #D98A1C;border-radius:8px;">
                <label style="font-size:12px;color:#92400e;font-weight:600;">💳 Остава пациентът да доплати:</label>
                <div style="display:flex;gap:8px;margin-top:6px;">
                  <input type="number" name="remainingPayment" step="0.01" min="0" placeholder="0.00" style="flex:1;padding:8px 10px;border:1px solid #E8A93A;border-radius:6px;font-size:14px;">
                  <span style="color:#92400e;font-size:14px;line-height:36px;font-weight:600;">€</span>
                </div>
              </div>
            </div>
            
            <input type="hidden" name="incomeType" value="nhif">
            <input type="hidden" name="paymentMethod" value="cash">
            <input type="hidden" name="ageGroup" value="under18">
            <input type="hidden" name="eventId" value="">
            <input type="hidden" name="patientName" value="">
            <input type="hidden" name="date" value="${today}">
            
            <div class="form-actions">
              <button type="button" class="btn btn--secondary" onclick="App.closeModal('income-modal')">Отказ</button>
              <button type="submit" class="btn btn--success" id="income-submit-btn">💾 Запази</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Expense Modal with cash/bank toggle -->
      <div id="expense-modal" class="modal" hidden>
        <div class="modal__backdrop"></div>
        <div class="modal__content">
          <h2>💸 Добави разход</h2>
          <form id="expense-form">
            <div class="form-group">
              <label>Контрагент / Доставчик</label>
              <input type="text" name="vendorName" placeholder="Име на фирма или лице..." required>
            </div>
            <div class="form-group">
              <label>Сума (€)</label>
              <input type="number" name="amount" step="0.01" min="0" required>
            </div>
            <div class="form-group">
              <label>Описание</label>
              <input type="text" name="description" placeholder="Материали, фактура, куриер...">
            </div>
            <div class="form-group">
              <label>Категория</label>
              <select name="category">
                <option value="materials">🧪 Материали</option>
                <option value="lab">🔬 Лаборатория</option>
                <option value="utilities">💡 Комунални</option>
                <option value="rent">🏢 Наем</option>
                <option value="salary">👤 Заплати</option>
                <option value="training">🎓 Обучения</option>
                <option value="other">📦 Друго</option>
              </select>
            </div>
            <div class="form-group">
              <label>Плащане</label>
              <div class="payment-toggle" style="display:flex;gap:4px;">
                <button type="button" class="expense-payment-btn active" data-method="cash" style="flex:1;padding:10px 12px;background:#FBE4E2;border:2px solid #D64545;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;color:#D64545;">💵 В брой</button>
                <button type="button" class="expense-payment-btn" data-method="bank" style="flex:1;padding:10px 12px;background:#EEF2F1;border:2px solid #DFE6E4;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;color:#5F6E6B;">🏦 По банков път</button>
              </div>
            </div>
            <input type="hidden" name="paymentMethod" value="cash">
            <input type="hidden" name="date" value="${today}">
            <div class="form-actions">
              <button type="button" class="btn btn--secondary" onclick="App.closeModal('expense-modal')">Отказ</button>
              <button type="submit" class="btn btn--danger" id="expense-submit-btn">💾 Запази</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Payment Modal (for clicking on appointment) - kept for backwards compatibility -->
      <div id="payment-modal" class="modal" hidden>
        <div class="modal__backdrop"></div>
        <div class="modal__content">
          <h2>💳 Запиши плащане</h2>
          <div id="payment-patient-info"></div>
          <form id="payment-form">
            <div class="form-group">
              <label>Сума (лв.)</label>
              <input type="number" name="amount" step="0.01" min="0" required autofocus>
            </div>
            <div class="form-group">
              <label>Плащане</label>
              <select name="paymentMethod">
                <option value="cash">В брой</option>
                <option value="card">С карта</option>
              </select>
            </div>
            <div class="form-group">
              <label>Бележка</label>
              <input type="text" name="note" placeholder="Допълнителна информация...">
            </div>
            <input type="hidden" name="appointmentId" value="">
            <input type="hidden" name="patientName" value="">
            <input type="hidden" name="date" value="${today}">
            <div class="form-actions">
              <button type="button" class="btn btn--secondary" onclick="App.closeModal('payment-modal')">Отказ</button>
              <button type="submit" class="btn btn--success">Запиши плащане</button>
            </div>
          </form>
        </div>
      </div>
    `;

    this.setupLogout();
    this.setupAdminNav();
    this.setupWorkdayListeners();

    // Debts do not depend on the day - load them once per page
    this.debtRecords = null;
    this.loadDebtPatients();
    this.selectWorkdayDate(startDate);

    await this.loadNHIFPrices();

    // Deep link from the calendar ("💰 Приход" on an appointment)
    if (query.income) {
      this.openIncomeModal(query.event || '', query.name || '', query.phone || '');
      history.replaceState(null, '', `#/admin/workday?date=${startDate}`);
    }
  },

  /**
   * Select a day on the workday page: mini calendar, patients, finances
   */
  selectWorkdayDate(date) {
    this.selectedDate = date;
    const [y, m] = date.split('-').map(Number);
    const calendarEl = document.getElementById('admin-calendar');
    if (calendarEl) this.renderAdminCalendarMonth(calendarEl, y, m - 1);
    document.querySelectorAll('#income-form input[name="date"], #expense-form input[name="date"]').forEach(el => { el.value = date; });
    this.loadWorkdayAppointments(date);
    this.loadWorkdayFinance(date);
  },

  /**
   * Move the workday page to the previous/next working day
   */
  shiftWorkdayDate(direction) {
    const [y, m, d] = (this.selectedDate || Utils.today()).split('-').map(Number);
    const next = new Date(y, m - 1, d);
    do {
      next.setDate(next.getDate() + direction);
    } while (next.getDay() === 0 || next.getDay() === 6);
    const pad = n => String(n).padStart(2, '0');
    this.selectWorkdayDate(`${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`);
  },

  // NHIF prices cache
  nhifPrices: {},

  /**
   * Load NHIF prices from API
   */
  async loadNHIFPrices() {
    try {
      const response = await API.getNHIFPrices();
      if (response.success && response.data) {
        // Transform array to object keyed by ID (not code!) for easy lookup
        const prices = response.data.prices || response.data || [];
        if (Array.isArray(prices)) {
          this.nhifPrices = {};
          prices.forEach(p => {
            // Use ID as key since codes can be duplicated (e.g. 101 for both under18 and over18)
            const key = p.id || `${p.code}_${p.priceUnder18 > 0 ? 'u18' : 'o18'}`;
            this.nhifPrices[key] = {
              id: p.id || key,
              code: p.code,
              name: p.name,
              priceUnder18: parseFloat(p.priceUnder18) || 0,
              priceOver18: parseFloat(p.priceOver18) || 0,
              patientPayUnder18: parseFloat(p.patientPayUnder18) || 0,
              patientPayOver18: parseFloat(p.patientPayOver18) || 0,
              category: p.category
            };
          });
        } else if (prices && typeof prices === 'object' && Object.values(prices).every(v => v && v.code)) {
          this.nhifPrices = prices;
        }
        console.log('NHIF prices loaded:', Object.keys(this.nhifPrices).length);
      }
    } catch (error) {
      console.log('NHIF prices load error:', error);
    }
    
    // Always set fallback prices from import-nhif-prices.js (in EUR) - Актуализирано 2026
    if (!this.nhifPrices || Object.keys(this.nhifPrices).length === 0) {
      this.nhifPrices = {
        // ДО 18 ГОДИНИ
        '101_u18': { code: '101', name: 'Обстоен преглед със снемане на орален статус (до 18г.)', priceUnder18: 22.00, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Преглед' },
        '301_u18': { code: '301', name: 'Обтурация с химичен композит (до 18г.)', priceUnder18: 45.67, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Лечение' },
        '508': { code: '508', name: 'Екстракция на временен зъб с анестезия', priceUnder18: 18.35, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Хирургия' },
        '509_u18': { code: '509', name: 'Екстракция на постоянен зъб с анестезия (до 18г.)', priceUnder18: 45.67, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Хирургия' },
        '332': { code: '332', name: 'Лечение на пулпит или периодонтит на временен зъб', priceUnder18: 24.58, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Ендодонтия' },
        '333': { code: '333', name: 'Лечение на пулпит или периодонтит на постоянен зъб', priceUnder18: 79.27, priceOver18: 0, patientPayUnder18: 0, patientPayOver18: 0, category: 'Ендодонтия' },
        // НАД 18 ГОДИНИ
        '101_o18': { code: '101', name: 'Обстоен преглед със снемане на орален статус (над 18г.)', priceUnder18: 0, priceOver18: 22.00, patientPayUnder18: 0, patientPayOver18: 0, category: 'Преглед' },
        '301_o18': { code: '301', name: 'Обтурация с химичен композит (над 18г.)', priceUnder18: 0, priceOver18: 43.63, patientPayUnder18: 0, patientPayOver18: 0, category: 'Лечение' },
        '509_o18': { code: '509', name: 'Екстракция на постоянен зъб с анестезия (над 18г.)', priceUnder18: 0, priceOver18: 43.63, patientPayUnder18: 0, patientPayOver18: 0, category: 'Хирургия' },
        '832': { code: '832', name: 'Горна цяла протеза', priceUnder18: 0, priceOver18: 146.88, patientPayUnder18: 0, patientPayOver18: 0, category: 'Протетика' },
        '833': { code: '833', name: 'Долна цяла протеза', priceUnder18: 0, priceOver18: 146.88, patientPayUnder18: 0, patientPayOver18: 0, category: 'Протетика' }
      };
      // Checkbox values and price lookups use the id - give fallback rows one
      Object.entries(this.nhifPrices).forEach(([key, p]) => { p.id = key; });
      console.log('Using fallback NHIF prices (2026)');
    }
    
    // Populate NHIF services checkboxes
    this.populateNHIFServices();
  },

  /**
   * Populate NHIF services as checkboxes with quantity counters (supports multiple selection)
   * Filters by age group - only shows services with non-zero price for that group
   */
  populateNHIFServices(ageGroup = 'under18') {
    const container = document.getElementById('nhif-services-container');
    if (!container) return;
    
    // Style the container
    container.style.cssText = 'max-height:200px;overflow-y:auto;border:1px solid #DFE6E4;border-radius:6px;background:white;';
    
    // Filter by age group - only show services with price > 0 for selected group
    const filteredPrices = Object.values(this.nhifPrices).filter(p => {
      if (ageGroup === 'under18') {
        return p.priceUnder18 > 0;
      } else {
        return p.priceOver18 > 0;
      }
    });
    
    // Group by category
    const byCategory = {};
    filteredPrices.forEach(p => {
      const cat = p.category || 'Други';
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(p);
    });
    
    let html = '';
    Object.entries(byCategory).forEach(([category, services]) => {
      html += `<div class="nhif-category" style="margin:0;"><div style="background:#0E6B66;color:white;padding:4px 8px;font-size:11px;font-weight:700;text-transform:uppercase;position:sticky;top:0;">${category}</div>`;
      services.forEach(s => {
        const price = ageGroup === 'under18' ? s.priceUnder18 : s.priceOver18;
        html += `
          <label style="display:flex;align-items:center;gap:8px;padding:6px 8px;cursor:pointer;border-bottom:1px solid #EEF2F1;" data-service-id="${s.id || s.code}">
            <input type="checkbox" name="nhifServices" value="${s.id || s.code}" data-name="${Utils.escapeHtml(s.name)}" data-price="${price}" data-code="${s.code}" style="width:16px;height:16px;accent-color:#2E9D6A;">
            <span style="background:#EEF2F1;color:#465451;padding:2px 6px;border-radius:3px;font-size:11px;font-weight:700;min-width:32px;text-align:center;">${s.code}</span>
            <span style="font-size:12px;color:#374151;line-height:1.2;flex:1;">${s.name}</span>
            <div class="qty-controls" style="display:none;align-items:center;gap:2px;margin-right:4px;">
              <button type="button" class="qty-btn qty-minus" style="width:20px;height:20px;border:1px solid #d1d5db;background:#f9fafb;border-radius:3px;cursor:pointer;font-size:12px;line-height:1;">−</button>
              <span class="qty-value" style="min-width:16px;text-align:center;font-size:12px;font-weight:600;color:#374151;">1</span>
              <button type="button" class="qty-btn qty-plus" style="width:20px;height:20px;border:1px solid #d1d5db;background:#f9fafb;border-radius:3px;cursor:pointer;font-size:12px;line-height:1;">+</button>
            </div>
            <span style="font-size:11px;color:#2E9D6A;font-weight:600;">${price.toFixed(2)}€</span>
          </label>
        `;
      });
      html += '</div>';
    });
    
    container.innerHTML = html;
    this.renderRecentNHIFChips(ageGroup);
    this.applyNHIFFilter();
    
    // Add change listeners for checkboxes
    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const label = e.target.closest('label');
        const qtyControls = label.querySelector('.qty-controls');
        const qtyValue = label.querySelector('.qty-value');
        
        if (e.target.checked) {
          qtyControls.style.display = 'flex';
          qtyValue.textContent = '1';
        } else {
          qtyControls.style.display = 'none';
          qtyValue.textContent = '1';
        }
        
        this.syncRecentNHIFChips();
        this.updateNHIFPriceDisplay();
      });
    });
    
    // Add quantity button listeners
    container.querySelectorAll('.qty-minus').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const label = e.target.closest('label');
        const qtyValue = label.querySelector('.qty-value');
        let qty = parseInt(qtyValue.textContent) || 1;
        if (qty > 1) {
          qtyValue.textContent = qty - 1;
          this.updateNHIFPriceDisplay();
        }
      });
    });
    
    container.querySelectorAll('.qty-plus').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const label = e.target.closest('label');
        const qtyValue = label.querySelector('.qty-value');
        let qty = parseInt(qtyValue.textContent) || 1;
        if (qty < 10) { // Max 10 per procedure
          qtyValue.textContent = qty + 1;
          this.updateNHIFPriceDisplay();
        }
      });
    });
    
    // Add listener for extra patient pay input
    document.getElementById('extra-patient-pay')?.addEventListener('input', () => this.updateNHIFPriceDisplay());
  },

  /**
   * Setup workday page event listeners
   */
  setupWorkdayListeners() {
    // Income button - opens modal in NHIF tab
    document.getElementById('add-income-btn')?.addEventListener('click', () => {
      this.openIncomeModal();
    });

    // Expense button
    document.getElementById('add-expense-btn')?.addEventListener('click', () => {
      document.getElementById('expense-modal').hidden = false;
      document.querySelector('#expense-form input[name="amount"]').focus();
    });

    // Modal backdrops
    document.querySelectorAll('.modal__backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', () => {
        backdrop.closest('.modal').hidden = true;
      });
    });

    // Income tabs
    document.querySelectorAll('.income-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        const tabName = e.target.dataset.tab;
        // Update styles
        document.querySelectorAll('.income-tab').forEach(t => {
          if (t.dataset.tab === tabName) {
            t.style.background = '#0E6B66';
            t.style.borderColor = '#0E6B66';
            t.style.color = 'white';
          } else {
            t.style.background = '#EEF2F1';
            t.style.borderColor = '#DFE6E4';
            t.style.color = '#5F6E6B';
          }
        });
        this.switchIncomeTab(tabName);
      });
    });

    // Age group toggle
    document.querySelectorAll('.age-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setIncomeAgeGroup(btn.dataset.age);
        // Repopulate services for selected age group
        this.populateNHIFServices(btn.dataset.age);
        this.updateNHIFPriceDisplay();
      });
    });

    // Payment method toggle (income)
    document.querySelectorAll('.payment-btn').forEach(btn => {
      btn.addEventListener('click', () => this.setIncomePaymentMethod(btn.dataset.method));
    });

    // Workday day navigation
    document.getElementById('workday-prev-day')?.addEventListener('click', () => this.shiftWorkdayDate(-1));
    document.getElementById('workday-next-day')?.addEventListener('click', () => this.shiftWorkdayDate(1));
    document.getElementById('workday-today')?.addEventListener('click', () => this.selectWorkdayDate(Utils.today()));

    // Filter the long NHIF list by code or name
    document.getElementById('nhif-services-filter')?.addEventListener('input', () => this.applyNHIFFilter());

    // Patient name suggestions in the income form (manual entry)
    this.setupIncomeNameAutocomplete();

    // Payment method toggle (expense)
    document.querySelectorAll('.expense-payment-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.expense-payment-btn').forEach(b => {
          b.classList.remove('active');
          b.style.background = '#EEF2F1';
          b.style.borderColor = '#DFE6E4';
          b.style.color = '#5F6E6B';
        });
        e.target.classList.add('active');
        e.target.style.background = '#FBE4E2';
        e.target.style.borderColor = '#D64545';
        e.target.style.color = '#D64545';
        document.querySelector('#expense-form input[name="paymentMethod"]').value = e.target.dataset.method;
      });
    });

    // Income form
    document.getElementById('income-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleIncomeSubmit(e.target);
    });

    // Expense form
    document.getElementById('expense-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleExpenseSubmit(e.target);
    });

    // Payment form (legacy)
    document.getElementById('payment-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handlePaymentSubmit(e.target);
    });
  },

  /**
   * Open income modal (general or for specific patient)
   */
  openIncomeModal(eventId = '', patientName = '', patientPhone = '') {
    const modal = document.getElementById('income-modal');
    const patientDisplay = document.getElementById('income-patient-display');
    const patientInputGroup = document.getElementById('income-patient-input-group');
    const patientInput = document.getElementById('income-patient-input');
    const form = document.getElementById('income-form');
    if (!modal || !form) return;
    
    // Show patient display (from appointment) or input field (manual entry)
    if (patientName) {
      // From appointment - show patient info, hide input
      document.getElementById('income-patient-name').textContent = patientName;
      document.getElementById('income-patient-phone').textContent = patientPhone || '';
      patientDisplay.style.display = 'block';
      patientInputGroup.style.display = 'none';
      patientInput.value = patientName;
      form.querySelector('input[name="eventId"]').value = eventId;
    } else {
      // Manual entry - show input, hide display
      patientDisplay.style.display = 'none';
      patientInputGroup.style.display = 'block';
      patientInput.value = '';
      form.querySelector('input[name="eventId"]').value = '';
    }
    
    // Reset to NHIF tab
    this.switchIncomeTab('nhif');
    
    // Reset form fields
    const customAmountEl = form.querySelector('input[name="customAmount"]');
    const customDescEl = form.querySelector('input[name="customDescription"]');
    if (customAmountEl) customAmountEl.value = '';
    if (customDescEl) customDescEl.value = '';
    const categoryEl = form.querySelector('select[name="serviceCategory"]');
    if (categoryEl) categoryEl.value = '';
    
    // Reset extra patient pay
    const extraPayEl = document.getElementById('extra-patient-pay');
    const extraDescEl = document.getElementById('extra-patient-desc');
    if (extraPayEl) extraPayEl.value = '';
    if (extraDescEl) extraDescEl.value = '';
    const filterEl = document.getElementById('nhif-services-filter');
    if (filterEl) filterEl.value = '';
    
    // Age group: the one used last time for this patient, else the last used
    // one overall (the doctor no longer re-clicks "Над 18" for every adult)
    const ageGroup = this.getRememberedAgeGroup(patientName);
    this.setIncomeAgeGroup(ageGroup);
    this.populateNHIFServices(ageGroup);
    
    this.setIncomePaymentMethod('cash');
    
    this.updateNHIFPriceDisplay();
    
    modal.hidden = false;
    if (!patientName) patientInput.focus();
  },

  /**
   * Age group memory: per patient (by name) and last used overall
   */
  getRememberedAgeGroup(patientName = '') {
    const valid = v => (v === 'under18' || v === 'over18') ? v : null;
    const key = String(patientName).trim().toLowerCase();
    const perPatient = Utils.storage.get('rodopi_patient_age_groups', {});
    return valid(key && perPatient[key]) || valid(Utils.storage.get('rodopi_last_age_group')) || 'under18';
  },

  rememberAgeGroup(patientName, ageGroup) {
    Utils.storage.set('rodopi_last_age_group', ageGroup);
    const key = String(patientName).trim().toLowerCase();
    if (!key) return;
    const perPatient = Utils.storage.get('rodopi_patient_age_groups', {});
    perPatient[key] = ageGroup;
    Utils.storage.set('rodopi_patient_age_groups', perPatient);
  },

  /**
   * Set the age group toggle (classes, inline colors and hidden field together)
   */
  setIncomeAgeGroup(ageGroup) {
    document.querySelectorAll('.age-btn').forEach(b => {
      const active = b.dataset.age === ageGroup;
      b.classList.toggle('active', active);
      b.style.background = active ? '#D8EEEA' : '#EEF2F1';
      b.style.borderColor = active ? '#0E6B66' : '#DFE6E4';
      b.style.color = active ? '#0E6B66' : '#5F6E6B';
    });
    const input = document.querySelector('#income-form input[name="ageGroup"]');
    if (input) input.value = ageGroup;
  },

  /**
   * Set the income cash/bank toggle (classes, inline colors and hidden field)
   */
  setIncomePaymentMethod(method) {
    document.querySelectorAll('.payment-btn').forEach(b => {
      const active = b.dataset.method === method;
      b.classList.toggle('active', active);
      b.style.background = active ? '#DDF3E7' : '#EEF2F1';
      b.style.borderColor = active ? '#2E9D6A' : '#DFE6E4';
      b.style.color = active ? '#2E9D6A' : '#5F6E6B';
    });
    const input = document.querySelector('#income-form input[name="paymentMethod"]');
    if (input) input.value = method;
  },

  /**
   * Set the expense cash/bank toggle
   */
  setExpensePaymentMethod(method) {
    document.querySelectorAll('.expense-payment-btn').forEach(b => {
      const active = b.dataset.method === method;
      b.classList.toggle('active', active);
      b.style.background = active ? '#FBE4E2' : '#EEF2F1';
      b.style.borderColor = active ? '#D64545' : '#DFE6E4';
      b.style.color = active ? '#D64545' : '#5F6E6B';
    });
    const input = document.querySelector('#expense-form input[name="paymentMethod"]');
    if (input) input.value = method;
  },

  /**
   * Hide NHIF services that do not match the filter (code or name)
   */
  applyNHIFFilter() {
    const q = (document.getElementById('nhif-services-filter')?.value || '').trim().toLowerCase();
    const container = document.getElementById('nhif-services-container');
    if (!container) return;
    container.querySelectorAll('.nhif-category').forEach(group => {
      let visible = 0;
      group.querySelectorAll('label[data-service-id]').forEach(label => {
        const cb = label.querySelector('input[type="checkbox"]');
        const text = `${cb.dataset.code} ${cb.dataset.name}`.toLowerCase();
        // Keep already ticked services visible so the selection is never hidden
        const show = !q || cb.checked || text.includes(q);
        label.style.display = show ? 'flex' : 'none';
        if (show) visible++;
      });
      group.style.display = visible ? '' : 'none';
    });
  },

  /**
   * Most used NHIF services (per age group) as one-tap chips above the list
   */
  renderRecentNHIFChips(ageGroup) {
    const box = document.getElementById('nhif-recent-services');
    if (!box) return;
    const usage = Utils.storage.get('rodopi_nhif_usage', {})[ageGroup] || {};
    const top = Object.entries(usage)
      .filter(([id]) => this.nhifPrices[id])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    if (!top.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<span class="quick-chips__label">Често:</span>' + top.map(([id]) => {
      const p = this.nhifPrices[id];
      const short = p.name.length > 28 ? p.name.slice(0, 26) + '…' : p.name;
      return `<button type="button" class="quick-chip" data-service="${Utils.escapeHtml(id)}" title="${Utils.escapeHtml(p.name)}"><b>${Utils.escapeHtml(p.code)}</b> ${Utils.escapeHtml(short)}</button>`;
    }).join('');
    box.querySelectorAll('.quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const cb = [...document.querySelectorAll('#nhif-services-container input[type="checkbox"]')]
          .find(c => c.value === chip.dataset.service);
        if (!cb) return;
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change'));
      });
    });
    this.syncRecentNHIFChips();
  },

  syncRecentNHIFChips() {
    const checked = new Set([...document.querySelectorAll('#nhif-services-container input[type="checkbox"]:checked')].map(c => c.value));
    document.querySelectorAll('#nhif-recent-services .quick-chip').forEach(chip => {
      chip.classList.toggle('active', checked.has(chip.dataset.service));
    });
  },

  rememberNHIFUsage(ageGroup, serviceIds) {
    const usage = Utils.storage.get('rodopi_nhif_usage', {});
    usage[ageGroup] = usage[ageGroup] || {};
    serviceIds.forEach(id => { usage[ageGroup][id] = (usage[ageGroup][id] || 0) + 1; });
    Utils.storage.set('rodopi_nhif_usage', usage);
  },

  /**
   * Patient name suggestions while typing in the income form
   */
  setupIncomeNameAutocomplete() {
    const input = document.getElementById('income-patient-input');
    const box = document.getElementById('income-name-suggestions');
    if (!input || !box) return;
    let timer = null;
    let seq = 0;
    const hide = () => { box.hidden = true; box.innerHTML = ''; };

    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { hide(); return; }
      timer = setTimeout(async () => {
        const mySeq = ++seq;
        const res = await API.searchPatients(q);
        if (mySeq !== seq) return;
        const patients = ((res?.data || res || {}).patients || []).slice(0, 6);
        if (!patients.length) { hide(); return; }
        box.innerHTML = '';
        patients.forEach(p => {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'name-autocomplete__item';
          const nm = document.createElement('span');
          nm.className = 'name-autocomplete__name';
          nm.textContent = p.name || '';
          const ph = document.createElement('span');
          ph.className = 'name-autocomplete__phone';
          ph.textContent = p.phone || '';
          item.append(nm, ph);
          item.addEventListener('mousedown', (e) => {
            e.preventDefault();
            input.value = p.name || '';
            hide();
            // Apply the age group remembered for this patient
            const age = this.getRememberedAgeGroup(input.value);
            if (age !== document.querySelector('#income-form input[name="ageGroup"]').value) {
              this.setIncomeAgeGroup(age);
              this.populateNHIFServices(age);
              this.updateNHIFPriceDisplay();
            }
          });
          box.appendChild(item);
        });
        box.hidden = false;
      }, 250);
    });
    input.addEventListener('blur', () => setTimeout(hide, 200));
  },

  /**
   * Open income modal for a specific patient (from appointment click)
   */
  openIncomeModalForPatient(eventId, patientName, patientPhone) {
    this.openIncomeModal(eventId, patientName, patientPhone);
  },

  /**
   * Switch between NHIF and Custom income tabs
   */
  switchIncomeTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.income-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    // Show/hide tab content
    document.getElementById('nhif-tab').hidden = tabName !== 'nhif';
    document.getElementById('custom-tab').hidden = tabName !== 'custom';
    
    // Update hidden field
    document.querySelector('#income-form input[name="incomeType"]').value = tabName;
    
    // Focus appropriate field
    if (tabName === 'custom') {
      document.querySelector('#income-form input[name="customAmount"]').focus();
    }
  },

  /**
   * Update NHIF price display based on selected services (multiple) with quantities
   */
  updateNHIFPriceDisplay() {
    const checkboxes = document.querySelectorAll('#nhif-services-container input[type="checkbox"]:checked');
    const ageGroup = document.querySelector('#income-form input[name="ageGroup"]').value;
    
    const fundPriceEl = document.getElementById('nhif-fund-price');
    const patientPriceEl = document.getElementById('nhif-patient-price');
    const totalPriceEl = document.getElementById('nhif-total-price');
    const extraPayEl = document.getElementById('extra-patient-pay');
    
    let totalFund = 0;
    let totalPatient = 0;
    
    checkboxes.forEach(cb => {
      const id = cb.value;
      const priceData = this.nhifPrices[id];
      const label = cb.closest('label');
      const qty = parseInt(label.querySelector('.qty-value')?.textContent) || 1;
      
      if (priceData) {
        if (ageGroup === 'under18') {
          totalFund += (priceData.priceUnder18 || 0) * qty;
          totalPatient += (priceData.patientPayUnder18 || 0) * qty;
        } else {
          totalFund += (priceData.priceOver18 || 0) * qty;
          totalPatient += (priceData.patientPayOver18 || 0) * qty;
        }
      }
    });
    
    // Add extra patient payment if any
    const extraPay = parseFloat(extraPayEl?.value) || 0;
    
    fundPriceEl.textContent = `${totalFund.toFixed(2)} €`;
    patientPriceEl.textContent = `${totalPatient.toFixed(2)} €`;
    totalPriceEl.textContent = `${(totalFund + totalPatient + extraPay).toFixed(2)} €`;
  },

  /**
   * Toggle remaining payment section visibility
   */
  toggleRemainingPayment() {
    const section = document.getElementById('remaining-payment-section');
    const icon = document.getElementById('remaining-payment-icon');
    if (section.style.display === 'none') {
      section.style.display = 'block';
      icon.textContent = '➖';
    } else {
      section.style.display = 'none';
      icon.textContent = '➕';
      // Clear the value when hiding
      section.querySelector('input[name="remainingPayment"]').value = '';
    }
  },

  /**
   * Close a modal by ID
   */
  closeModal(modalId) {
    document.getElementById(modalId).hidden = true;
    // Reset remaining payment section when closing
    const remainingSection = document.getElementById('remaining-payment-section');
    if (remainingSection) {
      remainingSection.style.display = 'none';
      document.getElementById('remaining-payment-icon').textContent = '➕';
    }
  },

  /**
   * Handle income form submission (NHIF or Custom)
   * Creates separate records for each procedure
   */
  async handleIncomeSubmit(form) {
    const formData = new FormData(form);
    const incomeType = formData.get('incomeType'); // 'nhif' or 'custom'
    const ageGroup = formData.get('ageGroup');
    const paymentMethod = formData.get('paymentMethod');
    const eventId = formData.get('eventId');
    
    // Get patient name from input field
    const patientName = document.getElementById('income-patient-input')?.value?.trim() || '';
    
    if (!patientName) {
      Utils.showToast('Моля въведете име на пациент', 'warning');
      document.getElementById('income-patient-input')?.focus();
      return;
    }
    
    // Get service category
    const serviceCategory = formData.get('serviceCategory') || '';
    
    // Get remaining payment if any (debt - NOT added to amount, just tracked)
    const remainingPayment = parseFloat(document.querySelector('input[name="remainingPayment"]')?.value) || 0;
    
    const baseData = {
      date: this.selectedDate || Utils.today(),
      type: 'income',
      paymentMethod: paymentMethod,
      eventId: eventId || '',
      patientName: patientName,
      serviceCategory: serviceCategory,
      remainingPayment: 0 // Default to 0, will set on first record only
    };
    
    const recordsToSave = [];
    let isFirstRecord = true; // Track if this is the first record to attach remainingPayment
    
    if (incomeType === 'nhif') {
      // NHIF services selected (multiple) - create separate record for EACH quantity
      const checkboxes = document.querySelectorAll('#nhif-services-container input[type="checkbox"]:checked');
      
      if (checkboxes.length === 0) {
        Utils.showToast('Моля изберете поне една НЗОК услуга', 'warning');
        return;
      }
      
      // Create separate record for each procedure (and each quantity)
      checkboxes.forEach(cb => {
        const id = cb.value;
        const priceData = this.nhifPrices[id];
        const label = cb.closest('label');
        const qty = parseInt(label.querySelector('.qty-value')?.textContent) || 1;
        
        if (priceData) {
          let nhifAmount, patientPay;
          if (ageGroup === 'under18') {
            nhifAmount = priceData.priceUnder18 || 0;
            patientPay = priceData.patientPayUnder18 || 0;
          } else {
            nhifAmount = priceData.priceOver18 || 0;
            patientPay = priceData.patientPayOver18 || 0;
          }
          
          // Create separate record for EACH quantity (not multiplied)
          for (let i = 0; i < qty; i++) {
            const record = {
              ...baseData,
              category: 'nhif',
              procedureCode: priceData.code,
              procedureName: priceData.name,
              nhifAmount: nhifAmount,
              patientAmount: patientPay,
              amount: nhifAmount + patientPay, // amount does NOT include remainingPayment
              description: `${priceData.code} ${priceData.name}`
            };
            
            // Attach remainingPayment only to first record
            if (isFirstRecord && remainingPayment > 0) {
              record.remainingPayment = remainingPayment;
              isFirstRecord = false;
            }
            
            recordsToSave.push(record);
          }
        }
      });
      
      // Add extra patient payment as separate record if any
      const extraPay = parseFloat(document.getElementById('extra-patient-pay')?.value) || 0;
      const extraDesc = document.getElementById('extra-patient-desc')?.value?.trim() || 'Доплащане';
      
      if (extraPay > 0) {
        recordsToSave.push({
          ...baseData,
          category: 'patient_extra',
          procedureCode: '',
          procedureName: extraDesc,
          nhifAmount: 0,
          patientAmount: extraPay,
          amount: extraPay,
          description: `Доплащане: ${extraDesc}`
        });
      }
    } else {
      // Custom entry - single record
      const customAmount = parseFloat(formData.get('customAmount')) || 0;
      const customDescription = formData.get('customDescription')?.trim() || 'Приход';
      
      // Allow 0 amount if there's remaining payment (debt only record)
      if (customAmount < 0) {
        Utils.showToast('Сумата не може да бъде отрицателна', 'warning');
        return;
      }
      
      if (customAmount === 0 && remainingPayment <= 0) {
        Utils.showToast('Моля въведете сума или остатък за доплащане', 'warning');
        return;
      }
      
      recordsToSave.push({
        ...baseData,
        category: 'private',
        procedureCode: '',
        procedureName: customDescription,
        nhifAmount: 0,
        patientAmount: customAmount,
        amount: customAmount, // amount does NOT include remainingPayment
        remainingPayment: remainingPayment, // Attach debt to this single record
        description: customDescription || (remainingPayment > 0 ? 'Остатък за доплащане' : 'Приход')
      });
    }

    // Guard against a double tap creating duplicate records
    const submitBtn = document.getElementById('income-submit-btn');
    if (submitBtn) {
      if (submitBtn.disabled) return;
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Записване...';
    }

    // Save all records to n8n/Google Sheets
    let successCount = 0;
    let errorCount = 0;
    
    for (const record of recordsToSave) {
      try {
        const response = await API.addFinanceRecord(record);
        if (response.success) {
          successCount++;
        } else {
          errorCount++;
          console.error('Finance save error:', response);
        }
      } catch (error) {
        errorCount++;
        console.error('Finance save error:', error);
      }
    }
    
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '💾 Запази';
    }

    // Nothing was saved - keep the form so the doctor does not retype it
    if (successCount === 0) {
      Utils.showToast('Нищо не беше записано. Проверете връзката и опитайте пак.', 'error', 5000);
      return;
    }

    Utils.showToast(`Записани ${successCount} процедури`, 'success');
    if (errorCount > 0) {
      Utils.showToast(`${errorCount} грешки при запис`, 'error', 5000);
    }

    // Remember choices for next time (age group per patient, frequent services)
    this.rememberAgeGroup(patientName, ageGroup);
    if (incomeType === 'nhif') {
      const ids = [...document.querySelectorAll('#nhif-services-container input[type="checkbox"]:checked')].map(cb => cb.value);
      this.rememberNHIFUsage(ageGroup, ids);
    }
    
    this.closeModal('income-modal');
    form.reset();
    document.getElementById('income-patient-input').value = '';
    this.loadWorkdayFinance(this.selectedDate);
  },

  /**
   * Handle expense form submission
   */
  async handleExpenseSubmit(form) {
    const formData = new FormData(form);
    const data = {
      date: this.selectedDate || Utils.today(),
      type: 'expense',
      amount: parseFloat(formData.get('amount')), // Positive amount, type indicates expense
      description: formData.get('description'),
      paymentMethod: formData.get('paymentMethod'),
      category: formData.get('category'),
      patientName: formData.get('vendorName') || '' // Use patientName field for vendor/contractor name
    };

    const submitBtn = document.getElementById('expense-submit-btn');
    if (submitBtn?.disabled) return;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '⏳ Записване...'; }

    // Save to n8n/Google Sheets
    let saved = false;
    try {
      const response = await API.addFinanceRecord(data);
      saved = !!response.success;
      if (!saved) console.error('Finance save error:', response);
    } catch (error) {
      console.error('Finance save error:', error);
    }
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '💾 Запази'; }

    if (!saved) {
      // Keep the form filled in so nothing has to be typed again
      Utils.showToast('Грешка при запис. Опитайте пак.', 'error', 5000);
      return;
    }
    Utils.showToast('Разходът е записан', 'success');
    
    this.closeModal('expense-modal');
    form.reset();
    this.setExpensePaymentMethod('cash');
    
    this.loadWorkdayFinance(this.selectedDate);
  },

  /**
   * Handle payment from appointment (legacy - redirects to income modal)
   */
  async handlePaymentSubmit(form) {
    // This is kept for backwards compatibility
    // New flow uses openIncomeModalForPatient
    const formData = new FormData(form);
    const data = {
      date: this.selectedDate || Utils.today(),
      type: 'income',
      amount: parseFloat(formData.get('amount')),
      description: `Плащане от ${formData.get('patientName')}`,
      paymentMethod: formData.get('paymentMethod'),
      eventId: formData.get('appointmentId'),
      patientName: formData.get('patientName'),
      category: 'private'
    };

    // Save to n8n/Google Sheets
    try {
      const response = await API.addFinanceRecord(data);
      if (response.success) {
        Utils.showToast('Плащането е записано', 'success');
      } else {
        Utils.showToast('Грешка при запис', 'error');
        console.error('Finance save error:', response);
      }
    } catch (error) {
      Utils.showToast('Грешка при запис', 'error');
      console.error('Finance save error:', error);
    }
    
    this.closeModal('payment-modal');
    form.reset();
    this.loadWorkdayFinance(this.selectedDate);
  },

  /**
   * Add finance record to local storage
   */
  addLocalFinanceRecord(data) {
    const key = 'rodopi_finance_records';
    const records = JSON.parse(localStorage.getItem(key) || '[]');
    data.id = Date.now().toString();
    data.createdAt = new Date().toISOString();
    records.push(data);
    localStorage.setItem(key, JSON.stringify(records));
  },

  /**
   * Get local finance records for a date
   */
  getLocalFinanceRecords(date) {
    const key = 'rodopi_finance_records';
    const records = JSON.parse(localStorage.getItem(key) || '[]');
    return records.filter(r => r.date === date);
  },

  /**
   * Load workday appointments for selected date - uses Google Calendar API
   */
  async loadWorkdayAppointments(date) {
    const container = document.getElementById('day-appointments-list');
    const titleEl = document.getElementById('appointments-date-title');
    
    if (titleEl) {
      titleEl.textContent = `Пациенти за ${Utils.formatDateBG(date)}`;
    }
    
    if (!container) return;
    container.innerHTML = '<p class="text-muted">Зареждане...</p>';

    try {
      // Use Calendar API to get events for the day
      // Note: workflow expects 'date' param for day view
      const response = await API.getCalendarEvents({ 
        date: date,
        view: 'day'
      });
      // The doctor already moved to another day - ignore this late answer
      if (date !== this.selectedDate) return;
      
      // API wrapper returns { success, data: { success, events, count } }
      // Extract events from the nested structure
      const data = response.data || {};
      const events = data.events || [];
      
      
      if (response.success && events.length > 0) {
        // Sort by start time
        events.sort((a, b) => {
          const timeA = a.startTime || a.start?.dateTime || '';
          const timeB = b.startTime || b.start?.dateTime || '';
          return timeA.localeCompare(timeB);
        });
        
        let html = '';
        
        events.forEach(event => {
          html += this.renderCalendarAppointment(event, date);
        });
        
        container.innerHTML = html;
        
        // Store events for payment modal
        this.dayEvents = events;
        
      } else {
        container.innerHTML = '<p class="text-muted">Няма записани пациенти</p>';
        this.dayEvents = [];
      }
    } catch (error) {
      console.log('Calendar load error:', error);
      container.innerHTML = '<p class="text-muted">Няма записани пациенти</p>';
      this.dayEvents = [];
    }
    this.markPaidAppointments();
    this.renderDebtList();
  },

  /**
   * Show which of the day's patients already have income recorded, so the
   * doctor sees at a glance who is still to be entered.
   */
  markPaidAppointments() {
    const records = (this.financeRecords || []).filter(r => r.type === 'income');
    const norm = v => String(v || '').replace(/^[^\p{L}]+/u, '').trim().toLowerCase().replace(/\s+/g, ' ');
    document.querySelectorAll('#day-appointments-list .workday-appointment[data-event-id]').forEach(card => {
      const id = card.dataset.eventId;
      const name = norm(card.dataset.patientName);
      const paid = records.filter(r => (r.eventId && r.eventId === id) || (!r.eventId && name && norm(r.patientName) === name));
      const actions = card.querySelector('.appointment-actions');
      if (!actions) return;
      if (paid.length) {
        const sum = paid.reduce((t, r) => t + (parseFloat(r.amount) || 0), 0);
        card.classList.add('workday-appointment--paid');
        actions.innerHTML = `<span class="status-badge status-badge--paid">✓ ${sum.toFixed(2)} €</span><span class="btn btn--sm btn--outline">+ Още</span>`;
      } else {
        card.classList.remove('workday-appointment--paid');
        actions.innerHTML = '<span class="btn btn--sm btn--success">+ Приход</span>';
      }
    });
  },

  /**
   * Render a calendar event as appointment card
   */
  renderCalendarAppointment(event, date) {
    // Extract data from calendar event
    const eventId = event.id || event.eventId;
    const patientName = event.patientName || event.summary || 'Неизвестен';
    const patientPhone = event.patientPhone || event.phone || '';
    const procedure = event.procedure || event.description || '';
    
    // Parse time from event
    let startTime = '';
    let duration = 30;
    
    if (event.startTime) {
      startTime = event.startTime;
    } else if (event.start?.dateTime) {
      startTime = new Date(event.start.dateTime).toTimeString().slice(0, 5);
    }
    
    if (event.duration) {
      duration = event.duration;
    } else if (event.start?.dateTime && event.end?.dateTime) {
      const start = new Date(event.start.dateTime);
      const end = new Date(event.end.dateTime);
      duration = Math.round((end - start) / 60000);
    }
    
    // Check if already paid (has finance record)
    const isPaid = event.isPaid || false;
    
    return `
      <div class="workday-appointment ${isPaid ? 'workday-appointment--paid' : ''}" 
           data-event-id="${eventId}" data-patient-name="${Utils.escapeHtml(patientName)}"
           onclick="App.openIncomeModalForPatient('${eventId}', '${this.escapeHtml(patientName)}', '${patientPhone}')">
        <div class="appointment-time">
          ${startTime}
          <small>${duration}м</small>
        </div>
        <div class="appointment-info">
          <strong>${patientName}</strong>
          ${patientPhone ? `<span class="phone">${patientPhone}</span>` : ''}
          ${procedure ? `<small>📝 ${procedure}</small>` : ''}
        </div>
        <div class="appointment-actions">
          ${isPaid ? '<span class="status-badge status-badge--paid">💰 Платено</span>' : '<span class="btn btn--sm btn--success">+ Приход</span>'}
        </div>
      </div>
    `;
  },

  /**
   * Escape HTML to prevent XSS
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML.replace(/'/g, "\\'");
  },

  /**
   * Render a pending appointment with confirmation buttons
   */
  renderPendingAppointment(apt) {
    return `
      <div class="workday-appointment workday-appointment--pending" data-id="${apt.id}">
        <div class="appointment-time">${Utils.formatTime(apt.startTime)}</div>
        <div class="appointment-info">
          <strong>${apt.patientName}</strong>
          <span class="phone">${apt.patientPhone}</span>
          ${apt.reason ? `<small>📝 ${apt.reason}</small>` : ''}
        </div>
        <div class="appointment-pending-actions">
          <div class="duration-buttons">
            <span class="duration-label">Потвърди:</span>
            <button class="btn btn--sm btn--outline" onclick="App.confirmWithDuration('${apt.id}', 30)">30м</button>
            <button class="btn btn--sm btn--outline" onclick="App.confirmWithDuration('${apt.id}', 45)">45м</button>
            <button class="btn btn--sm btn--outline" onclick="App.confirmWithDuration('${apt.id}', 60)">60м</button>
            <button class="btn btn--sm btn--outline" onclick="App.confirmWithDuration('${apt.id}', 90)">90м</button>
          </div>
          <button class="btn btn--sm btn--danger" onclick="App.cancelAppointment('${apt.id}')">❌</button>
        </div>
      </div>
    `;
  },

  /**
   * Render a confirmed/completed appointment
   */
  renderConfirmedAppointment(apt) {
    const statusClass = apt.status === 'cancelled' ? 'workday-appointment--cancelled' : '';
    return `
      <div class="workday-appointment ${statusClass}" data-id="${apt.id}" onclick="App.openPaymentModal('${apt.id}', '${apt.patientName}', '${apt.patientPhone}')">
        <div class="appointment-time">
          ${Utils.formatTime(apt.startTime)}
          <small>${apt.duration || 30}м</small>
        </div>
        <div class="appointment-info">
          <strong>${apt.patientName}</strong>
          <span class="phone">${apt.patientPhone}</span>
          ${apt.reason ? `<small>${apt.reason}</small>` : ''}
        </div>
        <div class="appointment-actions">
          <span class="status-badge status-badge--${apt.status}">${Utils.getStatusLabel(apt.status)}</span>
          ${apt.status === 'confirmed' ? `<button class="btn btn--sm btn--success" onclick="event.stopPropagation(); App.completeAppointment('${apt.id}')">✓ Завърши</button>` : ''}
        </div>
      </div>
    `;
  },

  /**
   * Setup appointment action event listeners
   */
  setupAppointmentActions() {
    // Already handled via onclick in the HTML
  },

  /**
   * Confirm appointment with specific duration
   */
  async confirmWithDuration(appointmentId, duration) {
    const response = await API.confirmAppointment(appointmentId, duration);
    
    if (response.success) {
      Utils.showToast(`Потвърдено за ${duration} минути`, 'success');
      this.loadWorkdayAppointments(this.selectedDate);
    } else {
      Utils.showToast(response.error || 'Грешка при потвърждение', 'error');
    }
  },

  /**
   * Cancel an appointment
   */
  async cancelAppointment(appointmentId) {
    if (!confirm('Сигурни ли сте, че искате да откажете този час?')) return;
    
    const response = await API.updateAppointmentStatus(appointmentId, 'cancelled');
    
    if (response.success) {
      Utils.showToast('Часът е отказан', 'success');
      this.loadWorkdayAppointments(this.selectedDate);
    } else {
      Utils.showToast('Грешка при отказване', 'error');
    }
  },

  /**
   * Complete an appointment
   */
  async completeAppointment(appointmentId) {
    const response = await API.updateAppointmentStatus(appointmentId, 'completed');
    
    if (response.success) {
      Utils.showToast('Часът е завършен', 'success');
      this.loadWorkdayAppointments(this.selectedDate);
    } else {
      Utils.showToast('Грешка', 'error');
    }
  },

  /**
   * Open payment modal for an appointment
   */
  openPaymentModal(appointmentId, patientName, patientPhone) {
    const modal = document.getElementById('payment-modal');
    const infoEl = document.getElementById('payment-patient-info');
    const form = document.getElementById('payment-form');
    
    infoEl.innerHTML = `
      <div class="patient-info-card">
        <strong>${patientName}</strong>
        <span>${patientPhone}</span>
      </div>
    `;
    
    form.querySelector('[name="appointmentId"]').value = appointmentId;
    form.querySelector('[name="patientName"]').value = patientName;
    form.querySelector('[name="date"]').value = this.selectedDate;
    
    modal.hidden = false;
    form.querySelector('[name="amount"]').focus();
  },

  /**
   * Load workday finance for selected date
   */
  async loadWorkdayFinance(date) {
    const container = document.getElementById('day-finance-list');
    const incomeEl = document.getElementById('day-income');
    const expenseEl = document.getElementById('day-expense');
    const balanceEl = document.getElementById('day-balance');
    
    if (!container) return;
    
    container.innerHTML = '<p class="text-muted">Зареждане...</p>';

    try {
      // Get records from n8n API
      const response = await API.getFinance({ date });
      if (date !== this.selectedDate) return;
      const records = response.data?.records || [];
      
      // Store records for filtering
      this.financeRecords = records;
      
      // Setup search and filter listeners (only once)
      this.setupFinanceFilters();
      
      // Render with current filter
      this.renderFinanceRecords();
      this.markPaidAppointments();
      
    } catch (error) {
      console.error('Finance load error:', error);
      container.innerHTML = '<p class="text-muted">Грешка при зареждане</p>';
      if (incomeEl) incomeEl.textContent = '0.00 €';
      if (expenseEl) expenseEl.textContent = '0.00 €';
      if (balanceEl) balanceEl.textContent = '0.00 €';
    }
  },
  
  /**
   * Setup finance search and filter listeners
   */
  setupFinanceFilters() {
    const searchInput = document.getElementById('finance-search-input');
    const filterBtns = document.querySelectorAll('.finance-filter-btn');
    
    // Remove old listeners by cloning
    if (searchInput && !searchInput.dataset.initialized) {
      searchInput.addEventListener('input', () => this.renderFinanceRecords());
      searchInput.dataset.initialized = 'true';
    }
    
    filterBtns.forEach(btn => {
      if (!btn.dataset.initialized) {
        btn.addEventListener('click', (e) => {
          filterBtns.forEach(b => {
            b.classList.remove('active');
            b.style.background = '#EEF2F1';
          });
          e.target.classList.add('active');
          e.target.style.background = '#DFE6E4';
          this.currentFinanceFilter = e.target.dataset.filter;
          this.renderFinanceRecords();
        });
        btn.dataset.initialized = 'true';
      }
    });
  },
  
  /**
   * Render finance records with search and filter
   */
  renderFinanceRecords() {
    const container = document.getElementById('day-finance-list');
    const incomeEl = document.getElementById('day-income');
    const expenseEl = document.getElementById('day-expense');
    const balanceEl = document.getElementById('day-balance');
    const searchInput = document.getElementById('finance-search-input');
    
    if (!container || !this.financeRecords) return;
    
    const searchTerm = (searchInput?.value || '').toLowerCase().trim();
    const filter = this.currentFinanceFilter || 'all';
    
    // Filter records
    let filteredRecords = this.financeRecords.filter(r => {
      // Search by patient name
      if (searchTerm && !(r.patientName || '').toLowerCase().includes(searchTerm)) {
        return false;
      }
      
      // Filter by category
      if (filter === 'nhif' && r.category !== 'nhif') return false;
      if (filter === 'patient' && r.category !== 'patient_extra' && r.category !== 'private') return false;
      
      return true;
    });
    
    // Calculate totals from ALL records (not filtered)
    let income = 0, expense = 0;
    this.financeRecords.forEach(r => {
      const amount = parseFloat(r.amount) || 0;
      if (r.type === 'income') {
        income += Math.abs(amount);
      } else if (r.type === 'expense') {
        expense += Math.abs(amount);
      }
    });
    
    // Update summary in EUR
    if (incomeEl) incomeEl.textContent = `${income.toFixed(2)} €`;
    if (expenseEl) expenseEl.textContent = `-${expense.toFixed(2)} €`;
    if (balanceEl) {
      const balance = income - expense;
      balanceEl.textContent = `${balance.toFixed(2)} €`;
      balanceEl.style.color = balance >= 0 ? 'var(--color-success)' : 'var(--color-danger)';
    }
    
    // Render filtered records
    if (filteredRecords.length === 0) {
      container.innerHTML = '<p class="text-muted">Няма записи</p>';
      return;
    }
    
    let html = '';
    filteredRecords.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    
    filteredRecords.forEach(r => {
      const amount = parseFloat(r.amount);
      const isIncome = r.type === 'income';
      const icon = isIncome ? '💰' : '💸';
      const categoryIcon = this.getCategoryIcon(r.category);
      const nhifAmount = parseFloat(r.nhifAmount) || 0;
      const patientAmount = parseFloat(r.patientAmount) || 0;
      
      // Show procedure code if available
      const procedureInfo = r.procedureCode ? `<span style="background:#D8EEEA;color:#0A4543;padding:1px 4px;border-radius:3px;font-size:10px;font-weight:600;">${r.procedureCode}</span> ` : '';
      
      html += `
        <div class="finance-record ${isIncome ? 'income' : 'expense'}" style="padding:8px;border-bottom:1px solid #EEF2F1;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="flex:1;">
              <div style="font-weight:600;font-size:13px;color:#1C2A29;margin-bottom:2px;">
                ${r.patientName || 'Без име'}
              </div>
              <div style="font-size:12px;color:#5F6E6B;">
                ${procedureInfo}${categoryIcon} ${r.procedureName || r.description || 'Без описание'}
              </div>
              ${nhifAmount > 0 || patientAmount > 0 ? `
                <div style="font-size:10px;color:#8E9C99;margin-top:2px;">
                  ${nhifAmount > 0 ? `НЗОК: ${nhifAmount.toFixed(2)}€` : ''}
                  ${patientAmount > 0 ? `Доплащане: ${patientAmount.toFixed(2)}€` : ''}
                </div>
              ` : ''}
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
              <div style="font-weight:700;font-size:14px;color:${isIncome ? '#2E9D6A' : '#D64545'};">
                ${isIncome ? '+' : '-'}${amount.toFixed(2)} €
              </div>
              <div style="display:flex;gap:4px;">
                <button type="button" onclick="App.showEditFinanceModal('${r.id}')" style="padding:3px 6px;background:#16837A;color:white;border:none;border-radius:4px;cursor:pointer;font-size:10px;" title="Редактирай">✏️</button>
                <button type="button" onclick="App.confirmDeleteFinanceWorkday('${r.id}')" style="padding:3px 6px;background:#D64545;color:white;border:none;border-radius:4px;cursor:pointer;font-size:10px;" title="Изтрий">🗑️</button>
              </div>
            </div>
          </div>
        </div>
      `;
    });
    
    container.innerHTML = html;
  },

  /**
   * Load patients with outstanding debt for the day
   * Matches today's appointments with finance records that have remainingPayment > 0
   */
  async loadDebtPatients() {
    const container = document.getElementById('debt-list');
    if (!container) return;
    
    container.innerHTML = '<p style="color:#a16207;font-size:12px;text-align:center;">Зареждане...</p>';
    
    try {
      // Get all finance records with remainingPayment > 0
      const response = await API.getFinance({});
      const allRecords = response.data?.records || [];
      
      // Filter records with outstanding debt
      this.debtRecords = allRecords.filter(r => 
        r.type === 'income' && 
        parseFloat(r.remainingPayment) > 0
      );
      this.renderDebtList();
    } catch (error) {
      console.error('Debt load error:', error);
      container.innerHTML = '<p style="color:#D64545;font-size:12px;text-align:center;">Грешка при зареждане</p>';
    }
  },

  /**
   * Render cached debts; highlight patients who have an appointment on the
   * selected day (re-run after the day's appointments load).
   */
  renderDebtList() {
    const container = document.getElementById('debt-list');
    if (!container || !this.debtRecords) return;
    const debtRecords = this.debtRecords;
    {
      if (debtRecords.length === 0) {
        container.innerHTML = '<p style="color:#2E9D6A;font-size:12px;text-align:center;">✓ Няма пациенти с дължими суми</p>';
        return;
      }
      
      // Appointments of the selected day (full names, without status emoji)
      const normalize = v => String(v || '').replace(/^[^\p{L}]+/u, '').trim().toLowerCase().replace(/\s+/g, ' ');
      const dayPatientNames = (this.dayEvents || []).map(a => normalize(a.patientName || a.summary || a.title));
      
      // Build HTML
      let html = '';
      debtRecords.forEach(record => {
        const patientName = record.patientName || 'Неизвестен';
        const debt = parseFloat(record.remainingPayment).toFixed(2);
        const recordDate = record.date || '';
        const recordId = record.id || '';
        
        // Is this patient booked on the selected day? (was always false before)
        const debtorName = normalize(patientName);
        const isComingToday = !!debtorName && dayPatientNames.includes(debtorName);
        
        html += `
          <div style="background:${isComingToday ? '#fef9c3' : 'white'};border:1px solid ${isComingToday ? '#eab308' : '#fcd34d'};border-radius:6px;padding:8px;margin-bottom:6px;font-size:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-weight:600;color:#78350f;">${Utils.escapeHtml(patientName)}</div>
                <div style="color:#a16207;font-size:10px;">от ${Utils.formatDateBG(recordDate)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-weight:700;color:#B93A3A;">${debt} €</span>
                <button onclick="App.markDebtPaid('${recordId}', ${record.remainingPayment}, '${patientName.replace(/'/g, "\\'")}')" 
                  style="background:#2E9D6A;color:white;border:none;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:11px;font-weight:600;" title="Платил">
                  ✓
                </button>
                <button onclick="App.dismissDebt('${recordId}')" 
                  style="background:#D64545;color:white;border:none;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:11px;font-weight:600;" title="Отказал">
                  ✗
                </button>
              </div>
            </div>
            ${isComingToday ? `<div style="color:#ca8a04;font-size:10px;font-weight:600;margin-top:4px;">⚠️ ${this.selectedDate === Utils.today() ? 'Идва днес!' : 'Има час в избрания ден'}</div>` : ''}
          </div>
        `;
      });
      
      container.innerHTML = html;
    }
  },

  /**
   * Mark debt as paid - converts remainingPayment to income
   */
  async markDebtPaid(recordId, amount, patientName) {
    if (!confirm(`Потвърдете плащане от ${patientName} на сума ${parseFloat(amount).toFixed(2)} €?`)) {
      return;
    }
    
    try {
      // Add new income record for the paid debt
      const addResponse = await API.addFinanceRecord({
        date: Utils.today(),
        type: 'income',
        amount: parseFloat(amount),
        patientName: patientName,
        category: 'debt_payment',
        procedureCode: '',
        procedureName: 'Доплатено задължение',
        nhifAmount: 0,
        patientAmount: parseFloat(amount),
        description: `Доплатено задължение от ${patientName}`,
        paymentMethod: 'cash',
        serviceCategory: '',
        remainingPayment: 0
      });
      
      if (addResponse.success) {
        // Update original record to set remainingPayment to 0
        const updateResponse = await API.updateFinanceRecord(recordId, {
          remainingPayment: 0
        });
        
        if (updateResponse.success) {
          Utils.showToast('Плащането е записано и дългът е нулиран', 'success');
        } else {
          Utils.showToast('Плащането е записано, но дългът не е нулиран', 'warning');
        }
        
        this.loadDebtPatients();
        this.loadWorkdayFinance(this.selectedDate);
      } else {
        Utils.showToast('Грешка при запис', 'error');
      }
    } catch (error) {
      console.error('Mark paid error:', error);
      Utils.showToast('Грешка при запис', 'error');
    }
  },

  /**
   * Dismiss debt (patient refused to pay or cancelled)
   */
  async dismissDebt(recordId) {
    if (!confirm('Сигурни ли сте, че искате да махнете това задължение? (Няма да се записва приход)')) {
      return;
    }
    
    try {
      // Update original record to set remainingPayment to 0 without adding income
      const response = await API.updateFinanceRecord(recordId, {
        remainingPayment: 0
      });
      
      if (response.success) {
        Utils.showToast('Задължението е премахнато', 'success');
        this.loadDebtPatients();
      } else {
        Utils.showToast('Грешка при обновяване', 'error');
      }
    } catch (error) {
      console.error('Dismiss debt error:', error);
      Utils.showToast('Грешка при обновяване', 'error');
    }
  },

  /**
   * Get icon for finance category
   */
  getCategoryIcon(category) {
    const icons = {
      nhif: '🏥',
      private: '💎',
      debt_payment: '💳',
      materials: '🧪',
      lab: '🔬',
      utilities: '💡',
      rent: '🏢',
      salary: '👤',
      training: '🎓',
      other: '📦'
    };
    return icons[category] || '';
  },

  /**
   * Render calendar page - full appointments calendar
   */
  async renderCalendar() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="page page--admin">
        <div class="admin-header">
          <h1>📅 Календар</h1>
        </div>
        <div class="admin-content">
          <div class="calendar-container">
            <div id="admin-calendar" class="admin-calendar"></div>
            <div id="day-appointments" class="day-appointments">
              <h3>Записи</h3>
              <p class="text-muted">Изберете дата от календара</p>
            </div>
          </div>
        </div>
      </div>
    `;
    this.initAdminCalendar();
  },

  /**
   * Initialize admin calendar
   */
  initAdminCalendar() {
    const calendarEl = document.getElementById('admin-calendar');
    if (!calendarEl) return;

    const today = new Date();
    this.renderAdminCalendarMonth(calendarEl, today.getFullYear(), today.getMonth());
  },

  /**
   * Render admin calendar month
   */
  renderAdminCalendarMonth(container, year, month) {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay() || 7;

    const monthNames = [
      'Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни',
      'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември'
    ];

    let html = `
      <div class="calendar calendar--admin">
        <div class="calendar__header">
          <button class="calendar__nav btn btn--icon" data-action="prev">◀</button>
          <span class="calendar__title">${monthNames[month]} ${year}</span>
          <button class="calendar__nav btn btn--icon" data-action="next">▶</button>
        </div>
        <div class="calendar__weekdays">
          <span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Нд</span>
        </div>
        <div class="calendar__days">
    `;

    for (let i = 1; i < startingDay; i++) {
      html += '<span class="calendar__day calendar__day--empty"></span>';
    }

    const today = Utils.today();
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = date === today;
      const isWorkingDay = Utils.isWorkingDay(date);
      
      let classes = 'calendar__day';
      if (isToday) classes += ' calendar__day--today';
      if (!isWorkingDay) classes += ' calendar__day--weekend';
      if (this.selectedDate && date === this.selectedDate && window.location.hash.includes('workday')) classes += ' calendar__day--selected';
      
      html += `<span class="${classes}" data-date="${date}">${day}</span>`;
    }

    html += '</div></div>';
    container.innerHTML = html;

    // Event listeners
    container.querySelectorAll('.calendar__day:not(.calendar__day--empty)').forEach(day => {
      day.addEventListener('click', (e) => {
        document.querySelectorAll('.calendar__day').forEach(d => d.classList.remove('calendar__day--selected'));
        e.target.classList.add('calendar__day--selected');
        const selectedDate = e.target.dataset.date;
        
        // Check if on workday page
        if (window.location.hash.includes('workday')) {
          this.selectWorkdayDate(selectedDate);
        } else {
          this.loadDayAppointments(selectedDate);
        }
      });
    });

    container.querySelectorAll('.calendar__nav').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.target.dataset.action;
        let newMonth = month + (action === 'prev' ? -1 : 1);
        let newYear = year;
        
        if (newMonth < 0) { newMonth = 11; newYear--; }
        if (newMonth > 11) { newMonth = 0; newYear++; }
        
        this.renderAdminCalendarMonth(container, newYear, newMonth);
      });
    });

    // Workday page selects its day itself (selectWorkdayDate); month
    // navigation must not jump back to today and reload the data.
    if (!window.location.hash.includes('workday')) {
      const todayEl = container.querySelector('.calendar__day--today');
      if (todayEl) {
        todayEl.classList.add('calendar__day--selected');
        this.loadDayAppointments(today);
      }
    }
  },

  /**
   * Load appointments for a specific day
   */
  async loadDayAppointments(date) {
    const container = document.getElementById('day-appointments');
    if (!container) return;

    container.innerHTML = `<h3>Записи за ${Utils.formatDateBG(date)}</h3><p>Зареждане...</p>`;

    const response = await API.getAppointments({ date });
    
    // API returns { success, count, appointments }
    const appointments = response.data?.appointments || [];
    
    if (response.success && appointments.length > 0) {
      let html = `<h3>Записи за ${Utils.formatDateBG(date)}</h3>`;
      html += '<div class="appointments-list">';
      
      appointments.sort((a, b) => a.startTime.localeCompare(b.startTime));
      
      appointments.forEach(apt => {
        html += `
          <div class="appointment-card" data-id="${apt.id}">
            <div class="appointment-card__time">${Utils.formatTime(apt.startTime)}</div>
            <div class="appointment-card__info">
              <strong>${apt.patientName}</strong>
              <span>${apt.patientPhone}</span>
              ${apt.reason ? `<small>${apt.reason}</small>` : ''}
            </div>
            <div class="appointment-card__status">
              <span class="status-badge status-badge--${apt.status}">${Utils.getStatusLabel(apt.status)}</span>
              <div class="appointment-card__actions">
                ${apt.status === 'pending' ? `<button class="btn btn--sm btn--success" onclick="App.updateStatus('${apt.id}', 'confirmed')">✓</button>` : ''}
                ${apt.status === 'confirmed' ? `<button class="btn btn--sm btn--primary" onclick="App.updateStatus('${apt.id}', 'completed')">✓✓</button>` : ''}
                ${apt.status !== 'cancelled' && apt.status !== 'completed' ? `<button class="btn btn--sm btn--danger" onclick="App.updateStatus('${apt.id}', 'cancelled')">✗</button>` : ''}
              </div>
            </div>
          </div>
        `;
      });
      
      html += '</div>';
      container.innerHTML = html;
    } else {
      container.innerHTML = `<h3>Записи за ${Utils.formatDateBG(date)}</h3><p class="text-muted">Няма записи за тази дата</p>`;
    }
  },

  /**
   * Update appointment status
   */
  async updateStatus(appointmentId, status) {
    const response = await API.updateAppointmentStatus(appointmentId, status);
    
    if (response.success) {
      Utils.showToast('Статусът е обновен', 'success');
      // Reload current day
      const selectedDate = document.querySelector('.calendar__day--selected')?.dataset.date;
      if (selectedDate) {
        this.loadDayAppointments(selectedDate);
      }
    } else {
      Utils.showToast('Грешка при обновяване', 'error');
    }
  },

  /**
   * Render finance page
   */
  async renderFinance() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="page page--admin">
        <div class="admin-header">
          <h1>💰 Финанси</h1>
          <button id="add-finance-btn" class="btn btn--primary">+ Добави запис</button>
        </div>
        
        <div class="finance-filters">
          <div class="filter-group">
            <label>От дата:</label>
            <input type="date" id="finance-start" value="${Utils.formatDateISO(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}">
          </div>
          <div class="filter-group">
            <label>До дата:</label>
            <input type="date" id="finance-end" value="${Utils.today()}">
          </div>
          <div class="filter-group">
            <label>Тип:</label>
            <select id="finance-type">
              <option value="">Всички</option>
              <option value="official">Официални</option>
              <option value="custom">Собствени</option>
            </select>
          </div>
          <button id="filter-finance-btn" class="btn btn--secondary">Филтрирай</button>
        </div>

        <div class="finance-summary" id="finance-summary">
          <div class="summary-card">
            <span class="summary-label">Общо:</span>
            <span class="summary-value" id="total-amount">0.00 лв.</span>
          </div>
          <div class="summary-card">
            <span class="summary-label">Официални:</span>
            <span class="summary-value" id="official-amount">0.00 лв.</span>
          </div>
          <div class="summary-card">
            <span class="summary-label">Собствени:</span>
            <span class="summary-value" id="custom-amount">0.00 лв.</span>
          </div>
        </div>

        <div id="finance-list" class="finance-list">
          <p>Зареждане...</p>
        </div>
      </div>

      <!-- Add Finance Modal -->
      <div id="finance-modal" class="modal" hidden>
        <div class="modal__backdrop"></div>
        <div class="modal__content">
          <h2>Добави финансов запис</h2>
          <form id="finance-form">
            <div class="form-group">
              <label>Дата</label>
              <input type="date" name="date" value="${Utils.today()}" required>
            </div>
            <div class="form-group">
              <label>Тип</label>
              <select name="type" required>
                <option value="official">Официален</option>
                <option value="custom">Собствен</option>
              </select>
            </div>
            <div class="form-group">
              <label>Сума (лв.)</label>
              <input type="number" name="amount" step="0.01" min="0" required>
            </div>
            <div class="form-group">
              <label>Описание</label>
              <input type="text" name="description" placeholder="Процедура, пациент...">
            </div>
            <div class="form-group">
              <label>Метод на плащане</label>
              <select name="paymentMethod">
                <option value="cash">В брой</option>
                <option value="card">С карта</option>
                <option value="bank_transfer">Банков превод</option>
              </select>
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn--secondary" onclick="App.closeFinanceModal()">Отказ</button>
              <button type="submit" class="btn btn--primary">Запази</button>
            </div>
          </form>
        </div>
      </div>
    `;

    this.setupFinanceListeners();
    this.loadFinanceData();
  },

  /**
   * Setup finance page listeners
   */
  setupFinanceListeners() {
    document.getElementById('add-finance-btn')?.addEventListener('click', () => {
      document.getElementById('finance-modal').hidden = false;
    });

    document.getElementById('finance-modal')?.querySelector('.modal__backdrop')?.addEventListener('click', () => {
      this.closeFinanceModal();
    });

    document.getElementById('finance-form')?.addEventListener('submit', (e) => this.handleFinanceSubmit(e));

    document.getElementById('filter-finance-btn')?.addEventListener('click', () => this.loadFinanceData());
  },

  /**
   * Close finance modal
   */
  closeFinanceModal() {
    document.getElementById('finance-modal').hidden = true;
    document.getElementById('finance-form')?.reset();
  },

  /**
   * Load finance data
   */
  async loadFinanceData() {
    const startDate = document.getElementById('finance-start')?.value;
    const endDate = document.getElementById('finance-end')?.value;
    const type = document.getElementById('finance-type')?.value;

    const listEl = document.getElementById('finance-list');
    
    try {
      const response = await API.getFinance({ startDate, endDate, type });

      if (response.success && response.data) {
        const records = response.data.records || response.data || [];
        
        // Update summary
        let totalOfficial = 0, totalCustom = 0;
        if (Array.isArray(records)) {
          records.forEach(r => {
            if (r.type === 'official') totalOfficial += parseFloat(r.amount) || 0;
            else totalCustom += parseFloat(r.amount) || 0;
          });
        }

        document.getElementById('total-amount').textContent = `${(totalOfficial + totalCustom).toFixed(2)} лв.`;
        document.getElementById('official-amount').textContent = `${totalOfficial.toFixed(2)} лв.`;
        document.getElementById('custom-amount').textContent = `${totalCustom.toFixed(2)} лв.`;

        if (!Array.isArray(records) || records.length === 0) {
          listEl.innerHTML = '<p class="text-muted">Няма записи за избрания период</p>';
          return;
        }

        let html = '<table class="finance-table"><thead><tr><th>Дата</th><th>Описание</th><th>Тип</th><th>Плащане</th><th>Сума</th></tr></thead><tbody>';
        
        records.forEach(r => {
          const typeLabel = r.type === 'official' ? '📋 Официален' : '📝 Собствен';
          const paymentLabel = { cash: 'В брой', card: 'Карта', bank_transfer: 'Превод' }[r.paymentMethod] || '-';
          html += `
            <tr>
              <td>${Utils.formatDateBG(r.date)}</td>
              <td>${r.description || '-'}</td>
              <td>${typeLabel}</td>
              <td>${paymentLabel}</td>
              <td class="text-right"><strong>${parseFloat(r.amount).toFixed(2)} лв.</strong></td>
            </tr>
          `;
        });

        html += '</tbody></table>';
        listEl.innerHTML = html;
      } else {
        console.log('Finance API response:', response);
        listEl.innerHTML = '<p class="text-muted">Няма записи за избрания период</p>';
      }
    } catch (error) {
      console.error('Finance load error:', error);
      listEl.innerHTML = '<p class="text-muted">Няма записи за избрания период</p>';
    }
  },

  /**
   * Handle finance form submit
   */
  async handleFinanceSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);

    const data = {
      date: formData.get('date'),
      type: formData.get('type'),
      amount: parseFloat(formData.get('amount')),
      description: formData.get('description'),
      paymentMethod: formData.get('paymentMethod')
    };

    const response = await API.addFinance(data);

    if (response.success) {
      Utils.showToast('Записът е добавен', 'success');
      this.closeFinanceModal();
      this.loadFinanceData();
    } else {
      Utils.showToast('Грешка при добавяне', 'error');
    }
  },

  /**
   * Render settings page
   */
  async renderSettings() {
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <div class="page page--admin">
        <div class="admin-header">
          <h1>⚙️ Настройки</h1>
        </div>
        
        <div class="settings-container">
          <form id="settings-form" class="settings-form">
            <div class="settings-section">
              <h3>📍 Информация за клиниката</h3>
              <div class="form-group">
                <label>Име на клиниката</label>
                <input type="text" name="clinicName" id="s-clinicName" value="Родопи Дент">
              </div>
              <div class="form-group">
                <label>Адрес</label>
                <input type="text" name="clinicAddress" id="s-clinicAddress" value="">
              </div>
              <div class="form-group">
                <label>Телефон</label>
                <input type="text" name="clinicPhone" id="s-clinicPhone" value="">
              </div>
              <div class="form-group">
                <label>Email</label>
                <input type="email" name="clinicEmail" id="s-clinicEmail" value="">
              </div>
            </div>

            <div class="settings-section">
              <h3>🕐 Работно време</h3>
              <div class="time-row">
                <div class="form-group">
                  <label>Сутрин от:</label>
                  <input type="time" name="morningStart" id="s-morningStart" value="09:00">
                </div>
                <div class="form-group">
                  <label>до:</label>
                  <input type="time" name="morningEnd" id="s-morningEnd" value="12:00">
                </div>
              </div>
              <div class="time-row">
                <div class="form-group">
                  <label>Следобед от:</label>
                  <input type="time" name="afternoonStart" id="s-afternoonStart" value="13:30">
                </div>
                <div class="form-group">
                  <label>до:</label>
                  <input type="time" name="afternoonEnd" id="s-afternoonEnd" value="17:00">
                </div>
              </div>
              <div class="form-group">
                <label>Продължителност на час (мин):</label>
                <input type="number" name="defaultDuration" id="s-defaultDuration" value="60" min="15" step="15">
              </div>
            </div>

            <div class="settings-section">
              <h3>📱 SMS Известия</h3>
              <div class="form-group">
                <label class="checkbox-label">
                  <input type="checkbox" name="smsEnabled" id="s-smsEnabled">
                  <span>Изпращай SMS при резервация</span>
                </label>
              </div>
              <div class="form-group">
                <label>Twilio телефон</label>
                <input type="text" name="twilioPhone" id="s-twilioPhone" placeholder="+359...">
              </div>
            </div>

            <div class="form-actions">
              <button type="submit" class="btn btn--primary btn--lg">💾 Запази настройките</button>
            </div>
          </form>
        </div>
      </div>
    `;

    this.loadSettings();
    document.getElementById('settings-form')?.addEventListener('submit', (e) => this.handleSettingsSave(e));
  },

  /**
   * Load settings from API
   */
  async loadSettings() {
    const response = await API.getSettings();
    
    if (response.success && response.data) {
      const settings = response.data;
      
      // Fill form fields
      if (settings.clinicName) document.getElementById('s-clinicName').value = settings.clinicName;
      if (settings.clinicAddress) document.getElementById('s-clinicAddress').value = settings.clinicAddress;
      if (settings.clinicPhone) document.getElementById('s-clinicPhone').value = settings.clinicPhone;
      if (settings.clinicEmail) document.getElementById('s-clinicEmail').value = settings.clinicEmail;
      if (settings.defaultDuration) document.getElementById('s-defaultDuration').value = settings.defaultDuration;
      if (settings.twilioPhone) document.getElementById('s-twilioPhone').value = settings.twilioPhone;
      document.getElementById('s-smsEnabled').checked = settings.smsEnabled === 'true' || settings.smsEnabled === true;

      // Parse working hours if JSON
      if (settings.workingHours) {
        try {
          const hours = typeof settings.workingHours === 'string' ? JSON.parse(settings.workingHours) : settings.workingHours;
          if (hours.morning) {
            document.getElementById('s-morningStart').value = hours.morning.start;
            document.getElementById('s-morningEnd').value = hours.morning.end;
          }
          if (hours.afternoon) {
            document.getElementById('s-afternoonStart').value = hours.afternoon.start;
            document.getElementById('s-afternoonEnd').value = hours.afternoon.end;
          }
        } catch (e) {}
      }
    }
  },

  /**
   * Handle settings save
   */
  async handleSettingsSave(e) {
    e.preventDefault();
    
    const settings = {
      clinicName: document.getElementById('s-clinicName').value,
      clinicAddress: document.getElementById('s-clinicAddress').value,
      clinicPhone: document.getElementById('s-clinicPhone').value,
      clinicEmail: document.getElementById('s-clinicEmail').value,
      defaultDuration: document.getElementById('s-defaultDuration').value,
      smsEnabled: document.getElementById('s-smsEnabled').checked.toString(),
      twilioPhone: document.getElementById('s-twilioPhone').value,
      workingHours: JSON.stringify({
        morning: {
          start: document.getElementById('s-morningStart').value,
          end: document.getElementById('s-morningEnd').value
        },
        afternoon: {
          start: document.getElementById('s-afternoonStart').value,
          end: document.getElementById('s-afternoonEnd').value
        }
      })
    };

    const response = await API.updateSettings(settings);

    if (response.success) {
      Utils.showToast('Настройките са запазени', 'success');
    } else {
      Utils.showToast('Грешка при запазване', 'error');
    }
  }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => App.init());

// Export for use
window.App = App;
