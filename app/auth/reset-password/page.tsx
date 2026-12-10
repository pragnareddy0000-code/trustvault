import { ResetPasswordForm } from "./ResetPasswordForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string; error?: string }>;
}) {
  const params = await searchParams;
  const initialToken = typeof params.token === "string" ? params.token : "";
  const defaultEmail = typeof params.email === "string" ? params.email : "";
  const initialError = typeof params.error === "string" ? params.error : null;

  return (
    <ResetPasswordForm
      initialToken={initialToken}
      defaultEmail={defaultEmail}
      initialError={initialError}
    />
  );
}
