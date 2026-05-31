import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sendDiscordLog } from "@/lib/discord";
import { sendOrderInvoiceEmail } from "@/lib/email";
import { getStripe } from "@/lib/stripe";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

type Params = { id: string };

type SearchParams = { sold?: string; err?: string };

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  const { sold, err } = await searchParams;
  const supabase = await createClient();

  const { data: product } = await supabase
    .from("products")
    .select("id,title,description,price_sar,inventory_enabled,stock,image_url")
    .eq("id", id)
    .maybeSingle();

  if (!product) redirect("/");

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: reviewsData, error: reviewsErr } = await supabase
    .from("product_reviews")
    .select("id,rating,comment,created_at,user_id")
    .eq("product_id", product.id)
    .order("created_at", { ascending: false })
    .limit(12);

  const reviews = reviewsErr ? [] : reviewsData ?? [];

  const avg =
    (reviews ?? []).length === 0
      ? null
      : (reviews ?? []).reduce((sum, r) => sum + Number(r.rating ?? 0), 0) /
        (reviews ?? []).length;

  const { data: buyerRow, error: buyerErr } = user
    ? await supabase
        .from("order_items")
        .select("id,orders!inner(status,user_id)")
        .eq("product_id", product.id)
        .eq("orders.user_id", user.id)
        .eq("orders.status", "completed")
        .limit(1)
        .maybeSingle()
    : { data: null, error: null };

  const canReview = Boolean(user && buyerRow && !buyerErr);

  async function submitReview(formData: FormData) {
    "use server";

    const rating = Number(formData.get("rating") ?? 0);
    const comment = String(formData.get("comment") ?? "").trim();

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect(`/login?next=/products/${product.id}`);

    await supabase.from("product_reviews").upsert(
      {
        product_id: product.id,
        user_id: user.id,
        rating: Number.isFinite(rating) ? rating : 0,
        comment,
      },
      { onConflict: "product_id,user_id" },
    );

    redirect(`/products/${product.id}`);
  }

  async function placeOrder() {
    "use server";

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect(`/login?next=/products/${product.id}`);

    if (product.inventory_enabled && (product.stock ?? 0) <= 0) {
      redirect(`/products/${product.id}?sold=1`);
    }

    const stripe = getStripe();
    if (stripe) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
      const unitPrice = Number(product.price_sar ?? 0);

      const { data: createdOrder, error: orderErr } = await supabase
        .from("orders")
        .insert({
          user_id: user.id,
          status: "pending",
          total_sar: unitPrice,
          payment_provider: "stripe",
        })
        .select("id,order_number,invoice_number")
        .single();

      if (orderErr || !createdOrder) redirect(`/products/${product.id}?err=1`);

      await supabase.from("order_items").insert({
        order_id: createdOrder.id,
        product_id: product.id,
        quantity: 1,
        unit_price_sar: unitPrice,
      });

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        currency: "sar",
        success_url: `${siteUrl}/orders/${createdOrder.id}/invoice`,
        cancel_url: `${siteUrl}/products/${product.id}`,
        metadata: { order_id: createdOrder.id },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "sar",
              unit_amount: Math.round(unitPrice * 100),
              product_data: {
                name: product.title,
              },
            },
          },
        ],
      });

      await supabase
        .from("orders")
        .update({ payment_reference: session.id })
        .eq("id", createdOrder.id);

      if (!session.url) redirect(`/products/${product.id}?err=1`);
      redirect(session.url);
    }

    const { data: orderId, error } = await supabase.rpc("place_free_order", {
      p_product_id: product.id,
    });

    if (error) {
      const msg = String(error.message ?? "");
      if (msg.includes("sold_out")) redirect(`/products/${product.id}?sold=1`);
      if (msg.includes("function public.place_free_order")) redirect(`/products/${product.id}?err=rpc`);
      redirect(`/products/${product.id}?err=1`);
    }

    const { data: orderNew, error: orderNewErr } = await supabase
      .from("orders")
      .select(
        "id,order_number,invoice_number,status,total_sar,created_at,order_items(quantity,unit_price_sar,products(title))",
      )
      .eq("id", orderId)
      .single();

    const { data: orderOld } = orderNewErr
      ? await supabase
          .from("orders")
          .select(
            "id,status,total_sar,created_at,order_items(quantity,unit_price_sar,products(title))",
          )
          .eq("id", orderId)
          .single()
      : { data: null };

    const order = orderNewErr ? orderOld : orderNew;

    const orderNumber =
      (order as { order_number?: string | null } | null)?.order_number ??
      `R7-${String(orderId).slice(0, 8).toUpperCase()}`;
    const invoiceNumber =
      (order as { invoice_number?: string | null } | null)?.invoice_number ??
      `INV-${String(orderId).slice(0, 8).toUpperCase()}`;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
    const invoiceUrl = `${siteUrl}/orders/${orderId}/invoice`;

    await sendDiscordLog(
      `طلب جديد: ${orderNumber} | المنتج: ${product.title} | المستخدم: ${user.email ?? user.id} | الإجمالي: ${order?.total_sar ?? product.price_sar} SAR | الفاتورة: ${invoiceNumber} | رابط الفاتورة: ${invoiceUrl}`,
    );

    if (user.email && order) {
      await sendOrderInvoiceEmail({
        to: user.email,
        brandName: "R7 STORE",
        orderNumber,
        invoiceNumber,
        createdAt: new Date(order.created_at).toLocaleString("ar-SA"),
        status: order.status,
        items: (order.order_items ?? []).map((it) => ({
          title: it.products?.title ?? "منتج",
          quantity: Number(it.quantity ?? 1),
          unitPriceSar: Number(it.unit_price_sar ?? 0),
        })),
        totalSar: Number(order.total_sar ?? 0),
        invoiceUrl,
      });
    }

    redirect(`/orders/${orderId}/invoice`);
  }

  const soldOut = product.inventory_enabled && (product.stock ?? 0) <= 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <Link
        href="/"
        className="text-sm text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
      >
        رجوع للمنتجات
      </Link>

      {sold ? (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          نفذت الكمية لهذا المنتج
        </div>
      ) : null}
      {err ? (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err === "rpc"
            ? "النظام يحتاج تفعيل وظيفة الطلب في قاعدة البيانات"
            : "صار خطأ أثناء إنشاء الطلب"}
        </div>
      ) : null}

      <Card className="mt-4">
        <CardContent className="p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
            <div className="aspect-[16/10] overflow-hidden rounded-3xl border bg-white/5">
              {product.image_url ? (
                <Image
                  src={product.image_url}
                  alt={product.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 800px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <div className="relative h-16 w-16 overflow-hidden rounded-3xl border bg-white/10">
                    <Image src="/brand/r7-mark.svg" alt="R7" fill />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {product.title}
                  </h1>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge variant={soldOut ? "warning" : "success"}>
                      {soldOut ? "نفذت الكمية" : "متاح"}
                    </Badge>
                    <Badge>طلب مباشر</Badge>
                    {product.inventory_enabled ? (
                      <Badge>المخزون: {product.stock ?? 0}</Badge>
                    ) : (
                      <Badge>غير محدود</Badge>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border bg-[color:var(--background)] px-4 py-3 text-right">
                  <div className="text-xs text-[color:var(--muted)]">السعر</div>
                  <div className="text-lg font-semibold">{product.price_sar} SAR</div>
                </div>
              </div>

              <p className="mt-6 whitespace-pre-wrap text-sm leading-7 text-[color:var(--muted)]">
                {product.description}
              </p>

              <div className="mt-8 flex flex-col gap-2">
                <form action={placeOrder}>
                  <Button disabled={soldOut} className="w-full" type="submit">
                    {soldOut ? "نفذت الكمية" : "إتمام الطلب"}
                  </Button>
                </form>
                <div className="text-xs text-[color:var(--muted)]">
                  يتم إنشاء الطلب مباشرة
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardContent className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">التقييمات</div>
              <div className="mt-1 text-xs text-[color:var(--muted)]">
                {avg === null
                  ? "لا توجد تقييمات بعد"
                  : `${avg.toFixed(1)} / 5 • ${(reviews ?? []).length} تقييم`}
              </div>
            </div>
            {canReview ? <Badge variant="success">يمكنك التقييم</Badge> : <Badge>غير متاح</Badge>}
          </div>

          {canReview ? (
            <form action={submitReview} className="mt-5 grid grid-cols-1 gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-sm font-medium">التقييم</label>
                  <select
                    name="rating"
                    defaultValue="5"
                    className="h-11 w-full rounded-xl border bg-[color:var(--surface)] px-3 text-sm text-[color:var(--foreground)] outline-none transition focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--background)]"
                  >
                    <option value="5">5</option>
                    <option value="4">4</option>
                    <option value="3">3</option>
                    <option value="2">2</option>
                    <option value="1">1</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">تعليق (اختياري)</label>
                  <input
                    name="comment"
                    placeholder="اكتب ملاحظتك عن المنتج"
                    className="h-11 w-full rounded-xl border bg-[color:var(--surface)] px-3 text-sm text-[color:var(--foreground)] outline-none transition placeholder:text-[color:var(--muted)] focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--background)]"
                  />
                </div>
              </div>
              <Button type="submit">إرسال التقييم</Button>
            </form>
          ) : (
            <div className="mt-5 rounded-2xl border bg-[color:var(--background)] p-4 text-sm text-[color:var(--muted)]">
              التقييم متاح فقط بعد إتمام الطلب.
            </div>
          )}

          {(reviews ?? []).length > 0 ? (
            <div className="mt-6 space-y-3">
              {(reviews ?? []).map((r) => (
                <div key={r.id} className="rounded-2xl border bg-[color:var(--background)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-semibold">
                      {Array.from({ length: 5 }).map((_, i) =>
                        i < Number(r.rating ?? 0) ? "★" : "☆",
                      )}
                    </div>
                    <div className="text-xs text-[color:var(--muted)]">
                      {new Date(r.created_at).toLocaleDateString("ar-SA")}
                    </div>
                  </div>
                  {String(r.comment ?? "").trim() !== "" ? (
                    <div className="mt-2 text-sm text-[color:var(--muted)]">
                      {r.comment}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
