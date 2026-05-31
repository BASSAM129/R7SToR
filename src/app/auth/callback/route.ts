import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/";

  const redirectUrl = new URL(url.origin);
  redirectUrl.pathname = next.startsWith("/") ? next : "/";

  if (!code) {
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("err", "oauth");
    return NextResponse.redirect(redirectUrl, { status: 303 });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    const fail = new URL(url.origin);
    fail.pathname = "/login";
    fail.searchParams.set("err", "oauth");
    return NextResponse.redirect(fail, { status: 303 });
  }

  return NextResponse.redirect(redirectUrl, { status: 303 });
}

