import { auth } from "@/lib/auth/server";

const authProxy = auth.middleware({
  loginUrl: "/auth/sign-in",
});

export const proxy = authProxy;
export default authProxy;

export const config = {
  matcher: ["/dashboard/:path*"],
};

