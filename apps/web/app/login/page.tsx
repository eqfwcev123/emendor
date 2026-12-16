import { HOSTING_ENABLED } from "@emendor/shared";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; callback?: string; next?: string }>;
}) {
  if (!HOSTING_ENABLED) redirect("/");
  const params = await searchParams;
  return (
    <>
      <Header />
      <main className="page">
        <h1>Sign in</h1>
        <LoginForm
          source={params.source ?? ""}
          callback={params.callback ?? ""}
          next={params.next ?? "/library"}
        />
      </main>
    </>
  );
}
