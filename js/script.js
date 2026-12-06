/**
 * MediBook - Shared UI, Data Fetching & Homepage/Catalog Rendering
 */

(function () {
    const db = window.MediBookDB;

    // Escape HTML to prevent XSS when rendering user/DB values
    function escapeHTML(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getInitials(name) {
        if (!name) return 'DR';
        const parts = name.replace(/^Dr\.\s*/i, '').trim().split(/\s+/);
        return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'DR';
    }

    function showDemoBannerIfNeeded() {
        if (db.isSupabaseConfigured) return;
        if (document.getElementById('medibook-demo-banner')) return;
        const banner = document.createElement('div');
        banner.id = 'medibook-demo-banner';
        banner.className = 'demo-banner';
        banner.innerHTML = `
            <i class="fa-solid fa-circle-info"></i>
            <span><strong>Preview Mode Active:</strong> Sample data is loaded locally. Add your Supabase URL &amp; Anon Key in <code>js/supabase.js</code> to connect live PostgreSQL &amp; Auth.</span>
        `;
        document.body.prepend(banner);
    }

    function initMobileNav() {
        const navbar = document.querySelector('.navbar');
        const toggleBtn = document.getElementById('navToggle');
        if (!navbar || !toggleBtn) return;

        toggleBtn.addEventListener('click', () => {
            navbar.classList.toggle('menu-open');
            const expanded = navbar.classList.contains('menu-open');
            toggleBtn.setAttribute('aria-expanded', String(expanded));
        });
    }

    // Icon mapping for specializations
    function getSpecIconClass(iconKey) {
        const map = {
            'heart-pulse': 'fa-solid fa-heart-pulse',
            sparkles: 'fa-solid fa-wand-magic-sparkles',
            baby: 'fa-solid fa-baby',
            bone: 'fa-solid fa-bone',
            brain: 'fa-solid fa-brain',
            stethoscope: 'fa-solid fa-stethoscope'
        };
        return map[iconKey] || 'fa-solid fa-user-doctor';
    }

    // Fetch Specializations (Supabase or Local Demo)
    async function fetchSpecializations() {
        if (db.isSupabaseConfigured && db.client) {
            const { data, error } = await db.client
                .from('specializations')
                .select('*')
                .order('name', { ascending: true });
            if (!error && data) return data;
        }
        return db.loadDemoDB().specializations;
    }

    // Fetch Doctors with joined Specialization name
    async function fetchDoctors({ search = '', specializationId = '', featuredOnly = false } = {}) {
        let doctors = [];
        if (db.isSupabaseConfigured && db.client) {
            let query = db.client
                .from('doctors')
                .select('*, specializations(id, name, icon)')
                .eq('is_active', true)
                .order('is_featured', { ascending: false })
                .order('full_name', { ascending: true });

            if (featuredOnly) query = query.eq('is_featured', true);
            if (specializationId) query = query.eq('specialization_id', specializationId);

            const { data, error } = await query;
            if (!error && data) {
                doctors = data.map((d) => ({
                    ...d,
                    specialization_name: d.specializations?.name || 'Specialist'
                }));
            }
        } else {
            const demo = db.loadDemoDB();
            const specMap = new Map(demo.specializations.map((s) => [s.id, s.name]));
            doctors = demo.doctors
                .filter((d) => d.is_active !== false)
                .map((d) => ({
                    ...d,
                    specialization_name: specMap.get(d.specialization_id) || 'Specialist'
                }));
            if (featuredOnly) doctors = doctors.filter((d) => d.is_featured);
            if (specializationId) doctors = doctors.filter((d) => d.specialization_id === specializationId);
        }

        if (search.trim()) {
            const q = search.trim().toLowerCase();
            doctors = doctors.filter(
                (d) =>
                    d.full_name.toLowerCase().includes(q) ||
                    (d.specialization_name || '').toLowerCase().includes(q) ||
                    (d.qualification || '').toLowerCase().includes(q)
            );
        }
        return doctors;
    }

    async function fetchDoctorById(doctorId) {
        if (!doctorId) return null;
        if (db.isSupabaseConfigured && db.client) {
            const { data, error } = await db.client
                .from('doctors')
                .select('*, specializations(id, name)')
                .eq('id', doctorId)
                .single();
            if (!error && data) {
                return {
                    ...data,
                    specialization_name: data.specializations?.name || 'Specialist'
                };
            }
            return null;
        }
        const demo = db.loadDemoDB();
        const doc = demo.doctors.find((d) => d.id === doctorId);
        if (!doc) return null;
        const spec = demo.specializations.find((s) => s.id === doc.specialization_id);
        return { ...doc, specialization_name: spec ? spec.name : 'Specialist' };
    }

    function createDoctorCardHTML(doc) {
        const initials = getInitials(doc.full_name);
        const safeName = escapeHTML(doc.full_name);
        const safeSpec = escapeHTML(doc.specialization_name || 'Specialist');
        const safeQual = escapeHTML(doc.qualification);
        const photoMarkup = doc.image_url
            ? `<img src="${escapeHTML(doc.image_url)}" alt="${safeName}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
               <div class="doctor-avatar-fallback" style="display:none;">${escapeHTML(initials)}</div>`
            : `<div class="doctor-avatar-fallback">${escapeHTML(initials)}</div>`;

        return `
            <article class="card doctor-card">
                <div class="doctor-photo-wrap">
                    ${photoMarkup}
                    <span class="doctor-badge-rating"><i class="fa-solid fa-star"></i> ${escapeHTML(doc.rating || '4.8')}</span>
                </div>
                <div class="doctor-body">
                    <span class="doctor-spec-tag">${safeSpec}</span>
                    <h3>${safeName}</h3>
                    <div class="doctor-meta">
                        <span><i class="fa-solid fa-graduation-cap"></i> ${safeQual}</span>
                        <span><i class="fa-solid fa-briefcase-medical"></i> ${escapeHTML(doc.experience_years)} yrs experience</span>
                        <span><i class="fa-solid fa-indian-rupee-sign"></i> ₹${escapeHTML(doc.consultation_fee)} Consultation</span>
                    </div>
                    <div class="doctor-actions">
                        <a href="doctor-details.html?id=${encodeURIComponent(doc.id)}" class="btn btn-outline btn-sm">View Profile</a>
                        <a href="booking.html?doctor=${encodeURIComponent(doc.id)}" class="btn btn-primary btn-sm">Book Slot</a>
                    </div>
                </div>
            </article>
        `;
    }

    // Render Homepage Specializations & Featured Doctors
    async function initHomePage() {
        const specGrid = document.getElementById('homeSpecializationsGrid');
        const docsGrid = document.getElementById('featuredDoctorsGrid');
        if (!specGrid && !docsGrid) return;

        if (specGrid) {
            const specs = await fetchSpecializations();
            specGrid.innerHTML = specs
                .slice(0, 6)
                .map(
                    (s) => `
                <article class="card spec-card">
                    <div class="spec-icon"><i class="${getSpecIconClass(s.icon)}"></i></div>
                    <h3>${escapeHTML(s.name)}</h3>
                    <p>${escapeHTML(s.description)}</p>
                    <a href="doctors.html?spec=${encodeURIComponent(s.id)}" class="spec-link">
                        Explore Doctors <i class="fa-solid fa-arrow-right"></i>
                    </a>
                </article>
            `
                )
                .join('');
        }

        if (docsGrid) {
            const featured = await fetchDoctors({ featuredOnly: true });
            const list = featured.length ? featured.slice(0, 4) : (await fetchDoctors()).slice(0, 4);
            docsGrid.innerHTML = list.map(createDoctorCardHTML).join('');
        }
    }

    // Render Doctors Directory Page
    async function initDoctorsPage() {
        const container = document.getElementById('doctorsDirectoryGrid');
        if (!container) return;

        const searchInput = document.getElementById('doctorSearchInput');
        const specSelect = document.getElementById('specializationFilter');
        const clearBtn = document.getElementById('clearFiltersBtn');
        const countEl = document.getElementById('doctorsCountLabel');

        const specs = await fetchSpecializations();
        if (specSelect) {
            specs.forEach((s) => {
                const opt = document.createElement('option');
                opt.value = s.id;
                opt.textContent = s.name;
                specSelect.appendChild(opt);
            });
        }

        const params = new URLSearchParams(window.location.search);
        const initialSpec = params.get('spec') || '';
        const initialQuery = params.get('q') || '';
        if (specSelect && initialSpec) specSelect.value = initialSpec;
        if (searchInput && initialQuery) searchInput.value = initialQuery;

        async function renderList() {
            const docs = await fetchDoctors({
                search: searchInput ? searchInput.value : '',
                specializationId: specSelect ? specSelect.value : ''
            });
            if (countEl) {
                countEl.textContent = `Showing ${docs.length} specialist${docs.length === 1 ? '' : 's'}`;
            }
            if (!docs.length) {
                container.innerHTML = `
                    <div class="empty-state" style="grid-column: 1 / -1;">
                        <i class="fa-solid fa-user-doctor fa-2x" style="color:var(--primary); margin-bottom:0.75rem;"></i>
                        <h3>No doctors matched your search</h3>
                        <p>Try clearing filters or searching another medical specialization.</p>
                    </div>
                `;
                return;
            }
            container.innerHTML = docs.map(createDoctorCardHTML).join('');
        }

        searchInput?.addEventListener('input', renderList);
        specSelect?.addEventListener('change', renderList);
        clearBtn?.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            if (specSelect) specSelect.value = '';
            renderList();
        });

        await renderList();
    }

    // Render Doctor Details Page
    async function initDoctorDetailsPage() {
        const container = document.getElementById('doctorProfileContainer');
        if (!container) return;

        const params = new URLSearchParams(window.location.search);
        let doctorId = params.get('id');
        if (!doctorId) {
            const all = await fetchDoctors();
            doctorId = all[0]?.id;
        }
        const doc = await fetchDoctorById(doctorId);
        if (!doc) {
            container.innerHTML = `
                <div class="empty-state">
                    <h3>Doctor profile not found</h3>
                    <p>Please select a valid specialist from our directory.</p>
                    <a href="doctors.html" class="btn btn-primary" style="margin-top:1rem;">Browse Doctors</a>
                </div>
            `;
            return;
        }

        const initials = getInitials(doc.full_name);
        const days = Array.isArray(doc.available_days) ? doc.available_days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

        container.innerHTML = `
            <div class="card card-static" style="padding: 2rem;">
                <div class="about-grid" style="grid-template-columns: 0.75fr 1.25fr; gap: 2.25rem;">
                    <div>
                        <div class="doctor-photo-wrap" style="height: 320px; border-radius: 20px;">
                            ${
                                doc.image_url
                                    ? `<img src="${escapeHTML(doc.image_url)}" alt="${escapeHTML(doc.full_name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                                       <div class="doctor-avatar-fallback" style="display:none;">${escapeHTML(initials)}</div>`
                                    : `<div class="doctor-avatar-fallback">${escapeHTML(initials)}</div>`
                            }
                            <span class="doctor-badge-rating"><i class="fa-solid fa-star"></i> ${escapeHTML(doc.rating || '4.8')} Rating</span>
                        </div>
                    </div>
                    <div>
                        <span class="section-badge">${escapeHTML(doc.specialization_name)}</span>
                        <h1 style="font-size: 2rem; font-weight: 800; margin-bottom: 0.4rem;">${escapeHTML(doc.full_name)}</h1>
                        <p style="color: var(--primary-dark); font-weight: 600; margin-bottom: 1rem;">${escapeHTML(doc.qualification)}</p>
                        <p style="color: var(--text-muted); margin-bottom: 1.5rem;">${escapeHTML(doc.bio || 'Experienced healthcare specialist committed to patient-centered diagnosis and personalized treatment.')}</p>

                        <div class="about-highlights" style="margin-bottom: 1.5rem;">
                            <div class="highlight-box">
                                <i class="fa-solid fa-briefcase-medical"></i>
                                <h4>${escapeHTML(doc.experience_years)} Years Experience</h4>
                                <p>Senior clinical practitioner</p>
                            </div>
                            <div class="highlight-box">
                                <i class="fa-solid fa-indian-rupee-sign"></i>
                                <h4>₹${escapeHTML(doc.consultation_fee)} Consultation Fee</h4>
                                <p>Transparent OPD pricing</p>
                            </div>
                            <div class="highlight-box">
                                <i class="fa-solid fa-hospital"></i>
                                <h4>${escapeHTML(doc.hospital_room || 'OPD Wing A')}</h4>
                                <p>MediBook Multispecialty</p>
                            </div>
                            <div class="highlight-box">
                                <i class="fa-solid fa-calendar-week"></i>
                                <h4>Available Days</h4>
                                <p>${escapeHTML(days.join(', '))}</p>
                            </div>
                        </div>

                        <div style="display:flex; flex-wrap:wrap; gap: 0.85rem;">
                            <a href="booking.html?doctor=${encodeURIComponent(doc.id)}" class="btn btn-primary btn-lg">
                                <i class="fa-solid fa-calendar-check"></i> Book Appointment Now
                            </a>
                            <a href="doctors.html" class="btn btn-outline btn-lg">
                                <i class="fa-solid fa-arrow-left"></i> All Doctors
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    document.addEventListener('DOMContentLoaded', () => {
        showDemoBannerIfNeeded();
        initMobileNav();
        initHomePage();
        initDoctorsPage();
        initDoctorDetailsPage();
    });

    window.MediBookUI = {
        escapeHTML,
        getInitials,
        fetchSpecializations,
        fetchDoctors,
        fetchDoctorById,
        getSpecIconClass
    };
})();
