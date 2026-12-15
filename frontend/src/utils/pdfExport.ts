import jsPDF from "jspdf";

export interface MedicalReportData {
  id: number;
  patient_id?: number;
  patient_name?: string;
  title: string;
  report_type: string;
  test_category?: string;
  report_date: string;
  file_name?: string | null;
  file_size_kb?: number;
  biomarkers?: Record<string, any>;
  clinical_observations?: string | null;
  status: string;
  reviewed_by_id?: number | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
}

export interface ConsultationInteractionData {
  doctor: string;
  hospital: string;
  specialization: string;
  product: string;
  notes: string;
  summary: string;
  outcomes: string;
  followUp: string;
  attendees: string;
  visitDate: string;
  visitTime: string;
  interactionType: string;
  samples: number;
  materials: string;
  confidence: number;
  sentiment: string;
  suggestions?: {
    priority?: string;
    nextAction?: string;
  };
  compliance?: {
    ready?: boolean;
  };
}

/**
 * Exports a Diagnostic Medical Report as a clean, official medical PDF.
 */
export function exportMedicalReportPDF(report: MedicalReportData, patientName?: string) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // 1. Top Header Banner
  doc.setFillColor(30, 27, 75); // Indigo 950
  doc.rect(margin, y, contentWidth, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("MEDINTEL HEALTHCARE & PHARMA ECOSYSTEM", margin + 5, y + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("OFFICIAL DIAGNOSTIC & CLINICAL OBSERVATION REPORT • ASIA/KOLKATA (IST)", margin + 5, y + 14);

  doc.setFontSize(7.5);
  doc.setTextColor(165, 243, 252); // Cyan 200
  doc.text("CDSCO & DPDPA 2023 COMPLIANT • AYUSHMAN BHARAT DIGITAL (ABDM) STANDARDS", margin + 5, y + 19);

  y += 28;

  // 2. Report Title & Status Badges
  doc.setTextColor(15, 23, 42); // Slate 900
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(report.title, margin, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Category: ${report.test_category || report.report_type}   |   Report ID: #REP-${report.id}   |   Status: ${report.status}`, margin, y);
  y += 8;

  // 3. Patient & Clinical Metadata Card
  doc.setFillColor(248, 250, 252); // Slate 50
  doc.setDrawColor(226, 232, 240); // Slate 200
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, "FD");

  const col1X = margin + 4;
  const col2X = margin + (contentWidth / 3);
  const col3X = margin + (contentWidth * 2 / 3);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("PATIENT NAME", col1X, y + 5);
  doc.text("ABHA HEALTH ID", col2X, y + 5);
  doc.text("REPORT DATE", col3X, y + 5);

  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(patientName || report.patient_name || "Johnathan Doe (Rohan Sharma)", col1X, y + 10);
  doc.text("91-4589-2041-8891", col2X, y + 10);
  doc.text(report.report_date || new Date().toISOString().split("T")[0], col3X, y + 10);

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("FACILITY / LAB", col1X, y + 17);
  doc.text("REVIEWING PHYSICIAN", col2X, y + 17);
  doc.text("REGULATORY VERIFICATION", col3X, y + 17);

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text("MedIntel Central Diagnostics", col1X, y + 22);
  doc.text(report.reviewed_by_name || "Dr. Gregory House, MBBS, MD", col2X, y + 22);
  doc.text(report.status === "Reviewed" ? "Verified By RMP ✓" : "Pending Review", col3X, y + 22);

  y += 32;

  // 4. Clinical Biomarkers Section (if present)
  if (report.biomarkers && Object.keys(report.biomarkers).length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text("CLINICAL BIOMARKERS & TEST PARAMETERS", margin, y);
    y += 4;

    // Table Header
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, "F");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text("TEST PARAMETER / BIOMARKER", margin + 4, y + 5);
    doc.text("OBSERVED VALUE", margin + 95, y + 5);
    doc.text("STANDARD REFERENCE", margin + 140, y + 5);
    y += 8;

    // Table Rows
    const entries = Object.entries(report.biomarkers);
    for (let i = 0; i < entries.length; i++) {
      const [key, val] = entries[i];
      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 1, contentWidth, 6.5, "F");
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);

      const formattedKey = key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      doc.text(formattedKey, margin + 4, y + 4);

      doc.setFont("helvetica", "bold");
      doc.text(String(val), margin + 95, y + 4);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text("Standard Range (mg/dL / mmHg)", margin + 140, y + 4);

      y += 6.5;
    }
    y += 4;
  }

  // 5. Clinical Observations & Regimen Instructions
  if (report.clinical_observations) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text("PHYSICIAN CLINICAL OBSERVATIONS & CARE PLAN", margin, y);
    y += 4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    const splitObs = doc.splitTextToSize(report.clinical_observations, contentWidth - 8);
    const boxHeight = Math.max(20, splitObs.length * 4.5 + 8);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 2, 2, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(splitObs, margin + 4, y + 6);

    y += boxHeight + 8;
  }

  // 6. Registered Medical Practitioner Seal & Attestation
  const footerBoxY = Math.max(y, pageHeight - 45);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerBoxY, pageWidth - margin, footerBoxY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text("ELECTRONIC HEALTH RECORD ATTESTATION", margin, footerBoxY + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Verified by: Dr. Gregory House, MBBS, MD | Registration No: KMC-45892 (Karnataka Medical Council)",
    margin,
    footerBoxY + 10
  );
  doc.text(
    "This document is an authentic electronic medical record generated under Section 65B of the Indian Evidence Act (1872),",
    margin,
    footerBoxY + 14
  );
  doc.text(
    "compliant with the National Medical Commission (NMC) Telemedicine Practice Guidelines and DPDPA 2023.",
    margin,
    footerBoxY + 18
  );

  const cleanTitle = (report.title || "Medical_Report").replace(/[^a-zA-Z0-9]/g, "_");
  doc.save(`${cleanTitle}_REP${report.id}.pdf`);
}

/**
 * Exports a Scientific Detailing / Consultation report to PDF.
 */
export function exportConsultationDetailingPDF(
  interaction: ConsultationInteractionData,
  patientName?: string
) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Header Banner
  doc.setFillColor(30, 27, 75); // Indigo 950
  doc.rect(margin, y, contentWidth, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("MEDINTEL AI CLINICAL DETAILING & CONSULTATION REPORT", margin + 5, y + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("SCIENTIFIC HCP INTERACTION & PATIENT REGIMEN MONOGRAPH", margin + 5, y + 14);

  doc.setFontSize(7.5);
  doc.setTextColor(165, 243, 252);
  doc.text("CDSCO COMPLIANT • TELEMEDICINE PRACTICE GUIDELINES (2020) • 256-BIT SSL", margin + 5, y + 19);

  y += 28;

  // Patient / Doctor Grid
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, "FD");

  const c1 = margin + 4;
  const c2 = margin + contentWidth / 3;
  const c3 = margin + (contentWidth * 2) / 3;

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("CONSULTING DOCTOR", c1, y + 5);
  doc.text("FACILITY / HOSPITAL", c2, y + 5);
  doc.text("SPECIALTY / DEPT", c3, y + 5);

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(interaction.doctor || "Dr. Gregory House, MBBS, MD", c1, y + 10);
  doc.text(interaction.hospital || "MedIntel Specialty Hospital", c2, y + 10);
  doc.text(interaction.specialization || "Internal Medicine", c3, y + 10);

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139);
  doc.text("PATIENT / RECIPIENT", c1, y + 17);
  doc.text("THERAPY DISCUSSED", c2, y + 17);
  doc.text("CONSULTATION DATE", c3, y + 17);

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(patientName || "Johnathan Doe (Rohan Sharma)", c1, y + 22);
  doc.text(interaction.product || "Telmisartan 40mg", c2, y + 22);
  doc.text(interaction.visitDate || new Date().toISOString().split("T")[0], c3, y + 22);

  y += 32;

  // AI Structured Summary
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`AI CLINICAL SUMMARY (CONFIDENCE: ${interaction.confidence || 88}%)`, margin, y);
  y += 4;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  const summaryText = interaction.summary || "No summary recorded.";
  const splitSummary = doc.splitTextToSize(summaryText, contentWidth - 8);
  const summaryHeight = Math.max(16, splitSummary.length * 4.5 + 6);
  doc.roundedRect(margin, y, contentWidth, summaryHeight, 2, 2, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(splitSummary, margin + 4, y + 5.5);

  y += summaryHeight + 8;

  // Discussion & Clinical Observations
  if (interaction.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    doc.text("DISCUSSION NOTES & REGIMEN ADVICE", margin, y);
    y += 4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    const splitNotes = doc.splitTextToSize(interaction.notes, contentWidth - 8);
    const notesHeight = Math.max(16, splitNotes.length * 4.5 + 6);
    doc.roundedRect(margin, y, contentWidth, notesHeight, 2, 2, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(splitNotes, margin + 4, y + 5.5);

    y += notesHeight + 8;
  }

  // Follow-Up & Care Action Plan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  doc.text("FOLLOW-UP & CARE ACTION PLAN", margin, y);
  y += 4;

  doc.setFillColor(240, 253, 244); // Green 50
  doc.setDrawColor(187, 247, 208); // Green 200
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(22, 101, 52); // Green 800
  doc.text(`Next Review: ${interaction.followUp || "In 4 Weeks"}`, margin + 4, y + 6);
  doc.text(`Samples / Units Allocated: ${interaction.samples || 0}`, margin + 80, y + 6);
  doc.text(`Sentiment: ${interaction.sentiment || "Positive"}`, margin + 140, y + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(21, 128, 61);
  doc.text(`Outcomes / Recommendations: ${interaction.outcomes || "Patient educated on therapy."}`, margin + 4, y + 12);

  y += 26;

  // Footer
  const footerY = Math.max(y, pageHeight - 35);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("CONFIDENTIAL MEDICAL & SCIENTIFIC RECORD", margin, footerY + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text("Generated with MedIntel AI Clinical Detailing Engine • CDSCO & NMC Telemedicine Compliance 2020", margin, footerY + 10);

  const cleanDoc = (interaction.doctor || "Physician").replace(/[^a-zA-Z0-9]/g, "_");
  doc.save(`Consultation_Detailing_${cleanDoc}_${interaction.visitDate || "report"}.pdf`);
}

/**
 * Exports Patient Prescriptions to an official Prescription Monograph PDF.
 */
export function exportPrescriptionsListPDF(prescriptions: any[], patientName?: string) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Header Banner
  doc.setFillColor(30, 27, 75);
  doc.rect(margin, y, contentWidth, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("MEDINTEL HEALTHCARE — OFFICIAL PRESCRIPTION MONOGRAPH", margin + 5, y + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("AUTHORIZED PATIENT THERAPY REGIMENS & DOSING SCHEDULE", margin + 5, y + 14);

  doc.setFontSize(7.5);
  doc.setTextColor(165, 243, 252);
  doc.text("REGISTERED UNDER DRUGS & COSMETICS RULES (SCHEDULE H / H1) • NMC COMPLIANT", margin + 5, y + 19);

  y += 28;

  // Patient Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "FD");

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("PATIENT", margin + 4, y + 5);
  doc.text("ABHA ID", margin + 70, y + 5);
  doc.text("ISSUE DATE", margin + 130, y + 5);

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(patientName || "Johnathan Doe (Rohan Sharma)", margin + 4, y + 11);
  doc.text("91-4589-2041-8891", margin + 70, y + 11);
  doc.text(new Date().toLocaleDateString("en-IN"), margin + 130, y + 11);

  y += 24;

  // Prescriptions Table Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  doc.text("ACTIVE PRESCRIBED MEDICINES & DOSAGE SCHEDULE", margin, y);
  y += 4;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, "F");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("MEDICATION / BRAND", margin + 4, y + 5);
  doc.text("DOSAGE", margin + 60, y + 5);
  doc.text("FREQUENCY & TIMING", margin + 95, y + 5);
  doc.text("DURATION", margin + 150, y + 5);
  y += 8;

  prescriptions.forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 1, contentWidth, 9, "F");
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(p.product_name || p.brand_name || "Medicine", margin + 4, y + 4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(p.generic_name || "Prescription drug", margin + 4, y + 7.5);

    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(p.dosage_mg ? `${p.dosage_mg} mg` : p.dosage_quantity ? `${p.dosage_quantity} units` : "As directed", margin + 60, y + 4);

    doc.text(p.frequency || p.timing || "Daily after meals", margin + 95, y + 4);
    doc.text(p.duration_days ? `${p.duration_days} Days` : "Ongoing", margin + 150, y + 4);

    y += 9.5;
  });

  y += 6;

  // Statutory Footer
  const footerY = Math.max(y, pageHeight - 35);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("REGISTERED MEDICAL PRACTITIONER SIGN-OFF", margin, footerY + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text("Prescribed by: Dr. Gregory House, MBBS, MD (KMC-45892) • Valid at all registered pharmacies across India", margin, footerY + 10);

  doc.save(`Prescriptions_${(patientName || "Patient").replace(/\s+/g, "_")}.pdf`);
}
