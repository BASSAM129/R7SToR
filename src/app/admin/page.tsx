import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";

export default async function AdminHome() {
  const supabase = await createClient();
  const [{ count: productsCount }, { count: ordersCount }] = await Promise.all([
    supabase.from("products").select("*", { count: "exact", head: true }),
    supabase.from("orders").select("*", { count: "exact", head: true }),
  ]);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold">المنتجات</div>
            <Badge variant="success">{productsCount ?? 0}</Badge>
          </div>
          <div className="mt-2 text-xs text-[color:var(--muted)]">إدارة العناوين والوصف والمخزون</div>
          <Link
            className="mt-5 inline-flex rounded-xl border bg-[color:var(--surface)] px-4 py-2 text-sm font-semibold text-[color:var(--foreground)] hover:bg-black/30"
            href="/admin/products"
          >
            فتح المنتجات
          </Link>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold">الطلبات</div>
            <Badge variant="success">{ordersCount ?? 0}</Badge>
          </div>
          <div className="mt-2 text-xs text-[color:var(--muted)]">عرض كل الطلبات</div>
          <Link
            className="mt-5 inline-flex rounded-xl border bg-[color:var(--surface)] px-4 py-2 text-sm font-semibold text-[color:var(--foreground)] hover:bg-black/30"
            href="/admin/orders"
          >
            فتح الطلبات
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
