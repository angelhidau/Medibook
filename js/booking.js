/**
 * MediBook - Interactive Monthly Calendar & Slot Booking Engine
 * Handles Green (Available), Red (Booked), Blue (Selected) slots + Double-Booking Prevention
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

    const MONTH_NAMES = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    function toISODate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    async function fetchDoctorSlots(doctorId) {
        if (db.isSupabaseConfigured && db.client) {
            const { data, error } = await db.client
                .from('time_slots')
                .select('*')
                .eq('doctor_id', doctorId)
                .eq('is_active', true)
                .order('slot_order', { ascending: true });
            if (!error && data) return data;
        }
        const demo = db.loadDemoDB();
        return demo.time_slots
            .filter((s) => s.doctor_id === doctorId && s.is_active !== false)
            .sort((a, b) => a.slot_order - b.slot_order);
    }

    async function fetchBookedSlotTimes(doctorId, isoDate) {
        if (db.isSupabaseConfigured && db.client) {
            // Calls SECURITY DEFINER RPC so patients see booked times without exposing other patients' PII
            const { data, error } = await db.client.rpc('get_booked_slots', {
                p_doctor_id: doctorId,
                p_date: isoDate
            });
            if (!error && Array.isArray(data)) {
                return new Set(data.map((r) => r.slot_time));
            }
            return new Set();
        }
        const demo = db.loadDemoDB();
        const activeStatuses = new Set(['pending', 'confirmed', 'completed']);
        return new Set(
            demo.appointments
                .filter(
                    (a) =>
                        a.doctor_id === doctorId &&
                        a.appointment_date === isoDate &&
                        activeStatuses.has(a.status)
                )
                .map((a) => a.slot_time)
        );
    }

    async function initBookingPage() {
        const bookingRoot = document.getElementById('bookingApp');
        if (!bookingRoot) return;

        const doctorSelect = document.getElementById('bookingDoctorSelect');
        const doctorSummary = document.getElementById('selectedDoctorSummary');
        const monthLabel = document.getElementById('calMonthYear');
        const daysGrid = document.getElementById('calendarDaysGrid');
        const prevMonthBtn = document.getElementById('prevMonthBtn');
        const nextMonthBtn = document.getElementById('nextMonthBtn');
        const slotsGrid = document.getElementById('bookingSlotsGrid');
        const selectedDateLabel = document.getElementById('selectedDateLabel');
        const bookingForm = document.getElementById('appointmentBookingForm');
        const alertBox = document.getElementById('bookingAlert');
        const confirmBtn = document.getElementById('confirmBookingBtn');

        const patientNameInput = document.getElementById('bookingPatientName');
        const patientPhoneInput = document.getElementById('bookingPatientPhone');
        const reasonInput = document.getElementById('bookingReason');

        const summaryDocEl = document.getElementById('sumDoctor');
        const summaryDateEl = document.getElementById('sumDate');
        const summarySlotEl = document.getElementById('sumSlot');
        const summaryFeeEl = document.getElementById('sumFee');

        const doctors = await window.MediBookUI.fetchDoctors();
        if (!doctors.length) {
            bookingRoot.innerHTML = `<div class="empty-state"><h3>No active doctors available right now.</h3></div>`;
            return;
        }

        const params = new URLSearchParams(window.location.search);
        const urlDoctorId = params.get('doctor');

        doctorSelect.innerHTML = doctors
            .map(
                (d) =>
                    `<option value="${esc(d.id)}">${esc(d.full_name)} — ${esc(d.specialization_name)}</option>`
            )
            .join('');

        if (urlDoctorId && doctors.some((d) => d.id === urlDoctorId)) {
            doctorSelect.value = urlDoctorId;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let viewYear = today.getFullYear();
        let viewMonth = today.getMonth();
        // Pick next available OPD day (tomorrow, skipping Sunday if doctor is off)
        const defaultDate = new Date(today);
        defaultDate.setDate(defaultDate.getDate() + 1);
        if (defaultDate.getDay() === 0) {
            defaultDate.setDate(defaultDate.getDate() + 1);
        }
        viewYear = defaultDate.getFullYear();
        viewMonth = defaultDate.getMonth();
        let selectedDate = toISODate(defaultDate);
        let selectedSlotObj = null;

        // Pre-fill signed-in patient details
        const profile = await window.MediBookAuth.getCurrentSessionProfile();
        if (profile) {
            if (patientNameInput) patientNameInput.value = profile.full_name || '';
            if (patientPhoneInput) patientPhoneInput.value = profile.phone || '';
        }

        function showBookingAlert(msg, type = 'error') {
            if (!alertBox) return;
            alertBox.className = `alert alert-${type} show`;
            alertBox.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i> <span>${esc(msg)}</span>`;
        }

        function clearBookingAlert() {
            if (alertBox) alertBox.className = 'alert';
        }

        function getActiveDoctor() {
            return doctors.find((d) => d.id === doctorSelect.value) || doctors[0];
        }

        function updateSummaryPanel() {
            const doc = getActiveDoctor();
            if (summaryDocEl) summaryDocEl.textContent = doc.full_name;
            if (summaryDateEl) summaryDateEl.textContent = selectedDate || 'Not selected';
            if (summarySlotEl) summarySlotEl.textContent = selectedSlotObj ? selectedSlotObj.slot_time : 'Select a green slot';
            if (summaryFeeEl) summaryFeeEl.textContent = `₹${doc.consultation_fee}`;

            if (doctorSummary) {
                const days = Array.isArray(doc.available_days) ? doc.available_days.join(', ') : 'Mon - Sat';
                doctorSummary.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; padding:1rem; background:var(--bg-soft); border:1px solid var(--border); border-radius:14px; margin-top:0.85rem;">
                        <div>
                            <strong style="font-size:1.02rem;">${esc(doc.full_name)}</strong>
                            <p style="font-size:0.84rem; color:var(--text-muted);">${esc(doc.qualification)} &bull; ${esc(doc.experience_years)} yrs exp</p>
                        </div>
                        <div style="text-align:right;">
                            <span class="doctor-spec-tag">${esc(doc.specialization_name)}</span>
                            <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">OPD Days: ${esc(days)}</p>
                        </div>
                    </div>
                `;
            }
        }

        function renderCalendar() {
            const doc = getActiveDoctor();
            const availableDays = Array.isArray(doc.available_days)
                ? doc.available_days
                : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

            monthLabel.textContent = `${MONTH_NAMES[viewMonth]} ${viewYear}`;
            daysGrid.innerHTML = '';

            const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
            const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

            for (let i = 0; i < firstDayIndex; i++) {
                const emptyEl = document.createElement('div');
                emptyEl.className = 'cal-day empty';
                daysGrid.appendChild(emptyEl);
            }

            for (let day = 1; day <= daysInMonth; day++) {
                const cellDate = new Date(viewYear, viewMonth, day);
                cellDate.setHours(0, 0, 0, 0);
                const iso = toISODate(cellDate);
                const dayName = DAY_SHORT[cellDate.getDay()];

                const isPast = cellDate < today;
                const isDoctorOff = !availableDays.includes(dayName);
                const isDisabled = isPast || isDoctorOff;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'cal-day';
                btn.textContent = day;
                if (iso === toISODate(today)) btn.classList.add('today');
                if (iso === selectedDate) btn.classList.add('selected');
                if (isDisabled) {
                    btn.disabled = true;
                    btn.title = isPast ? 'Past date' : `Doctor unavailable on ${dayName}`;
                }

                btn.addEventListener('click', async () => {
                    selectedDate = iso;
                    selectedSlotObj = null;
                    clearBookingAlert();
                    renderCalendar();
                    await renderSlotsForDate();
                    updateSummaryPanel();
                });

                daysGrid.appendChild(btn);
            }
        }

        async function renderSlotsForDate() {
            const doc = getActiveDoctor();
            if (selectedDateLabel) {
                selectedDateLabel.textContent = selectedDate
                    ? `Available Slots for ${selectedDate}`
                    : 'Select a date from the calendar';
            }

            if (!selectedDate) {
                slotsGrid.innerHTML = `<p style="color:var(--text-muted); grid-column:1/-1;">Choose an available date first.</p>`;
                return;
            }

            const dateObj = new Date(selectedDate + 'T00:00:00');
            const dayName = DAY_SHORT[dateObj.getDay()];
            const availableDays = Array.isArray(doc.available_days) ? doc.available_days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            if (!availableDays.includes(dayName)) {
                slotsGrid.innerHTML = `<p style="color:var(--danger); grid-column:1/-1; font-weight:600;">Doctor is not scheduled on ${esc(dayName)}s. Please pick another date.</p>`;
                return;
            }

            slotsGrid.innerHTML = `<p style="color:var(--text-muted); grid-column:1/-1;">Checking live slot availability...</p>`;

            const [allSlots, bookedSet] = await Promise.all([
                fetchDoctorSlots(doc.id),
                fetchBookedSlotTimes(doc.id, selectedDate)
            ]);

            if (!allSlots.length) {
                slotsGrid.innerHTML = `<p style="color:var(--text-muted); grid-column:1/-1;">No time slots configured for this doctor.</p>`;
                return;
            }

            slotsGrid.innerHTML = '';
            allSlots.forEach((slot) => {
                const isBooked = bookedSet.has(slot.slot_time);
                const isSelected = selectedSlotObj && selectedSlotObj.id === slot.id;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'slot-btn';
                if (isBooked) {
                    btn.classList.add('booked');
                    btn.disabled = true;
                    btn.title = 'Already booked';
                } else if (isSelected) {
                    btn.classList.add('selected');
                }
                btn.textContent = slot.slot_time;

                if (!isBooked) {
                    btn.addEventListener('click', () => {
                        selectedSlotObj = slot;
                        clearBookingAlert();
                        renderSlotsForDate();
                        updateSummaryPanel();
                    });
                }

                slotsGrid.appendChild(btn);
            });
        }

        prevMonthBtn?.addEventListener('click', () => {
            viewMonth -= 1;
            if (viewMonth < 0) {
                viewMonth = 11;
                viewYear -= 1;
            }
            renderCalendar();
        });

        nextMonthBtn?.addEventListener('click', () => {
            viewMonth += 1;
            if (viewMonth > 11) {
                viewMonth = 0;
                viewYear += 1;
            }
            renderCalendar();
        });

        doctorSelect.addEventListener('change', async () => {
            selectedSlotObj = null;
            clearBookingAlert();
            updateSummaryPanel();
            renderCalendar();
            await renderSlotsForDate();
        });

        bookingForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearBookingAlert();

            const activeProfile = await window.MediBookAuth.getCurrentSessionProfile();
            if (!activeProfile) {
                showBookingAlert('Please log in first to confirm your appointment booking.');
                setTimeout(() => {
                    const redirect = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
                    window.location.href = `login.html?redirect=${redirect}`;
                }, 1200);
                return;
            }

            if (!selectedDate) {
                showBookingAlert('Please select an appointment date from the calendar.');
                return;
            }
            if (!selectedSlotObj) {
                showBookingAlert('Please select an available green time slot.');
                return;
            }

            const pName = patientNameInput.value.trim();
            const pPhone = patientPhoneInput.value.trim();
            const reason = reasonInput.value.trim();

            if (pName.length < 2) {
                showBookingAlert('Please enter the patient full name.');
                return;
            }
            if (pPhone.replace(/\D/g, '').length < 10) {
                showBookingAlert('Please enter a valid 10-digit contact number.');
                return;
            }

            const doc = getActiveDoctor();
            confirmBtn.disabled = true;
            confirmBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Securing Slot...';

            try {
                // Double-check live availability right before writing
                const bookedNow = await fetchBookedSlotTimes(doc.id, selectedDate);
                if (bookedNow.has(selectedSlotObj.slot_time)) {
                    throw new Error('Sorry! This slot was just booked by another patient. Please pick another green slot.');
                }

                const bookingCode = `MB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
                const appointmentPayload = {
                    patient_id: activeProfile.id,
                    doctor_id: doc.id,
                    time_slot_id: selectedSlotObj.id,
                    appointment_date: selectedDate,
                    slot_time: selectedSlotObj.slot_time,
                    patient_name: pName,
                    patient_phone: pPhone,
                    reason: reason || 'OPD Consultation',
                    status: 'pending',
                    booking_code: bookingCode
                };

                if (db.isSupabaseConfigured && db.client) {
                    const { error } = await db.client.from('appointments').insert(appointmentPayload);
                    if (error) {
                        if (error.code === '23505') {
                            throw new Error('This time slot is already booked. Double booking is not allowed.');
                        }
                        throw error;
                    }
                } else {
                    const demo = db.loadDemoDB();
                    const duplicate = demo.appointments.some(
                        (a) =>
                            a.doctor_id === doc.id &&
                            a.appointment_date === selectedDate &&
                            a.slot_time === selectedSlotObj.slot_time &&
                            ['pending', 'confirmed', 'completed'].includes(a.status)
                    );
                    if (duplicate) {
                        throw new Error('This time slot is already booked. Double booking is not allowed.');
                    }
                    demo.appointments.push({
                        id: 'appt-' + Date.now(),
                        ...appointmentPayload,
                        created_at: new Date().toISOString()
                    });
                    db.saveDemoDB(demo);
                }

                // Show Confirmation Modal
                const confirmModal = document.getElementById('bookingConfirmModal');
                const confirmDetails = document.getElementById('bookingConfirmDetails');
                if (confirmDetails) {
                    confirmDetails.innerHTML = `
                        <div style="background:var(--bg-soft); border:1px solid var(--border); border-radius:16px; padding:1.15rem; text-align:left; margin:1rem 0;">
                            <p><strong>Booking ID:</strong> <span style="color:var(--primary); font-weight:800;">${esc(bookingCode)}</span></p>
                            <p><strong>Doctor:</strong> ${esc(doc.full_name)} (${esc(doc.specialization_name)})</p>
                            <p><strong>Date:</strong> ${esc(selectedDate)}</p>
                            <p><strong>Time Slot:</strong> ${esc(selectedSlotObj.slot_time)}</p>
                            <p><strong>Room:</strong> ${esc(doc.hospital_room || 'OPD Wing')}</p>
                            <p><strong>Status:</strong> <span class="status-badge status-pending">Pending Confirmation</span></p>
                        </div>
                    `;
                }
                confirmModal?.classList.add('show');

                selectedSlotObj = null;
                reasonInput.value = '';
                await renderSlotsForDate();
                updateSummaryPanel();
            } catch (err) {
                showBookingAlert(err.message || 'Booking failed. Please try again.');
                await renderSlotsForDate();
            } finally {
                confirmBtn.disabled = false;
                confirmBtn.innerHTML = '<i class="fa-solid fa-calendar-check"></i> Confirm Appointment';
            }
        });

        document.getElementById('closeConfirmModalBtn')?.addEventListener('click', () => {
            document.getElementById('bookingConfirmModal')?.classList.remove('show');
        });

        updateSummaryPanel();
        renderCalendar();
        await renderSlotsForDate();
    }

    document.addEventListener('DOMContentLoaded', initBookingPage);
})();
