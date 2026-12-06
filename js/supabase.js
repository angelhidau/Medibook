/**
 * MediBook - Supabase Client Configuration & Sample Data Store
 * ---------------------------------------------------------------------------
 * HOW TO CONNECT YOUR SUPABASE PROJECT:
 * 1. Go to https://supabase.com/dashboard and open your project.
 * 2. Navigate to Project Settings -> API.
 * 3. Copy your "Project URL" and paste it into SUPABASE_URL below.
 * 4. Copy your "anon" / "publishable" key and paste it into SUPABASE_ANON_KEY.
 *    (NEVER put your service_role secret key in frontend code!)
 */

const SUPABASE_URL = 'https://yaqizymdnykcuucghhxx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_lyMSUhSnuhQabfs2xIZWFA_JNFl1zJS';

const isSupabaseConfigured =
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('YOUR_SUPABASE_URL') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY');

// Initialize Supabase client if CDN library loaded & keys are provided
let supabaseClient = null;
if (isSupabaseConfigured && typeof window.supabase !== 'undefined') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

/**
 * Local Demo Data Fallback (used ONLY while SUPABASE_URL is still a placeholder)
 * Once you paste your Supabase URL & Anon Key above, all reads/writes go straight
 * to your Supabase PostgreSQL database and Supabase Auth!
 */
const DEMO_STORAGE_KEY = 'medibook_demo_db_v2';
const DEMO_SESSION_KEY = 'medibook_demo_session_v1';

const DEFAULT_SLOTS = [
    { time: '09:00 AM', order: 1 },
    { time: '09:30 AM', order: 2 },
    { time: '10:00 AM', order: 3 },
    { time: '10:30 AM', order: 4 },
    { time: '11:00 AM', order: 5 },
    { time: '11:30 AM', order: 6 },
    { time: '02:00 PM', order: 7 },
    { time: '02:30 PM', order: 8 },
    { time: '03:00 PM', order: 9 },
    { time: '04:00 PM', order: 10 },
    { time: '04:30 PM', order: 11 },
    { time: '05:00 PM', order: 12 }
];

function getInitialDemoDB() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fmtWorkday = (offsetDays) => {
        const d = new Date(today);
        d.setDate(d.getDate() + offsetDays);
        if (d.getDay() === 0) d.setDate(d.getDate() + 1); // Skip Sunday OPD off-day
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };
    const fmt = fmtWorkday;

    const specializations = [
        { id: 'spec-cardio', name: 'Cardiology', description: 'Comprehensive heart care, ECG, echocardiography & hypertension management.', icon: 'heart-pulse' },
        { id: 'spec-derm', name: 'Dermatology', description: 'Clinical skin treatments, allergy care & cosmetic dermatology.', icon: 'sparkles' },
        { id: 'spec-ped', name: 'Pediatrics', description: 'Dedicated healthcare, vaccinations & growth monitoring for infants and children.', icon: 'baby' },
        { id: 'spec-ortho', name: 'Orthopedics', description: 'Joint replacement, sports injury rehabilitation & spine care.', icon: 'bone' },
        { id: 'spec-neuro', name: 'Neurology', description: 'Diagnosis & care for migraine, stroke, epilepsy and nerve disorders.', icon: 'brain' },
        { id: 'spec-gen', name: 'General Medicine', description: 'Everyday primary care, fever clinics, diabetes & preventive checkups.', icon: 'stethoscope' }
    ];

    const doctors = [
        {
            id: 'doc-1',
            profile_id: 'user-doc-1',
            full_name: 'Dr. Aarav Sharma',
            email: 'aarav.sharma@medibook.org',
            specialization_id: 'spec-cardio',
            qualification: 'MBBS, MD (Medicine), DM (Cardiology)',
            experience_years: 14,
            consultation_fee: 800,
            bio: 'Senior Interventional Cardiologist specializing in preventive heart care, echocardiography, and hypertension management with over 14 years of clinical excellence.',
            image_url: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'Heart Wing - Room 204',
            available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            rating: 4.9,
            is_featured: true,
            is_active: true
        },
        {
            id: 'doc-2',
            profile_id: 'user-doc-2',
            full_name: 'Dr. Priya Nair',
            email: 'priya.nair@medibook.org',
            specialization_id: 'spec-derm',
            qualification: 'MBBS, MD (Dermatology)',
            experience_years: 9,
            consultation_fee: 650,
            bio: 'Board-certified dermatologist focused on evidence-based skin care, eczema, acne therapeutics, and pediatric dermatology.',
            image_url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'Skin Care Suite - Room 112',
            available_days: ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'],
            rating: 4.8,
            is_featured: true,
            is_active: true
        },
        {
            id: 'doc-3',
            profile_id: null,
            full_name: 'Dr. Rohan Verma',
            email: 'rohan.verma@medibook.org',
            specialization_id: 'spec-ped',
            qualification: 'MBBS, DCH, MD (Pediatrics)',
            experience_years: 11,
            consultation_fee: 600,
            bio: 'Compassionate pediatrician providing newborn care, immunization schedules, adolescent wellness, and nutritional counseling.',
            image_url: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'Child Care Wing - Room 105',
            available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            rating: 4.9,
            is_featured: true,
            is_active: true
        },
        {
            id: 'doc-4',
            profile_id: null,
            full_name: 'Dr. Sneha Kulkarni',
            email: 'sneha.kulkarni@medibook.org',
            specialization_id: 'spec-ortho',
            qualification: 'MBBS, MS (Orthopedics)',
            experience_years: 12,
            consultation_fee: 750,
            bio: 'Specialist in sports injuries, joint preservation, fracture trauma care, and minimally invasive knee and shoulder arthroscopy.',
            image_url: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'Ortho Center - Room 301',
            available_days: ['Mon', 'Wed', 'Thu', 'Fri', 'Sat'],
            rating: 4.7,
            is_featured: true,
            is_active: true
        },
        {
            id: 'doc-5',
            profile_id: null,
            full_name: 'Dr. Vikramaditya Rao',
            email: 'vikram.rao@medibook.org',
            specialization_id: 'spec-neuro',
            qualification: 'MBBS, MD, DM (Neurology)',
            experience_years: 16,
            consultation_fee: 900,
            bio: 'Consultant Neurologist treating chronic migraines, epilepsy, movement disorders, and acute stroke rehabilitation.',
            image_url: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'Neuro Wing - Room 402',
            available_days: ['Tue', 'Wed', 'Thu', 'Fri'],
            rating: 4.9,
            is_featured: false,
            is_active: true
        },
        {
            id: 'doc-6',
            profile_id: null,
            full_name: 'Dr. Ananya Sen',
            email: 'ananya.sen@medibook.org',
            specialization_id: 'spec-gen',
            qualification: 'MBBS, MD (Internal Medicine)',
            experience_years: 8,
            consultation_fee: 500,
            bio: 'Primary care physician dedicated to diabetes management, thyroid health, infectious diseases, and annual preventive checkups.',
            image_url: 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=600&q=80',
            hospital_room: 'OPD Ground - Room 08',
            available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            rating: 4.8,
            is_featured: false,
            is_active: true
        }
    ];

    const time_slots = [];
    doctors.forEach((doc) => {
        DEFAULT_SLOTS.forEach((s) => {
            time_slots.push({
                id: `${doc.id}-slot-${s.order}`,
                doctor_id: doc.id,
                slot_time: s.time,
                slot_order: s.order,
                is_active: true
            });
        });
    });

    const profiles = [
        {
            id: 'user-patient-1',
            full_name: 'Joseph Mathew',
            email: 'patient@medibook.demo',
            phone: '+91 98765 43210',
            gender: 'Male',
            role: 'patient'
        },
        {
            id: 'user-doc-1',
            full_name: 'Dr. Aarav Sharma',
            email: 'doctor@medibook.demo',
            phone: '+91 98111 22334',
            gender: 'Male',
            role: 'doctor'
        },
        {
            id: 'user-admin-1',
            full_name: 'Hospital Admin',
            email: 'admin@medibook.demo',
            phone: '+91 98000 11223',
            gender: 'Female',
            role: 'admin'
        }
    ];

    const appointments = [
        {
            id: 'appt-1',
            patient_id: 'user-patient-1',
            doctor_id: 'doc-1',
            time_slot_id: 'doc-1-slot-3',
            appointment_date: fmt(1),
            slot_time: '10:00 AM',
            patient_name: 'Joseph Mathew',
            patient_phone: '+91 98765 43210',
            reason: 'Routine cardiac wellness checkup and ECG review',
            status: 'confirmed',
            booking_code: 'MB-2026-1041',
            created_at: new Date().toISOString()
        },
        {
            id: 'appt-2',
            patient_id: 'user-patient-1',
            doctor_id: 'doc-2',
            time_slot_id: 'doc-2-slot-7',
            appointment_date: fmt(2),
            slot_time: '02:00 PM',
            patient_name: 'Joseph Mathew',
            patient_phone: '+91 98765 43210',
            reason: 'Seasonal skin rash consultation',
            status: 'pending',
            booking_code: 'MB-2026-1042',
            created_at: new Date().toISOString()
        },
        {
            id: 'appt-3',
            patient_id: 'user-patient-1',
            doctor_id: 'doc-1',
            time_slot_id: 'doc-1-slot-1',
            appointment_date: fmt(1),
            slot_time: '09:00 AM',
            patient_name: 'Meera Kapoor',
            patient_phone: '+91 99887 66554',
            reason: 'Blood pressure follow-up',
            status: 'pending',
            booking_code: 'MB-2026-1043',
            created_at: new Date().toISOString()
        }
    ];

    return { specializations, doctors, time_slots, profiles, appointments };
}

function loadDemoDB() {
    try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (!raw) {
            const initial = getInitialDemoDB();
            localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
            return initial;
        }
        return JSON.parse(raw);
    } catch {
        return getInitialDemoDB();
    }
}

function saveDemoDB(db) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

function getDemoSession() {
    try {
        const raw = localStorage.getItem(DEMO_SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function setDemoSession(profile) {
    if (profile) {
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(profile));
    } else {
        localStorage.removeItem(DEMO_SESSION_KEY);
    }
}

window.MediBookDB = {
    isSupabaseConfigured,
    client: supabaseClient,
    loadDemoDB,
    saveDemoDB,
    getDemoSession,
    setDemoSession,
    DEFAULT_SLOTS
};
