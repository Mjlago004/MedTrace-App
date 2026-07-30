import {
  Worker,
  Contractor,
  ClinicVisit,
  Escalation,
  AuditLog,
  DeliverableDoc,
  CallAttempt
} from './types';

export const INITIAL_CONTRACTORS: Contractor[] = [
  {
    id: 'CNT-01',
    name: 'Petro-Tech Engineering & Construction',
    code: 'PTE',
    subcontractorCount: 4,
    projectLocation: 'Process Plant Sector 3',
    totalWorkers: 1420,
    complianceScore: 94.2,
    hseManagerName: 'Tariq Al-Mansoori',
    contactEmail: 'tariq.mansoori@petrotech.ae',
    contactPhone: '+971 50 491 8821',
  },
  {
    id: 'CNT-02',
    name: 'Gulf Marine Offshore Services',
    code: 'GMO',
    subcontractorCount: 3,
    projectLocation: 'Offshore Platform Alpha & FPSO',
    totalWorkers: 850,
    complianceScore: 88.5,
    hseManagerName: 'David Sterling',
    contactEmail: 'd.sterling@gulfmarine.com',
    contactPhone: '+971 55 319 4402',
  },
  {
    id: 'CNT-03',
    name: 'Al-Jaber Heavy Infrastructure',
    code: 'AJH',
    subcontractorCount: 6,
    projectLocation: 'Civil & Pipeline Corridor B',
    totalWorkers: 2100,
    complianceScore: 79.4,
    hseManagerName: 'Rashid Khan',
    contactEmail: 'r.khan@aljaberinfra.ae',
    contactPhone: '+971 52 881 9904',
  },
  {
    id: 'CNT-04',
    name: 'Oasis Energy Maintenance',
    code: 'OEM',
    subcontractorCount: 2,
    projectLocation: 'South Utilities & Flare Area',
    totalWorkers: 630,
    complianceScore: 96.0,
    hseManagerName: 'Suresh Menon',
    contactEmail: 'suresh.m@oasisenergy.com',
    contactPhone: '+971 56 120 7765',
  },
];

export const INITIAL_WORKERS: Worker[] = [
  {
    id: 'WKR-1001',
    workerId: 'WKR-1001',
    civilId: '784-1984-4920193-1',
    fullName: 'Mohammad Farooq Shah',
    gender: 'Male',
    age: 44,
    nationality: 'Pakistan',
    contractorId: 'CNT-01',
    contractorName: 'Petro-Tech Engineering & Construction',
    subcontractorName: 'Apex Piping Co.',
    tradeJobTitle: 'Senior Pipefitter & Fabricator',
    siteLocation: 'Process Plant Sector 3 - Rig 4',
    contactPhone: '+971 50 119 4821',
    emergencyContact: {
      name: 'Zubair Shah',
      relationship: 'Brother',
      phone: '+92 300 4819201',
    },
    fitnessStatus: 'Fit with Restrictions',
    restrictions: ['No Work at Heights (>2m)', 'No Direct Sun Exposure >4 hrs/day', 'Max Shift 8 Hours'],
    medicalRiskCategory: 'Critical Risk',
    lastVisitDate: '2026-07-22',
    nextFollowUpDate: '2026-08-05',
    isHighRisk: true,
    createdDate: '2025-02-10',
    lastUpdatedDate: '2026-07-22',
    conditions: [
      {
        id: 'CND-101',
        workerId: 'WKR-1001',
        conditionType: 'Diabetes Type 2',
        severity: 'Critical',
        diagnosisDate: '2023-05-14',
        physicianName: 'Dr. Faisal Al-Hassan',
        controlStatus: 'Uncontrolled',
        icd10Code: 'E11.65',
        clinicalNotes: 'HbA1c elevated at 9.8%. Requires weekly glucose log & endocrinologist review.',
        medications: ['Metformin 1000mg BD', 'Gliclazide 80mg OD', 'Insulin Glargine 14u at bedtime'],
      },
      {
        id: 'CND-102',
        workerId: 'WKR-1001',
        conditionType: 'Hypertension',
        severity: 'High',
        diagnosisDate: '2022-11-01',
        physicianName: 'Dr. Sarah Jenkins',
        controlStatus: 'Controlled',
        icd10Code: 'I10',
        clinicalNotes: 'Stage 2 Essential Hypertension. BP managed with dual therapy.',
        medications: ['Amlodipine 10mg OD', 'Valsartan 160mg OD'],
      },
    ],
    recentVitals: {
      bpSystolic: 158,
      bpDiastolic: 98,
      pulse: 84,
      temperature: 36.9,
      spo2: 97,
      bloodGlucose: 215,
      bmi: 31.4,
    },
  },
  {
    id: 'WKR-1002',
    workerId: 'WKR-1002',
    civilId: '784-1991-8839201-4',
    fullName: 'Rajesh Kumar Patel',
    gender: 'Male',
    age: 38,
    nationality: 'India',
    contractorId: 'CNT-03',
    contractorName: 'Al-Jaber Heavy Infrastructure',
    subcontractorName: 'Al-Amana Rigging',
    tradeJobTitle: 'Certified Tower Crane Operator',
    siteLocation: 'Civil Corridor B - Tower Crane 2',
    contactPhone: '+971 55 902 4410',
    emergencyContact: {
      name: 'Meena Patel',
      relationship: 'Wife',
      phone: '+91 9825 019283',
    },
    fitnessStatus: 'Temporarily Unfit',
    restrictions: ['Suspended from Operating Machinery', 'No Work at Heights (>2m)'],
    medicalRiskCategory: 'Critical Risk',
    lastVisitDate: '2026-07-18',
    nextFollowUpDate: '2026-07-28', // OVERDUE
    isHighRisk: true,
    createdDate: '2024-11-15',
    lastUpdatedDate: '2026-07-18',
    conditions: [
      {
        id: 'CND-103',
        workerId: 'WKR-1002',
        conditionType: 'Cardiac Disease',
        severity: 'Critical',
        diagnosisDate: '2026-06-02',
        physicianName: 'Dr. Faisal Al-Hassan',
        controlStatus: 'Under Investigation',
        icd10Code: 'I21.9',
        clinicalNotes: 'Post PCI (Stent insertion to LAD). Awaiting Cardiology Clearance Certificate.',
        medications: ['Aspirin 100mg OD', 'Clopidogrel 75mg OD', 'Atorvastatin 40mg HS'],
      },
    ],
    recentVitals: {
      bpSystolic: 142,
      bpDiastolic: 90,
      pulse: 92,
      temperature: 36.7,
      spo2: 96,
      bloodGlucose: 118,
      bmi: 27.8,
    },
  },
  {
    id: 'WKR-1003',
    workerId: 'WKR-1003',
    civilId: '784-1988-1029384-2',
    fullName: 'Kassim Ahmad Al-Sayed',
    gender: 'Male',
    age: 41,
    nationality: 'Jordan',
    contractorId: 'CNT-02',
    contractorName: 'Gulf Marine Offshore Services',
    subcontractorName: 'Direct',
    tradeJobTitle: 'Offshore Safety Officer',
    siteLocation: 'Offshore Platform Alpha',
    contactPhone: '+971 50 339 1204',
    emergencyContact: {
      name: 'Laila Al-Sayed',
      relationship: 'Wife',
      phone: '+962 7 9012 3456',
    },
    fitnessStatus: 'Fit with Precautions',
    restrictions: ['Carry Hydration Pack', 'Wear Class-A Heat Shield Visor'],
    medicalRiskCategory: 'Moderate Risk',
    lastVisitDate: '2026-07-10',
    nextFollowUpDate: '2026-08-10',
    isHighRisk: false,
    createdDate: '2025-01-05',
    lastUpdatedDate: '2026-07-10',
    conditions: [
      {
        id: 'CND-104',
        workerId: 'WKR-1003',
        conditionType: 'Heat Stress Vulnerability',
        severity: 'Moderate',
        diagnosisDate: '2025-07-18',
        physicianName: 'Dr. Sarah Jenkins',
        controlStatus: 'Controlled',
        clinicalNotes: 'History of Grade 1 Heat Exhaustion in 2025 summer. Well compensated.',
        medications: ['Oral Electrolyte Rehydration Supplements'],
      },
    ],
    recentVitals: {
      bpSystolic: 124,
      bpDiastolic: 80,
      pulse: 72,
      temperature: 36.6,
      spo2: 99,
      bloodGlucose: 98,
      bmi: 24.2,
    },
  },
  {
    id: 'WKR-1004',
    workerId: 'WKR-1004',
    civilId: '784-1995-6629104-9',
    fullName: 'Arjun Swamy Naidu',
    gender: 'Male',
    age: 32,
    nationality: 'India',
    contractorId: 'CNT-03',
    contractorName: 'Al-Jaber Heavy Infrastructure',
    subcontractorName: 'Gulf Earthmovers',
    tradeJobTitle: 'Heavy Excavator Driver',
    siteLocation: 'Civil Corridor B',
    contactPhone: '+971 56 401 2298',
    emergencyContact: {
      name: 'Raman Naidu',
      relationship: 'Father',
      phone: '+91 9440 129482',
    },
    fitnessStatus: 'Pending Review',
    restrictions: ['Pending Specialist Clearance'],
    medicalRiskCategory: 'High Risk',
    lastVisitDate: '2026-07-15',
    nextFollowUpDate: '2026-07-25', // OVERDUE
    isHighRisk: true,
    createdDate: '2025-04-12',
    lastUpdatedDate: '2026-07-15',
    conditions: [
      {
        id: 'CND-105',
        workerId: 'WKR-1004',
        conditionType: 'Neurological',
        severity: 'High',
        diagnosisDate: '2026-05-10',
        physicianName: 'Dr. Faisal Al-Hassan',
        controlStatus: 'Under Investigation',
        clinicalNotes: 'Reported episodic vertigo during heavy vehicle operation. MRI Brain pending.',
        medications: ['Betahistine 16mg BD'],
      },
    ],
    recentVitals: {
      bpSystolic: 136,
      bpDiastolic: 86,
      pulse: 78,
      temperature: 36.8,
      spo2: 98,
      bloodGlucose: 105,
      bmi: 26.1,
    },
  },
  {
    id: 'WKR-1005',
    workerId: 'WKR-1005',
    civilId: '784-1980-3392810-5',
    fullName: 'Emmanuel Nwosu',
    gender: 'Male',
    age: 47,
    nationality: 'Nigeria',
    contractorId: 'CNT-04',
    contractorName: 'Oasis Energy Maintenance',
    subcontractorName: 'Direct',
    tradeJobTitle: 'Senior Electrical Technician',
    siteLocation: 'South Utilities Substation',
    contactPhone: '+971 52 771 0092',
    emergencyContact: {
      name: 'Grace Nwosu',
      relationship: 'Wife',
      phone: '+234 803 123 4567',
    },
    fitnessStatus: 'Fit',
    restrictions: [],
    medicalRiskCategory: 'Low Risk',
    lastVisitDate: '2026-06-30',
    nextFollowUpDate: '2026-12-30',
    isHighRisk: false,
    createdDate: '2024-08-20',
    lastUpdatedDate: '2026-06-30',
    conditions: [
      {
        id: 'CND-106',
        workerId: 'WKR-1005',
        conditionType: 'Hypertension',
        severity: 'Low',
        diagnosisDate: '2024-09-01',
        physicianName: 'Dr. Sarah Jenkins',
        controlStatus: 'Controlled',
        clinicalNotes: 'Mild controlled hypertension. Well compliant with lifestyle and medication.',
        medications: ['Lisinopril 5mg OD'],
      },
    ],
    recentVitals: {
      bpSystolic: 122,
      bpDiastolic: 78,
      pulse: 68,
      temperature: 36.5,
      spo2: 99,
      bloodGlucose: 94,
      bmi: 25.0,
    },
  },
  {
    id: 'WKR-1006',
    workerId: 'WKR-1006',
    civilId: '784-1987-9918234-7',
    fullName: 'Bakhodir Mirzaev',
    gender: 'Male',
    age: 40,
    nationality: 'Uzbekistan',
    contractorId: 'CNT-01',
    contractorName: 'Petro-Tech Engineering & Construction',
    subcontractorName: 'Central Scaffolders Ltd.',
    tradeJobTitle: 'Advanced Scaffolder Foreman',
    siteLocation: 'Process Plant Sector 3',
    contactPhone: '+971 54 882 1190',
    emergencyContact: {
      name: 'Nigora Mirzaeva',
      relationship: 'Wife',
      phone: '+998 90 123 4567',
    },
    fitnessStatus: 'Fit with Restrictions',
    restrictions: ['No Work at Heights Above 5 Meters', 'Mandatory Harness Buddy'],
    medicalRiskCategory: 'High Risk',
    lastVisitDate: '2026-07-05',
    nextFollowUpDate: '2026-08-15',
    isHighRisk: true,
    createdDate: '2025-03-01',
    lastUpdatedDate: '2026-07-05',
    conditions: [
      {
        id: 'CND-107',
        workerId: 'WKR-1006',
        conditionType: 'Surgery History',
        severity: 'Moderate',
        diagnosisDate: '2025-10-12',
        physicianName: 'Dr. Faisal Al-Hassan',
        controlStatus: 'Controlled',
        clinicalNotes: 'L4-L5 Lumbar Microdiscectomy. Cleared for light supervisory scaffold work.',
        medications: ['Pregabalin 75mg PRN'],
      },
    ],
    recentVitals: {
      bpSystolic: 128,
      bpDiastolic: 82,
      pulse: 76,
      temperature: 36.7,
      spo2: 98,
      bloodGlucose: 102,
      bmi: 26.8,
    },
  },
];

export const INITIAL_CLINIC_VISITS: ClinicVisit[] = [
  {
    id: 'VST-5001',
    workerId: 'WKR-1001',
    visitDate: '2026-07-22',
    visitReason: 'Follow-up',
    physicianName: 'Dr. Faisal Al-Hassan',
    nurseName: 'Nurse Maria Santos',
    vitals: {
      bpSystolic: 158,
      bpDiastolic: 98,
      pulse: 84,
      temperature: 36.9,
      spo2: 97,
      bloodGlucose: 215,
      bmi: 31.4,
    },
    diagnosis: 'Poorly controlled Type 2 Diabetes Mellitus with Stage 2 Hypertension.',
    actionTaken: 'Increased Insulin Glargine to 14u. Issued strict 8-hr shift restriction.',
    fitnessAssigned: 'Fit with Restrictions',
    restrictionsAssigned: ['No Work at Heights (>2m)', 'No Direct Sun Exposure >4 hrs/day', 'Max Shift 8 Hours'],
    nextFollowUpDueDate: '2026-08-05',
    notes: 'Patient advised on dietary compliance. Follow-up clinic review scheduled in 2 weeks.',
    sourceDocument: 'CLINIC-REF-2026-0722-1001.pdf',
  },
  {
    id: 'VST-5002',
    workerId: 'WKR-1002',
    visitDate: '2026-07-18',
    visitReason: 'Post-incident',
    physicianName: 'Dr. Faisal Al-Hassan',
    nurseName: 'Nurse John Miller',
    vitals: {
      bpSystolic: 142,
      bpDiastolic: 90,
      pulse: 92,
      temperature: 36.7,
      spo2: 96,
      bloodGlucose: 118,
      bmi: 27.8,
    },
    diagnosis: 'Acute angina episode during crane cab ascent.',
    actionTaken: 'Transferred to Abu Dhabi Hospital. Stent placed. Temporarily suspended from work.',
    fitnessAssigned: 'Temporarily Unfit',
    restrictionsAssigned: ['Suspended from Operating Machinery', 'No Work at Heights (>2m)'],
    nextFollowUpDueDate: '2026-07-28',
    notes: 'Awaiting cardiology clearance report. Worker missed scheduled July 28 follow-up appointment.',
    sourceDocument: 'EMERGENCY-REPORT-2026-0718.pdf',
  },
  {
    id: 'VST-5003',
    workerId: 'WKR-1004',
    visitDate: '2026-07-15',
    visitReason: 'Acute Symptoms',
    physicianName: 'Dr. Sarah Jenkins',
    nurseName: 'Nurse Maria Santos',
    vitals: {
      bpSystolic: 136,
      bpDiastolic: 86,
      pulse: 78,
      temperature: 36.8,
      spo2: 98,
      bloodGlucose: 105,
      bmi: 26.1,
    },
    diagnosis: 'Episodic Dizziness / Benign Paroxysmal Positional Vertigo suspected.',
    actionTaken: 'Prescribed Betahistine. Referred to Neuro-Ophthalmologist.',
    fitnessAssigned: 'Pending Review',
    restrictionsAssigned: ['Pending Specialist Clearance'],
    nextFollowUpDueDate: '2026-07-25',
    notes: 'Worker did not present for review on July 25. Contractor HSE notified.',
    sourceDocument: 'CLINIC-VERTIGO-EVAL.pdf',
  },
];

export const INITIAL_CALL_ATTEMPTS: CallAttempt[] = [
  {
    id: 'CALL-901',
    workerId: 'WKR-1002',
    attemptNumber: 1,
    attemptDate: '2026-07-28',
    attemptedBy: 'Nurse Maria Santos',
    method: 'Phone Call',
    outcome: 'No Answer',
    notes: 'Phone rang with no response. Left voicemail regarding missed cardiology checkup.',
  },
  {
    id: 'CALL-902',
    workerId: 'WKR-1002',
    attemptNumber: 2,
    attemptDate: '2026-07-29',
    attemptedBy: 'Nurse Maria Santos',
    method: 'WhatsApp',
    outcome: 'No Answer',
    notes: 'Automated SMS & WhatsApp reminder sent to registered mobile number. Escalating to Level 3.',
  },
  {
    id: 'CALL-903',
    workerId: 'WKR-1004',
    attemptNumber: 1,
    attemptDate: '2026-07-26',
    attemptedBy: 'Nurse John Miller',
    method: 'Phone Call',
    outcome: 'No Answer',
    notes: 'Attempted to contact worker for vertigo follow-up.',
  },
  {
    id: 'CALL-904',
    workerId: 'WKR-1004',
    attemptNumber: 2,
    attemptDate: '2026-07-27',
    attemptedBy: 'Nurse John Miller',
    method: 'SMS',
    outcome: 'No Answer',
    notes: 'SMS notice delivered. No confirmation returned within 24 hours.',
  },
];

export const INITIAL_ESCALATIONS: Escalation[] = [
  {
    id: 'ESC-401',
    workerId: 'WKR-1002',
    workerName: 'Rajesh Kumar Patel',
    contractorId: 'CNT-03',
    contractorName: 'Al-Jaber Heavy Infrastructure',
    level: 3,
    levelName: 'Escalate to Contractor HSE',
    status: 'Overdue',
    daysOverdue: 2,
    assignedTo: 'Rashid Khan (Contractor HSE Manager)',
    triggeredDate: '2026-07-29',
    dueDate: '2026-07-31',
    reason: 'Worker missed mandatory Post-PCI Cardiac Fitness Review on 2026-07-28.',
  },
  {
    id: 'ESC-402',
    workerId: 'WKR-1004',
    workerName: 'Arjun Swamy Naidu',
    contractorId: 'CNT-03',
    contractorName: 'Al-Jaber Heavy Infrastructure',
    level: 4,
    levelName: 'Escalate to Agency Manager',
    status: 'In Progress',
    daysOverdue: 4,
    assignedTo: 'Gulf Earthmovers Agency Director',
    triggeredDate: '2026-07-28',
    dueDate: '2026-07-30',
    reason: 'Heavy Equipment Driver pending neuro-vertigo clearance. 2 call attempts unacknowledged.',
  },
];

export const INITIAL_AUDIT_LOGS: Omit<AuditLog, 'verificationHash'>[] = [
  {
    id: 'AUD-8001',
    timestamp: '2026-07-22T14:32:10Z',
    userId: 'USR-DOC-01',
    userName: 'Dr. Faisal Al-Hassan',
    userRole: 'Clinic Doctor',
    action: 'RESTRICTION_CHANGE',
    entityType: 'Worker',
    entityId: 'WKR-1001',
    entityName: 'Mohammad Farooq Shah',
    details: 'Updated fitness status to Fit with Restrictions (Added 8-hr shift cap & height restriction).',
    changes: [
      { field: 'fitnessStatus', oldVal: 'Pending Review', newVal: 'Fit with Restrictions' },
      { field: 'restrictions', oldVal: 'None', newVal: 'No Work at Heights (>2m), Max Shift 8 Hours' },
    ],
    sourceDocument: 'CLINIC-REF-2026-0722-1001.pdf',
  },
  {
    id: 'AUD-8002',
    timestamp: '2026-07-29T08:15:00Z',
    userId: 'USR-SYS-AUTO',
    userName: 'MedTrace Escalation Engine',
    userRole: 'Super Admin',
    action: 'ESCALATE',
    entityType: 'Escalation',
    entityId: 'ESC-401',
    entityName: 'Rajesh Kumar Patel',
    details: 'Automated escalation triggered from Level 2 to Level 3 (Contractor HSE Manager Rashid Khan).',
    sourceDocument: 'AUTO-ESCALATION-RULE-03',
  },
  {
    id: 'AUD-8003',
    timestamp: '2026-07-18T16:00:22Z',
    userId: 'USR-DOC-01',
    userName: 'Dr. Faisal Al-Hassan',
    userRole: 'Clinic Doctor',
    action: 'FITNESS_CHANGE',
    entityType: 'Worker',
    entityId: 'WKR-1002',
    entityName: 'Rajesh Kumar Patel',
    details: 'Changed status to Temporarily Unfit following acute cardiac incident.',
    changes: [
      { field: 'fitnessStatus', oldVal: 'Fit', newVal: 'Temporarily Unfit' },
    ],
    sourceDocument: 'EMERGENCY-REPORT-2026-0718.pdf',
  },
];

export const SYSTEM_DELIVERABLES: DeliverableDoc[] = [
  {
    id: 'DEL-01',
    number: 1,
    title: 'Executive Summary',
    category: 'Strategy & Architecture',
    summary: 'High-level vision, core business context, industrial project scope, and strategic value proposition for ADNOC/Mega-Project HSE compliance.',
    contentMarkdown: `
### 1. Executive Vision & Scope
The **Medical Critical Illness Traceability & Analytics System (MedTrace)** provides a unified digital command platform engineered specifically for large-scale industrial mega-projects (e.g., oil & gas refineries, offshore rigs, and major civil infrastructure) operating with thousands of multi-contractor and subcontractor personnel.

### 2. Core Value Proposition
- **Unified Master Medical Truth**: Replaces fragmented Excel sheets with a single tamper-evident database.
- **Continuous Medical Traceability**: End-to-end chain of custody for every diagnosis, vital sign, fitness decision, and restriction.
- **Active Escalation Engine**: Automated 5-stage protocol for non-responsive personnel ensuring zero missed medical follow-ups.
- **Contractor Compliance Scorecard**: Real-time management visibility into contractor HSE performance and medical clearance rates.

### 3. Compliance & Governance Alignment
Built to meet strict occupational health standards including ADNOC CoP (Codes of Practice), OSHAD, ISO 45001, and UAE Federal Labor Laws.
`,
  },
  {
    id: 'DEL-02',
    number: 2,
    title: 'Solution Architecture',
    category: 'Strategy & Architecture',
    summary: 'Enterprise end-to-end full-stack solution architecture, microservice separation, security boundaries, and cloud component layout.',
    contentMarkdown: `
### End-to-End Enterprise Solution Architecture
MedTrace uses a modern multi-layer architecture separating client presentation, API gateway proxying, role-enforcement middle layers, analytical query engines, and encrypted storage.
`,
    diagram: 'architecture',
  },
  {
    id: 'DEL-03',
    number: 3,
    title: 'Application Modules',
    category: 'Workflows & Specs',
    summary: 'Comprehensive breakdown of all 15 core application modules from Worker Master Register to Audit Logging.',
    contentMarkdown: `
### 15 Core System Modules
1. **Worker Master Register**: Unique worker master identity, contractor linkage, trade & site location tracking.
2. **Contractor Management**: Multi-tier contractor and subcontractor compliance scoring and registry.
3. **Medical Source Management**: Document verification, source certificate indexing, and digital uploads.
4. **Medical Conditions Register**: Multi-condition tracking per worker (Hypertension, Diabetes, Cardiac, Renal, etc.).
5. **Clinic Visit Management**: Longitudinal clinic visit logging with physician & nurse sign-offs.
6. **Vital Signs Tracking**: Blood Pressure, Pulse, SpO2, Temperature, Glucose, and BMI history with trend charts.
7. **Fitness-to-Work Module**: Real-time clearance status (Fit, Precautions, Restrictions, Temporarily Unfit, Pending).
8. **Follow-Up Management**: Clinic appointment queue and due/overdue review triggers.
9. **Call Tracking**: Multi-channel contact attempt logger (Phone, SMS, WhatsApp, Notice).
10. **Escalation Management**: Automated 5-level escalation workflow to HSE Managers & Project Leadership.
11. **Data Import & Validation**: CSV/Excel batch upload, duplicate detection, and import quality scoring.
12. **Dashboards & Analytics**: Role-tailored dashboards (Management, Clinic, Contractor, Data Analyst).
13. **Audit Trail**: Immutable cryptographic audit logging of all medical status modifications.
14. **Reports**: Printable PDF/CSV clearance certificates, contractor compliance, and illness prevalence reports.
15. **User & Access Management**: Granular 9-role Role-Based Access Control (RBAC) with Entra ID support.
`,
  },
  {
    id: 'DEL-04',
    number: 4,
    title: 'End-to-End Workflows & Medical Traceability Flow',
    category: 'Workflows & Specs',
    summary: 'Detailed operational flows for worker entry, clinic assessment, medical decision sign-off, and chain of custody.',
    contentMarkdown: `
### Medical Traceability & Decision Chain Flow
Every medical decision flows through strict validation steps ensuring complete accountability from initial clinic presentation to contractor enforcement.
`,
    diagram: 'traceability',
  },
  {
    id: 'DEL-05',
    number: 5,
    title: 'Database Schema Specification',
    category: 'Workflows & Specs',
    summary: 'Relational database schema structure optimized for PostgreSQL with strict indexes, foreign keys, and audit fields.',
    contentMarkdown: `
### Relational PostgreSQL Schema Overview
- **table \`workers\`**: Master identity, civil_id (UNIQUE INDEX), contractor_id, fitness_status, risk_category.
- **table \`contractors\`**: Contractor details, compliance_score, parent_contractor_id.
- **table \`medical_conditions\`**: Foreign key \`worker_id\`, condition_type, severity, control_status, diagnosis_date.
- **table \`clinic_visits\`**: Foreign key \`worker_id\`, vitals JSONB, physician_id, fitness_assigned, next_followup_date.
- **table \`call_attempts\`**: Foreign key \`worker_id\`, attempt_num, method, outcome, notes.
- **table \`escalations\`**: Foreign key \`worker_id\`, level (1..5), status, assigned_to, days_overdue.
- **table \`audit_logs\`**: Immutable log with SHA-256 verification hash, user_id, action, entity_id, delta JSONB.
`,
  },
  {
    id: 'DEL-06',
    number: 6,
    title: 'Entity Relationship Diagram (ERD)',
    category: 'Workflows & Specs',
    summary: 'Relational entity relationship diagram detailing table dependencies and foreign key constraints.',
    contentMarkdown: `
### Complete Entity Relationship Architecture
`,
    diagram: 'entities',
  },
  {
    id: 'DEL-07',
    number: 7,
    title: 'API Design Specification',
    category: 'Workflows & Specs',
    summary: 'RESTful API endpoints, request/response bodies, header specifications, and HTTP status codes.',
    contentMarkdown: `
### RESTful Endpoint Standard
- **\`GET /api/v1/workers\`**: Query master register with filters (contractor, risk_category, fitness_status, search).
- **\`POST /api/v1/workers\`**: Create new worker master record.
- **\`GET /api/v1/workers/:id/timeline\`**: Fetch complete longitudinal medical history.
- **\`POST /api/v1/clinic-visits\`**: Log new visit, vitals, & update fitness restrictions.
- **\`POST /api/v1/escalations/trigger\`**: Trigger or advance escalation stage.
- **\`POST /api/v1/imports/validate\`**: Batch upload validation and duplicate check.
- **\`GET /api/v1/analytics/dashboard\`**: Aggregated management & clinic analytics.
- **\`GET /api/v1/audit-logs\`**: Query tamper-evident system audit log.
`,
  },
  {
    id: 'DEL-08',
    number: 8,
    title: 'Frontend Design & UI Architecture',
    category: 'Workflows & Specs',
    summary: 'React component hierarchy, state management, design tokens, typography, and responsive grid rules.',
    contentMarkdown: `
### Design Tokens & Visual Hierarchy
- **Typography Pairing**: Plus Jakarta Sans (Body & UI controls) + Space Grotesk (Metric displays & Section headers).
- **Color Palette**: High-contrast, executive light-mode canvas with industrial safety accents (Slate neutral canvas, Emerald for fit status, Amber for restrictions, Crimson for critical risk/escalations).
- **Component Architecture**: Modular component separation (\`Navbar\`, \`WorkerMasterRegister\`, \`ClinicVisitModal\`, \`EscalationManager\`, \`DataImporter\`, \`DeliverablesExplorer\`).
`,
  },
  {
    id: 'DEL-09',
    number: 9,
    title: 'Role-Permission Matrix',
    category: 'Governance & Security',
    summary: 'Detailed 9x15 matrix mapping user roles to module capabilities and read/write/approve permissions.',
    contentMarkdown: `
### Granular 9-Role Permission Matrix
| System Module | Super Admin | Project HSE | Clinic Doctor | Clinic Nurse | Contractor HSE | Agency Mgr | Senior Mgmt | Data Analyst | Auditor |
|---|---|---|---|---|---|---|---|---|---|
| Master Register | RW | RW | R | R | R (Own) | R (Own) | R | R | R |
| Medical Conditions | RW | R | RW | RW | - | - | R (Anon) | R (Anon) | R |
| Clinic Visit Entry | RW | - | RW | RW | - | - | - | - | R |
| Fitness Restrictions | RW | R | RW | R | R (Own) | R (Own) | R | R | R |
| Call & Escalation | RW | RW | R | RW | RW | RW | R | R | R |
| Data Import | RW | RW | - | - | R | - | - | R | R |
| Audit Trail | R | R | R | R | - | - | R | R | R (Full) |
`,
  },
  {
    id: 'DEL-10',
    number: 10,
    title: 'Audit Trail & Immutability Design',
    category: 'Governance & Security',
    summary: 'Cryptographic hash chain design (SHA-256), tamper detection, source document linkage, and audit compliance.',
    contentMarkdown: `
### Immutability & Data Integrity Engine
1. **Cryptographic Signatures**: Every medical record modification generates a SHA-256 hash derived from timestamp + user_id + previous_hash + payload delta.
2. **Field-Level Delta Tracking**: Audit logs explicitly record \`field_name\`, \`old_value\`, and \`new_value\`.
3. **Source Document Indexing**: Uploaded medical certificates (PDF/Images) are hashed and linked directly to audit entries.
`,
  },
  {
    id: 'DEL-11',
    number: 11,
    title: 'Data Import Framework',
    category: 'Operations & Roadmap',
    summary: 'Multi-stage data import pipeline: Schema mapping, date normalization, duplicate detection, and import quality score.',
    contentMarkdown: `
### Ingestion Pipeline Architecture
- **Stage 1: Parsing**: Multi-format support (.xlsx, .csv) with PapaParse stream decoding.
- **Stage 2: Validation**: Structural checks (Civil ID regex format, required fields, vitals range checks e.g. BP 60-260).
- **Stage 3: Duplicate Resolution**: Fuzzy matching on Civil ID, Passport #, and Worker Name + Contractor combination.
- **Stage 4: Quality Scoring**: Automated calculation of Import Quality Score (%) based on completeness and accuracy.
`,
  },
  {
    id: 'DEL-12',
    number: 12,
    title: 'Escalation Workflow Specification',
    category: 'Workflows & Specs',
    summary: '5-Stage non-responsive worker escalation protocol with SLA triggers and notification rules.',
    contentMarkdown: `
### 5-Stage Escalation Matrix
`,
    diagram: 'escalation',
  },
  {
    id: 'DEL-13',
    number: 13,
    title: 'Dashboard & Analytics Design',
    category: 'Workflows & Specs',
    summary: 'UI specifications for Management, Clinic, Contractor, and Analyst dashboards with Recharts integration.',
    contentMarkdown: `
### Multi-Persona Dashboard Visual Architecture
- **Management View**: High-level KPIs (Total active workers, High-Risk %, Contractor Compliance %, Open Escalations).
- **Clinic View**: Daily clinic queue, overdue vitals assessments, critical BP/Glucose alerts.
- **Contractor View**: Clearances by subcontractor, pending worker reviews, site gate compliance.
`,
  },
  {
    id: 'DEL-14',
    number: 14,
    title: 'Security & HIPAA/GDPR Compliance',
    category: 'Governance & Security',
    summary: 'Data protection, Azure AD Entra ID integration, field-level encryption (AES-256), and HIPAA/ADNOC privacy rules.',
    contentMarkdown: `
### Security & Privacy Controls
- **Data Encryption**: AES-256 encryption at rest; TLS 1.3 in transit.
- **Sensitive Field Protection**: Medical diagnoses and clinical notes anonymized for non-medical roles.
- **Multi-Tenant Contractor Segregation**: Row-level security policies restrict contractor HSE users strictly to their own personnel.
`,
  },
  {
    id: 'DEL-15',
    number: 15,
    title: 'Reporting Framework',
    category: 'Operations & Roadmap',
    summary: 'Printable medical clearance certificates, contractor HSE scorecards, and chronic illness trend exports.',
    contentMarkdown: `
### Automated Reporting Engine
- **Fitness-to-Work Clearance Certificate**: Official PDF export with digital doctor signature and restriction QR code.
- **Monthly HSE Compliance Summary**: Automated contractor ranking report for senior management.
- **Epidemiological Analysis**: Chronic condition prevalence export for occupational health planning.
`,
  },
  {
    id: 'DEL-16',
    number: 16,
    title: 'Deployment & Container Architecture',
    category: 'Operations & Roadmap',
    summary: 'Dockerized microservice deployment, Cloud Run / Azure App Service configuration, and CI/CD pipeline.',
    contentMarkdown: `
### Production Deployment Stack
- **Containerization**: Standard Dockerfile bundling React frontend and Express server on single port 3000.
- **Cloud Hosting**: Deployed on Cloud Run / Azure Container Apps with auto-scaling (1 to 10 instances).
- **CI/CD Pipeline**: GitHub Actions automated linting, type-checking, esbuild bundling, and zero-downtime deployment.
`,
  },
  {
    id: 'DEL-17',
    number: 17,
    title: 'Testing & Quality Assurance Strategy',
    category: 'Operations & Roadmap',
    summary: 'Unit testing, API integration tests, load testing for 50,000 workers, and medical logic test suite.',
    contentMarkdown: `
### Test Engineering Matrix
- **Unit Testing**: Vitest suite for vital sign range validation, BMI calculation, and duplicate detection algorithms.
- **Load Testing**: K6 performance testing simulating 1,000 concurrent clinic entries during peak morning shift.
`,
  },
  {
    id: 'DEL-18',
    number: 18,
    title: 'MVP Scope & Functional Boundary',
    category: 'Operations & Roadmap',
    summary: 'Detailed MVP capabilities vs Phase 2/3 roadmap features.',
    contentMarkdown: `
### MVP Capabilities (Delivered)
- Full Worker Master Register with multi-condition tracking.
- Clinic Visit & Vitals logging with fitness restriction assignment.
- 5-Stage Escalation Engine with call attempt logging.
- CSV/Excel Batch Importer with data quality scoring.
- Role-based views & immutable audit log explorer.
`,
  },
  {
    id: 'DEL-19',
    number: 19,
    title: 'Phase-by-Phase Implementation Roadmap',
    category: 'Operations & Roadmap',
    summary: 'Timeline breakdown from Phase 1 (Core Register) to Phase 4 (AI Predictive Analytics & Wearable Integration).',
    contentMarkdown: `
### Implementation Timeline (12-Month Master Plan)
- **Phase 1 (Months 1-3)**: Core Master Register, Contractor Portal, Basic Clinic Logging.
- **Phase 2 (Months 4-6)**: Escalation Engine, CSV Importer, Audit Logging & Role Matrices.
- **Phase 3 (Months 7-9)**: Advanced Recharts Analytics, PDF Certificate Generator, Gate Pass API Integration.
- **Phase 4 (Months 10-12)**: Predictive Heat Stress Risk Modeling & IoT Wearable Syncing.
`,
  },
  {
    id: 'DEL-20',
    number: 20,
    title: 'Risk Management & Mitigation Plan',
    category: 'Governance & Security',
    summary: 'Matrix of operational, technical, privacy, and adoption risks with concrete mitigation strategies for ADNOC industrial context.',
    contentMarkdown: `
### Risk Mitigation Matrix
| Risk ID | Category | Risk Description | Likelihood | Impact | Mitigation Strategy |
|---|---|---|---|---|---|
| R-01 | Operational | Contractor non-responsiveness to escalation calls | High | Critical | Gate pass revocation integration at Level 5 escalation. |
| R-02 | Data Quality | Inconsistent Excel uploads from subcontractors | High | Medium | Pre-import validation engine with automated mapping & cleaning score. |
| R-03 | Compliance | Sensitive medical data leak to unauthorized personnel | Low | High | Strict RBAC with anonymized medical field view for non-clinic roles. |
`,
  },
];
