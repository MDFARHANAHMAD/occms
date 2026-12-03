export const ROLES = {
  ADMIN: 'admin',
  JUDGE: 'judge',
  LAWYER: 'lawyer',
  COURT_STAFF: 'court_staff',
  CITIZEN: 'citizen',
};

export const ROLE_META = {
  admin: {
    label: 'Administrator',
    shortLabel: 'Admin',
    badgeClass: 'bg-navy-900 text-white border-navy-900',
    description: 'Full judicial portal oversight, user role management, and system administration.',
  },
  judge: {
    label: 'Hon. Judge',
    shortLabel: 'Judge',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    description: 'Preside over assigned docket cases, update hearing outcomes, and review filings.',
  },
  lawyer: {
    label: 'Advocate / Lawyer',
    shortLabel: 'Lawyer',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    description: 'Manage represented cases, file petitions, upload evidence, and track hearings.',
  },
  court_staff: {
    label: 'Court Staff / Registry',
    shortLabel: 'Court Staff',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    description: 'Register cases, assign judges and lawyers, schedule hearings, and index documents.',
  },
  citizen: {
    label: 'Citizen / Applicant',
    shortLabel: 'Citizen',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    description: 'File applications, track case progress, view hearing schedules, and download orders.',
  },
};

export const CASE_TYPES = [
  'Civil',
  'Criminal',
  'Family',
  'Commercial',
  'Constitutional',
  'Property',
  'Labor',
  'Tax',
];

export const CASE_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

export const CASE_STATUSES = [
  'Pending',
  'Under Review',
  'Ongoing',
  'Adjourned',
  'Judgment Reserved',
  'Completed',
  'Dismissed',
];

export const HEARING_TYPES = [
  'Initial Hearing',
  'Regular Hearing',
  'Evidence Presentation',
  'Cross Examination',
  'Final Arguments',
  'Judgment Pronouncement',
  'Bail Hearing',
];

export const HEARING_STATUSES = [
  'Scheduled',
  'In Progress',
  'Completed',
  'Adjourned',
  'Cancelled',
];

export const DOCUMENT_TYPES = [
  'Petition',
  'Evidence',
  'Affidavit',
  'Court Order',
  'Judgment',
  'Summons',
  'Witness Statement',
  'Other',
];

export const ASSIGNMENT_ROLES = [
  'Petitioner Counsel',
  'Respondent Counsel',
  'Public Prosecutor',
  'Defense Counsel',
  'Amicus Curiae',
];

export const JUDGE_STATUSES = ['Active', 'On Leave', 'Retired'];
export const LAWYER_STATUSES = ['Active', 'Suspended', 'Inactive'];

export const STATUS_COLORS = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  'Under Review': 'bg-sky-50 text-sky-800 border-sky-200',
  Ongoing: 'bg-blue-50 text-blue-800 border-blue-200',
  Adjourned: 'bg-orange-50 text-orange-800 border-orange-200',
  'Judgment Reserved': 'bg-purple-50 text-purple-800 border-purple-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Dismissed: 'bg-rose-50 text-rose-800 border-rose-200',

  Scheduled: 'bg-blue-50 text-blue-800 border-blue-200',
  'In Progress': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-300',

  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'On Leave': 'bg-amber-50 text-amber-800 border-amber-200',
  Retired: 'bg-slate-100 text-slate-600 border-slate-300',
  Suspended: 'bg-rose-50 text-rose-800 border-rose-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-300',

  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Normal: 'bg-sky-50 text-sky-700 border-sky-200',
  High: 'bg-orange-50 text-orange-800 border-orange-200',
  Urgent: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const ROLE_PERMISSIONS = {
  canRegisterCase: (role) => ['admin', 'court_staff', 'lawyer', 'citizen'].includes(role),
  canAssignJudgeOrLawyer: (role) => ['admin', 'court_staff'].includes(role),
  canUpdateCaseStatus: (role) => ['admin', 'court_staff', 'judge'].includes(role),
  canDeleteCase: (role) => role === 'admin',
  canScheduleHearing: (role) => ['admin', 'court_staff', 'judge'].includes(role),
  canManageLawyers: (role) => ['admin', 'court_staff'].includes(role),
  canManageJudges: (role) => ['admin', 'court_staff'].includes(role),
  canUploadDocument: (role) => ['admin', 'court_staff', 'judge', 'lawyer', 'citizen'].includes(role),
  canDeleteDocument: (role) => ['admin', 'court_staff'].includes(role),
  canManageUsers: (role) => role === 'admin',
};
