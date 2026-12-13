// API client for Rodopi Dent PWA

const API = {
  // Request timeout in milliseconds (15 seconds for n8n webhooks)
  TIMEOUT: 15000,

  /**
   * Base fetch wrapper with error handling and timeout
   */
  async request(endpoint, options = {}) {
    const url = CONFIG.API_BASE_URL + endpoint;
    
    const defaultOptions = {
      headers: {
        'Content-Type': 'application/json'
      }
    };
    
    const mergedOptions = { ...defaultOptions, ...options };
    
    // Add auth token if available
    const token = Auth.getToken();
    if (token) {
      mergedOptions.headers['Authorization'] = `Bearer ${token}`;
    }
    
    try {
      // Check if online
      if (!Utils.isOnline()) {
        throw new Error('OFFLINE');
      }
      
      // Add timeout using AbortController
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.TIMEOUT);
      mergedOptions.signal = controller.signal;
      
      const response = await fetch(url, mergedOptions);
      clearTimeout(timeoutId);
      
      // Admin session missing, expired or rejected by n8n
      if (response.status === 401 && endpoint !== CONFIG.ENDPOINTS.ADMIN_LOGIN) {
        Auth.handleUnauthorized();
        return { success: false, error: 'UNAUTHORIZED', message: 'Сесията изтече' };
      }
      
      if (!response.ok && response.status !== 401) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      // Read body as text first so we can handle empty responses gracefully
      // (e.g. an n8n workflow that finished without reaching the Respond node).
      const text = await response.text();
      let data = {};
      if (text && text.trim().length > 0) {
        try {
          data = JSON.parse(text);
        } catch (parseErr) {
          console.warn('API: non-JSON response from', endpoint, '— body:', text.slice(0, 200));
          return { success: false, error: 'BAD_JSON', message: 'Невалиден отговор от сървъра' };
        }
      }
      return { success: true, data };
      
    } catch (error) {
      console.error('API Error:', error);
      
      // Handle timeout
      if (error.name === 'AbortError') {
        return { success: false, error: 'TIMEOUT', message: 'Заявката отне твърде дълго' };
      }
      
      // Handle offline
      if (error.message === 'OFFLINE' || !navigator.onLine) {
        return { success: false, error: 'OFFLINE', message: 'Няма интернет връзка' };
      }
      
      return { success: false, error: error.message, message: 'Грешка при заявката' };
    }
  },

  // ============================================
  // Public Endpoints (Calendar-based with fallback)
  // ============================================

  /**
   * Get available time slots for a date
   * Tries Calendar endpoint first, falls back to Sheets if not available
   */
  async getSlots(date) {
    // Try new calendar-based endpoint first
    let result = await this.request(`${CONFIG.ENDPOINTS.PUBLIC_SLOTS}?date=${date}`);
    
    // If calendar endpoint fails (404 or error), fallback to old sheets endpoint
    if (!result.success && (result.error?.includes('404') || result.error?.includes('TIMEOUT'))) {
      console.log('Calendar endpoint unavailable, using fallback');
      result = await this.request(`${CONFIG.ENDPOINTS.SLOTS}?date=${date}`);
    }
    
    return result;
  },

  /**
   * Create a new booking
   *
   * No automatic retry here: creating a booking is not idempotent. A TIMEOUT
   * does not mean the request failed — n8n may still have created the event,
   * so re-sending (or falling back to the old Sheets endpoint) can create a
   * duplicate booking. Only a 404 (endpoint missing, so nothing was created)
   * falls back to the old booking endpoint.
   */
  async createBooking(bookingData) {
    let result = await this.request(CONFIG.ENDPOINTS.PUBLIC_BOOKING, {
      method: 'POST',
      body: JSON.stringify(bookingData)
    });

    if (!result.success && result.error?.includes('404')) {
      console.log('Calendar booking endpoint unavailable, using fallback');
      result = await this.request(CONFIG.ENDPOINTS.BOOKING, {
        method: 'POST',
        body: JSON.stringify(bookingData)
      });
    }

    if (!result.success && result.error === 'TIMEOUT') {
      return {
        success: false,
        error: 'TIMEOUT',
        message: 'Сървърът не отговори навреме, но заявката може вече да е приета. ' +
                 'Моля, не изпращайте отново — обадете се в кабинета, за да проверите.'
      };
    }

    // The workflow answers HTTP 200 with { success: false, error } for invalid
    // input or a taken slot — surface that as a failure, not a success.
    if (result.success && result.data && result.data.success === false) {
      return {
        success: false,
        error: 'REJECTED',
        message: result.data.error || result.data.message || 'Резервацията не беше приета'
      };
    }

    return result;
  },

  /**
   * Cancel a booking
   */
  async cancelBooking(appointmentId, phone) {
    return this.request(CONFIG.ENDPOINTS.CANCEL, {
      method: 'POST',
      body: JSON.stringify({ appointmentId, phone })
    });
  },

  // ============================================
  // Admin Endpoints
  // ============================================

  /**
   * Get appointments (with optional filters)
   */
  async getAppointments(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    const endpoint = params 
      ? `${CONFIG.ENDPOINTS.APPOINTMENTS}?${params}` 
      : CONFIG.ENDPOINTS.APPOINTMENTS;
    return this.request(endpoint);
  },

  /**
   * Confirm an appointment with duration
   */
  async confirmAppointment(appointmentId, duration = 30) {
    return this.request(CONFIG.ENDPOINTS.CONFIRM, {
      method: 'POST',
      body: JSON.stringify({ appointmentId, status: 'confirmed', duration })
    });
  },

  /**
   * Update appointment status
   */
  async updateAppointmentStatus(appointmentId, status) {
    return this.request(CONFIG.ENDPOINTS.CONFIRM, {
      method: 'POST',
      body: JSON.stringify({ appointmentId, status })
    });
  },

  /**
   * Get procedures list
   */
  async getProcedures() {
    return this.request(CONFIG.ENDPOINTS.PROCEDURES);
  },

  /**
   * Get NHIF prices
   */
  async getNHIFPrices() {
    return this.request(CONFIG.ENDPOINTS.NHIF_PRICES);
  },

  /**
   * Get settings
   */
  async getSettings() {
    return this.request(CONFIG.ENDPOINTS.SETTINGS);
  },

  /**
   * Update settings
   */
  async updateSettings(settings) {
    return this.request(CONFIG.ENDPOINTS.SETTINGS, {
      method: 'POST',
      body: JSON.stringify(settings)
    });
  },

  /**
   * Get finance records
   */
  async getFinance(filters = {}) {
    const params = new URLSearchParams(filters).toString();
    const endpoint = params 
      ? `${CONFIG.ENDPOINTS.FINANCE}?${params}` 
      : CONFIG.ENDPOINTS.FINANCE;
    return this.request(endpoint);
  },

  /**
   * Add finance record
   */
  async addFinanceRecord(record) {
    return this.request(CONFIG.ENDPOINTS.FINANCE_ADD, {
      method: 'POST',
      body: JSON.stringify(record)
    });
  },

  /**
   * Update finance record
   */
  async updateFinanceRecord(id, updates) {
    return this.request(CONFIG.ENDPOINTS.FINANCE_UPDATE, {
      method: 'POST',
      body: JSON.stringify({ id, ...updates })
    });
  },

  /**
   * Delete finance record
   */
  async deleteFinanceRecord(id) {
    return this.request(CONFIG.ENDPOINTS.FINANCE_DELETE, {
      method: 'POST',
      body: JSON.stringify({ id })
    });
  },

  // ============================================
  // Google Calendar Endpoints
  // ============================================

  /**
   * Get calendar events for a period
   * @param {Object} params - { startDate, endDate, view }
   */
  async getCalendarEvents(params = {}) {
    const queryParams = new URLSearchParams(params).toString();
    const endpoint = queryParams 
      ? `${CONFIG.ENDPOINTS.CALENDAR_EVENTS}?${queryParams}` 
      : CONFIG.ENDPOINTS.CALENDAR_EVENTS;
    return this.request(endpoint);
  },

  /**
   * Create a new calendar event
   * @param {Object} eventData - { patientName, patientPhone, date, startTime, duration, procedure, notes }
   */
  async createCalendarEvent(eventData) {
    return this.request(CONFIG.ENDPOINTS.CALENDAR_CREATE, {
      method: 'POST',
      body: JSON.stringify(eventData)
    });
  },

  /**
   * Update an existing calendar event
   * @param {Object} eventData - { eventId, patientName, patientPhone, date, startTime, duration, procedure, notes }
   */
  async updateCalendarEvent(eventData) {
    return this.request(CONFIG.ENDPOINTS.CALENDAR_UPDATE, {
      method: 'POST',
      body: JSON.stringify(eventData)
    });
  },

  /**
   * Delete a calendar event
   * @param {string} eventId - The Google Calendar event ID
   */
  async deleteCalendarEvent(eventId) {
    return this.request(CONFIG.ENDPOINTS.CALENDAR_DELETE, {
      method: 'POST',
      body: JSON.stringify({ eventId })
    });
  },

  /**
   * Lookup a patient phone by name (single record from Patients sheet)
   * @param {string} name - Patient full name
   * @returns {Promise<{success, phone, found, matchedName}>}
   */
  async getPatientPhone(name) {
    if (!name) return { success: false, phone: '', found: false };
    const endpoint = `${CONFIG.ENDPOINTS.PATIENT_PHONE}?name=${encodeURIComponent(name)}`;
    return this.request(endpoint);
  },

  /**
   * Search all calendar appointments by patient name (past + upcoming).
   * @param {string} name - Patient name (partial match, case-insensitive)
   * @returns {Promise<{success, appointments: [], count}>}
   */
  async searchPatientAppointments(name) {
    if (!name || name.trim().length < 2) {
      return { success: false, appointments: [], count: 0 };
    }
    const endpoint = `${CONFIG.ENDPOINTS.PATIENT_APPOINTMENTS}?name=${encodeURIComponent(name.trim())}`;
    return this.request(endpoint);
  },

  /**
   * Autocomplete patient names from Patients sheet.
   * @param {string} q - Query string (min 1 char)
   * @returns {Promise<{success, patients: [{name, phone}], count}>}
   */
  async searchPatients(q) {
    if (!q || q.trim().length < 1) {
      return { success: false, patients: [], count: 0 };
    }
    const endpoint = `${CONFIG.ENDPOINTS.PATIENTS_SEARCH}?q=${encodeURIComponent(q.trim())}`;
    return this.request(endpoint);
  },

  /**
   * Full patient list (every row of the Patients sheet, one row per phone).
   * @returns {Promise<{success, patients: [{name, phone, createdAt}], count}>}
   */
  async getAllPatients() {
    return this.request(`${CONFIG.ENDPOINTS.PATIENTS_SEARCH}?all=1`);
  },

  /**
   * Add a patient row (or a new phone for an existing patient)
   * @param {Object} data - { name, phone }
   */
  async addPatient(data) {
    return this.request(CONFIG.ENDPOINTS.PATIENTS_UPSERT, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  /**
   * Update one Patients-sheet row. The server re-checks that the row still holds
   * originalName/originalPhone before writing (rows shift after deletes).
   * @param {Object} data - { rowNumber, originalName, originalPhone, name, phone }
   */
  async updatePatient(data) {
    return this.request(CONFIG.ENDPOINTS.PATIENTS_UPDATE, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  /**
   * Delete one Patients-sheet row (same row check as updatePatient)
   * @param {Object} data - { rowNumber, originalName, originalPhone }
   */
  async deletePatient(data) {
    return this.request(CONFIG.ENDPOINTS.PATIENTS_DELETE, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  /**
   * Exchange a Google sign-in token for an admin session token
   */
  async adminLogin(googleCredential) {
    return this.request(CONFIG.ENDPOINTS.ADMIN_LOGIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: googleCredential })
    });
  },

  /**
   * Send SMS to patient
   * @param {Object} smsData - { phone, message, template?, date?, time?, duration?, patientName? }
   * Templates: booking_received, booking_confirmed, booking_rejected, booking_conflict, booking_expired, reminder
   */
  async sendSMS(smsData) {
    return this.request(CONFIG.ENDPOINTS.SEND_SMS, {
      method: 'POST',
      body: JSON.stringify(smsData)
    });
  }
};

// Export for use
window.API = API;
