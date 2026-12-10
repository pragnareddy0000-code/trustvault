import { auth } from "@/lib/auth/server";
import { VerifyEmailForm } from "./VerifyEmailForm";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    email?: string;
    sent?: string;
    method?: string;
    sendError?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  const defaultEmail =
    typeof params.email === "string" ? params.email.trim() : "";
  const initialSent = params.sent === "1";
  const initialMethod = params.method === "link" ? "link" : "otp";
  const initialSendError =
    typeof params.sendError === "string" ? params.sendError.trim() : null;
  const urlError =
    typeof params.error === "string" ? params.error.trim() : null;

  let tokenVerification: {
    attempted: boolean;
    verified: boolean;
    error: string | null;
  } = {
    attempted: Boolean(urlError),
    verified: false,
    error: urlError,
  };

  if (token) {
    const result = await auth.verifyEmail({
      query: { token },
    });
    if (result.error) {
      tokenVerification = {
        attempted: true,
        verified: false,
        error:
          result.error.message ||
          "This verification link is invalid or has expired.",
      };
    } else {
      tokenVerification = {
        attempted: true,
        verified: true,
        error: null,
      };
    }
  }

  return (
    <VerifyEmailForm
      defaultEmail={defaultEmail}
      initialSent={initialSent}
      initialMethod={initialMethod}
      initialSendError={initialSendError}
      tokenVerification={tokenVerification}
    />
  );
}
