import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next") ?? "/";

  const origin = url.origin;
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { redirectTo },
  });

  if (error || !data?.url) {
    const fail = new URL(origin);
    fail.pathname = "/login";
    fail.searchParams.set("err", "oauth");
    return NextResponse.redirect(fail, { status: 303 });
  }

  return NextResponse.redirect(data.url, { status: 303 });
}

