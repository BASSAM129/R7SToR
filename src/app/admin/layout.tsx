import Link from "next/link";
import { Card, CardContent } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">لوحة التحكم</h1>
              <div className="mt-1 text-xs text-[color:var(--muted)]">إدارة المنتجات والطلبات</div>
            </div>
            <Badge variant="success">Admin</Badge>
          </div>
          <nav className="flex items-center gap-2 text-sm">
            <Link className="rounded-xl border bg-[color:var(--surface)] px-4 py-2 hover:bg-black/30" href="/admin/products">
              المنتجات
            </Link>
            <Link className="rounded-xl border bg-[color:var(--surface)] px-4 py-2 hover:bg-black/30" href="/admin/orders">
              الطلبات
            </Link>
            <Link className="rounded-xl border bg-[color:var(--surface)] px-4 py-2 hover:bg-black/30" href="/admin/support">
              الدعم
            </Link>
          </nav>
        </CardContent>
      </Card>
      {children}
    </div>
  );
}
