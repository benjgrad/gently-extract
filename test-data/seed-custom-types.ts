import { pool } from '../src/db/pool';
import {
  ClassificationConfig,
  ExtractionSchema,
} from '../src/types';

// ─── Contract ────────────────────────────────────────────────────────────────

const contractClassification: ClassificationConfig = {
  keywords: [
    'contract',
    'agreement',
    'parties',
    'effective date',
    'termination',
    'governing law',
    'obligations',
    'whereas',
    'hereinafter',
  ],
  structural_patterns: [
    'begins with identification of contracting parties',
    'contains numbered clauses or articles',
    'includes signature block with dates',
  ],
  negative_indicators: [
    'invoice',
    'receipt',
    'purchase order',
    'resume',
    'curriculum vitae',
  ],
  expected_sections: [
    'parties',
    'recitals',
    'terms_and_conditions',
    'compensation',
    'termination',
    'signatures',
  ],
};

const contractSchema: ExtractionSchema = {
  fields: [
    { name: 'contract_number', type: 'string', required: true, description: 'Unique contract identifier' },
    { name: 'party_a', type: 'string', required: true, description: 'First contracting party' },
    { name: 'party_b', type: 'string', required: true, description: 'Second contracting party' },
    { name: 'effective_date', type: 'date', required: true, description: 'Date the contract takes effect' },
    { name: 'termination_date', type: 'date', required: false, description: 'Date the contract ends' },
    { name: 'contract_value', type: 'number', required: false, description: 'Total monetary value of the contract' },
    { name: 'governing_law', type: 'string', required: false, description: 'Jurisdiction whose laws govern the contract' },
    { name: 'terms_summary', type: 'string', required: false, description: 'Brief summary of key terms and obligations' },
  ],
};

const contractExample1 = `SERVICE AGREEMENT

Contract No: SA-2024-0312
Date: March 1, 2024

This Service Agreement ("Agreement") is entered into by and between:

Party A: Northwind Technologies Inc., a Delaware corporation with principal offices
at 500 Innovation Drive, Suite 300, San Jose, CA 95134 ("Client")

Party B: ClearView Consulting Group LLC, an Illinois limited liability company with
offices at 200 W. Adams Street, Floor 22, Chicago, IL 60606 ("Consultant")

WHEREAS, Client desires to engage Consultant to provide technology advisory services;
and WHEREAS, Consultant possesses the expertise and resources to provide such services;

NOW, THEREFORE, the parties agree as follows:

1. EFFECTIVE DATE: This Agreement shall commence on April 1, 2024.

2. TERM: This Agreement shall remain in effect until March 31, 2025, unless
   terminated earlier in accordance with Section 7.

3. SCOPE OF WORK: Consultant shall provide cloud migration planning, architecture
   review, and implementation oversight as detailed in Exhibit A.

4. COMPENSATION: Client shall pay Consultant a total contract value of $240,000,
   payable in twelve (12) equal monthly installments of $20,000.

5. CONFIDENTIALITY: Each party agrees to maintain the confidentiality of all
   proprietary information disclosed during the term of this Agreement.

6. INTELLECTUAL PROPERTY: All deliverables created under this Agreement shall be
   the exclusive property of Client upon full payment.

7. TERMINATION: Either party may terminate this Agreement with 30 days written
   notice. In the event of material breach, the non-breaching party may terminate
   immediately upon written notice.

8. GOVERNING LAW: This Agreement shall be governed by the laws of the State of
   California.

IN WITNESS WHEREOF, the parties have executed this Agreement as of the date first
written above.

_________________________          _________________________
Sarah Mitchell, CEO                David Park, Managing Partner
Northwind Technologies Inc.        ClearView Consulting Group LLC
Date: March 1, 2024                Date: March 1, 2024`;

// ─── Resume ──────────────────────────────────────────────────────────────────

const resumeClassification: ClassificationConfig = {
  keywords: [
    'resume',
    'curriculum vitae',
    'work experience',
    'education',
    'skills',
    'objective',
    'references',
    'proficient',
  ],
  structural_patterns: [
    'starts with candidate name and contact information',
    'has sections for experience, education, and skills',
    'lists job titles with date ranges',
  ],
  negative_indicators: [
    'invoice',
    'contract',
    'purchase order',
    'claim number',
    'account statement',
  ],
  expected_sections: [
    'contact_info',
    'summary',
    'work_experience',
    'education',
    'skills',
  ],
};

const resumeSchema: ExtractionSchema = {
  fields: [
    { name: 'candidate_name', type: 'string', required: true, description: 'Full name of the candidate' },
    { name: 'email', type: 'string', required: false, description: 'Email address' },
    { name: 'phone', type: 'string', required: false, description: 'Phone number' },
    { name: 'summary', type: 'string', required: false, description: 'Professional summary or objective' },
    {
      name: 'work_experience',
      type: 'array',
      required: true,
      description: 'List of work experience entries',
      items: {
        fields: [
          { name: 'company', type: 'string', required: true, description: 'Employer name' },
          { name: 'title', type: 'string', required: true, description: 'Job title' },
          { name: 'start_date', type: 'date', required: true, description: 'Start date of employment' },
          { name: 'end_date', type: 'date', required: false, description: 'End date of employment (null if current)' },
        ],
      },
    },
    {
      name: 'education',
      type: 'array',
      required: true,
      description: 'List of educational qualifications',
      items: {
        fields: [
          { name: 'institution', type: 'string', required: true, description: 'Name of school or university' },
          { name: 'degree', type: 'string', required: true, description: 'Degree or certification earned' },
          { name: 'year', type: 'number', required: false, description: 'Graduation year' },
        ],
      },
    },
    {
      name: 'skills',
      type: 'array',
      required: false,
      description: 'List of skills',
      items: {
        fields: [
          { name: 'skill_name', type: 'string', required: true, description: 'Name of the skill' },
        ],
      },
    },
  ],
};

const resumeExample1 = `JESSICA NGUYEN
4312 Maple Avenue, Portland, OR 97205
(503) 555-0187 | jessica.nguyen@email.com | linkedin.com/in/jessicangu

PROFESSIONAL SUMMARY
Senior data engineer with 8+ years of experience building scalable ETL pipelines
and data warehousing solutions. Proficient in Python, SQL, Spark, and cloud
platforms. Passionate about turning raw data into actionable business insights.

WORK EXPERIENCE

Lead Data Engineer | Cascade Analytics Inc., Portland, OR
June 2021 - Present
- Designed and maintained data lakehouse architecture on AWS (S3, Glue, Redshift)
- Led a team of 4 engineers delivering real-time dashboards for 200+ internal users
- Reduced pipeline processing time by 60% through Spark optimization

Data Engineer | BrightPath Technologies, Seattle, WA
March 2018 - May 2021
- Built batch and streaming ETL pipelines using Apache Airflow and Kafka
- Migrated legacy on-prem data warehouse to Snowflake, saving $180K/year
- Created data quality monitoring framework with 99.5% accuracy SLA

Junior Data Analyst | Riviera Marketing Group, San Francisco, CA
August 2015 - February 2018
- Developed automated reporting dashboards in Tableau and Looker
- Wrote SQL queries against Postgres and MySQL for campaign analytics
- Collaborated with product team to define KPIs and tracking requirements

EDUCATION

M.S. Computer Science | Oregon State University | 2015
B.S. Mathematics | University of California, Davis | 2013

SKILLS
Python, SQL, Apache Spark, Apache Airflow, Kafka, AWS (S3, Glue, Redshift, EMR),
Snowflake, dbt, Terraform, Docker, Kubernetes, Tableau, Git`;

// ─── Lab Report ──────────────────────────────────────────────────────────────

const labReportClassification: ClassificationConfig = {
  keywords: [
    'lab report',
    'laboratory',
    'test results',
    'specimen',
    'reference range',
    'ordering physician',
    'diagnosis',
    'patient',
  ],
  structural_patterns: [
    'contains patient demographics and physician info at the top',
    'has a table of test names with results and reference ranges',
    'may include flags for abnormal results (H, L, or asterisks)',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'contract',
    'meeting minutes',
  ],
  expected_sections: [
    'patient_info',
    'ordering_info',
    'test_results',
    'notes',
  ],
};

const labReportSchema: ExtractionSchema = {
  fields: [
    { name: 'patient_name', type: 'string', required: true, description: 'Name of the patient' },
    { name: 'report_date', type: 'date', required: true, description: 'Date the report was generated' },
    { name: 'ordering_physician', type: 'string', required: true, description: 'Name of the physician who ordered the tests' },
    { name: 'lab_name', type: 'string', required: false, description: 'Name of the laboratory' },
    {
      name: 'tests',
      type: 'array',
      required: true,
      description: 'List of lab tests performed',
      items: {
        fields: [
          { name: 'test_name', type: 'string', required: true, description: 'Name of the test' },
          { name: 'result', type: 'string', required: true, description: 'Test result value' },
          { name: 'reference_range', type: 'string', required: false, description: 'Normal reference range' },
          { name: 'flag', type: 'string', required: false, description: 'Abnormal flag (H for high, L for low)' },
        ],
      },
    },
    { name: 'diagnosis_notes', type: 'string', required: false, description: 'Physician notes or diagnostic impressions' },
  ],
};

const labReportExample1 = `GREENFIELD MEDICAL LABORATORY
1200 Health Sciences Drive, Suite 100
Rochester, MN 55901
Phone: (507) 555-0234  |  CLIA #: 24D0987654

LABORATORY REPORT

Patient Name: Robert A. Collins          DOB: 05/14/1972
Patient ID: GMC-88421                    Gender: Male
Collection Date: February 10, 2024       Report Date: February 12, 2024
Ordering Physician: Dr. Elena Vasquez, MD (Internal Medicine)

Specimen Type: Serum, Whole Blood (EDTA)

TEST NAME                     RESULT      REFERENCE RANGE       FLAG
-----------------------------------------------------------------------
Glucose, Fasting              118 mg/dL   70-99 mg/dL           H
Hemoglobin A1c                6.1%        4.0-5.6%              H
Total Cholesterol             210 mg/dL   <200 mg/dL            H
LDL Cholesterol               142 mg/dL   <100 mg/dL            H
HDL Cholesterol                48 mg/dL   >40 mg/dL
Triglycerides                 155 mg/dL   <150 mg/dL            H
TSH                           2.45 mIU/L  0.40-4.50 mIU/L
Complete Blood Count (WBC)    6.8 K/uL    4.5-11.0 K/uL
Hemoglobin                    15.2 g/dL   13.5-17.5 g/dL
Creatinine                    1.0 mg/dL   0.7-1.3 mg/dL
eGFR                          >90 mL/min  >60 mL/min

NOTES:
Fasting glucose and A1c indicate prediabetic range. Lipid panel shows elevated
LDL and triglycerides. Recommend lifestyle modifications and follow-up in 3 months.
Consider statin therapy if lipids remain elevated.

Reported by: Jennifer Liu, MT(ASCP)
Verified by: Dr. Elena Vasquez, MD`;

// ─── Shipping Manifest ───────────────────────────────────────────────────────

const shippingManifestClassification: ClassificationConfig = {
  keywords: [
    'shipping manifest',
    'bill of lading',
    'carrier',
    'consignee',
    'freight',
    'cargo',
    'tracking',
    'shipment',
    'weight',
    'dimensions',
  ],
  structural_patterns: [
    'contains origin and destination addresses',
    'lists cargo items with weight and dimensions',
    'includes carrier and tracking information',
  ],
  negative_indicators: [
    'invoice',
    'resume',
    'lab report',
    'contract',
    'meeting minutes',
  ],
  expected_sections: [
    'shipment_header',
    'origin_destination',
    'cargo_details',
    'totals',
  ],
};

const shippingManifestSchema: ExtractionSchema = {
  fields: [
    { name: 'manifest_number', type: 'string', required: true, description: 'Unique shipping manifest or BOL number' },
    { name: 'carrier', type: 'string', required: true, description: 'Name of the carrier or freight company' },
    { name: 'origin', type: 'string', required: true, description: 'Shipping origin address or facility' },
    { name: 'destination', type: 'string', required: true, description: 'Shipping destination address or facility' },
    { name: 'ship_date', type: 'date', required: true, description: 'Date the shipment departed' },
    { name: 'delivery_date', type: 'date', required: false, description: 'Expected or actual delivery date' },
    {
      name: 'items',
      type: 'array',
      required: true,
      description: 'List of cargo items in the shipment',
      items: {
        fields: [
          { name: 'description', type: 'string', required: true, description: 'Description of the cargo item' },
          { name: 'quantity', type: 'number', required: true, description: 'Number of units or pieces' },
          { name: 'weight', type: 'string', required: true, description: 'Weight of the item (with unit)' },
          { name: 'dimensions', type: 'string', required: false, description: 'Dimensions of the item (LxWxH)' },
        ],
      },
    },
    { name: 'total_weight', type: 'string', required: true, description: 'Total shipment weight' },
  ],
};

const shippingManifestExample1 = `SHIPPING MANIFEST / BILL OF LADING

Manifest No: BOL-2024-07823
Date of Issue: April 15, 2024

Carrier: TransPacific Freight Lines
Carrier SCAC: TPFL
PRO Number: 7823-4401-09

SHIPPER (Origin):
Evergreen Electronics Manufacturing
8800 Pacific Commerce Blvd
Long Beach, CA 90802
Contact: Tom Hayashi | (562) 555-0148

CONSIGNEE (Destination):
MidWest Distribution Center — Bay 12
4500 Logistics Parkway
Columbus, OH 43228
Contact: Andrea Brooks | (614) 555-0293

Ship Date: April 15, 2024
Expected Delivery: April 19, 2024
Service: Standard LTL

CARGO DETAILS:
Item Description                   Qty   Weight        Dimensions (LxWxH)
---------------------------------------------------------------------------
Pallet — 55" LED TV units           4    2,400 lbs     48"x40"x60"
Pallet — Soundbar systems           2      680 lbs     48"x40"x36"
Carton — Remote controls (box)     12      180 lbs     24"x18"x12"
Carton — HDMI cables (bulk)         8      120 lbs     20"x16"x10"

Total Pieces: 26
Total Weight: 3,380 lbs
Freight Class: 125

Special Instructions: TVs are fragile — handle with care. No stacking on TV pallets.
Temperature controlled not required.

Shipper Signature: Tom Hayashi          Date: 04/15/2024
Carrier Signature: Miguel Reyes         Date: 04/15/2024`;

// ─── Insurance Claim ─────────────────────────────────────────────────────────

const insuranceClaimClassification: ClassificationConfig = {
  keywords: [
    'insurance claim',
    'claim number',
    'policy number',
    'claimant',
    'incident',
    'adjuster',
    'coverage',
    'deductible',
    'settlement',
  ],
  structural_patterns: [
    'contains claim and policy identification numbers',
    'describes an incident with date and details',
    'includes claimant information and claim amount',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'lab report',
    'shipping manifest',
  ],
  expected_sections: [
    'claim_info',
    'policy_info',
    'incident_details',
    'claimant_info',
    'assessment',
  ],
};

const insuranceClaimSchema: ExtractionSchema = {
  fields: [
    { name: 'claim_number', type: 'string', required: true, description: 'Unique claim identifier' },
    { name: 'policy_number', type: 'string', required: true, description: 'Insurance policy number' },
    { name: 'claimant_name', type: 'string', required: true, description: 'Name of the person filing the claim' },
    { name: 'incident_date', type: 'date', required: true, description: 'Date the incident occurred' },
    { name: 'incident_description', type: 'string', required: true, description: 'Description of the incident' },
    { name: 'claim_amount', type: 'number', required: true, description: 'Dollar amount being claimed' },
    { name: 'adjuster_name', type: 'string', required: false, description: 'Name of the assigned claims adjuster' },
    { name: 'status', type: 'string', required: false, description: 'Current status of the claim (e.g., Open, Under Review, Settled)' },
  ],
};

const insuranceClaimExample1 = `HOMEOWNER'S INSURANCE CLAIM

Claim Number: HIC-2024-44821
Policy Number: HWP-9930217
Date Filed: March 22, 2024

CLAIMANT INFORMATION:
Name: Patricia and James Donovan
Address: 1847 Birchwood Lane, Naperville, IL 60563
Phone: (630) 555-0192
Email: p.donovan@email.com

INCIDENT DETAILS:
Date of Incident: March 18, 2024
Time: Approximately 2:30 AM
Location: 1847 Birchwood Lane, Naperville, IL 60563

Description of Loss:
During the severe thunderstorm on the night of March 18, a large oak tree
in the backyard was struck by lightning and fell onto the detached garage,
causing significant structural damage to the garage roof, north wall, and
the 2019 Honda CR-V parked inside. Water intrusion from the resulting
opening caused additional damage to stored belongings.

DAMAGE ASSESSMENT:
- Garage roof: complete replacement needed
- Garage north wall: structural rebuild required
- 2019 Honda CR-V: rear hatch, roof, and rear windshield damage
- Personal property: power tools, bicycles, seasonal items

Claim Amount Requested: $47,500.00

Adjuster Assigned: Michael Trenton, Senior Claims Adjuster
Adjuster Phone: (630) 555-0401
Claim Status: Under Review

Supporting Documents Attached:
- Police report #NPD-2024-1847
- Photos of damage (24 images)
- Contractor repair estimate (Reliable Roofing & Construction)
- Vehicle damage assessment (AutoBody Experts)

Notes: Deductible of $1,000 applies per policy terms. Temporary housing
not required — primary residence undamaged.`;

// ─── Bank Statement ──────────────────────────────────────────────────────────

const bankStatementClassification: ClassificationConfig = {
  keywords: [
    'bank statement',
    'account statement',
    'account number',
    'opening balance',
    'closing balance',
    'deposits',
    'withdrawals',
    'statement period',
  ],
  structural_patterns: [
    'contains account holder name and account number',
    'lists transactions with dates, descriptions, and amounts',
    'shows opening and closing balances for a period',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'insurance claim',
    'lab report',
  ],
  expected_sections: [
    'account_info',
    'statement_period',
    'balance_summary',
    'transactions',
  ],
};

const bankStatementSchema: ExtractionSchema = {
  fields: [
    { name: 'account_holder', type: 'string', required: true, description: 'Name of the account holder' },
    { name: 'account_number', type: 'string', required: true, description: 'Bank account number (may be partially masked)' },
    { name: 'statement_period_start', type: 'date', required: true, description: 'Start date of the statement period' },
    { name: 'statement_period_end', type: 'date', required: true, description: 'End date of the statement period' },
    { name: 'opening_balance', type: 'number', required: true, description: 'Account balance at the start of the period' },
    { name: 'closing_balance', type: 'number', required: true, description: 'Account balance at the end of the period' },
    {
      name: 'transactions',
      type: 'array',
      required: true,
      description: 'List of account transactions',
      items: {
        fields: [
          { name: 'date', type: 'date', required: true, description: 'Transaction date' },
          { name: 'description', type: 'string', required: true, description: 'Transaction description' },
          { name: 'amount', type: 'number', required: true, description: 'Transaction amount (negative for debits)' },
          { name: 'type', type: 'string', required: true, description: 'Transaction type (debit or credit)' },
        ],
      },
    },
  ],
};

const bankStatementExample1 = `SUMMIT NATIONAL BANK
Member FDIC

MONTHLY ACCOUNT STATEMENT

Account Holder: Lauren M. Fitzpatrick
Account Number: ****-****-7823
Account Type: Premier Checking
Statement Period: January 1, 2024 - January 31, 2024

BALANCE SUMMARY
------------------------------------------
Opening Balance (01/01/2024):    $8,421.56
Total Deposits:                  $5,230.00
Total Withdrawals:              -$4,187.63
Closing Balance (01/31/2024):    $9,463.93

TRANSACTION DETAILS
Date        Description                          Amount       Balance
------------------------------------------------------------------------
01/03/2024  Direct Deposit - Pinnacle Corp      +$2,615.00   $11,036.56
01/05/2024  Debit Card - Whole Foods #1042        -$127.43   $10,909.13
01/07/2024  ACH Payment - State Farm Insurance    -$184.50   $10,724.63
01/08/2024  Online Transfer - Savings Acct        -$500.00   $10,224.63
01/10/2024  Debit Card - Shell Gas Station         -$52.18   $10,172.45
01/12/2024  Check #1047 - Naperville Park Dist    -$215.00    $9,957.45
01/15/2024  Debit Card - Amazon.com               -$89.97    $9,867.48
01/17/2024  Direct Deposit - Pinnacle Corp      +$2,615.00   $12,482.48
01/18/2024  ACH Payment - ComEd Utilities        -$143.22   $12,339.26
01/20/2024  Debit Card - Target #0834            -$201.47   $12,137.79
01/22/2024  Venmo Payment - Sarah K.              -$45.00   $12,092.79
01/24/2024  ACH Payment - Mortgage (Chase)     -$1,928.86   $10,163.93
01/28/2024  Debit Card - Jewel-Osco              -$112.33   $10,051.60
01/29/2024  ATM Withdrawal - Summit ATM #22      -$200.00    $9,851.60
01/30/2024  Debit Card - Netflix                  -$15.49    $9,836.11
01/31/2024  Monthly Service Fee                   -$12.00    $9,824.11
01/31/2024  Interest Earned                        +$0.82    $9,463.93

Questions? Call (800) 555-BANK or visit summitbank.com`;

// ─── Lease Agreement ─────────────────────────────────────────────────────────

const leaseAgreementClassification: ClassificationConfig = {
  keywords: [
    'lease agreement',
    'rental agreement',
    'landlord',
    'tenant',
    'monthly rent',
    'security deposit',
    'lease term',
    'premises',
    'occupancy',
  ],
  structural_patterns: [
    'identifies landlord and tenant parties',
    'specifies property address and rental terms',
    'contains sections for rent, deposit, and lease duration',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'insurance claim',
    'lab report',
  ],
  expected_sections: [
    'parties',
    'property_description',
    'lease_term',
    'rent_and_deposit',
    'terms_and_conditions',
    'signatures',
  ],
};

const leaseAgreementSchema: ExtractionSchema = {
  fields: [
    { name: 'landlord_name', type: 'string', required: true, description: 'Name of the landlord or property owner' },
    { name: 'tenant_name', type: 'string', required: true, description: 'Name of the tenant' },
    { name: 'property_address', type: 'string', required: true, description: 'Full address of the rental property' },
    { name: 'monthly_rent', type: 'number', required: true, description: 'Monthly rental amount in dollars' },
    { name: 'security_deposit', type: 'number', required: true, description: 'Security deposit amount' },
    { name: 'lease_start', type: 'date', required: true, description: 'Lease start date' },
    { name: 'lease_end', type: 'date', required: true, description: 'Lease end date' },
    { name: 'terms', type: 'string', required: false, description: 'Summary of key lease terms and conditions' },
  ],
};

const leaseAgreementExample1 = `RESIDENTIAL LEASE AGREEMENT

This Lease Agreement ("Lease") is made and entered into on February 15, 2024,
by and between:

LANDLORD: Oakridge Property Management LLC
          Contact: Daniel Reeves, Property Manager
          Phone: (512) 555-0337
          Email: dreeves@oakridgepm.com

TENANT: Amanda R. Chen

PROPERTY: Unit 4B, The Willows at Barton Creek
          2750 Barton Creek Boulevard
          Austin, TX 78735

LEASE TERM:
  Start Date: March 1, 2024
  End Date: February 28, 2025
  This is a 12-month fixed-term lease.

RENT:
  Monthly Rent: $2,150.00
  Due Date: 1st of each month
  Late Fee: $75.00 if received after the 5th
  Payment Method: Online portal (oakridgepm.com/pay) or check

SECURITY DEPOSIT: $2,150.00
  To be paid prior to move-in. Deposit will be held in a non-interest-bearing
  escrow account per Texas Property Code. Refundable within 30 days of lease
  termination, less any deductions for damages beyond normal wear and tear.

UTILITIES:
  Tenant is responsible for: electricity, internet, renter's insurance.
  Landlord covers: water, sewer, trash, pest control.

OCCUPANCY: Maximum 2 occupants. No subletting without prior written consent.

PETS: One pet allowed (cat or dog under 35 lbs) with a $300 non-refundable
pet deposit and $25/month pet rent.

MAINTENANCE: Tenant shall report maintenance issues within 24 hours. Emergency
maintenance line: (512) 555-0338.

TERMINATION: Either party may terminate with 60 days written notice prior to
lease expiration. Early termination by tenant requires 2 months rent as penalty.

_________________________          _________________________
Daniel Reeves                      Amanda R. Chen
Oakridge Property Management LLC   Tenant
Date: February 15, 2024            Date: February 15, 2024`;

// ─── Work Order ──────────────────────────────────────────────────────────────

const workOrderClassification: ClassificationConfig = {
  keywords: [
    'work order',
    'service request',
    'maintenance',
    'repair',
    'assigned to',
    'priority',
    'requester',
    'completed',
    'work performed',
  ],
  structural_patterns: [
    'contains a work order number and requester',
    'describes the issue or work to be performed',
    'includes priority level and assigned technician',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'lease agreement',
    'insurance claim',
  ],
  expected_sections: [
    'order_info',
    'requester_info',
    'description',
    'assignment',
    'completion',
  ],
};

const workOrderSchema: ExtractionSchema = {
  fields: [
    { name: 'work_order_number', type: 'string', required: true, description: 'Unique work order identifier' },
    { name: 'requester', type: 'string', required: true, description: 'Person who submitted the request' },
    { name: 'location', type: 'string', required: true, description: 'Location where work is to be performed' },
    { name: 'description', type: 'string', required: true, description: 'Description of the work or issue' },
    { name: 'priority', type: 'string', required: true, description: 'Priority level (e.g., Low, Medium, High, Critical)' },
    { name: 'assigned_to', type: 'string', required: false, description: 'Technician or team assigned to the work' },
    { name: 'date_submitted', type: 'date', required: true, description: 'Date the work order was submitted' },
    { name: 'date_completed', type: 'date', required: false, description: 'Date the work was completed' },
    { name: 'cost', type: 'number', required: false, description: 'Total cost of labor and materials' },
  ],
};

const workOrderExample1 = `FACILITIES WORK ORDER

Work Order #: WO-2024-03091
Date Submitted: March 5, 2024
Date Completed: March 7, 2024

REQUESTER INFORMATION:
Name: Karen Whitfield
Department: Marketing (3rd Floor)
Phone: ext. 2214
Email: k.whitfield@company.com

LOCATION: Building A, 3rd Floor, Conference Room 310

PRIORITY: High

DESCRIPTION OF ISSUE:
The ceiling-mounted projector in Conference Room 310 stopped working during a
client presentation on March 5. The unit powers on but displays no image.
Remote control is unresponsive. The room is booked for daily client meetings
and the projector is critical for operations.

ASSIGNED TO: Rick Delgado, AV/IT Maintenance Team

WORK PERFORMED:
- Inspected projector mount and power connections (all secure)
- Replaced projector lamp (original lamp exceeded 4,000-hour rated life)
- Replaced HDMI cable (found intermittent signal loss on old cable)
- Recalibrated image alignment and tested with laptop input
- Replaced remote control batteries

PARTS / MATERIALS:
Description                         Qty     Cost
--------------------------------------------------
Epson replacement lamp (ELPLP96)      1    $89.00
HDMI cable, 25ft high-speed           1    $24.99
CR2025 batteries (2-pack)             1     $4.99

Labor: 2.5 hours @ $65/hr                $162.50
Total Cost:                               $281.48

STATUS: Completed
Verified by: Karen Whitfield (March 7, 2024)
Technician Signature: Rick Delgado`;

// ─── Meeting Minutes ─────────────────────────────────────────────────────────

const meetingMinutesClassification: ClassificationConfig = {
  keywords: [
    'meeting minutes',
    'minutes',
    'attendees',
    'agenda',
    'action item',
    'next meeting',
    'discussion',
    'motion',
    'adjourned',
  ],
  structural_patterns: [
    'begins with meeting title, date, and list of attendees',
    'contains agenda items with discussion notes',
    'includes action items with assigned owners',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'contract',
    'lab report',
  ],
  expected_sections: [
    'meeting_header',
    'attendees',
    'agenda_items',
    'action_items',
    'next_meeting',
  ],
};

const meetingMinutesSchema: ExtractionSchema = {
  fields: [
    { name: 'meeting_title', type: 'string', required: true, description: 'Title or subject of the meeting' },
    { name: 'date', type: 'date', required: true, description: 'Date the meeting was held' },
    {
      name: 'attendees',
      type: 'array',
      required: true,
      description: 'List of people who attended the meeting',
      items: {
        fields: [
          { name: 'name', type: 'string', required: true, description: 'Name of the attendee' },
        ],
      },
    },
    {
      name: 'agenda_items',
      type: 'array',
      required: true,
      description: 'List of agenda items discussed',
      items: {
        fields: [
          { name: 'topic', type: 'string', required: true, description: 'Agenda topic title' },
          { name: 'discussion', type: 'string', required: true, description: 'Summary of the discussion' },
          { name: 'action_item', type: 'string', required: false, description: 'Action item resulting from this topic' },
          { name: 'owner', type: 'string', required: false, description: 'Person responsible for the action item' },
        ],
      },
    },
    { name: 'next_meeting_date', type: 'date', required: false, description: 'Date of the next scheduled meeting' },
  ],
};

const meetingMinutesExample1 = `MEETING MINUTES

Q1 Product Roadmap Review
Date: January 18, 2024
Time: 10:00 AM - 11:30 AM EST
Location: Conference Room A / Zoom (hybrid)

ATTENDEES:
- Lisa Park, VP of Product
- Marcus Webb, Engineering Manager
- Priya Sharma, Lead Designer
- David Kim, QA Lead
- Rachel Torres, Customer Success Manager
- Alex Novak, Data Analyst (remote)

AGENDA & DISCUSSION:

1. Q4 Retrospective and Metrics Review
   Discussion: Alex presented Q4 usage data showing a 23% increase in active
   users but a 12% drop in feature adoption for the new dashboard module. Rachel
   noted that 40% of support tickets in Q4 related to dashboard confusion.
   Action Item: Alex to prepare a detailed feature adoption breakdown by cohort.
   Owner: Alex Novak
   Due: January 25, 2024

2. Q1 Feature Priorities
   Discussion: Lisa outlined three major initiatives for Q1: (a) dashboard UX
   overhaul, (b) API v2 launch, and (c) SSO integration. Marcus raised
   concerns about engineering bandwidth, noting that the API v2 work requires
   3 full-time engineers for 6 weeks. The team agreed to phase the SSO work
   into Q2 to reduce pressure.
   Action Item: Marcus to draft revised engineering timeline excluding SSO.
   Owner: Marcus Webb
   Due: January 22, 2024

3. Dashboard Redesign Kickoff
   Discussion: Priya shared wireframes for the simplified dashboard layout.
   The team reviewed 3 design options and voted on Option B (tabbed interface
   with progressive disclosure). David requested that testability be considered
   in the design, specifically around accessibility and screen reader support.
   Action Item: Priya to finalize wireframes for Option B with accessibility annotations.
   Owner: Priya Sharma
   Due: February 1, 2024

4. Customer Feedback Integration
   Discussion: Rachel shared top 10 feature requests from enterprise accounts.
   Items #1 (bulk export) and #3 (role-based permissions) align with Q1 priorities.
   Lisa suggested adding bulk export as a stretch goal for the API v2 work.
   Action Item: Rachel to prioritize enterprise requests and share with product team.
   Owner: Rachel Torres
   Due: January 24, 2024

NEXT MEETING: February 1, 2024, 10:00 AM EST

Minutes recorded by: Lisa Park`;

// ─── Expense Report ──────────────────────────────────────────────────────────

const expenseReportClassification: ClassificationConfig = {
  keywords: [
    'expense report',
    'reimbursement',
    'business expense',
    'department',
    'receipt attached',
    'approval',
    'per diem',
    'mileage',
    'out-of-pocket',
  ],
  structural_patterns: [
    'contains employee name and department',
    'lists expenses with dates, categories, and amounts',
    'includes total amount and approval status',
  ],
  negative_indicators: [
    'invoice',
    'purchase order',
    'resume',
    'lab report',
    'shipping manifest',
  ],
  expected_sections: [
    'employee_info',
    'expense_items',
    'totals',
    'approval',
  ],
};

const expenseReportSchema: ExtractionSchema = {
  fields: [
    { name: 'employee_name', type: 'string', required: true, description: 'Name of the employee submitting expenses' },
    { name: 'department', type: 'string', required: true, description: 'Department the employee belongs to' },
    { name: 'report_date', type: 'date', required: true, description: 'Date the report was submitted' },
    {
      name: 'expenses',
      type: 'array',
      required: true,
      description: 'List of individual expenses',
      items: {
        fields: [
          { name: 'date', type: 'date', required: true, description: 'Date the expense was incurred' },
          { name: 'category', type: 'string', required: true, description: 'Expense category (e.g., Travel, Meals, Lodging)' },
          { name: 'description', type: 'string', required: true, description: 'Description of the expense' },
          { name: 'amount', type: 'number', required: true, description: 'Expense amount in dollars' },
          { name: 'receipt_attached', type: 'boolean', required: true, description: 'Whether a receipt is attached' },
        ],
      },
    },
    { name: 'total_amount', type: 'number', required: true, description: 'Total amount of all expenses' },
    { name: 'approval_status', type: 'string', required: false, description: 'Approval status (e.g., Pending, Approved, Rejected)' },
    { name: 'approved_by', type: 'string', required: false, description: 'Name of the person who approved the report' },
  ],
};

const expenseReportExample1 = `BUSINESS EXPENSE REPORT

Employee: Nathan Cross
Employee ID: EMP-4482
Department: Sales — West Region
Report Date: February 28, 2024
Report Period: February 12-16, 2024
Purpose: Client visits and trade show attendance (TechConnect Expo, Las Vegas)

EXPENSE DETAILS:

Date        Category       Description                          Amount   Receipt
----------------------------------------------------------------------------------
02/12/2024  Airfare        Round-trip SFO to LAS (United)      $387.00   Yes
02/12/2024  Ground Transp  Uber to SFO airport                  $42.50   Yes
02/12/2024  Lodging        Bellagio Hotel (4 nights @ $219)    $876.00   Yes
02/13/2024  Meals          Lunch with client (Prospera Inc.)    $124.80   Yes
02/13/2024  Registration   TechConnect Expo badge                $350.00   Yes
02/14/2024  Meals          Team dinner at Carbone                $215.60   Yes
02/14/2024  Ground Transp  Taxi to Convention Center              $18.00   No
02/15/2024  Meals          Breakfast meeting (Vantage Labs)       $67.30   Yes
02/15/2024  Supplies       Business cards (rush reprint)          $45.00   Yes
02/16/2024  Ground Transp  Uber LAS to airport                   $38.50   Yes
02/16/2024  Meals          Airport lunch                          $22.40   Yes

                                              TOTAL:          $2,187.10

SUMMARY BY CATEGORY:
  Airfare:           $387.00
  Ground Transport:   $99.00
  Lodging:           $876.00
  Meals:             $430.10
  Registration:      $350.00
  Supplies:           $45.00

APPROVAL:
  Status: Approved
  Approved By: Jennifer Walsh, Regional Sales Director
  Date Approved: March 4, 2024
  Notes: All expenses within policy limits. Missing receipt for taxi
         ($18.00) acknowledged — under $25 threshold, no exception needed.

Employee Signature: Nathan Cross          Date: 02/28/2024
Manager Signature: Jennifer Walsh         Date: 03/04/2024`;

// ─── Seed Runner ─────────────────────────────────────────────────────────────

async function seedCustomTypes() {
  // ── Contract ──
  const contractResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Contract',
      'A legal agreement between two or more parties outlining obligations, terms, compensation, and governing law.',
      JSON.stringify(contractClassification),
      JSON.stringify(contractSchema),
    ]
  );
  const contractId = contractResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [contractId, contractExample1, 'Technology consulting service agreement with standard clauses'],
  );

  // ── Resume ──
  const resumeResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Resume',
      'A curriculum vitae or resume document listing a candidate\'s work experience, education, skills, and professional summary.',
      JSON.stringify(resumeClassification),
      JSON.stringify(resumeSchema),
    ]
  );
  const resumeId = resumeResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [resumeId, resumeExample1, 'Senior data engineer resume with detailed experience and skills'],
  );

  // ── Lab Report ──
  const labReportResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Lab Report',
      'A medical or scientific laboratory report containing patient information, test results with reference ranges, and physician notes.',
      JSON.stringify(labReportClassification),
      JSON.stringify(labReportSchema),
    ]
  );
  const labReportId = labReportResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [labReportId, labReportExample1, 'Comprehensive blood panel with flagged prediabetic indicators'],
  );

  // ── Shipping Manifest ──
  const shippingManifestResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Shipping Manifest',
      'A bill of lading or shipping manifest documenting cargo items, origin, destination, carrier, and shipment weight.',
      JSON.stringify(shippingManifestClassification),
      JSON.stringify(shippingManifestSchema),
    ]
  );
  const shippingManifestId = shippingManifestResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [shippingManifestId, shippingManifestExample1, 'Electronics LTL freight shipment with fragile handling instructions'],
  );

  // ── Insurance Claim ──
  const insuranceClaimResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Insurance Claim',
      'An insurance claim filing with incident details, claimant information, damage assessment, and claim amount.',
      JSON.stringify(insuranceClaimClassification),
      JSON.stringify(insuranceClaimSchema),
    ]
  );
  const insuranceClaimId = insuranceClaimResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [insuranceClaimId, insuranceClaimExample1, 'Homeowner storm damage claim with supporting documentation'],
  );

  // ── Bank Statement ──
  const bankStatementResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Bank Statement',
      'A monthly bank account statement showing transactions, opening and closing balances, and account holder information.',
      JSON.stringify(bankStatementClassification),
      JSON.stringify(bankStatementSchema),
    ]
  );
  const bankStatementId = bankStatementResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [bankStatementId, bankStatementExample1, 'Monthly checking account statement with mixed transaction types'],
  );

  // ── Lease Agreement ──
  const leaseAgreementResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Lease Agreement',
      'A residential rental lease agreement specifying landlord, tenant, property, rent, deposit, and lease terms.',
      JSON.stringify(leaseAgreementClassification),
      JSON.stringify(leaseAgreementSchema),
    ]
  );
  const leaseAgreementId = leaseAgreementResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [leaseAgreementId, leaseAgreementExample1, '12-month residential apartment lease with pet policy'],
  );

  // ── Work Order ──
  const workOrderResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Work Order',
      'A facilities or maintenance work order describing a service request, assigned technician, work performed, and costs.',
      JSON.stringify(workOrderClassification),
      JSON.stringify(workOrderSchema),
    ]
  );
  const workOrderId = workOrderResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [workOrderId, workOrderExample1, 'Completed AV equipment repair work order with parts and labor'],
  );

  // ── Meeting Minutes ──
  const meetingMinutesResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Meeting Minutes',
      'Minutes from a business meeting documenting attendees, agenda items, discussions, action items, and next meeting date.',
      JSON.stringify(meetingMinutesClassification),
      JSON.stringify(meetingMinutesSchema),
    ]
  );
  const meetingMinutesId = meetingMinutesResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [meetingMinutesId, meetingMinutesExample1, 'Product roadmap review meeting with action items and owners'],
  );

  // ── Expense Report ──
  const expenseReportResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Expense Report',
      'A business expense reimbursement report listing individual expenses by category, total amount, and approval status.',
      JSON.stringify(expenseReportClassification),
      JSON.stringify(expenseReportSchema),
    ]
  );
  const expenseReportId = expenseReportResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [expenseReportId, expenseReportExample1, 'Sales trip expense report with trade show and client meeting costs'],
  );

  console.log('Seeded 10 custom document types with examples');
}

// Run standalone
seedCustomTypes()
  .then(() => pool.end())
  .catch((err) => { console.error('Seed failed:', err); process.exit(1); });
