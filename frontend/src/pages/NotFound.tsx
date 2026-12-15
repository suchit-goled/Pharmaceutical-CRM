import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "../components/ui";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
      <div className="max-w-md w-full text-center space-y-4">
        <p className="text-xs font-mono uppercase tracking-widest text-primary">404</p>
        <h1 className="text-[28px] font-semibold tracking-tight">Page not found</h1>
        <p className="text-sm text-foreground-secondary">
          The requested clinical or CRM workspace does not exist or has been moved.
        </p>
        <div className="pt-2">
          <Link to="/dashboard">
            <Button variant="primary" size="md" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Return to Overview
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
