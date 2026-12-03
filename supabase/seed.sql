-- ============================================================================
-- Online Court Case Management System (OCCMS)
-- Demonstration Seed Data
-- ============================================================================
-- Run this script THIRD in the Supabase SQL Editor (after schema.sql and rls.sql).
-- All records below are clearly flagged with is_demo = TRUE as demonstration data.
-- Includes:
--   - 5 Judges
--   - 10 Lawyers
--   - 16 Court Cases (across multiple categories and statuses)
--   - Case Assignments (connecting cases to lawyers and judges)
--   - 16 Hearing Records (upcoming and completed)
--   - Case History Audit Logs
-- ============================================================================

DO $$
DECLARE
  -- Judge IDs
  j1 UUID := '11111111-1111-4111-8111-111111111101';
  j2 UUID := '11111111-1111-4111-8111-111111111102';
  j3 UUID := '11111111-1111-4111-8111-111111111103';
  j4 UUID := '11111111-1111-4111-8111-111111111104';
  j5 UUID := '11111111-1111-4111-8111-111111111105';

  -- Lawyer IDs
  l1  UUID := '22222222-2222-4222-8222-222222222201';
  l2  UUID := '22222222-2222-4222-8222-222222222202';
  l3  UUID := '22222222-2222-4222-8222-222222222203';
  l4  UUID := '22222222-2222-4222-8222-222222222204';
  l5  UUID := '22222222-2222-4222-8222-222222222205';
  l6  UUID := '22222222-2222-4222-8222-222222222206';
  l7  UUID := '22222222-2222-4222-8222-222222222207';
  l8  UUID := '22222222-2222-4222-8222-222222222208';
  l9  UUID := '22222222-2222-4222-8222-222222222209';
  l10 UUID := '22222222-2222-4222-8222-222222222210';

  -- Case IDs (16 cases)
  c1  UUID := '33333333-3333-4333-8333-333333333301';
  c2  UUID := '33333333-3333-4333-8333-333333333302';
  c3  UUID := '33333333-3333-4333-8333-333333333303';
  c4  UUID := '33333333-3333-4333-8333-333333333304';
  c5  UUID := '33333333-3333-4333-8333-333333333305';
  c6  UUID := '33333333-3333-4333-8333-333333333306';
  c7  UUID := '33333333-3333-4333-8333-333333333307';
  c8  UUID := '33333333-3333-4333-8333-333333333308';
  c9  UUID := '33333333-3333-4333-8333-333333333309';
  c10 UUID := '33333333-3333-4333-8333-333333333310';
  c11 UUID := '33333333-3333-4333-8333-333333333311';
  c12 UUID := '33333333-3333-4333-8333-333333333312';
  c13 UUID := '33333333-3333-4333-8333-333333333313';
  c14 UUID := '33333333-3333-4333-8333-333333333314';
  c15 UUID := '33333333-3333-4333-8333-333333333315';
  c16 UUID := '33333333-3333-4333-8333-333333333316';
BEGIN

  -- ==========================================================================
  -- 1. INSERT 5 SAMPLE JUDGES (Demonstration Data)
  -- ==========================================================================
  INSERT INTO public.judges (id, judge_code, full_name, email, phone, court_name, courtroom_number, specialization, experience_years, status, is_demo)
  VALUES
    (j1, 'JDG-001', 'Hon. Justice Arvind Mehta',     'arvind.mehta@occms-demo.gov',     '+91-98100-10001', 'High Court Bench - I',       'Courtroom 101', 'Constitutional & Civil Law', 22, 'Active', TRUE),
    (j2, 'JDG-002', 'Hon. Justice Sunita Deshmukh',  'sunita.deshmukh@occms-demo.gov',  '+91-98100-10002', 'Sessions Criminal Court',    'Courtroom 204', 'Criminal & Bail Jurisprudence', 18, 'Active', TRUE),
    (j3, 'JDG-003', 'Hon. Justice Raghavendra Nair', 'raghavendra.nair@occms-demo.gov', '+91-98100-10003', 'Commercial Tribunal',        'Courtroom 302', 'Commercial & Corporate Law', 16, 'Active', TRUE),
    (j4, 'JDG-004', 'Hon. Justice Kavita Chatterjee','kavita.chatterjee@occms-demo.gov','+91-98100-10004', 'Family & Welfare Court',     'Courtroom 108', 'Family & Property Disputes', 14, 'Active', TRUE),
    (j5, 'JDG-005', 'Hon. Justice Vikramjit Gill',   'vikramjit.gill@occms-demo.gov',   '+91-98100-10005', 'District Appellate Court',   'Courtroom 210', 'Labor, Tax & Property Law', 12, 'On Leave', TRUE)
  ON CONFLICT (id) DO NOTHING;

  -- ==========================================================================
  -- 2. INSERT 10 SAMPLE LAWYERS (Demonstration Data)
  -- ==========================================================================
  INSERT INTO public.lawyers (id, bar_registration_no, full_name, email, phone, specialization, law_firm, experience_years, status, is_demo)
  VALUES
    (l1,  'BAR/2011/0101', 'Adv. Rajeshwari Iyer',     'r.iyer@occms-demo.org',       '+91-98200-20001', 'Civil & Property Law',     'Iyer & Associates',        15, 'Active', TRUE),
    (l2,  'BAR/2013/0214', 'Adv. Siddharth Kapoor',    's.kapoor@occms-demo.org',     '+91-98200-20002', 'Criminal Defense',         'Kapoor Legal Chambers',    13, 'Active', TRUE),
    (l3,  'BAR/2015/0342', 'Adv. Meera Krishnan',      'm.krishnan@occms-demo.org',   '+91-98200-20003', 'Commercial & Corporate',   'LexCorp Law Partners',     11, 'Active', TRUE),
    (l4,  'BAR/2012/0409', 'Adv. Farhan Siddiqui',     'f.siddiqui@occms-demo.org',   '+91-98200-20004', 'Constitutional & Writ',    'Public Justice Counsel',   14, 'Active', TRUE),
    (l5,  'BAR/2017/0518', 'Adv. Ananya Sengupta',     'a.sengupta@occms-demo.org',   '+91-98200-20005', 'Family & Matrimonial',     'Sengupta Family Law',      9,  'Active', TRUE),
    (l6,  'BAR/2010/0623', 'Adv. Harishankar Verma',   'h.verma@occms-demo.org',      '+91-98200-20006', 'Public Prosecution',       'State Prosecution Office', 16, 'Active', TRUE),
    (l7,  'BAR/2016/0711', 'Adv. Nandini Rao',         'n.rao@occms-demo.org',        '+91-98200-20007', 'Labor & Employment',       'Rao & Menon Advocates',    10, 'Active', TRUE),
    (l8,  'BAR/2014/0845', 'Adv. Devendra Kulkarni',   'd.kulkarni@occms-demo.org',   '+91-98200-20008', 'Tax & Revenue Law',        'Kulkarni Tax Counsel',     12, 'Active', TRUE),
    (l9,  'BAR/2019/0930', 'Adv. Priya Malhotra',      'p.malhotra@occms-demo.org',   '+91-98200-20009', 'Intellectual Property',    'Veritas IP Law',           7,  'Active', TRUE),
    (l10, 'BAR/2018/1004', 'Adv. Arjun Deshpande',     'a.deshpande@occms-demo.org',  '+91-98200-20010', 'Civil & Arbitration',      'Deshpande Law Group',      8,  'Inactive', TRUE)
  ON CONFLICT (id) DO NOTHING;

  -- ==========================================================================
  -- 3. INSERT 16 SAMPLE COURT CASES (Demonstration Data)
  -- ==========================================================================
  INSERT INTO public.cases (
    id, case_number, title, case_type, priority, description,
    applicant_name, applicant_email, applicant_phone, applicant_address,
    opposite_party_name, opposite_party_contact, opposite_party_address,
    filing_date, status, assigned_judge_id, courtroom, next_hearing_date, is_demo
  ) VALUES
    (c1, 'OCCMS-2026-0001', 'Sharma vs. Metro Municipal Corporation [DEMO]', 'Civil', 'High',
     'Demonstration civil writ petition challenging unauthorized zoning reclassification and compensation claim for commercial frontage.',
     'Ramesh Sharma', 'ramesh.sharma@example.com', '+91-99001-11001', '14 Civil Lines, Sector 4',
     'Metro Municipal Corporation', 'legal@metromunicipal.gov', 'Municipal HQ, Central Plaza',
     CURRENT_DATE - 45, 'Ongoing', j1, 'Courtroom 101', NOW() + INTERVAL '4 days', TRUE),

    (c2, 'OCCMS-2026-0002', 'State vs. K. Malhotra & Ors [DEMO]', 'Criminal', 'Urgent',
     'Demonstration criminal trial concerning alleged financial embezzlement and forged audit certificates in public procurement.',
     'State Prosecution Dept.', 'prosecution@state.gov', '+91-99001-11002', 'State Secretariat Block B',
     'Karan Malhotra', 'k.malhotra@example.com', '88 Park Avenue, West End',
     CURRENT_DATE - 60, 'Ongoing', j2, 'Courtroom 204', NOW() + INTERVAL '2 days', TRUE),

    (c3, 'OCCMS-2026-0003', 'Apex FinTech Pvt Ltd vs. Nova Logistics [DEMO]', 'Commercial', 'High',
     'Demonstration commercial breach-of-contract dispute regarding SLA penalties and escrow settlement.',
     'Apex FinTech Pvt Ltd', 'counsel@apexfintech.com', '+91-99001-11003', 'Tower 3, Tech Park',
     'Nova Logistics Ltd', 'legal@novalogistics.com', 'Plot 22, Industrial Estate',
     CURRENT_DATE - 30, 'Under Review', j3, 'Courtroom 302', NOW() + INTERVAL '7 days', TRUE),

    (c4, 'OCCMS-2026-0004', 'Aditi Verma vs. Rohan Verma [DEMO]', 'Family', 'Normal',
     'Demonstration family court petition for joint child custody schedule modification and educational maintenance.',
     'Aditi Verma', 'aditi.v@example.com', '+91-99001-11004', '202 Lotus Residency',
     'Rohan Verma', 'rohan.v@example.com', '45 Green Park Road',
     CURRENT_DATE - 25, 'Ongoing', j4, 'Courtroom 108', NOW() + INTERVAL '5 days', TRUE),

    (c5, 'OCCMS-2026-0005', 'Bhatia Estate Heirs vs. Skyline Builders [DEMO]', 'Property', 'High',
     'Demonstration land title partition and injunction suit over ancestral agricultural plot boundaries.',
     'Gaurav Bhatia', 'gaurav.b@example.com', '+91-99001-11005', '7 Heritage Enclave',
     'Skyline Builders LLP', 'compliance@skylinebuilders.com', 'Skyline Plaza, MG Road',
     CURRENT_DATE - 90, 'Judgment Reserved', j1, 'Courtroom 101', NOW() + INTERVAL '10 days', TRUE),

    (c6, 'OCCMS-2026-0006', 'Workers Union Unit-4 vs. Zenith Textiles [DEMO]', 'Labor', 'Normal',
     'Demonstration labor dispute seeking reinstatement and statutory gratuity arrears for 34 factory workers.',
     'Workers Union Unit-4', 'union4@example.org', '+91-99001-11006', 'Labor Welfare Hall, Zone 2',
     'Zenith Textiles Mills', 'hr@zenithtextiles.com', 'Plot 9, Textile Corridor',
     CURRENT_DATE - 20, 'Pending', j5, 'Courtroom 210', NOW() + INTERVAL '12 days', TRUE),

    (c7, 'OCCMS-2026-0007', 'Citizens Green Forum vs. State Highway Authority [DEMO]', 'Constitutional', 'Urgent',
     'Demonstration public interest litigation requesting environmental impact review before wetland corridor widening.',
     'Citizens Green Forum', 'contact@greenforum.org', '+91-99001-11007', '19 Eco Marg',
     'State Highway Authority', 'director@highwayauth.gov', 'Transport Bhavan, Floor 5',
     CURRENT_DATE - 15, 'Ongoing', j1, 'Courtroom 101', NOW() + INTERVAL '3 days', TRUE),

    (c8, 'OCCMS-2026-0008', 'Orion Exports vs. Commissioner of Customs [DEMO]', 'Tax', 'Normal',
     'Demonstration indirect tax appeal contesting input tax credit disallowance for Q3 FY2025.',
     'Orion Exports Pvt Ltd', 'tax@orionexports.com', '+91-99001-11008', 'Export House, Harbor Rd',
     'Commissioner of Customs', 'appeals@customs.gov', 'Customs House, Port Area',
     CURRENT_DATE - 75, 'Completed', j3, 'Courtroom 302', NULL, TRUE),

    (c9, 'OCCMS-2026-0009', 'Neha Joshi vs. Meridian Insurance Co. [DEMO]', 'Civil', 'Normal',
     'Demonstration consumer and civil claim for wrongful repudiation of medical hospitalization reimbursement.',
     'Neha Joshi', 'neha.joshi@example.com', '+91-99001-11009', '55 Rose Garden Colony',
     'Meridian Insurance Co.', 'claims-legal@meridianins.com', 'Meridian Tower, Finance St',
     CURRENT_DATE - 110, 'Completed', j4, 'Courtroom 108', NULL, TRUE),

    (c10, 'OCCMS-2026-0010', 'State vs. Vikram Chauhan [DEMO]', 'Criminal', 'High',
     'Demonstration cyber fraud and unauthorized banking credential misuse prosecution.',
     'Cyber Crime Cell', 'cybercell@police.gov', '+91-99001-11010', 'Cyber Crime HQ, Sector 9',
     'Vikram Chauhan', 'v.chauhan@example.com', '12 Lakeview Apartments',
     CURRENT_DATE - 18, 'Adjourned', j2, 'Courtroom 204', NOW() + INTERVAL '9 days', TRUE),

    (c11, 'OCCMS-2026-0011', 'Dr. S.K. Banerjee vs. City Health Trust [DEMO]', 'Labor', 'Normal',
     'Demonstration wrongful termination and notice-period compensation suit filed by senior consultant.',
     'Dr. S.K. Banerjee', 'sk.banerjee@example.com', '+91-99001-11011', '31 Doctors Colony',
     'City Health Trust', 'admin@cityhealthtrust.org', 'Medical Campus, Main Rd',
     CURRENT_DATE - 10, 'Pending', NULL, NULL, NULL, TRUE),

    (c12, 'OCCMS-2026-0012', 'Pinnacle Software vs. ByteWave Systems [DEMO]', 'Commercial', 'High',
     'Demonstration intellectual property and trade secret non-compete injunction application.',
     'Pinnacle Software Inc.', 'ip@pinnaclesoft.com', '+91-99001-11012', 'IT Hub Phase II',
     'ByteWave Systems', 'legal@bytewave.io', 'Cyber Tower, Wing A',
     CURRENT_DATE - 40, 'Ongoing', j3, 'Courtroom 302', NOW() + INTERVAL '6 days', TRUE),

    (c13, 'OCCMS-2026-0013', 'Meenakshi Devi vs. Suresh Pal [DEMO]', 'Property', 'Low',
     'Demonstration easement rights and boundary wall dispute between adjoining residential plots.',
     'Meenakshi Devi', 'm.devi@example.com', '+91-99001-11013', '104 Old Town Lane',
     'Suresh Pal', 'suresh.pal@example.com', '105 Old Town Lane',
     CURRENT_DATE - 130, 'Dismissed', j5, 'Courtroom 210', NULL, TRUE),

    (c14, 'OCCMS-2026-0014', 'Prakash Narayan vs. Union Transport Corp [DEMO]', 'Civil', 'Normal',
     'Demonstration motor accident compensation appeal seeking enhanced disability assessment.',
     'Prakash Narayan', 'p.narayan@example.com', '+91-99001-11014', '9 Station Road',
     'Union Transport Corp', 'legal@uniontransport.gov', 'Depot Complex, Ring Rd',
     CURRENT_DATE - 55, 'Completed', j1, 'Courtroom 101', NULL, TRUE),

    (c15, 'OCCMS-2026-0015', 'Tara Singh vs. Harmony Co-op Housing [DEMO]', 'Property', 'Normal',
     'Demonstration cooperative housing society membership transfer and NOC issuance dispute.',
     'Tara Singh', 'tara.singh@example.com', '+91-99001-11015', 'Flat 8B, Harmony Society',
     'Harmony Co-op Housing', 'secretary@harmonycoop.org', 'Harmony Society Office',
     CURRENT_DATE - 6, 'Pending', j4, 'Courtroom 108', NOW() + INTERVAL '14 days', TRUE),

    (c16, 'OCCMS-2026-0016', 'State vs. Deepak Rana [DEMO]', 'Criminal', 'Normal',
     'Demonstration bail modification and forensic document verification proceeding.',
     'State Prosecution Dept.', 'prosecution@state.gov', '+91-99001-11016', 'District Prosecution Wing',
     'Deepak Rana', 'd.rana@example.com', '77 Hillcrest Road',
     CURRENT_DATE - 12, 'Under Review', j2, 'Courtroom 204', NOW() + INTERVAL '1 day', TRUE)
  ON CONFLICT (id) DO NOTHING;

  -- ==========================================================================
  -- 4. INSERT CASE ASSIGNMENTS (Lawyers & Presiding Judges)
  -- ==========================================================================
  INSERT INTO public.case_assignments (case_id, lawyer_id, assignment_role, notes, is_demo)
  VALUES
    (c1,  l1,  'Petitioner Counsel', 'Lead civil counsel for Sharma', TRUE),
    (c1,  l4,  'Respondent Counsel', 'Municipal standing counsel', TRUE),
    (c2,  l6,  'Public Prosecutor',  'State special prosecutor', TRUE),
    (c2,  l2,  'Defense Counsel',    'Lead defense counsel', TRUE),
    (c3,  l3,  'Petitioner Counsel', 'Commercial litigation lead', TRUE),
    (c3,  l9,  'Respondent Counsel', 'Corporate defense counsel', TRUE),
    (c4,  l5,  'Petitioner Counsel', 'Family mediation & custody counsel', TRUE),
    (c4,  l10, 'Respondent Counsel', 'Respondent family counsel', TRUE),
    (c5,  l1,  'Petitioner Counsel', 'Property title verification counsel', TRUE),
    (c5,  l3,  'Respondent Counsel', 'Builder legal representative', TRUE),
    (c6,  l7,  'Petitioner Counsel', 'Labor union advocate', TRUE),
    (c7,  l4,  'Petitioner Counsel', 'Environmental PIL counsel', TRUE),
    (c8,  l8,  'Petitioner Counsel', 'Tax tribunal representative', TRUE),
    (c9,  l1,  'Petitioner Counsel', 'Insurance claim counsel', TRUE),
    (c10, l6,  'Public Prosecutor',  'Cyber prosecution lead', TRUE),
    (c10, l2,  'Defense Counsel',    'Cyber defense counsel', TRUE),
    (c12, l9,  'Petitioner Counsel', 'IP enforcement counsel', TRUE),
    (c12, l3,  'Respondent Counsel', 'Defense IP counsel', TRUE),
    (c15, l5,  'Petitioner Counsel', 'Co-op dispute counsel', TRUE),
    (c16, l6,  'Public Prosecutor',  'State counsel', TRUE),
    (c16, l2,  'Defense Counsel',    'Bail defense counsel', TRUE)
  ON CONFLICT DO NOTHING;

  -- ==========================================================================
  -- 5. INSERT 16 SAMPLE HEARINGS (Upcoming & Previous Demonstration Hearings)
  -- ==========================================================================
  INSERT INTO public.hearings (case_id, judge_id, hearing_date, courtroom, hearing_type, status, remarks, is_demo)
  VALUES
    -- Previous / Completed / Adjourned Hearings
    (c1,  j1, NOW() - INTERVAL '25 days', 'Courtroom 101', 'Initial Hearing',       'Completed', 'Notice issued to Municipal Corporation; reply affidavit directed.', TRUE),
    (c2,  j2, NOW() - INTERVAL '30 days', 'Courtroom 204', 'Initial Hearing',       'Completed', 'Charge sheet taken on record; bail conditions verified.', TRUE),
    (c2,  j2, NOW() - INTERVAL '12 days', 'Courtroom 204', 'Evidence Presentation', 'Completed', 'Forensic audit exhibits marked P-1 through P-6.', TRUE),
    (c5,  j1, NOW() - INTERVAL '15 days', 'Courtroom 101', 'Final Arguments',       'Completed', 'Final arguments concluded by both sides; judgment reserved.', TRUE),
    (c8,  j3, NOW() - INTERVAL '20 days', 'Courtroom 302', 'Judgment Pronouncement','Completed', 'Appeal allowed in part; tax credit restored for verified invoices.', TRUE),
    (c9,  j4, NOW() - INTERVAL '18 days', 'Courtroom 108', 'Judgment Pronouncement','Completed', 'Decree passed in favor of applicant with 6% statutory interest.', TRUE),
    (c10, j2, NOW() - INTERVAL '5 days',  'Courtroom 204', 'Bail Hearing',          'Adjourned', 'Adjourned at defense request for supplementary cyber-log report.', TRUE),
    (c14, j1, NOW() - INTERVAL '14 days', 'Courtroom 101', 'Judgment Pronouncement','Completed', 'Enhanced compensation awarded per medical board report.', TRUE),

    -- Upcoming Scheduled Hearings
    (c16, j2, NOW() + INTERVAL '1 day',   'Courtroom 204', 'Bail Hearing',          'Scheduled', 'Verification of FSL handwriting report.', TRUE),
    (c2,  j2, NOW() + INTERVAL '2 days',  'Courtroom 204', 'Cross Examination',     'Scheduled', 'Cross-examination of prosecution witness PW-3.', TRUE),
    (c7,  j1, NOW() + INTERVAL '3 days',  'Courtroom 101', 'Regular Hearing',       'Scheduled', 'State Highway Authority to file environmental clearance affidavit.', TRUE),
    (c1,  j1, NOW() + INTERVAL '4 days',  'Courtroom 101', 'Evidence Presentation', 'Scheduled', 'Submission of municipal zoning maps from 2018-2025.', TRUE),
    (c4,  j4, NOW() + INTERVAL '5 days',  'Courtroom 108', 'Regular Hearing',       'Scheduled', 'Mediation counselor progress report review.', TRUE),
    (c12, j3, NOW() + INTERVAL '6 days',  'Courtroom 302', 'Regular Hearing',       'Scheduled', 'Technical expert affidavit on source-code comparison.', TRUE),
    (c3,  j3, NOW() + INTERVAL '7 days',  'Courtroom 302', 'Initial Hearing',       'Scheduled', 'Admission and interim escrow stay hearing.', TRUE),
    (c10, j2, NOW() + INTERVAL '9 days',  'Courtroom 204', 'Evidence Presentation', 'Scheduled', 'Bank server logs authentication.', TRUE)
  ON CONFLICT DO NOTHING;

  -- ==========================================================================
  -- 6. INSERT CASE HISTORY LOGS (Audit Trail)
  -- ==========================================================================
  INSERT INTO public.case_history (case_id, action_type, description, previous_status, new_status, performer_name, is_demo, created_at)
  VALUES
    (c1,  'Case Filed',        'Case OCCMS-2026-0001 registered in Civil Registry [DEMO].', NULL, 'Pending', 'Registry Clerk (Demo)', TRUE, NOW() - INTERVAL '45 days'),
    (c1,  'Judge Assigned',    'Assigned to Hon. Justice Arvind Mehta (Courtroom 101).', 'Pending', 'Ongoing', 'Court Admin (Demo)', TRUE, NOW() - INTERVAL '40 days'),
    (c2,  'Case Filed',        'Criminal prosecution OCCMS-2026-0002 docketed [DEMO].', NULL, 'Pending', 'Registry Clerk (Demo)', TRUE, NOW() - INTERVAL '60 days'),
    (c2,  'Hearing Completed', 'Forensic audit exhibits admitted during evidence stage.', 'Ongoing', 'Ongoing', 'Hon. Justice Sunita Deshmukh', TRUE, NOW() - INTERVAL '12 days'),
    (c3,  'Case Filed',        'Commercial suit OCCMS-2026-0003 registered [DEMO].', NULL, 'Under Review', 'Registry Clerk (Demo)', TRUE, NOW() - INTERVAL '30 days'),
    (c5,  'Status Updated',    'Final arguments completed; matter reserved for judgment.', 'Ongoing', 'Judgment Reserved', 'Hon. Justice Arvind Mehta', TRUE, NOW() - INTERVAL '15 days'),
    (c7,  'Hearing Scheduled', 'Urgent PIL hearing scheduled in Courtroom 101.', 'Pending', 'Ongoing', 'Court Staff (Demo)', TRUE, NOW() - INTERVAL '10 days'),
    (c8,  'Status Updated',    'Final order pronounced and appeal disposed.', 'Ongoing', 'Completed', 'Hon. Justice Raghavendra Nair', TRUE, NOW() - INTERVAL '20 days'),
    (c9,  'Status Updated',    'Final decree passed in favor of applicant.', 'Ongoing', 'Completed', 'Hon. Justice Kavita Chatterjee', TRUE, NOW() - INTERVAL '18 days'),
    (c10, 'Hearing Adjourned', 'Bail hearing adjourned pending forensic report.', 'Ongoing', 'Adjourned', 'Hon. Justice Sunita Deshmukh', TRUE, NOW() - INTERVAL '5 days'),
    (c13, 'Status Updated',    'Case dismissed for non-prosecution after repeated absence.', 'Ongoing', 'Dismissed', 'Hon. Justice Vikramjit Gill', TRUE, NOW() - INTERVAL '22 days'),
    (c14, 'Status Updated',    'Compensation decree satisfied and case closed.', 'Ongoing', 'Completed', 'Hon. Justice Arvind Mehta', TRUE, NOW() - INTERVAL '14 days')
  ON CONFLICT DO NOTHING;

END $$;
