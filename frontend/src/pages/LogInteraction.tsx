import { useState } from "react";
import { Link } from "react-router-dom";
import { Bot, FileText, ChevronRight } from "lucide-react";
import DashboardLayout from "../layouts/DashboardLayout";

import AIAssistant from "../components/interaction/AIAssistant";
import InteractionForm from "../components/interaction/InteractionForm";
import InteractionAnalysis from "../components/interaction/InteractionAnalysis";
import AISuggestions from "../components/interaction/AISuggestions";
import VisitIntelligence from "../components/interaction/VisitIntelligence";
import ComplianceReport from "../components/interaction/ComplianceReport";
import PharmaAIAssistant from "../components/interaction/PharmaAIAssistant";
import { Badge } from "../components/ui";

import { useAppSelector } from "../store/hooks";

type WorkspaceTab = "chat" | "extractor";

export default function LogInteraction() {
  const interaction = useAppSelector((state) => state.interaction);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");

  const hasExtractedData = Boolean(
    interaction.doctor || interaction.hospital || interaction.product || interaction.summary
  );

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1600px] space-y-5">
        {/* Compact Page Header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-border)] pb-4">
          <div>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)] mb-1">
              <Link to="/dashboard" className="hover:text-[var(--color-text-primary)] transition-colors">
                Workspace
              </Link>
              <ChevronRight size={12} />
              <span className="text-[var(--color-text-primary)] font-medium">Log Visit (AI)</span>
            </nav>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Log Visit (AI)
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-0.5">
              Document healthcare interactions, extract structured visit data, and collaborate with PharmaAI.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge variant={hasExtractedData ? "success" : "default"}>
              {hasExtractedData ? "AI Data Ready" : "Draft"}
            </Badge>
          </div>
        </div>

        {/* 60% / 40% Desktop Two-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (60%): AI Conversation & Transcript Extractor */}
          <div className="lg:col-span-7 min-w-0 min-h-0 flex flex-col lg:h-[calc(100vh-13rem)] min-h-[540px]">
            {/* Tab Switcher */}
            <div className="flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1 mb-3 shrink-0 self-start">
              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "chat"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-muted)]"
                }`}
              >
                <Bot size={14} />
                AI Chat &amp; Assistant
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("extractor")}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "extractor"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-muted)]"
                }`}
              >
                <FileText size={14} />
                Transcript Extractor
              </button>
            </div>

            {/* Active Workspace Panel */}
            <div className="flex-1 min-h-0">
              {activeTab === "chat" ? <PharmaAIAssistant /> : <AIAssistant />}
            </div>
          </div>

          {/* Right Column (40%): Structured Visit Information */}
          <div className="lg:col-span-5 min-w-0 min-h-0 lg:max-h-[calc(100vh-13rem)] lg:overflow-y-auto rounded-[var(--radius-lg)]">
            <InteractionForm />
          </div>
        </div>

        {/* Visit Intelligence & AI Insights */}
        <section className="pt-2">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Visit Intelligence &amp; AI Insights
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Automated sentiment analysis, compliance verification, and next-step recommendations.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InteractionAnalysis interaction={interaction} />
            <AISuggestions interaction={interaction} />
            <VisitIntelligence interaction={interaction} />
            <ComplianceReport interaction={interaction} />
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
