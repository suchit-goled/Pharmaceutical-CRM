import { useState } from "react";
import api from "../../services/api";

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderType?: string;
  referenceId?: number;
  title: string;
  amountInr?: number;
  amount?: number;
  description?: string;
  patientName?: string;
  onPaymentSuccess?: (orderId?: string) => void;
}
export default function PaymentModal(props: PaymentModalProps) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  if (!props.isOpen) return null;
  const simulate = async () => {
    setLoading(true);
    try {
      const response = await api.post("/api/payments/verify", {
        payment_id: "demo", reference_id: props.referenceId ?? 1,
        order_type: props.orderType ?? "CONSULTATION", payment_method: "UPI",
        amount_inr: props.amountInr ?? props.amount ?? 500
      });
      setMessage(response.data.receipt_message);
    } catch {
      setMessage("Payments are unavailable. A payment gateway has not been integrated.");
    } finally { setLoading(false); }
  };
  return <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Payment demonstration">
    <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
      <h3 className="font-bold text-lg">Payment demonstration</h3>
      <p>{props.title}</p>
      <p className="text-sm text-slate-600">No money is collected. This demonstration does not verify payment, issue an invoice, or change an appointment or order.</p>
      {message && <p role="status">{message}</p>}
      <div className="flex gap-3">
        <button className="bg-slate-800 text-white px-4 py-2 rounded" disabled={loading} onClick={simulate}>{loading ? "Loading…" : "Preview simulation"}</button>
        <button className="px-4 py-2" onClick={() => { setMessage(""); props.onClose(); }}>Close</button>
      </div>
    </div>
  </div>;
}
