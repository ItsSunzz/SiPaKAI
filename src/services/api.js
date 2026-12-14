const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api'

export const fallbackDocuments = [
  {
    id: 1,
    number: 'BA-TI/01/2025/10/0048',
    inventory_code: '104-KAI-SRV-2018',
    type: 'dsp01',
    category_label: 'Pemusnahan Aset TI (Scrap)',
    category_type: 'pemusnahan',
    requester_name: 'Fajar Prasetyo',
    requester_unit: 'Kepala Stasiun Gambir',
    date: '24 Okt 2025',
    book_value: 'Rp 148.500.000',
    status: 'in_review',
    status_label: 'Menunggu Disposisi VP',
  },
  {
    id: 2,
    number: 'BAST-TI/2025/10/0122',
    inventory_code: 'Batch: 18 Unit Laptop ThinkPad',
    type: 'ho01',
    category_label: 'BAST Laptop Operasional',
    category_type: 'bast',
    requester_name: 'Rian Hidayat',
    requester_unit: 'Unit TI Senen & Jatinegara',
    date: '23 Okt 2025',
    book_value: 'Rp 324.000.000',
    status: 'in_review',
    status_label: 'Menunggu Disposisi VP',
  },
  {
    id: 3,
    number: 'BA-TI/01/2025/10/0045',
    inventory_code: 'Inv: CORE-SW-CISCO-3850',
    type: 'dsp03',
    category_label: 'Penghapusan Switch Core',
    category_type: 'pemusnahan',
    requester_name: 'Ezar Athilla',
    requester_unit: 'Spv Jaringan TI DAOP 1',
    date: '22 Okt 2025',
    book_value: 'Rp 89.200.000',
    status: 'in_review',
    status_label: 'Menunggu Disposisi VP',
  },
  {
    id: 101,
    number: 'BA-PMS/TI/DAOP1/10-2026/0014',
    inventory_code: 'Batch: 12 Unit Server & Storage Rusak Total',
    type: 'dsp02',
    category_label: 'Berita Acara Pemusnahan (DSP-02)',
    category_type: 'pemusnahan',
    requester_name: 'Ahmad Fauzi Setiawan',
    requester_unit: 'Spv Operasional Infrastruktur TI',
    date: '21 Okt 2026',
    book_value: 'Nilai Scrap Rp 0',
    status: 'approved',
    status_label: 'Disahkan Penuh (Sah TTE)',
  },
  {
    id: 201,
    number: 'FR.SM/TI/011.002/10-2026/0012',
    inventory_code: 'User SAP & Sirsak',
    type: 'ho02',
    category_label: 'BAST User Aplikasi (HO-02)',
    category_type: 'bast',
    requester_name: 'Ahmad Fauzi Setiawan',
    requester_unit: 'Spv Operasional Infrastruktur TI',
    date: '18 Okt 2026',
    book_value: 'Hak Akses Sistem',
    status: 'pending',
    status_label: 'Menunggu Tanda Tangan Penerima',
  },
]

export function extractDocumentsList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.data?.data)) return res.data.data
  if (Array.isArray(res?.documents)) return res.documents
  if (Array.isArray(res?.items)) return res.items
  return []
}

export function extractDocumentItem(res) {
  if (!res || typeof res !== 'object') return null
  if (res.document && typeof res.document === 'object') return res.document
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    if (res.data.document && typeof res.data.document === 'object') return res.data.document
    return res.data
  }
  if (res.id || res.number || res.nomor) return res
  return null
}

export function getToken() {
  return localStorage.getItem('sipakai_token') || ''
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('sipakai_token', token)
  } else {
    localStorage.removeItem('sipakai_token')
  }
}

async function request(endpoint, options = {}) {
  const token = getToken()
  const headers = {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(options.body)
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    if (response.status === 401 && !endpoint.startsWith('/auth/login')) {
      setToken(null)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sipakai:unauthorized'))
      }
    }
    const errorData = await response.json().catch(() => ({}))
    const error = new Error(errorData.message || `HTTP ${response.status}: Permintaan gagal`)
    error.status = response.status
    error.errors = errorData.errors
    throw error
  }

  return response.json()
}

async function downloadFileFromEndpoint(endpoint, defaultFilename) {
  const token = getToken()
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok) {
    if (response.status === 401) {
      setToken(null)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sipakai:unauthorized'))
      }
    }
    const err = await response.json().catch(() => ({}))
    throw new Error(err.message || `Gagal mengunduh template (HTTP ${response.status})`)
  }
  const disposition = response.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="?([^";]+)"?/i)
  const filename = match?.[1] || defaultFilename
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export const api = {
  // Auth
  async login(identifier, password, role = null) {
    const cleanId = String(identifier || '').trim()
    const data = await request('/auth/login', {
      method: 'POST',
      body: {
        login: cleanId,
        nip: cleanId,
        username: cleanId,
        password,
        ...(role ? { role } : {}),
      },
    })

    if (data.token) {
      setToken(data.token)
    }

    return data
  },

  // Register akun pemohon
  async register({ nip, email, name, jabatan, unit_kerja, password, password_confirmation }) {
    return request('/auth/register', {
      method: 'POST',
      body: {
        nip,
        email,
        name,
        jabatan,
        unit_kerja,
        password,
        password_confirmation,
      },
    })
  },

  // Forgot Password ({ email } atau { nip })
  async requestPasswordReset(identifier) {
    let body = {}
    if (identifier && typeof identifier === 'object') {
      body = identifier
    } else {
      const val = String(identifier || '').trim()
      body = val.includes('@') ? { email: val } : { nip: val }
    }
    return request('/forgot-password', {
      method: 'POST',
      body,
    })
  },

  // Reset Password ({ token, email/nip, password, password_confirmation })
  async resetPassword(payload) {
    const body = {
      token: payload.token,
      password: payload.password,
      password_confirmation: payload.password_confirmation,
    }
    const idVal = String(payload.email || payload.nip || '').trim()
    if (payload.email && String(payload.email).includes('@')) {
      body.email = String(payload.email).trim()
    } else if (payload.nip) {
      body.nip = String(payload.nip).trim()
    } else if (idVal.includes('@')) {
      body.email = idVal
    } else if (idVal) {
      body.nip = idVal
    }
    return request('/reset-password', {
      method: 'POST',
      body,
    })
  },

  // Buku Tamu - pengunjung tidak perlu login
  async createVisitor(payload) {
    return request('/visitors', {
      method: 'POST',
      body: payload,
    })
  },

    async searchVisitors(query) {
    const params = new URLSearchParams({ q: query })
    return request(`/visitors/search?${params.toString()}`)
  },

    async getPublicDailyVisitors() {
    return request('/visitors/daily')
  },

    async getVisitors(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/visitors${query ? `?${query}` : ''}`)
  },


    async checkoutVisitor(visitorId, checkoutToken) {
    return request(`/visitors/${visitorId}/checkout`, {
      method: 'PATCH',
      body: {
        checkout_token: checkoutToken,
      },
    })
  },

  async confirmVisitorCheckout(visitorId, timeOut = null) {
    return request(`/visitors/${visitorId}/confirm-checkout`, {
      method: 'PATCH',
      body: timeOut ? { time_out: timeOut } : {},
    })
  },

  async getMe() {
    return request('/auth/me')
  },

  async logout() {
    try {
      await request('/auth/logout', { method: 'POST' })
    } finally {
      setToken(null)
    }
  },

  // Documents
  async getInbox(page = 1, perPage = 200) {
    const res = await request(`/documents/inbox?page=${page}&per_page=${perPage}`)
    const list = extractDocumentsList(res)
    return Array.isArray(res) ? { data: list } : { ...res, data: list }
  },

  async getDocuments(params = {}) {
    const cleanParams = { per_page: 200 }
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') cleanParams[k] = v
    })
    const query = new URLSearchParams(cleanParams).toString()
    const res = await request(`/documents${query ? `?${query}` : ''}`)
    const list = extractDocumentsList(res)
    return Array.isArray(res) ? { data: list } : { ...res, data: list }
  },

  async getDocumentsByType(type, extraParams = {}) {
    const normalizedType = String(type || '').toLowerCase()
    const res = await this.getDocuments({ ...extraParams, type: normalizedType }).catch(() => null)
    let list = extractDocumentsList(res)
    if (list.length === 0) {
      const allRes = await this.getDocuments(extraParams).catch(() => null)
      list = extractDocumentsList(allRes)
    }
    if (normalizedType) {
      list = list.filter((d) => !d.type || String(d.type).toLowerCase() === normalizedType)
    }
    return { ...(res && typeof res === 'object' ? res : {}), data: list }
  },

  async getDocument(id) {
    return request(`/documents/${id}`)
  },

  async getSchema() {
    return request('/documents/schema')
  },

  async createDocument(payload) {
    return request('/documents', {
      method: 'POST',
      body: payload,
    })
  },

  async updateDocument(id, payload) {
    try {
      return await request(`/documents/${id}`, {
        method: 'PUT',
        body: payload,
      })
    } catch (err) {
      if (err.status === 405 || err.status === 404) {
        return await request(`/documents/${id}`, {
          method: 'POST',
          body: { ...payload, _method: 'PUT' },
        })
      }
      throw err
    }
  },

  async deleteDocument(id) {
    return request(`/documents/${id}`, {
      method: 'DELETE',
    })
  },

  async actionDocument(id, { action, notes = '', note = '', next_approver_id = null, pin = null }) {
    return request(`/documents/${id}/action`, {
      method: 'POST',
      body: {
        action,
        note: note || notes || '',
        next_approver_id,
        pin,
      },
    })
  },

  // Generator Nomor Referensi / Dokumen Otomatis dari Backend
  async getReferenceNumber(type = 'dsp01', date = null) {
    const params = new URLSearchParams({ type })
    if (date) params.append('date', date)
    return request(`/documents/reference-number?${params.toString()}`)
  },

  async getNextNumber(type = 'dsp01', date = null) {
    return this.getReferenceNumber(type, date)
  },

  // 1. Penarikan Dokumen DSP-01 (approved) ke DSP-02 & DSP-03
  async getApprovedDsp01(params = {}) {
    const cleanParams = {}
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') cleanParams[k] = v
    })
    const query = new URLSearchParams(cleanParams).toString()
    return request(`/documents/approved-dsp01${query ? `?${query}` : ''}`)
  },

  async pullDocumentFromDsp01(id, targetType = 'dsp02') {
    const query = new URLSearchParams({ target_type: targetType }).toString()
    return request(`/documents/${id}/pull?${query}`)
  },

  // 2. Fitur Import (CSV, XLSX, JSON) Modul Dokumen & Master/Operasional
  async downloadDocumentImportTemplate(type) {
    return downloadFileFromEndpoint(
      `/documents/import-template?type=${encodeURIComponent(type)}`,
      `template-import-${type}.csv`
    )
  },

  async downloadDocumentTemplateDocx(type, filename) {
    return downloadFileFromEndpoint(
      `/documents/template-docx?type=${encodeURIComponent(type)}`,
      filename || `template-${type}.docx`
    )
  },

  async importDocument({ type, file, previewOnly = false, save = false, parentId = null }) {
    const formData = new FormData()
    formData.append('type', type)
    formData.append('file', file)
    if (previewOnly) {
      formData.append('preview_only', '1')
      formData.append('save', '0')
    } else if (save) {
      formData.append('save', '1')
      formData.append('preview_only', '0')
    }
    if (parentId) {
      formData.append('parent_id', String(parentId))
      formData.append('dsp01_id', String(parentId))
    }
    return request('/documents/import', {
      method: 'POST',
      body: formData,
    })
  },

  async downloadMasterImportTemplate(moduleName) {
    return downloadFileFromEndpoint(
      `/${moduleName}/import-template`,
      `template-import-${moduleName}.csv`
    )
  },

  async importMasterData(moduleName, file) {
    const formData = new FormData()
    formData.append('file', file)
    return request(`/${moduleName}/import`, {
      method: 'POST',
      body: formData,
    })
  },

  // 3. Alur Revisi Dokumen (rejected)
  async getDocumentRevision(id) {
    return request(`/documents/${id}/revision`)
  },

  async reviseDocument(id, payload) {
    return request(`/documents/${id}/revise`, {
      method: 'POST',
      body: payload,
    })
  },

  async previewPdf(payload) {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/documents/preview-pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/pdf',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Gagal memuat pratinjau PDF dari server.');
    }
    return await res.blob();
  },

  async getDocumentPdfBlob(id, template = null) {
    const token = getToken();
    const templateParam = template ? `&template=${encodeURIComponent(template)}` : '';
    const res = await fetch(`${API_BASE_URL}/documents/${id}/pdf?inline=1${templateParam}&_t=${Date.now()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/pdf',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Gagal memuat PDF dokumen resmi dari server.');
    }
    return await res.blob();
  },

  async downloadDocumentPdf(id, filename, template = null) {
    const token = getToken();
    const templateParam = template ? `?template=${encodeURIComponent(template)}` : '';
    const response = await fetch(`${API_BASE_URL}/documents/${id}/pdf${templateParam}`, {
      headers: {
        Accept: 'application/pdf',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || `Gagal mengunduh PDF: HTTP ${response.status}`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `dokumen-${id}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  getDocumentPdfUrl(id, inline = true, template = null) {
    const token = getToken();
    const inlineParam = inline ? '&inline=1' : '';
    const templateParam = template ? `&template=${encodeURIComponent(template)}` : '';
    return `${API_BASE_URL}/documents/${id}/pdf?token=${encodeURIComponent(token)}${inlineParam}${templateParam}`;
  },

  async uploadPhysicalScan(id, formData) {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/documents/${id}/physical-scan`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.message || 'Gagal mengunggah berkas scan fisik.');
    }
    return json;
  },

  // Approvers list
  async getApprovers(params = '') {
    const q = params ? (params.startsWith('?') ? params : '?' + params) : '';
    return request('/approvers' + q);
  },

  async updateProfile(data) {
    return request('/profile', {
      method: 'PUT',
      body: data,
    })
  },

  async uploadSignature(formData) {
    const token = getToken()
    const res = await fetch(`${API_BASE_URL}/profile/signature`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || Object.values(json.errors || {})[0]?.[0] || 'Gagal mengunggah tanda tangan')
    }
    return json
  },

  getSignatureUrl(bustCache = false) {
    const token = getToken()
    const cb = bustCache ? `&t=${Date.now()}` : ''
    return `${API_BASE_URL}/profile/signature?token=${encodeURIComponent(token)}${cb}`
  },

  async getSignatureBlob() {
    const token = getToken()

    const response = await fetch(`${API_BASE_URL}/profile/signature`, {
      method: 'GET',
      headers: {
        Accept: 'image/*',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })

    if (response.status === 404) return null

    if (!response.ok) {
      throw new Error('Gagal mengambil tanda tangan tersimpan.')
    }

    return URL.createObjectURL(await response.blob())
  },


  async verifyPin(pin) {
    return request('/profile/verify-pin', {
      method: 'POST',
      body: { pin },
    })
  },

  async deleteSignature() {
    return request('/profile/signature', {
      method: 'DELETE',
    })
  },


  // TTD Petugas Default Bersama (Admin / Superadmin)

  async getDefaultOfficerSignature() {
    return request('/visitor-settings/default-officer-signature')
  },

  async getDefaultOfficerSignatureBlob() {
    const token = getToken()

    const response = await fetch(
      `${API_BASE_URL}/visitor-settings/default-officer-signature/image`,
      {
        headers: {
          Accept: 'image/*',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }
    )

    if (response.status === 404) return null

    if (!response.ok) {
      throw new Error('Gagal mengambil TTD petugas default.')
    }

    return URL.createObjectURL(await response.blob())
  },
  
  async saveDefaultOfficerSignature(payload) {
    const token = getToken()
    const isFormData = payload instanceof FormData

    const headers = {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }

    // JSON wajib menggunakan Content-Type application/json
    if (!isFormData) {
      headers['Content-Type'] = 'application/json'
    }

    const body = isFormData
      ? payload
      : JSON.stringify(payload)

    // Upload menggunakan POST + method spoofing.
    if (isFormData) {
      payload.append('_method', 'PUT')
    }

    const response = await fetch(
      `${API_BASE_URL}/visitor-settings/default-officer-signature`,
      {
        method: isFormData ? 'POST' : 'PUT',
        headers,
        body: isFormData ? payload : body,
      }
    )

    const json = await response.json().catch(() => ({}))

    if (!response.ok) {
      const validationError = Object.values(
        json.errors || {}
      )[0]?.[0]

      throw new Error(
        validationError ||
        json.message ||
        'Gagal menyimpan TTD petugas default.'
      )
    }

    return json
  },

  async deleteDefaultOfficerSignature() {
    return request('/visitor-settings/default-officer-signature', {
      method: 'DELETE',
    })
  },


  // Master Data Aset TI
  async getAssets(params = {}) {
    let queryParams = {};
    if (typeof params === 'string') {
      queryParams = params ? { q: params, per_page: 500 } : { per_page: 500 };
    } else if (params && typeof params === 'object') {
      queryParams = { per_page: 500, ...params };
    } else {
      queryParams = { per_page: 500 };
    }
    const query = new URLSearchParams(queryParams).toString();
    return request(`/assets${query ? `?${query}` : ''}`);
  },

  async getAsset(id) {
    return request(`/assets/${id}`)
  },

  // Master Data Jabatan & Posisi
  async getPositions() {
    return request('/positions')
  },

  // Dokumen: Submit / Pengesahan
  async submitDocument(id, payload = {}) {
    return request(`/documents/${id}/submit`, {
      method: 'POST',
      body: payload,
    })
  },

  // BAST: Tanda Tangan Pihak Kedua
  async signDocument(id, signaturePin) {
    return request(`/documents/${id}/sign`, {
      method: 'POST',
      body: { signature_pin: signaturePin },
    })
  },

  // Alur Tanda Tangan Basah (Wet Signature) BAST User Aplikasi (HO-02)
  async generateWetDocument(id) {
    return request(`/documents/${id}/generate-wet`, {
      method: 'POST',
    })
  },

  async resetWetToDraft(id) {
    return request(`/documents/${id}/reset-draft`, {
      method: 'POST',
    })
  },

  async uploadWetScan(id, file, notes = '') {
    const formData = new FormData()
    formData.append('file', file)
    if (notes && notes.trim()) {
      formData.append('notes', notes.trim())
    }
    return request(`/documents/${id}/upload-scan`, {
      method: 'POST',
      body: formData,
    })
  },

  async fetchWetScanBlob(id, download = false) {
    const token = getToken()
    const query = download ? '?download=1' : ''
    const res = await fetch(`${API_BASE_URL}/documents/${id}/scan${query}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    if (!res.ok) {
      throw new Error('Gagal memuat berkas hasil scan dari server.')
    }
    return res.blob()
  },

  async verifyWetScan(id, decision, note = '') {
    return request(`/documents/${id}/verify-scan`, {
      method: 'POST',
      body: { decision, note },
    })
  },

  // Super Admin: manajemen user & activity log
  async getVisitors(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/visitors${query ? `?${query}` : ''}`)
  },

  async getVisitorStats(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/visitors/stats${query ? `?${query}` : ''}`)
  },

    async createVisitorReportReference(params = {}) {
    return request('/visitors/report-reference', {
      method: 'POST',
      body: params,
    })
  },

  async exportVisitors(params = {}) {
    const token = getToken()
    const query = new URLSearchParams(params).toString()
    const response = await fetch(`${API_BASE_URL}/visitors/export${query ? `?${query}` : ''}`, {
      headers: { Accept: 'text/csv', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(err.message || `Gagal mengekspor laporan: HTTP ${response.status}`)
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `laporan-buku-tamu-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  },

  getVisitorSignatureUrl(id, which) {
    return `${API_BASE_URL}/visitors/${id}/signature/${which}?token=${encodeURIComponent(getToken())}`
  },

  async getUserStats() {
    return request('/users/stats')
  },

  async getUsers(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/users${query ? `?${query}` : ''}`)
  },

  async createUser(payload) {
    return request('/users', { method: 'POST', body: payload })
  },

  async updateUser(id, payload) {
    return request(`/users/${id}`, { method: 'PUT', body: payload })
  },

  async deactivateUser(id) {
    return request(`/users/${id}`, { method: 'DELETE' })
  },

  async getActivityLogs(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/activity-logs${query ? `?${query}` : ''}`)
  },

  async getActivityLogActions() {
    return request('/activity-logs/actions')
  },

  // Notifications
  async getNotifications(params = {}) {
    const query = new URLSearchParams(params).toString()
    return request(`/notifications${query ? `?${query}` : ''}`)
  },

  async markNotificationAsRead(id) {
    return request(`/notifications/${id}/read`, {
      method: 'PATCH',
    })
  },

  async markNotificationRead(id) {
    return this.markNotificationAsRead(id)
  },

  async markAllNotificationsAsRead() {
    return request('/notifications/read-all', {
      method: 'POST',
    })
  },

  async markAllNotificationsRead() {
    return this.markAllNotificationsAsRead()
  },

  async deleteNotification(id) {
    return request(`/notifications/${id}`, {
      method: 'DELETE',
    })
  },
}

export default api;
