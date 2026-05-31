import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { Card, CardContent } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";

export default function NewProductPage() {
  async function createProduct(formData: FormData) {
    "use server";

    const title = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const price = Number(formData.get("price_sar") ?? 0);
    const imageUrl = String(formData.get("image_url") ?? "").trim();
    const isActive = formData.get("is_active") === "on";
    const inventoryEnabled = formData.get("inventory_enabled") === "on";
    const stockRaw = String(formData.get("stock") ?? "").trim();
    const stock = stockRaw === "" ? null : Number(stockRaw);

    const supabase = await createClient();
    await supabase.from("products").insert({
      title,
      description,
      price_sar: Number.isFinite(price) ? price : 0,
      image_url: imageUrl === "" ? null : imageUrl,
      is_active: isActive,
      inventory_enabled: inventoryEnabled,
      stock: inventoryEnabled ? (Number.isFinite(stock ?? 0) ? stock : 0) : null,
    });

    redirect("/admin/products");
  }

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">إضافة منتج</h2>
            <Badge variant="success">Admin</Badge>
          </div>
          <Link className="text-sm text-[color:var(--muted)] hover:text-[color:var(--foreground)]" href="/admin/products">
            رجوع
          </Link>
        </div>

        <form action={createProduct} className="mt-6 grid grid-cols-1 gap-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">العنوان (Title)</label>
            <Input name="title" required placeholder="اسم المنتج" />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">الوصف</label>
            <Textarea name="description" rows={7} placeholder="اكتب تفاصيل المنتج" />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">رابط الصورة (اختياري)</label>
            <Input
              name="image_url"
              type="url"
              placeholder="https://..."
            />
            <div className="text-xs text-[color:var(--muted)]">تظهر في بطاقة المنتج وصفحة المنتج</div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">السعر (SAR)</label>
              <Input
                name="price_sar"
                type="number"
                step="0.01"
                min="0"
                defaultValue={0}
              />
              <div className="text-xs text-[color:var(--muted)]">يظهر السعر في صفحة المنتج</div>
            </div>

            <div className="space-y-3 rounded-2xl border bg-[color:var(--background)] p-4">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">ظاهر في المتجر</span>
                <input name="is_active" type="checkbox" defaultChecked className="h-4 w-4" />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">تفعيل المخزون</span>
                <input name="inventory_enabled" type="checkbox" className="h-4 w-4" />
              </label>
              <div className="space-y-1">
                <label className="text-sm font-medium">الكمية (Stock)</label>
                <Input
                  name="stock"
                  type="number"
                  min="0"
                  placeholder="اتركه فاضي إذا غير محدود"
                />
              </div>
            </div>
          </div>

          <Button className="mt-2 w-full" type="submit">
            حفظ
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
