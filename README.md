# MediBook – Healthcare Appointment Booking System

A modern, responsive Healthcare Appointment Slot Booking Website built for a B.Tech 5th Semester Internet and Web Technology (IWT) mini project using **HTML5, CSS3, JavaScript, and Supabase (PostgreSQL + Authentication)**.

## 1. Project Folder Structure

```text
medibook/
├── index.html             # Homepage (Hero, About, Specializations, Featured Doctors, Contact)
├── login.html             # Patient, Doctor & Admin Login
├── register.html          # Patient Registration
├── doctors.html           # Search & Filter Doctors Directory
├── doctor-details.html    # Full Doctor Profile, Qualifications & Fee
├── booking.html           # Interactive Monthly Calendar & Color-Coded Slot Booking
├── dashboard.html         # Patient Dashboard & Doctor Portal (role-based)
├── admin.html             # Admin Console (Doctors, Specializations, Appointments, Slots)
├── css/
│   └── style.css          # Responsive White & Light Blue Medical UI
├── js/
│   ├── supabase.js        # Supabase Client Config + Local Preview Fallback
│   ├── auth.js            # Auth, Patient/Doctor Dashboards & Admin Panel Logic
│   ├── booking.js         # Monthly Calendar, Slot Colors & Double-Booking Prevention
│   └── script.js          # Shared UI, Homepage & Doctors Directory Logic
└── database/
    └── schema.sql         # PostgreSQL Tables, RLS Policies, Triggers, RPC & Seed Data
```

## 2. Step-by-Step Beginner Setup Guide

### Step A: Create a Free Supabase Project
1. Visit [https://supabase.com](https://supabase.com) and sign in (GitHub or Google).
2. Click **New Project**, choose an organization, enter project name `medibook`, create a strong database password, and select a nearby region.
3. Wait 1–2 minutes until the project finishes provisioning.

### Step B: Create All Database Tables, RLS Policies & Sample Data
1. In your Supabase Dashboard, click **SQL Editor** in the left sidebar.
2. Click **New Query**.
3. Open `database/schema.sql` from this project, copy the entire file, paste it into the SQL Editor, and click **Run**.
4. Verify in **Table Editor** that these 5 tables now exist with sample data:
   - `specializations`
   - `profiles`
   - `doctors`
   - `time_slots`
   - `appointments`

### Step C: Get Your Supabase URL & Anon Key
1. Go to **Project Settings** (gear icon) → **API**.
2. Copy **Project URL** (looks like `https://xxxxxxxx.supabase.co`).
3. Copy **anon / public** key (or **Publishable Key**).
   > **Security Rule:** NEVER copy or expose the `service_role` secret key in frontend JavaScript!
4. Open `js/supabase.js` and replace:
   ```js
   const SUPABASE_URL = 'YOUR_SUPABASE_URL';
   const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
   ```
   with your copied values.

### Step D: Create Admin & Doctor Accounts in Supabase (Optional)
1. Register normally via `register.html` (every new signup defaults safely to `role = 'patient'`).
2. To promote an account to **Admin**, run this in Supabase **SQL Editor**:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@example.com';
   ```
3. To make an account a **Doctor**, run:
   ```sql
   UPDATE public.profiles SET role = 'doctor' WHERE email = 'aarav.sharma@medibook.org';
   UPDATE public.doctors
   SET profile_id = (SELECT id FROM public.profiles WHERE email = 'aarav.sharma@medibook.org')
   WHERE email = 'aarav.sharma@medibook.org';
   ```

### Step E: Run the Website with VS Code & Live Server
1. Open this folder in **Visual Studio Code**.
2. Install the **Live Server** extension (by Ritwick Dey) from the VS Code Extensions panel.
3. Right-click `index.html` and click **Open with Live Server**.
4. Your website opens at `http://127.0.0.1:5500/index.html`.
   *(Tip: Even before adding Supabase keys, Preview Mode lets you explore all pages, test Green/Red/Blue slot booking, and try Patient/Doctor/Admin Demo accounts immediately!)*
