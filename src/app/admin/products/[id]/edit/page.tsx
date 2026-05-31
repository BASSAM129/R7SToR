import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { Card, CardContent } from "@/components/ui/Card";

type Params = { id: string };

export default async function EditProductPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: product, error } = await supabase
    .from("products")
    .select("id,title,description,price_sar,is_active,inventory_enabled,stock,image_url")
    .eq("id", id)
    .single();

  if (error || !product) {
    redirect("/admin/products");
  }

  async function updateProduct(formData: FormData) {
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
    await supabase
      .from("products")
      .update({
        title,
        description,
        price_sar: Number.isFinite(price) ? price : 0,
        image_url: imageUrl === "" ? null : imageUrl,
        is_active: isActive,
        inventory_enabled: inventoryEnabled,
        stock: inventoryEnabled ? (Number.isFinite(stock ?? 0) ? stock : 0) : null,
      })
      .eq("id", id);

    redirect("/admin/products");
  }

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">تعديل المنتج</h2>
          <Link className="text-sm text-[color:var(--muted)] hover:text-[color:var(--foreground)]" href="/admin/products">
            رجوع
          </Link>
        </div>

        <form action={updateProduct} className="mt-6 grid grid-cols-1 gap-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">العنوان (Title)</label>
            <Input name="title" required defaultValue={product.title} />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">الوصف</label>
            <Textarea name="description" rows={7} defaultValue={product.description} />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">رابط الصورة (اختياري)</label>
            <Input
              name="image_url"
              type="url"
              defaultValue={product.image_url ?? ""}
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
                defaultValue={product.price_sar ?? 0}
              />
              <div className="text-xs text-[color:var(--muted)]">يظهر السعر في صفحة المنتج</div>
            </div>

            <div className="space-y-3 rounded-2xl border bg-[color:var(--background)] p-4">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">ظاهر في المتجر</span>
                <input
                  name="is_active"
                  type="checkbox"
                  defaultChecked={Boolean(product.is_active)}
                  className="h-4 w-4"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">تفعيل المخزون</span>
                <input
                  name="inventory_enabled"
                  type="checkbox"
                  defaultChecked={Boolean(product.inventory_enabled)}
                  className="h-4 w-4"
                />
              </label>
              <div className="space-y-1">
                <label className="text-sm font-medium">الكمية (Stock)</label>
                <Input
                  name="stock"
                  type="number"
                  min="0"
                  defaultValue={product.stock ?? ""}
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
