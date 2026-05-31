import Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendDiscordLog } from "@/lib/discord";
import { sendOrderInvoiceEmail } from "@/lib/email";

type OrderItemRow = {
  quantity: number;
  unit_price_sar: number;
  products: { title: string | null } | null;
};

export async function POST(request: Request) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = request.headers.get("stripe-signature");

  if (!stripe || !webhookSecret || !sig) {
    return new Response("stripe_not_configured", { status: 400 });
  }

  const payload = await request.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(payload, sig, webhookSecret);
  } catch {
    return new Response("invalid_signature", { status: 400 });
  }

  if (event.type !== "checkout.session.completed") {
    return new Response("ok", { status: 200 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const orderId = session.metadata?.order_id;
  if (!orderId) return new Response("ok", { status: 200 });

  const admin = createAdminClient();
  if (!admin) return new Response("missing_admin_client", { status: 500 });

  const { data: order } = await admin
    .from("orders")
    .select(
      "id,user_id,order_number,invoice_number,status,total_sar,created_at,email_sent_at,discord_sent_at,order_items(quantity,unit_price_sar,products(title))",
    )
    .eq("id", orderId)
    .single();

  if (!order) return new Response("ok", { status: 200 });

  if (order.status !== "completed") {
    await admin
      .from("orders")
      .update({
        status: "completed",
        payment_provider: "stripe",
        payment_reference: session.id,
      })
      .eq("id", orderId);
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const invoiceUrl = `${siteUrl}/orders/${orderId}/invoice`;

  const orderNumber = order.order_number ?? `R7-${String(orderId).slice(0, 8).toUpperCase()}`;
  const invoiceNumber = order.invoice_number ?? `INV-${String(orderId).slice(0, 8).toUpperCase()}`;

  if (!order.discord_sent_at) {
    await sendDiscordLog(
      `طلب مؤكد: ${orderNumber} | الإجمالي: ${order.total_sar} SAR | الفاتورة: ${invoiceNumber} | رابط الفاتورة: ${invoiceUrl}`,
    );
    await admin.from("orders").update({ discord_sent_at: new Date().toISOString() }).eq("id", orderId);
  }

  if (!order.email_sent_at) {
    const { data: u } = await admin.auth.admin.getUserById(order.user_id);
    const email = u.user?.email ?? null;
    if (email) {
      const items = (order.order_items ?? []) as unknown as OrderItemRow[];
      await sendOrderInvoiceEmail({
        to: email,
        brandName: "R7 STORE",
        orderNumber,
        invoiceNumber,
        createdAt: new Date(order.created_at).toLocaleString("ar-SA"),
        status: "completed",
        items: items.map((it) => ({
          title: it.products?.title ?? "منتج",
          quantity: Number(it.quantity ?? 1),
          unitPriceSar: Number(it.unit_price_sar ?? 0),
        })),
        totalSar: Number(order.total_sar ?? 0),
        invoiceUrl,
      });
      await admin.from("orders").update({ email_sent_at: new Date().toISOString() }).eq("id", orderId);
    }
  }

  return new Response("ok", { status: 200 });
}
