import { Badge } from "@/components/ui/badge";
import { describeInterval, formatMoney } from "@/lib/money";
import { MEDIUM_LABEL, type PublicPlan } from "@/modules/public/catalogue";
import { getT } from "@/i18n/server";

export async function PlanCard({ plan }: { plan: PublicPlan }) {
  const { t } = await getT();
  return (
    <div className="flex h-full flex-col gap-3 rounded-[var(--radius-card)] border border-ink-200 bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap gap-2">
        {plan.grade && <Badge>{t(plan.grade.name)}</Badge>}
        {plan.medium && <Badge tone="neutral">{t(MEDIUM_LABEL[plan.medium])}</Badge>}
        {plan.trialDays > 0 && <Badge tone="success">{t("{n}-day free trial", { n: plan.trialDays })}</Badge>}
      </div>
      <h3 className="text-lg font-bold text-ink-900">{plan.name}</h3>
      <p className="flex items-baseline gap-1.5">
        <span className="text-3xl font-extrabold text-ink-900">{formatMoney(plan.amountMinor, plan.currency)}</span>
        <span className="text-sm text-ink-500">{describeInterval(plan.interval, plan.intervalCount, t)}</span>
      </p>
      {plan.description && <p className="text-sm leading-relaxed text-ink-600">{plan.description}</p>}
      {plan.course && <p className="mt-auto text-xs text-ink-500">{t("For {title}", { title: plan.course.title })}</p>}
    </div>
  );
}
