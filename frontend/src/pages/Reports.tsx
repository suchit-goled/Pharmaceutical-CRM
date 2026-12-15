import { useState } from "react";
import { FileSpreadsheet, FileText, Download, CheckCircle2, Loader2 } from "lucide-react";
import DashboardLayout from "../layouts/DashboardLayout";
import api from "../services/api";
import { useToast } from "../context/ToastContext";

interface ExportJob {
  status: string;
  message: string;
  filename: string;
  download_url: string;
}

export default function Reports() {
  const { showToast } = useToast();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [completedJob, setCompletedJob] = useState<ExportJob | null>(null);

  const triggerExport = async (type: string, format: "pdf" | "csv" = "pdf") => {
    const key = `${type}-${format}`;
    setLoadingKey(key);
    setCompletedJob(null);
    try {
      const res = await api.post(`/api/reports/export?report_type=${type}&format=${format}`);
      showToast(`${format.toUpperCase()} export generated for ${type}. Ready for download.`, "success");
      setCompletedJob(res.data);
    } catch (err: any) {
      showToast(err.response?.data?.detail || "Export generation failed", "error");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleDownload = (filename: string) => {
    const baseURL = api.defaults.baseURL || "";
    const url = `${baseURL}/api/reports/download/${encodeURIComponent(filename)}`;
    window.open(url, "_blank");
  };

  return (
    <DashboardLayout
      title="Compliance & Detailing Reports Exporter"
      subtitle="Generate official PDF and CSV audit documents for Call Reporting, Physician Demographics, and Catalogues"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* Card 1: Interactions Report */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center mb-4">
              <FileText size={24} />
            </div>
            <h4 className="font-bold text-slate-900 text-lg">Call Reporting & Interactions</h4>
            <p className="text-xs text-slate-500 mt-1">
              Export all logged physician detailing interactions, clinical discussion notes, sample distributions, and sentiments.
            </p>
          </div>
          <div className="mt-6 space-y-2">
            <button
              onClick={() => triggerExport("interactions", "pdf")}
              disabled={loadingKey === "interactions-pdf"}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {loadingKey === "interactions-pdf" ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Generating PDF...
                </>
              ) : (
                <>
                  <Download size={15} /> Export as PDF
                </>
              )}
            </button>
            <button
              onClick={() => triggerExport("interactions", "csv")}
              disabled={loadingKey === "interactions-csv"}
              className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs border border-slate-200 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loadingKey === "interactions-csv" ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Generating CSV...
                </>
              ) : (
                <>
                  <FileSpreadsheet size={14} /> Export CSV
                </>
              )}
            </button>
          </div>
        </div>

        {/* Card 2: HCP Registry */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-4">
              <FileText size={24} />
            </div>
            <h4 className="font-bold text-slate-900 text-lg">Healthcare Professionals (HCPs)</h4>
            <p className="text-xs text-slate-500 mt-1">
              Comprehensive roster of verified physicians, NPI identifiers, specialty categorizations, and prescribing tiers.
            </p>
          </div>
          <div className="mt-6 space-y-2">
            <button
              onClick={() => triggerExport("hcps", "pdf")}
              disabled={loadingKey === "hcps-pdf"}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {loadingKey === "hcps-pdf" ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Generating PDF...
                </>
              ) : (
                <>
                  <Download size={15} /> Export as PDF
                </>
              )}
            </button>
            <button
              onClick={() => triggerExport("hcps", "csv")}
              disabled={loadingKey === "hcps-csv"}
              className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs border border-slate-200 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loadingKey === "hcps-csv" ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Generating CSV...
                </>
              ) : (
                <>
                  <FileSpreadsheet size={14} /> Export CSV
                </>
              )}
            </button>
          </div>
        </div>

        {/* Card 3: Products */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center mb-4">
              <FileText size={24} />
            </div>
            <h4 className="font-bold text-slate-900 text-lg">Pharmaceutical Catalogue</h4>
            <p className="text-xs text-slate-500 mt-1">
              Export verified drug specifications, approved indications, dosage forms, strengths, and regulatory statuses.
            </p>
          </div>
          <div className="mt-6 space-y-2">
            <button
              onClick={() => triggerExport("products", "pdf")}
              disabled={loadingKey === "products-pdf"}
              className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              {loadingKey === "products-pdf" ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Generating PDF...
                </>
              ) : (
                <>
                  <Download size={15} /> Export as PDF
                </>
              )}
            </button>
            <button
              onClick={() => triggerExport("products", "csv")}
              disabled={loadingKey === "products-csv"}
              className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium rounded-xl text-xs border border-slate-200 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loadingKey === "products-csv" ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Generating CSV...
                </>
              ) : (
                <>
                  <FileSpreadsheet size={14} /> Export CSV
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Download Alert when Ready */}
      {completedJob && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={24} className="text-emerald-600 shrink-0" />
            <div>
              <h5 className="font-bold text-emerald-900 text-sm">Report Ready for Download</h5>
              <p className="text-xs text-emerald-700 mt-0.5">
                File <span className="font-mono font-semibold">{completedJob.filename}</span> generated successfully.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleDownload(completedJob.filename)}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow transition flex items-center gap-2 shrink-0"
          >
            <Download size={15} /> Download {completedJob.filename.endsWith(".pdf") ? "PDF" : "File"}
          </button>
        </div>
      )}
    </DashboardLayout>
  );
}
