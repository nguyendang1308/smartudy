"use client";

import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/api";

// AuthGuard blocks rendering of protected pages until a JWT is present.
// Without one it redirects to /auth. Token validity is enforced server-side;
// any 401 from the API clears the session (see lib/api request()).
export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (getToken()) {
      setReady(true);
    } else {
      router.replace("/auth");
    }
  }, [router]);

  if (!ready) return null;
  return <>{children}</>;
}
