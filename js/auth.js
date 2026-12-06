/**
 * MediBook - Authentication, Role-Based Dashboards (Patient & Doctor) & Admin Panel
 */

(function () {
    const db = window.MediBookDB;

    function esc(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showAlert(elId, message, type = 'error') {
        const box = document.getElementById(elId);
        if (!box) return;
        box.className = `alert alert-${type} show`;
        box.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : type === 'info' ? 'fa-circle-info' : 'fa-circle-exclamation'}"></i> <span>${esc(message)}</span>`;
    }

    // Get current authenticated user + profile row
    async function getCurrentSessionProfile() {
        if (db.isSupabaseConfigured && db.client) {
            const { data: { session } } = await db.client.auth.getSession();
            if (!session?.user) return null;

            const { data: profile } = await db.client
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .single();

            if (profile) return profile;
            return {
                id: session.user.id,
                email: session.user.email,
                full_name: session.user.user_metadata?.full_name || session.user.email.split('@')[0],
                phone: session.user.user_metadata?.phone || '',
                role: 'patient'
            };
        }
        return db.getDemoSession();
    }

    async function logoutUser() {
        if (db.isSupabaseConfigured && db.client) {
            await db.client.auth.signOut();
        } else {
            db.setDemoSession(null);
        }
        window.location.href = 'login.html';
    }

    // Update top navbar auth actions across all pages
    async function syncNavbarAuth() {
        const container = document.getElementById('navAuthActions');
        if (!container) return;

        const profile = await getCurrentSessionProfile();
        if (!profile) {
            container.innerHTML = `
                <a href="login.html" class="btn btn-outline btn-sm">Login</a>
                <a href="register.html" class="btn btn-primary btn-sm">Register</a>
            `;
            return;
        }

        const onAdminPage = window.location.pathname.endsWith('admin.html');
        const portalLink =
            profile.role === 'admin' && !onAdminPage ? 'admin.html' : 'dashboard.html';
        const portalLabel =
            profile.role === 'admin'
                ? onAdminPage
                    ? 'Patient View'
                    : 'Admin Panel'
                : profile.role === 'doctor'
                ? 'Doctor Portal'
                : 'My Dashboard';

        container.innerHTML = `
            <a href="${portalLink}" class="btn btn-soft btn-sm">
                <i class="fa-solid fa-user-circle"></i> ${esc(portalLabel)}
            </a>
            <button type="button" id="globalLogoutBtn" class="btn btn-outline btn-sm">
                <i class="fa-solid fa-right-from-bracket"></i> Logout
            </button>
        `;
        document.getElementById('globalLogoutBtn')?.addEventListener('click', logoutUser);
    }

    // =========================================================================
    // LOGIN & REGISTER HANDLERS
    // =========================================================================
    function initLoginPage() {
        const form = document.getElementById('loginForm');
        if (!form) return;

        // Show demo login quick-buttons only when Supabase isn't configured yet
        const demoBox = document.getElementById('demoAccountsBox');
        if (demoBox && db.isSupabaseConfigured) {
            demoBox.style.display = 'none';
        }

        const params = new URLSearchParams(window.location.search);
        const redirectTarget = params.get('redirect');

        async function completeRedirect(profile) {
            if (redirectTarget) {
                window.location.href = redirectTarget;
            } else if (profile.role === 'admin') {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'dashboard.html';
            }
        }

        // Demo quick-login buttons
        document.querySelectorAll('[data-demo-role]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const role = btn.getAttribute('data-demo-role');
                const demo = db.loadDemoDB();
                const user = demo.profiles.find((p) => p.role === role);
                if (user) {
                    db.setDemoSession(user);
                    completeRedirect(user);
                }
            });
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value.trim();
            const password = document.getElementById('loginPassword').value;

            if (!email || !password) {
                showAlert('authAlert', 'Please enter both email and password.');
                return;
            }

            const submitBtn = document.getElementById('loginSubmitBtn');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Signing in...';

            try {
                if (db.isSupabaseConfigured && db.client) {
                    const { data, error } = await db.client.auth.signInWithPassword({ email, password });
                    if (error) throw error;

                    const { data: profile } = await db.client
                        .from('profiles')
                        .select('*')
                        .eq('id', data.user.id)
                        .single();

                    await completeRedirect(profile || { role: 'patient' });
                } else {
                    const demo = db.loadDemoDB();
                    const user = demo.profiles.find(
                        (p) => p.email.toLowerCase() === email.toLowerCase()
                    );
                    if (!user) {
                        throw new Error('Account not found in preview mode. Use a Demo Login button below or register a new patient account.');
                    }
                    db.setDemoSession(user);
                    await completeRedirect(user);
                }
            } catch (err) {
                showAlert('authAlert', err.message || 'Invalid login credentials.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Sign In';
            }
        });
    }

    function initRegisterPage() {
        const form = document.getElementById('registerForm');
        if (!form) return;

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fullName = document.getElementById('regFullName').value.trim();
            const email = document.getElementById('regEmail').value.trim();
            const phone = document.getElementById('regPhone').value.trim();
            const gender = document.getElementById('regGender').value;
            const password = document.getElementById('regPassword').value;
            const confirmPassword = document.getElementById('regConfirmPassword').value;

            if (fullName.length < 3) {
                showAlert('authAlert', 'Please enter your full name (at least 3 characters).');
                return;
            }
            if (!/^\S+@\S+\.\S+$/.test(email)) {
                showAlert('authAlert', 'Please enter a valid email address.');
                return;
            }
            if (phone.replace(/\D/g, '').length < 10) {
                showAlert('authAlert', 'Please enter a valid 10-digit mobile number.');
                return;
            }
            if (password.length < 6) {
                showAlert('authAlert', 'Password must be at least 6 characters long.');
                return;
            }
            if (password !== confirmPassword) {
                showAlert('authAlert', 'Passwords do not match.');
                return;
            }

            const submitBtn = document.getElementById('registerSubmitBtn');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Creating account...';

            try {
                if (db.isSupabaseConfigured && db.client) {
                    const { data, error } = await db.client.auth.signUp({
                        email,
                        password,
                        options: {
                            data: {
                                full_name: fullName,
                                phone,
                                gender
                            }
                        }
                    });
                    if (error) throw error;

                    if (data.session) {
                        showAlert('authAlert', 'Registration successful! Redirecting to your dashboard...', 'success');
                        setTimeout(() => {
                            window.location.href = 'dashboard.html';
                        }, 1000);
                    } else {
                        showAlert(
                            'authAlert',
                            'Account created! Please check your email inbox to confirm your address before logging in.',
                            'info'
                        );
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Create Patient Account';
                    }
                } else {
                    const demo = db.loadDemoDB();
                    if (demo.profiles.some((p) => p.email.toLowerCase() === email.toLowerCase())) {
                        throw new Error('An account with this email already exists.');
                    }
                    const newProfile = {
                        id: 'user-' + Date.now(),
                        full_name: fullName,
                        email,
                        phone,
                        gender,
                        role: 'patient',
                        created_at: new Date().toISOString()
                    };
                    demo.profiles.push(newProfile);
                    db.saveDemoDB(demo);
                    db.setDemoSession(newProfile);
                    showAlert('authAlert', 'Patient account created! Redirecting...', 'success');
                    setTimeout(() => {
                        window.location.href = 'dashboard.html';
                    }, 900);
                }
            } catch (err) {
                showAlert('authAlert', err.message || 'Could not complete registration.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Create Patient Account';
            }
        });
    }

    // =========================================================================
    // PATIENT & DOCTOR DASHBOARD (dashboard.html)
    // =========================================================================
    async function initDashboardPage() {
        const root = document.getElementById('dashboardContent');
        if (!root) return;

        const profile = await getCurrentSessionProfile();
        if (!profile) {
            window.location.href = 'login.html?redirect=dashboard.html';
            return;
        }

        const bannerTitle = document.getElementById('dashWelcomeTitle');
        const bannerSub = document.getElementById('dashWelcomeSub');
        if (bannerTitle) bannerTitle.textContent = `Welcome, ${profile.full_name}`;
        if (bannerSub) {
            bannerSub.textContent =
                profile.role === 'doctor'
                    ? 'Doctor Portal – Review patient requests, accept/reject appointments & manage your slots'
                    : profile.role === 'admin'
                    ? 'Administrator Account – Switch to the full Admin Console anytime'
                    : 'Patient Portal – View upcoming appointments, booking codes & visit history';
        }

        if (profile.role === 'doctor') {
            await renderDoctorDashboard(root, profile);
        } else {
            await renderPatientDashboard(root, profile);
        }
    }

    async function renderPatientDashboard(root, profile) {
        let appointments = [];

        if (db.isSupabaseConfigured && db.client) {
            const { data, error } = await db.client
                .from('appointments')
                .select('*, doctors(full_name, hospital_room, specializations(name))')
                .eq('patient_id', profile.id)
                .order('appointment_date', { ascending: false });
            if (!error && data) {
                appointments = data.map((a) => ({
                    ...a,
                    doctor_name: a.doctors?.full_name || 'Doctor',
                    specialization_name: a.doctors?.specializations?.name || 'Specialist',
                    hospital_room: a.doctors?.hospital_room || 'OPD'
                }));
            }
        } else {
            const demo = db.loadDemoDB();
            const docMap = new Map(demo.doctors.map((d) => [d.id, d]));
            const specMap = new Map(demo.specializations.map((s) => [s.id, s.name]));
            appointments = demo.appointments
                .filter((a) => a.patient_id === profile.id)
                .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date))
                .map((a) => {
                    const doc = docMap.get(a.doctor_id);
                    return {
                        ...a,
                        doctor_name: doc?.full_name || 'Doctor',
                        specialization_name: specMap.get(doc?.specialization_id) || 'Specialist',
                        hospital_room: doc?.hospital_room || 'OPD'
                    };
                });
        }

        const total = appointments.length;
        const confirmed = appointments.filter((a) => a.status === 'confirmed').length;
        const pending = appointments.filter((a) => a.status === 'pending').length;
        const cancelled = appointments.filter((a) => a.status === 'cancelled' || a.status === 'rejected').length;

        root.innerHTML = `
            ${profile.role === 'admin' ? `
                <div class="alert alert-info show" style="justify-content:space-between; flex-wrap:wrap;">
                    <span><i class="fa-solid fa-shield-halved"></i> You are signed in as <strong>Admin</strong>. Open the Admin Console to manage doctors, specializations &amp; all appointments.</span>
                    <a href="admin.html" class="btn btn-primary btn-sm">Open Admin Console</a>
                </div>
            ` : ''}

            <div class="dashboard-stats">
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-calendar-check"></i></div>
                    <div><h3>${total}</h3><p>Total Appointments</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:var(--success); background:#ecfdf5;"><i class="fa-solid fa-circle-check"></i></div>
                    <div><h3>${confirmed}</h3><p>Confirmed Visits</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:#d97706; background:#fffbeb;"><i class="fa-solid fa-hourglass-half"></i></div>
                    <div><h3>${pending}</h3><p>Pending Approval</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:var(--danger); background:#fef2f2;"><i class="fa-solid fa-ban"></i></div>
                    <div><h3>${cancelled}</h3><p>Cancelled / Rejected</p></div>
                </div>
            </div>

            <div class="card card-static">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1.25rem;">
                    <div>
                        <h2 style="font-size:1.3rem;">My Appointment History</h2>
                        <p style="font-size:0.88rem; color:var(--text-muted);">Track live doctor approvals or cancel upcoming visits.</p>
                    </div>
                    <a href="booking.html" class="btn btn-primary">
                        <i class="fa-solid fa-plus"></i> Book New Appointment
                    </a>
                </div>

                ${
                    !appointments.length
                        ? `<div class="empty-state">
                                <i class="fa-regular fa-calendar-xmark fa-2x" style="color:var(--primary); margin-bottom:0.6rem;"></i>
                                <h3>No appointments booked yet</h3>
                                <p>Pick a doctor and reserve your preferred time slot on our calendar.</p>
                                <a href="booking.html" class="btn btn-primary" style="margin-top:1rem;">Book First Appointment</a>
                           </div>`
                        : `<div class="table-responsive">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Booking ID</th>
                                        <th>Doctor</th>
                                        <th>Date &amp; Time</th>
                                        <th>Room</th>
                                        <th>Reason</th>
                                        <th>Status</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${appointments
                                        .map((a) => {
                                            const canCancel = a.status === 'pending' || a.status === 'confirmed';
                                            return `
                                                <tr>
                                                    <td><strong>${esc(a.booking_code)}</strong></td>
                                                    <td>
                                                        <strong>${esc(a.doctor_name)}</strong><br>
                                                        <small style="color:var(--text-light);">${esc(a.specialization_name)}</small>
                                                    </td>
                                                    <td>
                                                        <strong>${esc(a.appointment_date)}</strong><br>
                                                        <small style="color:var(--primary); font-weight:600;">${esc(a.slot_time)}</small>
                                                    </td>
                                                    <td>${esc(a.hospital_room)}</td>
                                                    <td>${esc(a.reason || 'General Consultation')}</td>
                                                    <td><span class="status-badge status-${esc(a.status)}">${esc(a.status)}</span></td>
                                                    <td>
                                                        ${
                                                            canCancel
                                                                ? `<button class="btn btn-danger btn-sm cancel-appt-btn" data-id="${esc(a.id)}">Cancel</button>`
                                                                : `<span style="color:var(--text-light); font-size:0.82rem;">—</span>`
                                                        }
                                                    </td>
                                                </tr>
                                            `;
                                        })
                                        .join('')}
                                </tbody>
                            </table>
                        </div>`
                }
            </div>
        `;

        root.querySelectorAll('.cancel-appt-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const apptId = btn.getAttribute('data-id');
                if (!confirm('Are you sure you want to cancel this appointment? The time slot will be released.')) return;

                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client
                        .from('appointments')
                        .update({ status: 'cancelled' })
                        .eq('id', apptId);
                    if (error) {
                        alert('Error cancelling appointment: ' + error.message);
                        return;
                    }
                } else {
                    const demo = db.loadDemoDB();
                    const item = demo.appointments.find((x) => x.id === apptId);
                    if (item) item.status = 'cancelled';
                    db.saveDemoDB(demo);
                }
                await renderPatientDashboard(root, profile);
            });
        });
    }

    async function renderDoctorDashboard(root, profile, activeTab = 'requests') {
        let doctor = null;
        let appointments = [];
        let timeSlots = [];

        if (db.isSupabaseConfigured && db.client) {
            const { data: docData } = await db.client
                .from('doctors')
                .select('*, specializations(name)')
                .eq('profile_id', profile.id)
                .single();
            doctor = docData;

            if (doctor) {
                const { data: apptData } = await db.client
                    .from('appointments')
                    .select('*')
                    .eq('doctor_id', doctor.id)
                    .order('appointment_date', { ascending: true });
                appointments = apptData || [];

                const { data: slotData } = await db.client
                    .from('time_slots')
                    .select('*')
                    .eq('doctor_id', doctor.id)
                    .order('slot_order', { ascending: true });
                timeSlots = slotData || [];
            }
        } else {
            const demo = db.loadDemoDB();
            doctor =
                demo.doctors.find((d) => d.profile_id === profile.id) ||
                demo.doctors.find((d) => d.email === profile.email) ||
                demo.doctors[0];
            if (doctor) {
                const spec = demo.specializations.find((s) => s.id === doctor.specialization_id);
                doctor = { ...doctor, specializations: { name: spec?.name || 'Specialist' } };
                appointments = demo.appointments
                    .filter((a) => a.doctor_id === doctor.id)
                    .sort((a, b) => a.appointment_date.localeCompare(b.appointment_date));
                timeSlots = demo.time_slots
                    .filter((s) => s.doctor_id === doctor.id)
                    .sort((a, b) => a.slot_order - b.slot_order);
            }
        }

        if (!doctor) {
            root.innerHTML = `
                <div class="empty-state">
                    <h3>Doctor Profile Not Linked Yet</h3>
                    <p>Ask your hospital administrator to link your account ID in the Doctors table (<code>profile_id</code>).</p>
                </div>
            `;
            return;
        }

        const total = appointments.length;
        const pending = appointments.filter((a) => a.status === 'pending').length;
        const confirmed = appointments.filter((a) => a.status === 'confirmed').length;
        const activeSlots = timeSlots.filter((s) => s.is_active).length;

        root.innerHTML = `
            <div class="dashboard-stats">
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-users"></i></div>
                    <div><h3>${total}</h3><p>Total Requests</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:#d97706; background:#fffbeb;"><i class="fa-solid fa-clock"></i></div>
                    <div><h3>${pending}</h3><p>Pending Approval</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:var(--success); background:#ecfdf5;"><i class="fa-solid fa-calendar-check"></i></div>
                    <div><h3>${confirmed}</h3><p>Confirmed Visits</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-sliders"></i></div>
                    <div><h3>${activeSlots}</h3><p>Active Daily Slots</p></div>
                </div>
            </div>

            <div class="tabs">
                <button class="tab-btn ${activeTab === 'requests' ? 'active' : ''}" data-doc-tab="requests">Appointment Requests</button>
                <button class="tab-btn ${activeTab === 'slots' ? 'active' : ''}" data-doc-tab="slots">Manage My Time Slots</button>
            </div>

            <div class="tab-panel ${activeTab === 'requests' ? 'active' : ''}" id="doc-tab-requests">
                <div class="card card-static">
                    <h2 style="font-size:1.25rem; margin-bottom:1rem;">Patient Appointment Requests (${esc(doctor.full_name)})</h2>
                    ${
                        !appointments.length
                            ? `<div class="empty-state"><p>No patient appointment requests yet.</p></div>`
                            : `<div class="table-responsive">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Code</th>
                                            <th>Patient Details</th>
                                            <th>Date &amp; Slot</th>
                                            <th>Reason</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${appointments
                                            .map(
                                                (a) => `
                                            <tr>
                                                <td><strong>${esc(a.booking_code)}</strong></td>
                                                <td>
                                                    <strong>${esc(a.patient_name)}</strong><br>
                                                    <small style="color:var(--text-light);">${esc(a.patient_phone || 'N/A')}</small>
                                                </td>
                                                <td>
                                                    <strong>${esc(a.appointment_date)}</strong><br>
                                                    <small style="color:var(--primary); font-weight:600;">${esc(a.slot_time)}</small>
                                                </td>
                                                <td>${esc(a.reason || 'Consultation')}</td>
                                                <td><span class="status-badge status-${esc(a.status)}">${esc(a.status)}</span></td>
                                                <td style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                                                    ${
                                                        a.status === 'pending'
                                                            ? `<button class="btn btn-success btn-sm doc-status-btn" data-id="${esc(a.id)}" data-status="confirmed">Accept</button>
                                                               <button class="btn btn-danger btn-sm doc-status-btn" data-id="${esc(a.id)}" data-status="rejected">Reject</button>`
                                                            : a.status === 'confirmed'
                                                            ? `<button class="btn btn-soft btn-sm doc-status-btn" data-id="${esc(a.id)}" data-status="completed">Mark Completed</button>`
                                                            : `<span style="color:var(--text-light); font-size:0.82rem;">No action</span>`
                                                    }
                                                </td>
                                            </tr>
                                        `
                                            )
                                            .join('')}
                                    </tbody>
                                </table>
                            </div>`
                    }
                </div>
            </div>

            <div class="tab-panel ${activeTab === 'slots' ? 'active' : ''}" id="doc-tab-slots">
                <div class="card card-static">
                    <h2 style="font-size:1.25rem; margin-bottom:0.5rem;">Manage Available Time Slots</h2>
                    <p style="font-size:0.88rem; color:var(--text-muted); margin-bottom:1.25rem;">
                        Toggle slots on/off or add new consultation timings for patients to book.
                    </p>

                    <form id="docAddSlotForm" style="display:flex; gap:0.75rem; flex-wrap:wrap; margin-bottom:1.5rem;">
                        <input type="text" id="docNewSlotTime" class="form-control" style="max-width:240px;" placeholder="e.g., 05:30 PM" required>
                        <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus"></i> Add Slot</button>
                    </form>

                    <div class="slots-grid" style="grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));">
                        ${timeSlots
                            .map(
                                (s) => `
                            <div class="card card-static" style="padding:0.9rem; display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                                <div>
                                    <strong style="white-space:nowrap;">${esc(s.slot_time)}</strong><br>
                                    <small style="color:${s.is_active ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">
                                        ${s.is_active ? 'Active' : 'Disabled'}
                                    </small>
                                </div>
                                <div style="display:flex; gap:0.35rem;">
                                    <button class="btn btn-soft btn-sm toggle-doc-slot" data-id="${esc(s.id)}" data-active="${s.is_active}">
                                        ${s.is_active ? 'Pause' : 'Enable'}
                                    </button>
                                    <button class="btn btn-danger btn-sm delete-doc-slot" data-id="${esc(s.id)}" title="Remove slot">
                                        <i class="fa-solid fa-trash"></i>
                                    </button>
                                </div>
                            </div>
                        `
                            )
                            .join('')}
                    </div>
                </div>
            </div>
        `;

        // Tab switching
        root.querySelectorAll('[data-doc-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                root.querySelectorAll('[data-doc-tab]').forEach((b) => b.classList.remove('active'));
                root.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(`doc-tab-${btn.getAttribute('data-doc-tab')}`).classList.add('active');
            });
        });

        // Update appointment status
        root.querySelectorAll('.doc-status-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const apptId = btn.getAttribute('data-id');
                const nextStatus = btn.getAttribute('data-status');
                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client
                        .from('appointments')
                        .update({ status: nextStatus })
                        .eq('id', apptId);
                    if (error) return alert(error.message);
                } else {
                    const demo = db.loadDemoDB();
                    const item = demo.appointments.find((a) => a.id === apptId);
                    if (item) item.status = nextStatus;
                    db.saveDemoDB(demo);
                }
                await renderDoctorDashboard(root, profile);
            });
        });

        // Add slot
        document.getElementById('docAddSlotForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const slotTime = document.getElementById('docNewSlotTime').value.trim();
            if (!slotTime) return;
            const nextOrder = timeSlots.length + 1;

            if (db.isSupabaseConfigured && db.client) {
                const { error } = await db.client.from('time_slots').insert({
                    doctor_id: doctor.id,
                    slot_time: slotTime,
                    slot_order: nextOrder,
                    is_active: true
                });
                if (error) return alert(error.message);
            } else {
                const demo = db.loadDemoDB();
                if (demo.time_slots.some((s) => s.doctor_id === doctor.id && s.slot_time === slotTime)) {
                    return alert('Slot already exists.');
                }
                demo.time_slots.push({
                    id: `${doctor.id}-slot-${Date.now()}`,
                    doctor_id: doctor.id,
                    slot_time: slotTime,
                    slot_order: nextOrder,
                    is_active: true
                });
                db.saveDemoDB(demo);
            }
            await renderDoctorDashboard(root, profile, 'slots');
        });

        // Toggle slot
        root.querySelectorAll('.toggle-doc-slot').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                const currentlyActive = btn.getAttribute('data-active') === 'true';
                if (db.isSupabaseConfigured && db.client) {
                    await db.client.from('time_slots').update({ is_active: !currentlyActive }).eq('id', id);
                } else {
                    const demo = db.loadDemoDB();
                    const slot = demo.time_slots.find((s) => s.id === id);
                    if (slot) slot.is_active = !currentlyActive;
                    db.saveDemoDB(demo);
                }
                await renderDoctorDashboard(root, profile, 'slots');
            });
        });

        // Delete slot
        root.querySelectorAll('.delete-doc-slot').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                if (!confirm('Delete this consultation time slot?')) return;
                if (db.isSupabaseConfigured && db.client) {
                    await db.client.from('time_slots').delete().eq('id', id);
                } else {
                    const demo = db.loadDemoDB();
                    demo.time_slots = demo.time_slots.filter((s) => s.id !== id);
                    db.saveDemoDB(demo);
                }
                await renderDoctorDashboard(root, profile, 'slots');
            });
        });
    }

    // =========================================================================
    // ADMIN PANEL (admin.html)
    // =========================================================================
    async function initAdminPage() {
        const root = document.getElementById('adminDashboardRoot');
        if (!root) return;

        const profile = await getCurrentSessionProfile();
        if (!profile || profile.role !== 'admin') {
            root.innerHTML = `
                <div class="card card-static empty-state">
                    <i class="fa-solid fa-lock fa-2x" style="color:var(--primary); margin-bottom:0.75rem;"></i>
                    <h2>Admin Access Required</h2>
                    <p style="margin-bottom:1.25rem;">Please sign in with an administrator account to manage doctors, specializations, and hospital slots.</p>
                    <div style="display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;">
                        <a href="login.html?redirect=admin.html" class="btn btn-primary">Go to Login</a>
                        ${
                            !db.isSupabaseConfigured
                                ? `<button type="button" id="quickDemoAdminBtn" class="btn btn-outline">Sign in as Demo Admin</button>`
                                : ''
                        }
                    </div>
                </div>
            `;
            document.getElementById('quickDemoAdminBtn')?.addEventListener('click', () => {
                const demo = db.loadDemoDB();
                const admin = demo.profiles.find((p) => p.role === 'admin');
                if (admin) {
                    db.setDemoSession(admin);
                    window.location.reload();
                }
            });
            return;
        }

        await renderAdminWorkspace(root);
    }

    async function renderAdminWorkspace(root, activeTab = 'doctors') {
        let specializations = [];
        let doctors = [];
        let appointments = [];
        let patientCount = 0;
        let timeSlots = [];

        if (db.isSupabaseConfigured && db.client) {
            const [specRes, docRes, apptRes, profRes, slotRes] = await Promise.all([
                db.client.from('specializations').select('*').order('name'),
                db.client.from('doctors').select('*, specializations(name)').order('full_name'),
                db.client.from('appointments').select('*, doctors(full_name)').order('appointment_date', { ascending: false }),
                db.client.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'patient'),
                db.client.from('time_slots').select('*').order('slot_order')
            ]);
            specializations = specRes.data || [];
            doctors = (docRes.data || []).map((d) => ({ ...d, specialization_name: d.specializations?.name || 'General' }));
            appointments = (apptRes.data || []).map((a) => ({ ...a, doctor_name: a.doctors?.full_name || 'Doctor' }));
            patientCount = profRes.count || 0;
            timeSlots = slotRes.data || [];
        } else {
            const demo = db.loadDemoDB();
            specializations = demo.specializations;
            const specMap = new Map(specializations.map((s) => [s.id, s.name]));
            doctors = demo.doctors.map((d) => ({ ...d, specialization_name: specMap.get(d.specialization_id) || 'General' }));
            const docMap = new Map(doctors.map((d) => [d.id, d.full_name]));
            appointments = demo.appointments
                .slice()
                .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date))
                .map((a) => ({ ...a, doctor_name: docMap.get(a.doctor_id) || 'Doctor' }));
            patientCount = demo.profiles.filter((p) => p.role === 'patient').length;
            timeSlots = demo.time_slots;
        }

        const pendingCount = appointments.filter((a) => a.status === 'pending').length;

        root.innerHTML = `
            <div class="dashboard-stats">
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-hospital-user"></i></div>
                    <div><h3>${patientCount}</h3><p>Registered Patients</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-user-doctor"></i></div>
                    <div><h3>${doctors.length}</h3><p>Total Doctors</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon"><i class="fa-solid fa-calendar-check"></i></div>
                    <div><h3>${appointments.length}</h3><p>Total Appointments</p></div>
                </div>
                <div class="dash-stat-card">
                    <div class="dash-stat-icon" style="color:#d97706; background:#fffbeb;"><i class="fa-solid fa-clock"></i></div>
                    <div><h3>${pendingCount}</h3><p>Pending Approvals</p></div>
                </div>
            </div>

            <div class="tabs">
                <button class="tab-btn ${activeTab === 'doctors' ? 'active' : ''}" data-admin-tab="doctors">Doctors (${doctors.length})</button>
                <button class="tab-btn ${activeTab === 'specializations' ? 'active' : ''}" data-admin-tab="specializations">Specializations (${specializations.length})</button>
                <button class="tab-btn ${activeTab === 'appointments' ? 'active' : ''}" data-admin-tab="appointments">All Appointments (${appointments.length})</button>
                <button class="tab-btn ${activeTab === 'slots' ? 'active' : ''}" data-admin-tab="slots">Manage Time Slots</button>
            </div>

            <!-- DOCTORS TAB -->
            <div class="tab-panel ${activeTab === 'doctors' ? 'active' : ''}" id="admin-tab-doctors">
                <div class="card card-static">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1.25rem;">
                        <h2 style="font-size:1.25rem;">Manage Doctors</h2>
                        <button type="button" id="openAddDoctorBtn" class="btn btn-primary btn-sm">
                            <i class="fa-solid fa-plus"></i> Add New Doctor
                        </button>
                    </div>
                    <div class="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th>Doctor</th>
                                    <th>Specialization</th>
                                    <th>Experience</th>
                                    <th>Fee</th>
                                    <th>Room</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${doctors
                                    .map(
                                        (d) => `
                                    <tr>
                                        <td>
                                            <strong>${esc(d.full_name)}</strong><br>
                                            <small style="color:var(--text-light);">${esc(d.qualification)}</small>
                                        </td>
                                        <td><span class="doctor-spec-tag">${esc(d.specialization_name)}</span></td>
                                        <td>${esc(d.experience_years)} yrs</td>
                                        <td>₹${esc(d.consultation_fee)}</td>
                                        <td>${esc(d.hospital_room || 'OPD')}</td>
                                        <td style="display:flex; gap:0.45rem;">
                                            <button class="btn btn-soft btn-sm edit-doctor-btn" data-id="${esc(d.id)}">Edit</button>
                                            <button class="btn btn-danger btn-sm delete-doctor-btn" data-id="${esc(d.id)}">Delete</button>
                                        </td>
                                    </tr>
                                `
                                    )
                                    .join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- SPECIALIZATIONS TAB -->
            <div class="tab-panel ${activeTab === 'specializations' ? 'active' : ''}" id="admin-tab-specializations">
                <div class="grid-2">
                    <div class="card card-static">
                        <h2 style="font-size:1.2rem; margin-bottom:1rem;">Add Medical Specialization</h2>
                        <form id="addSpecForm">
                            <div class="form-group">
                                <label for="specNameInput">Department Name</label>
                                <input type="text" id="specNameInput" class="form-control" placeholder="e.g., Ophthalmology" required>
                            </div>
                            <div class="form-group">
                                <label for="specDescInput">Description</label>
                                <textarea id="specDescInput" class="form-control" rows="3" placeholder="Short overview of services..." required></textarea>
                            </div>
                            <div class="form-group">
                                <label for="specIconInput">Icon Style</label>
                                <select id="specIconInput" class="form-control">
                                    <option value="stethoscope">Stethoscope (General)</option>
                                    <option value="heart-pulse">Heart Pulse (Cardiology)</option>
                                    <option value="brain">Brain (Neurology)</option>
                                    <option value="bone">Bone (Orthopedics)</option>
                                    <option value="baby">Baby (Pediatrics)</option>
                                    <option value="sparkles">Sparkles (Dermatology)</option>
                                </select>
                            </div>
                            <button type="submit" class="btn btn-primary">Add Specialization</button>
                        </form>
                    </div>

                    <div class="card card-static">
                        <h2 style="font-size:1.2rem; margin-bottom:1rem;">Existing Specializations</h2>
                        <div style="display:flex; flex-direction:column; gap:0.75rem;">
                            ${specializations
                                .map(
                                    (s) => `
                                <div style="display:flex; justify-content:space-between; align-items:center; padding:0.85rem; border:1px solid var(--border); border-radius:12px;">
                                    <div>
                                        <strong>${esc(s.name)}</strong>
                                        <p style="font-size:0.82rem; color:var(--text-muted);">${esc(s.description)}</p>
                                    </div>
                                    <button class="btn btn-danger btn-sm delete-spec-btn" data-id="${esc(s.id)}">
                                        <i class="fa-solid fa-trash"></i>
                                    </button>
                                </div>
                            `
                                )
                                .join('')}
                        </div>
                    </div>
                </div>
            </div>

            <!-- APPOINTMENTS TAB -->
            <div class="tab-panel ${activeTab === 'appointments' ? 'active' : ''}" id="admin-tab-appointments">
                <div class="card card-static">
                    <h2 style="font-size:1.25rem; margin-bottom:1rem;">All Hospital Appointments</h2>
                    <div class="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th>Code</th>
                                    <th>Patient</th>
                                    <th>Doctor</th>
                                    <th>Date &amp; Slot</th>
                                    <th>Status</th>
                                    <th>Update Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${appointments
                                    .map(
                                        (a) => `
                                    <tr>
                                        <td><strong>${esc(a.booking_code)}</strong></td>
                                        <td>
                                            <strong>${esc(a.patient_name)}</strong><br>
                                            <small style="color:var(--text-light);">${esc(a.patient_phone || '')}</small>
                                        </td>
                                        <td>${esc(a.doctor_name)}</td>
                                        <td>${esc(a.appointment_date)} <br><small style="color:var(--primary); font-weight:600;">${esc(a.slot_time)}</small></td>
                                        <td><span class="status-badge status-${esc(a.status)}">${esc(a.status)}</span></td>
                                        <td>
                                            <select class="form-control admin-appt-status" data-id="${esc(a.id)}" style="padding:0.4rem 0.6rem; font-size:0.85rem;">
                                                ${['pending', 'confirmed', 'completed', 'cancelled', 'rejected']
                                                    .map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`)
                                                    .join('')}
                                            </select>
                                        </td>
                                    </tr>
                                `
                                    )
                                    .join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- TIME SLOTS TAB -->
            <div class="tab-panel ${activeTab === 'slots' ? 'active' : ''}" id="admin-tab-slots">
                <div class="card card-static">
                    <h2 style="font-size:1.25rem; margin-bottom:1rem;">Manage Doctor Consultation Time Slots</h2>
                    <div style="display:flex; flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem; align-items:end;">
                        <div class="form-group" style="margin-bottom:0; min-width:250px;">
                            <label for="adminSlotDoctorSelect">Select Doctor</label>
                            <select id="adminSlotDoctorSelect" class="form-control">
                                ${doctors.map((d) => `<option value="${esc(d.id)}">${esc(d.full_name)}</option>`).join('')}
                            </select>
                        </div>
                        <form id="adminAddSlotForm" style="display:flex; gap:0.65rem; align-items:end;">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="adminNewSlotInput">New Slot Time</label>
                                <input type="text" id="adminNewSlotInput" class="form-control" placeholder="e.g., 06:00 PM" required>
                            </div>
                            <button type="submit" class="btn btn-primary">Add Slot</button>
                        </form>
                    </div>
                    <div id="adminSlotsList" class="slots-grid" style="grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));"></div>
                </div>
            </div>

            <!-- Doctor Add/Edit Modal -->
            <div class="modal-backdrop" id="doctorModal">
                <div class="modal-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem;">
                        <h2 id="doctorModalTitle" style="font-size:1.3rem;">Add New Doctor</h2>
                        <button type="button" id="closeDoctorModal" class="cal-btn"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <form id="doctorForm">
                        <input type="hidden" id="editDoctorId">
                        <div class="form-group">
                            <label for="docNameInput">Full Name</label>
                            <input type="text" id="docNameInput" class="form-control" placeholder="Dr. Kavita Mehta" required>
                        </div>
                        <div class="form-group">
                            <label for="docEmailInput">Email</label>
                            <input type="email" id="docEmailInput" class="form-control" placeholder="kavita@medibook.org" required>
                        </div>
                        <div class="form-group">
                            <label for="docSpecInput">Specialization</label>
                            <select id="docSpecInput" class="form-control" required>
                                ${specializations.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="docQualInput">Qualification</label>
                            <input type="text" id="docQualInput" class="form-control" placeholder="MBBS, MD" required>
                        </div>
                        <div class="grid-2" style="gap:0.85rem;">
                            <div class="form-group">
                                <label for="docExpInput">Experience (Years)</label>
                                <input type="number" id="docExpInput" class="form-control" min="0" value="5" required>
                            </div>
                            <div class="form-group">
                                <label for="docFeeInput">Fee (₹)</label>
                                <input type="number" id="docFeeInput" class="form-control" min="0" value="600" required>
                            </div>
                        </div>
                        <div class="form-group">
                            <label for="docRoomInput">Hospital Room</label>
                            <input type="text" id="docRoomInput" class="form-control" value="OPD Wing B">
                        </div>
                        <div class="form-group">
                            <label for="docBioInput">Short Bio</label>
                            <textarea id="docBioInput" class="form-control" rows="2"></textarea>
                        </div>
                        <div style="display:flex; align-items:center; gap:0.5rem; margin-bottom:1.25rem;">
                            <input type="checkbox" id="docFeaturedInput">
                            <label for="docFeaturedInput" style="font-weight:600; font-size:0.9rem;">Feature on Homepage</label>
                        </div>
                        <button type="submit" class="btn btn-primary" style="width:100%;">Save Doctor</button>
                    </form>
                </div>
            </div>
        `;

        // Tab Switching
        root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const target = btn.getAttribute('data-admin-tab');
                root.querySelectorAll('[data-admin-tab]').forEach((b) => b.classList.remove('active'));
                root.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(`admin-tab-${target}`).classList.add('active');
            });
        });

        // Doctor Modal Handlers
        const modal = document.getElementById('doctorModal');
        const openAddBtn = document.getElementById('openAddDoctorBtn');
        const closeBtn = document.getElementById('closeDoctorModal');
        const docForm = document.getElementById('doctorForm');

        openAddBtn?.addEventListener('click', () => {
            document.getElementById('doctorModalTitle').textContent = 'Add New Doctor';
            document.getElementById('editDoctorId').value = '';
            docForm.reset();
            modal.classList.add('show');
        });

        closeBtn?.addEventListener('click', () => modal.classList.remove('show'));

        root.querySelectorAll('.edit-doctor-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const doc = doctors.find((d) => d.id === btn.getAttribute('data-id'));
                if (!doc) return;
                document.getElementById('doctorModalTitle').textContent = 'Edit Doctor Details';
                document.getElementById('editDoctorId').value = doc.id;
                document.getElementById('docNameInput').value = doc.full_name;
                document.getElementById('docEmailInput').value = doc.email || '';
                document.getElementById('docSpecInput').value = doc.specialization_id || '';
                document.getElementById('docQualInput').value = doc.qualification;
                document.getElementById('docExpInput').value = doc.experience_years;
                document.getElementById('docFeeInput').value = doc.consultation_fee;
                document.getElementById('docRoomInput').value = doc.hospital_room || '';
                document.getElementById('docBioInput').value = doc.bio || '';
                document.getElementById('docFeaturedInput').checked = !!doc.is_featured;
                modal.classList.add('show');
            });
        });

        docForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('editDoctorId').value;
            const payload = {
                full_name: document.getElementById('docNameInput').value.trim(),
                email: document.getElementById('docEmailInput').value.trim(),
                specialization_id: document.getElementById('docSpecInput').value,
                qualification: document.getElementById('docQualInput').value.trim(),
                experience_years: Number(document.getElementById('docExpInput').value),
                consultation_fee: Number(document.getElementById('docFeeInput').value),
                hospital_room: document.getElementById('docRoomInput').value.trim(),
                bio: document.getElementById('docBioInput').value.trim(),
                is_featured: document.getElementById('docFeaturedInput').checked,
                is_active: true
            };

            if (db.isSupabaseConfigured && db.client) {
                if (id) {
                    const { error } = await db.client.from('doctors').update(payload).eq('id', id);
                    if (error) return alert(error.message);
                } else {
                    const { data: newDoc, error } = await db.client.from('doctors').insert(payload).select().single();
                    if (error) return alert(error.message);
                    // Seed default consultation slots for the newly added doctor
                    const slotRows = db.DEFAULT_SLOTS.map((s) => ({
                        doctor_id: newDoc.id,
                        slot_time: s.time,
                        slot_order: s.order,
                        is_active: true
                    }));
                    await db.client.from('time_slots').insert(slotRows);
                }
            } else {
                const demo = db.loadDemoDB();
                if (id) {
                    const idx = demo.doctors.findIndex((d) => d.id === id);
                    if (idx !== -1) demo.doctors[idx] = { ...demo.doctors[idx], ...payload };
                } else {
                    const newId = 'doc-' + Date.now();
                    demo.doctors.push({
                        id: newId,
                        profile_id: null,
                        available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                        rating: 4.8,
                        ...payload
                    });
                    db.DEFAULT_SLOTS.forEach((s) => {
                        demo.time_slots.push({
                            id: `${newId}-slot-${s.order}`,
                            doctor_id: newId,
                            slot_time: s.time,
                            slot_order: s.order,
                            is_active: true
                        });
                    });
                }
                db.saveDemoDB(demo);
            }
            modal.classList.remove('show');
            await renderAdminWorkspace(root, 'doctors');
        });

        root.querySelectorAll('.delete-doctor-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                if (!confirm('Delete this doctor and their consultation slots?')) return;
                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client.from('doctors').delete().eq('id', id);
                    if (error) return alert(error.message);
                } else {
                    const demo = db.loadDemoDB();
                    demo.doctors = demo.doctors.filter((d) => d.id !== id);
                    demo.time_slots = demo.time_slots.filter((s) => s.doctor_id !== id);
                    db.saveDemoDB(demo);
                }
                await renderAdminWorkspace(root, 'doctors');
            });
        });

        // Specializations Add & Delete
        document.getElementById('addSpecForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                name: document.getElementById('specNameInput').value.trim(),
                description: document.getElementById('specDescInput').value.trim(),
                icon: document.getElementById('specIconInput').value
            };
            if (db.isSupabaseConfigured && db.client) {
                const { error } = await db.client.from('specializations').insert(payload);
                if (error) return alert(error.message);
            } else {
                const demo = db.loadDemoDB();
                demo.specializations.push({ id: 'spec-' + Date.now(), ...payload });
                db.saveDemoDB(demo);
            }
            await renderAdminWorkspace(root, 'specializations');
        });

        root.querySelectorAll('.delete-spec-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                if (!confirm('Remove this specialization?')) return;
                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client.from('specializations').delete().eq('id', id);
                    if (error) return alert(error.message);
                } else {
                    const demo = db.loadDemoDB();
                    demo.specializations = demo.specializations.filter((s) => s.id !== id);
                    db.saveDemoDB(demo);
                }
                await renderAdminWorkspace(root, 'specializations');
            });
        });

        // Update Appointment Status
        root.querySelectorAll('.admin-appt-status').forEach((sel) => {
            sel.addEventListener('change', async () => {
                const id = sel.getAttribute('data-id');
                const status = sel.value;
                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client.from('appointments').update({ status }).eq('id', id);
                    if (error) return alert(error.message);
                } else {
                    const demo = db.loadDemoDB();
                    const appt = demo.appointments.find((a) => a.id === id);
                    if (appt) appt.status = status;
                    db.saveDemoDB(demo);
                }
                await renderAdminWorkspace(root, 'appointments');
            });
        });

        // Time Slots Manager inside Admin
        const slotDocSelect = document.getElementById('adminSlotDoctorSelect');
        const slotsListEl = document.getElementById('adminSlotsList');

        function renderAdminDoctorSlots() {
            if (!slotDocSelect || !slotsListEl) return;
            const docId = slotDocSelect.value;
            const docSlots = timeSlots.filter((s) => s.doctor_id === docId);
            if (!docSlots.length) {
                slotsListEl.innerHTML = `<p style="color:var(--text-muted);">No slots configured for this doctor yet.</p>`;
                return;
            }
            slotsListEl.innerHTML = docSlots
                .map(
                    (s) => `
                <div class="card card-static" style="padding:0.85rem; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <strong style="white-space:nowrap;">${esc(s.slot_time)}</strong><br>
                        <small style="color:${s.is_active ? 'var(--success)' : 'var(--danger)'}; font-weight:700;">
                            ${s.is_active ? 'Active' : 'Disabled'}
                        </small>
                    </div>
                    <div style="display:flex; gap:0.35rem;">
                        <button class="btn btn-soft btn-sm admin-toggle-slot" data-id="${esc(s.id)}" data-active="${s.is_active}">
                            ${s.is_active ? 'Pause' : 'Enable'}
                        </button>
                        <button class="btn btn-danger btn-sm admin-del-slot" data-id="${esc(s.id)}">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            `
                )
                .join('');

            slotsListEl.querySelectorAll('.admin-toggle-slot').forEach((b) => {
                b.addEventListener('click', async () => {
                    const id = b.getAttribute('data-id');
                    const act = b.getAttribute('data-active') === 'true';
                    if (db.isSupabaseConfigured && db.client) {
                        await db.client.from('time_slots').update({ is_active: !act }).eq('id', id);
                    } else {
                        const demo = db.loadDemoDB();
                        const s = demo.time_slots.find((x) => x.id === id);
                        if (s) s.is_active = !act;
                        db.saveDemoDB(demo);
                    }
                    await renderAdminWorkspace(root, 'slots');
                });
            });

            slotsListEl.querySelectorAll('.admin-del-slot').forEach((b) => {
                b.addEventListener('click', async () => {
                    const id = b.getAttribute('data-id');
                    if (db.isSupabaseConfigured && db.client) {
                        await db.client.from('time_slots').delete().eq('id', id);
                    } else {
                        const demo = db.loadDemoDB();
                        demo.time_slots = demo.time_slots.filter((x) => x.id !== id);
                        db.saveDemoDB(demo);
                    }
                    await renderAdminWorkspace(root, 'slots');
                });
            });
        }

        slotDocSelect?.addEventListener('change', renderAdminDoctorSlots);
        renderAdminDoctorSlots();

        document.getElementById('adminAddSlotForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const docId = slotDocSelect.value;
            const slotTime = document.getElementById('adminNewSlotInput').value.trim();
            if (!docId || !slotTime) return;
            const order = timeSlots.filter((s) => s.doctor_id === docId).length + 1;

            if (db.isSupabaseConfigured && db.client) {
                const { error } = await db.client.from('time_slots').insert({
                    doctor_id: docId,
                    slot_time: slotTime,
                    slot_order: order,
                    is_active: true
                });
                if (error) return alert(error.message);
            } else {
                const demo = db.loadDemoDB();
                demo.time_slots.push({
                    id: `${docId}-slot-${Date.now()}`,
                    doctor_id: docId,
                    slot_time: slotTime,
                    slot_order: order,
                    is_active: true
                });
                db.saveDemoDB(demo);
            }
            await renderAdminWorkspace(root, 'slots');
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        syncNavbarAuth();
        initLoginPage();
        initRegisterPage();
        initDashboardPage();
        initAdminPage();
    });

    window.MediBookAuth = {
        getCurrentSessionProfile,
        logoutUser,
        syncNavbarAuth
    };
})();
