import os
import io
import json
from datetime import datetime, timezone
from fpdf import FPDF

def clean_pdf_text(text: str) -> str:
    """
    Cleans unicode characters to guarantee safe encoding under standard PDF core fonts.
    """
    if not text:
        return ""
    replacements = {
        "•": "|",
        "✓": "[OK]",
        "₹": "INR ",
        "–": "-",
        "—": "-",
        "’": "'",
        "‘": "'",
        "“": '"',
        "”": '"',
        "…": "...",
        "℃": "deg C",
        "°": "deg",
        "\u2022": "|",
        "\u2713": "[OK]",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    return text.encode("latin-1", "replace").decode("latin-1")

class MedIntelPDF(FPDF):
    def header(self):
        # Top brand banner
        self.set_fill_color(30, 27, 75) # Navy / Deep Indigo
        self.rect(10, 8, 190, 18, "F")
        self.set_text_color(255, 255, 255)
        self.set_font("helvetica", "B", 12)
        self.set_xy(14, 11)
        self.cell(0, 6, "MEDINTEL HEALTHCARE & PHARMA ECOSYSTEM", align="L")
        self.set_xy(14, 17)
        self.set_font("helvetica", "", 7.5)
        self.cell(0, 5, "CENTRAL MEDICAL & SCIENTIFIC REGISTRY | CDSCO & DPDPA 2023 COMPLIANT", align="L")
        self.ln(12)

    def footer(self):
        self.set_y(-18)
        self.set_draw_color(226, 232, 240)
        self.line(10, self.get_y(), 200, self.get_y())
        self.set_font("helvetica", "", 7)
        self.set_text_color(100, 116, 139)
        self.set_y(-14)
        self.cell(0, 4, "Verified Electronic Medical Record | Section 65B Indian Evidence Act | NMC Telemedicine Guidelines 2020", align="C")
        self.set_y(-10)
        self.cell(0, 4, f"Page {self.page_no()}/{{nb}} | Generated on {datetime.now(timezone.utc).strftime('%d-%b-%Y %H:%M UTC')}", align="C")

def generate_medical_report_pdf(report, patient_name: str = "Johnathan Doe") -> bytes:
    """
    Generates a professional diagnostic lab / clinical medical report PDF.
    """
    pdf = MedIntelPDF(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=22)

    # Document Title
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("helvetica", "B", 15)
    pdf.cell(0, 8, clean_pdf_text(str(report.title)), new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("helvetica", "", 8.5)
    pdf.set_text_color(71, 85, 105)
    cat = getattr(report, "test_category", None) or getattr(report, "report_type", "Diagnostic Report")
    status = getattr(report, "status", "Uploaded")
    pdf.cell(0, 5, clean_pdf_text(f"Category: {cat}   |   Report ID: #REP-{report.id}   |   Status: {status}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    # Patient & Metadata Box
    pdf.set_fill_color(248, 250, 252)
    pdf.set_draw_color(226, 232, 240)
    pdf.rect(10, pdf.get_y(), 190, 24, "FD")
    start_y = pdf.get_y()

    pdf.set_xy(14, start_y + 2)
    pdf.set_font("helvetica", "", 7.5)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(60, 4, "PATIENT NAME", align="L")
    pdf.cell(60, 4, "ABHA HEALTH ID", align="L")
    pdf.cell(60, 4, "REPORT DATE", align="L", new_x="LMARGIN", new_y="NEXT")

    pdf.set_xy(14, start_y + 6)
    pdf.set_font("helvetica", "B", 9)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(60, 5, clean_pdf_text(str(patient_name)), align="L")
    pdf.cell(60, 5, "91-4589-2041-8891", align="L")
    rep_date = str(getattr(report, "report_date", datetime.now().strftime("%Y-%m-%d")))
    pdf.cell(60, 5, rep_date, align="L", new_x="LMARGIN", new_y="NEXT")

    pdf.set_xy(14, start_y + 12)
    pdf.set_font("helvetica", "", 7.5)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(60, 4, "FACILITY / CLINIC", align="L")
    pdf.cell(60, 4, "REVIEWING PHYSICIAN", align="L")
    pdf.cell(60, 4, "RMP REGISTRATION", align="L", new_x="LMARGIN", new_y="NEXT")

    pdf.set_xy(14, start_y + 16)
    pdf.set_font("helvetica", "B", 8.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(60, 5, "MedIntel Central Hospital", align="L")
    rev_name = getattr(report, "reviewed_by_name", None) or "Dr. Gregory House, MBBS, MD"
    pdf.cell(60, 5, clean_pdf_text(str(rev_name)), align="L")
    pdf.cell(60, 5, "KMC-45892 (Karnataka Council)", align="L", new_x="LMARGIN", new_y="NEXT")

    pdf.set_xy(10, start_y + 28)

    # Biomarkers Table (if available)
    biomarkers = getattr(report, "biomarkers", None)
    if isinstance(biomarkers, str):
        try:
            biomarkers = json.loads(biomarkers)
        except Exception:
            biomarkers = None

    if biomarkers and isinstance(biomarkers, dict) and len(biomarkers) > 0:
        pdf.set_font("helvetica", "B", 10.5)
        pdf.set_text_color(30, 41, 59)
        pdf.cell(0, 6, "CLINICAL BIOMARKERS & MEASURED PARAMETERS", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

        # Table Header
        pdf.set_fill_color(241, 245, 249)
        pdf.set_text_color(71, 85, 105)
        pdf.set_font("helvetica", "B", 8)
        pdf.cell(80, 6, " Parameter / Biomarker", border=1, fill=True)
        pdf.cell(50, 6, " Observed Value", border=1, fill=True)
        pdf.cell(60, 6, " Reference Standard Units", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")

        pdf.set_font("helvetica", "", 8)
        for idx, (k, v) in enumerate(biomarkers.items()):
            pdf.set_fill_color(255, 255, 255) if idx % 2 == 0 else pdf.set_fill_color(248, 250, 252)
            param_name = str(k).replace("_", " ").title()
            pdf.set_text_color(15, 23, 42)
            pdf.cell(80, 5.5, f" {clean_pdf_text(param_name)}", border=1, fill=True)
            pdf.set_font("helvetica", "B", 8)
            pdf.cell(50, 5.5, f" {clean_pdf_text(str(v))}", border=1, fill=True)
            pdf.set_font("helvetica", "", 8)
            pdf.set_text_color(100, 116, 139)
            pdf.cell(60, 5.5, " Standard Reference Unit", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")

        pdf.ln(4)

    # Clinical Observations
    obs = getattr(report, "clinical_observations", None)
    if obs:
        pdf.set_font("helvetica", "B", 10.5)
        pdf.set_text_color(30, 41, 59)
        pdf.cell(0, 6, "DOCTOR CLINICAL OBSERVATIONS & CARE PLAN", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

        pdf.set_fill_color(248, 250, 252)
        pdf.set_draw_color(203, 213, 225)
        pdf.set_text_color(15, 23, 42)
        pdf.set_font("helvetica", "", 8.5)
        pdf.multi_cell(190, 5, clean_pdf_text(str(obs)), border=1, fill=True)
        pdf.ln(4)

    # Doctor Attestation
    pdf.ln(4)
    pdf.set_draw_color(226, 232, 240)
    pdf.line(10, pdf.get_y(), 200, pdf.get_y())
    pdf.ln(2)
    pdf.set_font("helvetica", "B", 8.5)
    pdf.set_text_color(30, 41, 59)
    pdf.cell(0, 4, "DIGITALLY SIGNED & VERIFIED BY LICENSED MEDICAL PRACTITIONER", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("helvetica", "", 7.5)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(0, 4, "Dr. Gregory House, MBBS, MD (General Medicine) | Reg: KMC-45892 | Karnataka Medical Council", new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())

def generate_crm_export_pdf(report_type: str, rows: list) -> bytes:
    """
    Generates an enterprise PDF report for CRM datasets (Interactions, HCPs, Products, etc.).
    """
    pdf = MedIntelPDF(orientation="L", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=20)

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("helvetica", "B", 14)
    title_map = {
        "interactions": "HCP SCIENTIFIC DETAILING & CALL REPORTING REGISTER",
        "hcps": "HEALTHCARE PROFESSIONALS (HCP) DIRECTORY & PRESCRIBER ROSTER",
        "products": "DRUG FORMULARY & PHARMACEUTICAL PRODUCTS CATALOGUE",
        "prescriptions": "PATIENT PRESCRIPTIONS & REGIMEN AUDIT REGISTER"
    }
    pdf.cell(0, 8, title_map.get(report_type, f"{report_type.upper()} REPORT"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("helvetica", "", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(0, 5, f"Total Records: {len(rows)}   |   Confidential Enterprise Pharma CRM Export", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    if report_type == "interactions":
        headers = ["ID", "Doctor / HCP", "Hospital / Facility", "Specialty", "Product", "Date", "Samples", "Sentiment"]
        widths = [14, 45, 55, 45, 45, 24, 18, 26]

        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("helvetica", "B", 8)
        pdf.set_text_color(71, 85, 105)
        for h, w in zip(headers, widths):
            pdf.cell(w, 6, f" {h}", border=1, fill=True)
        pdf.ln()

        pdf.set_font("helvetica", "", 7.5)
        for idx, r in enumerate(rows):
            pdf.set_fill_color(255, 255, 255) if idx % 2 == 0 else pdf.set_fill_color(248, 250, 252)
            pdf.set_text_color(15, 23, 42)
            pdf.cell(widths[0], 5.5, f" #{r.id}", border=1, fill=True)
            pdf.cell(widths[1], 5.5, f" {clean_pdf_text(str(r.doctor or ''))[:25]}", border=1, fill=True)
            pdf.cell(widths[2], 5.5, f" {clean_pdf_text(str(r.hospital or ''))[:30]}", border=1, fill=True)
            pdf.cell(widths[3], 5.5, f" {clean_pdf_text(str(r.specialization or ''))[:25]}", border=1, fill=True)
            pdf.cell(widths[4], 5.5, f" {clean_pdf_text(str(r.product or ''))[:25]}", border=1, fill=True)
            pdf.cell(widths[5], 5.5, f" {clean_pdf_text(str(r.visitDate or ''))}", border=1, fill=True)
            pdf.cell(widths[6], 5.5, f" {str(r.samples or 0)}", border=1, fill=True)
            pdf.cell(widths[7], 5.5, f" {clean_pdf_text(str(r.sentiment or 'Neutral'))}", border=1, fill=True)
            pdf.ln()

    elif report_type == "hcps":
        headers = ["ID", "Name", "Specialty", "Prescribing Tier", "Phone", "Email"]
        widths = [15, 60, 60, 40, 45, 52]

        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("helvetica", "B", 8)
        pdf.set_text_color(71, 85, 105)
        for h, w in zip(headers, widths):
            pdf.cell(w, 6, f" {h}", border=1, fill=True)
        pdf.ln()

        pdf.set_font("helvetica", "", 7.5)
        for idx, r in enumerate(rows):
            pdf.set_fill_color(255, 255, 255) if idx % 2 == 0 else pdf.set_fill_color(248, 250, 252)
            pdf.set_text_color(15, 23, 42)
            name = f"Dr. {r.first_name} {r.last_name}"
            pdf.cell(widths[0], 5.5, f" #{r.id}", border=1, fill=True)
            pdf.cell(widths[1], 5.5, f" {clean_pdf_text(name)[:32]}", border=1, fill=True)
            pdf.cell(widths[2], 5.5, f" {clean_pdf_text(str(r.specialty or ''))[:32]}", border=1, fill=True)
            pdf.cell(widths[3], 5.5, f" {clean_pdf_text(str(r.prescribing_tier or ''))}", border=1, fill=True)
            pdf.cell(widths[4], 5.5, f" {clean_pdf_text(str(r.phone or ''))}", border=1, fill=True)
            pdf.cell(widths[5], 5.5, f" {clean_pdf_text(str(r.email or ''))[:30]}", border=1, fill=True)
            pdf.ln()

    elif report_type == "products":
        headers = ["ID", "Brand Name", "Generic Name", "Category", "Dosage Form", "Status"]
        widths = [15, 55, 65, 55, 45, 37]

        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("helvetica", "B", 8)
        pdf.set_text_color(71, 85, 105)
        for h, w in zip(headers, widths):
            pdf.cell(w, 6, f" {h}", border=1, fill=True)
        pdf.ln()

        pdf.set_font("helvetica", "", 7.5)
        for idx, r in enumerate(rows):
            pdf.set_fill_color(255, 255, 255) if idx % 2 == 0 else pdf.set_fill_color(248, 250, 252)
            pdf.set_text_color(15, 23, 42)
            pdf.cell(widths[0], 5.5, f" #{r.id}", border=1, fill=True)
            pdf.cell(widths[1], 5.5, f" {clean_pdf_text(str(r.brand_name or ''))[:30]}", border=1, fill=True)
            pdf.cell(widths[2], 5.5, f" {clean_pdf_text(str(r.generic_name or ''))[:35]}", border=1, fill=True)
            pdf.cell(widths[3], 5.5, f" {clean_pdf_text(str(r.category or ''))[:30]}", border=1, fill=True)
            pdf.cell(widths[4], 5.5, f" {clean_pdf_text(str(r.dosage_form or ''))}", border=1, fill=True)
            pdf.cell(widths[5], 5.5, f" {clean_pdf_text(str(r.regulatory_status or 'Approved'))}", border=1, fill=True)
            pdf.ln()

    return bytes(pdf.output())
