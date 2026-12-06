-- ============================================================================
-- MediBook - Healthcare Appointment Booking System
-- Complete PostgreSQL Schema, RLS Policies, Triggers, RPCs & Sample Seed Data
-- Run this entire script in your Supabase SQL Editor
-- ============================================================================

-- Enable UUID generation extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- 1.1 Specializations Table
CREATE TABLE IF NOT EXISTS public.specializations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    description text,
    icon text DEFAULT 'stethoscope',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.2 Profiles Table (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text NOT NULL,
    email text NOT NULL,
    phone text,
    date_of_birth date,
    gender text CHECK (gender IN ('Male', 'Female', 'Other', NULL)),
    role text NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor', 'admin')),
    avatar_url text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 Doctors Table
CREATE TABLE IF NOT EXISTS public.doctors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
    full_name text NOT NULL,
    email text,
    specialization_id uuid REFERENCES public.specializations(id) ON DELETE SET NULL,
    qualification text NOT NULL,
    experience_years integer NOT NULL DEFAULT 1 CHECK (experience_years >= 0),
    consultation_fee numeric(10, 2) NOT NULL DEFAULT 500.00,
    bio text,
    image_url text,
    hospital_room text DEFAULT 'OPD Wing A',
    available_days text[] NOT NULL DEFAULT ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    rating numeric(2, 1) NOT NULL DEFAULT 4.8,
    is_featured boolean NOT NULL DEFAULT false,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 1.4 Time Slots Table (Doctor's available daily schedule templates)
CREATE TABLE IF NOT EXISTS public.time_slots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
    slot_time text NOT NULL,
    slot_order integer NOT NULL DEFAULT 1,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT unique_doctor_slot_time UNIQUE (doctor_id, slot_time)
);

-- 1.5 Appointments Table
CREATE TABLE IF NOT EXISTS public.appointments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    doctor_id uuid NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
    time_slot_id uuid REFERENCES public.time_slots(id) ON DELETE SET NULL,
    appointment_date date NOT NULL,
    slot_time text NOT NULL,
    patient_name text NOT NULL,
    patient_phone text,
    reason text,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled', 'rejected')),
    booking_code text NOT NULL UNIQUE,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Prevent double booking: two active appointments cannot share doctor + date + slot_time
-- Cancelled or rejected slots automatically become available again!
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_appointment_slot
ON public.appointments (doctor_id, appointment_date, slot_time)
WHERE status IN ('pending', 'confirmed', 'completed');

-- Helpful indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_doctors_specialization ON public.doctors(specialization_id);
CREATE INDEX IF NOT EXISTS idx_time_slots_doctor ON public.time_slots(doctor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON public.appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON public.appointments(doctor_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_time_slot ON public.appointments(time_slot_id);

-- ============================================================================
-- 2. HELPER FUNCTIONS (Private schema + SECURITY DEFINER to avoid RLS recursion)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Check if current user is an admin
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = (SELECT auth.uid()) AND role = 'admin'
    );
$$;

-- Get current user's role safely without RLS recursion
CREATE OR REPLACE FUNCTION private.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT role FROM public.profiles
    WHERE id = (SELECT auth.uid())
    LIMIT 1;
$$;

-- Get current user's doctor_id (if they have a doctor profile)
CREATE OR REPLACE FUNCTION private.get_my_doctor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT id FROM public.doctors
    WHERE profile_id = (SELECT auth.uid())
    LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION private.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.get_my_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION private.get_my_doctor_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.get_my_doctor_id() TO authenticated;

-- Publicly check which slot times are already booked for a doctor on a given date
-- Returns ONLY slot_time (no patient personal data exposed!)
CREATE OR REPLACE FUNCTION public.get_booked_slots(p_doctor_id uuid, p_date date)
RETURNS TABLE(slot_time text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT a.slot_time
    FROM public.appointments a
    WHERE a.doctor_id = p_doctor_id
      AND a.appointment_date = p_date
      AND a.status IN ('pending', 'confirmed', 'completed');
$$;

GRANT EXECUTE ON FUNCTION public.get_booked_slots(uuid, date) TO anon, authenticated;

-- Automatically create a profile row whenever a new user signs up in Supabase Auth
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, phone, gender, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        NEW.raw_user_meta_data->>'phone',
        NEW.raw_user_meta_data->>'gender',
        'patient'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) & POLICIES
-- ============================================================================

ALTER TABLE public.specializations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- 3.1 Specializations Policies
CREATE POLICY "Anyone can view specializations"
    ON public.specializations FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Admins can insert specializations"
    ON public.specializations FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Admins can update specializations"
    ON public.specializations FOR UPDATE
    TO authenticated
    USING ((SELECT private.is_admin()))
    WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Admins can delete specializations"
    ON public.specializations FOR DELETE
    TO authenticated
    USING ((SELECT private.is_admin()));

-- 3.2 Profiles Policies
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (id = (SELECT auth.uid()) OR (SELECT private.is_admin()));

CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (id = (SELECT auth.uid()) AND role = 'patient');

CREATE POLICY "Users can update own profile without escalating role"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = (SELECT auth.uid()) OR (SELECT private.is_admin()))
    WITH CHECK (
        (SELECT private.is_admin())
        OR (id = (SELECT auth.uid()) AND role = (SELECT private.get_my_role()))
    );

-- 3.3 Doctors Policies
CREATE POLICY "Anyone can view doctors"
    ON public.doctors FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Admins can insert doctors"
    ON public.doctors FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.is_admin()));

CREATE POLICY "Admins and linked doctor can update doctors"
    ON public.doctors FOR UPDATE
    TO authenticated
    USING ((SELECT private.is_admin()) OR profile_id = (SELECT auth.uid()))
    WITH CHECK ((SELECT private.is_admin()) OR profile_id = (SELECT auth.uid()));

CREATE POLICY "Admins can delete doctors"
    ON public.doctors FOR DELETE
    TO authenticated
    USING ((SELECT private.is_admin()));

-- 3.4 Time Slots Policies
CREATE POLICY "Anyone can view time slots"
    ON public.time_slots FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Admins and owning doctor can insert time slots"
    ON public.time_slots FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT private.is_admin()) OR doctor_id = (SELECT private.get_my_doctor_id()));

CREATE POLICY "Admins and owning doctor can update time slots"
    ON public.time_slots FOR UPDATE
    TO authenticated
    USING ((SELECT private.is_admin()) OR doctor_id = (SELECT private.get_my_doctor_id()))
    WITH CHECK ((SELECT private.is_admin()) OR doctor_id = (SELECT private.get_my_doctor_id()));

CREATE POLICY "Admins and owning doctor can delete time slots"
    ON public.time_slots FOR DELETE
    TO authenticated
    USING ((SELECT private.is_admin()) OR doctor_id = (SELECT private.get_my_doctor_id()));

-- 3.5 Appointments Policies
CREATE POLICY "Patients view own, doctors view theirs, admins view all"
    ON public.appointments FOR SELECT
    TO authenticated
    USING (
        patient_id = (SELECT auth.uid())
        OR doctor_id = (SELECT private.get_my_doctor_id())
        OR (SELECT private.is_admin())
    );

CREATE POLICY "Patients and admins can create appointments"
    ON public.appointments FOR INSERT
    TO authenticated
    WITH CHECK (
        (patient_id = (SELECT auth.uid()) AND status = 'pending')
        OR (SELECT private.is_admin())
    );

CREATE POLICY "Patients cancel own, doctors update theirs, admins update all"
    ON public.appointments FOR UPDATE
    TO authenticated
    USING (
        patient_id = (SELECT auth.uid())
        OR doctor_id = (SELECT private.get_my_doctor_id())
        OR (SELECT private.is_admin())
    )
    WITH CHECK (
        (SELECT private.is_admin())
        OR (doctor_id = (SELECT private.get_my_doctor_id()) AND status IN ('pending', 'confirmed', 'completed', 'rejected', 'cancelled'))
        OR (patient_id = (SELECT auth.uid()) AND status = 'cancelled')
    );

CREATE POLICY "Admins can delete appointments"
    ON public.appointments FOR DELETE
    TO authenticated
    USING ((SELECT private.is_admin()));

-- ============================================================================
-- 4. SAMPLE SEED DATA (Specializations, Doctors & Default Time Slots)
-- ============================================================================

INSERT INTO public.specializations (name, description, icon) VALUES
    ('Cardiology', 'Comprehensive heart care, ECG, echocardiography & hypertension management.', 'heart-pulse'),
    ('Dermatology', 'Clinical skin treatments, allergy care & cosmetic dermatology.', 'sparkles'),
    ('Pediatrics', 'Dedicated healthcare, vaccinations & growth monitoring for infants and children.', 'baby'),
    ('Orthopedics', 'Joint replacement, sports injury rehabilitation & spine care.', 'bone'),
    ('Neurology', 'Diagnosis & care for migraine, stroke, epilepsy and nerve disorders.', 'brain'),
    ('General Medicine', 'Everyday primary care, fever clinics, diabetes & preventive checkups.', 'stethoscope')
ON CONFLICT (name) DO NOTHING;

-- Insert Sample Doctors
WITH spec AS (SELECT id, name FROM public.specializations)
INSERT INTO public.doctors (
    full_name, email, specialization_id, qualification, experience_years,
    consultation_fee, bio, image_url, hospital_room, available_days, rating, is_featured
)
SELECT * FROM (
    VALUES
    (
        'Dr. Aarav Sharma',
        'aarav.sharma@medibook.org',
        (SELECT id FROM spec WHERE name = 'Cardiology'),
        'MBBS, MD (Medicine), DM (Cardiology)',
        14,
        800.00,
        'Senior Interventional Cardiologist specializing in preventive heart care, echocardiography, and hypertension management with over 14 years of clinical excellence.',
        'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
        'Heart Wing - Room 204',
        ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        4.9,
        true
    ),
    (
        'Dr. Priya Nair',
        'priya.nair@medibook.org',
        (SELECT id FROM spec WHERE name = 'Dermatology'),
        'MBBS, MD (Dermatology, Venereology & Leprology)',
        9,
        650.00,
        'Board-certified dermatologist focused on evidence-based skin care, eczema, acne therapeutics, and pediatric dermatology.',
        'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80',
        'Skin Care Suite - Room 112',
        ARRAY['Mon', 'Tue', 'Thu', 'Fri', 'Sat'],
        4.8,
        true
    ),
    (
        'Dr. Rohan Verma',
        'rohan.verma@medibook.org',
        (SELECT id FROM spec WHERE name = 'Pediatrics'),
        'MBBS, DCH, MD (Pediatrics)',
        11,
        600.00,
        'Compassionate pediatrician providing newborn care, immunization schedules, adolescent wellness, and nutritional counseling.',
        'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80',
        'Child Care Wing - Room 105',
        ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        4.9,
        true
    ),
    (
        'Dr. Sneha Kulkarni',
        'sneha.kulkarni@medibook.org',
        (SELECT id FROM spec WHERE name = 'Orthopedics'),
        'MBBS, MS (Orthopedics), Fellowship in Arthroscopy',
        12,
        750.00,
        'Specialist in sports injuries, joint preservation, fracture trauma care, and minimally invasive knee and shoulder arthroscopy.',
        'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=600&q=80',
        'Ortho Center - Room 301',
        ARRAY['Mon', 'Wed', 'Thu', 'Fri', 'Sat'],
        4.7,
        true
    ),
    (
        'Dr. Vikramaditya Rao',
        'vikram.rao@medibook.org',
        (SELECT id FROM spec WHERE name = 'Neurology'),
        'MBBS, MD, DM (Neurology)',
        16,
        900.00,
        'Consultant Neurologist treating chronic migraines, epilepsy, movement disorders, and acute stroke rehabilitation.',
        'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=600&q=80',
        'Neuro Wing - Room 402',
        ARRAY['Tue', 'Wed', 'Thu', 'Fri'],
        4.9,
        false
    ),
    (
        'Dr. Ananya Sen',
        'ananya.sen@medibook.org',
        (SELECT id FROM spec WHERE name = 'General Medicine'),
        'MBBS, MD (Internal Medicine)',
        8,
        500.00,
        'Primary care physician dedicated to diabetes management, thyroid health, infectious diseases, and annual preventive checkups.',
        'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=600&q=80',
        'OPD Ground - Room 08',
        ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        4.8,
        false
    )
) AS v(full_name, email, specialization_id, qualification, experience_years, consultation_fee, bio, image_url, hospital_room, available_days, rating, is_featured)
WHERE NOT EXISTS (
    SELECT 1 FROM public.doctors d WHERE d.email = v.email
);

-- Seed standard consultation time slots for every doctor
INSERT INTO public.time_slots (doctor_id, slot_time, slot_order, is_active)
SELECT d.id, s.slot_time, s.slot_order, true
FROM public.doctors d
CROSS JOIN (
    VALUES
        ('09:00 AM', 1),
        ('09:30 AM', 2),
        ('10:00 AM', 3),
        ('10:30 AM', 4),
        ('11:00 AM', 5),
        ('11:30 AM', 6),
        ('02:00 PM', 7),
        ('02:30 PM', 8),
        ('03:00 PM', 9),
        ('04:00 PM', 10),
        ('04:30 PM', 11),
        ('05:00 PM', 12)
) AS s(slot_time, slot_order)
ON CONFLICT (doctor_id, slot_time) DO NOTHING;
