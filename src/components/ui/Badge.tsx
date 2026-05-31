import { cx } from "@/lib/cx";

type BadgeVariant = "default" | "success" | "warning";

export default function Badge({
  variant = "default",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  const variantClass =
    variant === "success"
      ? "bg-emerald-500/10 text-emerald-200 border-emerald-500/30"
      : variant === "warning"
        ? "bg-amber-500/10 text-amber-200 border-amber-500/30"
        : "bg-white/5 text-zinc-200 border-white/10";

  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        variantClass,
        className,
      )}
      {...props}
    />
  );
}
