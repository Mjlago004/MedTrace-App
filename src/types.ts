/* ==========================================================================
   MedTrace domain model
   ========================================================================== */

export type UserRole =
  | 'Super Admin'
  | 'Project HSE'
  | 'Clinic Doctor'
  | 'Clinic Nurse'
  | 'Contractor HSE Manager'
  | 'Agency Manager'
  | 'Senior Management'
  | 'Data Analyst'
  | 'Auditor';

export type FitnessStatus =
  | 'Fit'
  | 'Fit with Precautions'
  | 'Fit with Restrictions'
  | 'Temporarily Unfit'
  | 'Pending Review'
  | 'Not Cleared';

export type RiskCategory = 'Low Risk' | 'Moderate Risk' | 'High Risk' | 'Critical Risk';

export type ConditionType =
  | 'Hypertension'
  | 'Diabetes Type 1'
  | 'Diabetes Type 2'
  | 'Cardiac Disease'
  | 'Respiratory / Asthma'
  | 'Renal / Kidney Disease'
  | 'Neurological'
  | 'Surgery History'
  | 'Mobility / Musculoskeletal'
  | 'Heat Stress Vulnerability'
  | 'Other Critical Illness';

export type ConditionControlStatus =
  | 'Controlled'
  | 'Uncontrolled'
  | 'Under Investigation'
  | 'Remission';

export type VisitReason =
  | 'Routine Check'
  | 'Follow-up'
  | 'Acute Symptoms'
  | 'Annual Fitness Check'
  | 'Pre-employment'
  | 'Post-incident'
  | 'Vitals Assessment';

export type CallMethod =
  | 'Phone Call'
  | 'SMS'
  | 'WhatsApp'
  | 'In-person Clinic Notice'
  | 'HSE Notice';

export type CallOutcome =
  | 'Answered - Confirmed'
  | 'No Answer'
  | 'Wrong Number'
  | 'Refused'
  | 'Escalated';

export type EscalationLevel = 1 | 2 | 3 | 4 | 5;

export type EscalationLevelName =
  | 'Attempt 1 (Nurse Call)'
  | 'Attempt 2 (Follow-up SMS)'
  | 'Escalate to Contractor HSE'
  | 'Escalate to Agency Manager'
  | 'Escalate to Project HSE Exec';

export type EscalationStatus = 'Pending' | 'In Progress' | 'Resolved' | 'Overdue';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'IMPORT'
  | 'ESCALATE'
  | 'RESTRICTION_CHANGE'
  | 'FITNESS_CHANGE'
  | 'CALL_LOGGED'
  | 'AI_ANALYSIS';

export type AuditEntityType =
  | 'Worker'
  | 'Condition'
  | 'Visit'
  | 'Escalation'
  | 'ImportBatch'
  | 'CallAttempt';

export interface Contractor {
  id: string;
  name: string;
  code: string;
  subcontractorCount: number;
  projectLocation: string;
  totalWorkers: number;
  complianceScore: number;
  hseManagerName: string;
  contactEmail: string;
  contactPhone: string;
}

export interface MedicalCondition {
  id: string;
  workerId: string;
  conditionType: ConditionType;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical';
  diagnosisDate: string;
  physicianName: string;
  controlStatus: ConditionControlStatus;
  icd10Code?: string;
  clinicalNotes: string;
  medications: string[];
}

export interface VitalSigns {
  bpSystolic: number;
  bpDiastolic: number;
  pulse: number;
  temperature: number;
  spo2: number;
  /** mg/dL — optional because not every encounter includes a glucose stick. */
  bloodGlucose?: number;
  bmi: number;
}

export interface ClinicVisit {
  id: string;
  workerId: string;
  visitDate: string;
  visitReason: VisitReason;
  physicianName: string;
  nurseName: string;
  vitals: VitalSigns;
  diagnosis: string;
  actionTaken: string;
  fitnessAssigned: FitnessStatus;
  restrictionsAssigned: string[];
  nextFollowUpDueDate?: string;
  notes: string;
  sourceDocument?: string;
}

export interface CallAttempt {
  id: string;
  workerId: string;
  /** Sequential per worker; derived from history rather than hard-coded to 1. */
  attemptNumber: number;
  attemptDate: string;
  attemptedBy: string;
  method: CallMethod;
  outcome: CallOutcome;
  notes: string;
}

export interface Escalation {
  id: string;
  workerId: string;
  workerName: string;
  /** Added: escalations were matched to contractors by name substring. */
  contractorId: string;
  contractorName: string;
  level: EscalationLevel;
  levelName: EscalationLevelName;
  status: EscalationStatus;
  /** Derived from `dueDate` at read time — never a stale stored counter. */
  daysOverdue: number;
  assignedTo: string;
  triggeredDate: string;
  /** The date the assigned party must respond by. */
  dueDate: string;
  reason: string;
  resolutionNotes?: string;
  resolvedDate?: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface Worker {
  id: string;
  workerId: string;
  /** National / Emirates ID. */
  civilId: string;
  fullName: string;
  gender: 'Male' | 'Female';
  age: number;
  nationality: string;
  contractorId: string;
  contractorName: string;
  subcontractorName?: string;
  tradeJobTitle: string;
  siteLocation: string;
  contactPhone: string;
  emergencyContact: EmergencyContact;
  fitnessStatus: FitnessStatus;
  restrictions: string[];
  medicalRiskCategory: RiskCategory;
  lastVisitDate: string;
  nextFollowUpDate: string;
  isHighRisk: boolean;
  conditions: MedicalCondition[];
  recentVitals?: VitalSigns;
  createdDate: string;
  lastUpdatedDate: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  entityName: string;
  details: string;
  changes?: FieldChange[];
  sourceDocument?: string;
  /** SHA-256 over the canonical entry, chained to the previous entry. */
  verificationHash: string;
}

export interface FieldChange {
  field: string;
  oldVal: string;
  newVal: string;
}

export type ImportSeverity = 'error' | 'warning';

export interface ImportIssue {
  severity: ImportSeverity;
  field: string;
  message: string;
}

export interface ImportValidationRow {
  rowNumber: number;
  rawData: Record<string, string>;
  isValid: boolean;
  issues: ImportIssue[];
  mappedWorker: Worker | null;
  duplicateDetected: boolean;
  duplicateReason?: string;
  duplicateWorkerId?: string;
  /** Rows the operator has explicitly excluded from the commit. */
  excluded: boolean;
}

export interface DeliverableDoc {
  id: string;
  number: number;
  title: string;
  category:
    | 'Strategy & Architecture'
    | 'Workflows & Specs'
    | 'Governance & Security'
    | 'Operations & Roadmap';
  summary: string;
  contentMarkdown: string;
  diagram?: 'architecture' | 'traceability' | 'entities' | 'escalation';
}

/* ==========================================================================
   AI contract — validated at the boundary, never trusted as `any`
   ========================================================================== */

export type AiFitnessRecommendation = FitnessStatus | 'Fit with Precautions';

export interface AiRiskAnalysis {
  riskScore: number;
  riskCategory: RiskCategory;
  recommendedFitnessStatus: AiFitnessRecommendation;
  keyClinicalConcerns: string[];
  suggestedWorkRestrictions: string[];
  physicianExecutiveSummary: string;
}

export type TabKey =
  | 'management'
  | 'clinic'
  | 'contractor'
  | 'workers'
  | 'escalations'
  | 'importer'
  | 'audit'
  | 'deliverables';
