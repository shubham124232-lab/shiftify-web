"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Capacity = "OWNER" | "ADMINISTRATOR";
type Identity = { capacity: Capacity; organisationUserId: string; capabilities?: string[] };
const identityCache = new Map<string, Promise<Identity | null>>();

// The Provider session's identity, fetched once per signed-in person. undefined while loading.
function useProviderIdentity(userId: string | undefined, enabled: boolean): Identity | null | undefined {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled || !userId) { setIdentity(null); return; }
    let p = identityCache.get(userId);
    if (!p) {
      p = api.get<Identity>("/provider-org/identity").catch(() => { identityCache.delete(userId); return null; });
      identityCache.set(userId, p);
    }
    let live = true;
    void p.then((i) => { if (live) setIdentity(i); });
    return () => { live = false; };
  }, [userId, enabled]);
  return identity;
}

// Whether this Provider session is the organisation's Owner or an Administrator acting for it.
// undefined while loading. An Administrator's own account never completes a Provider profile or plan,
// so the setup and plan prompts for the person do not apply to them.
export function useProviderCapacity(userId: string | undefined, enabled: boolean): Capacity | null | undefined {
  const identity = useProviderIdentity(userId, enabled);
  return identity === undefined ? undefined : identity?.capacity ?? null;
}

// The account id the API acts as: the organisation's for an Administrator, otherwise the person's own.
// Use it wherever the page checks "is this mine" (poster, applicant, sender).
export function useActingUserId(userId: string | undefined, activeRole: string | undefined): string | undefined {
  const identity = useProviderIdentity(userId, activeRole === "PROVIDER");
  return identity?.capacity === "ADMINISTRATOR" ? identity.organisationUserId : userId;
}

// Whether this session may use a capability that is not tied to one request (e.g. "MR" for the inbox).
// Non-Provider roles and a still-loading identity count as allowed, so nothing flickers away for them.
export function useSessionCap(userId: string | undefined, activeRole: string | undefined, cap: string): boolean {
  const identity = useProviderIdentity(userId, activeRole === "PROVIDER");
  if (activeRole !== "PROVIDER" || !identity?.capabilities) return true;
  return identity.capabilities.includes(cap);
}

// Header: the organisation this Provider session acts for, and whether the person is its Owner or an Administrator.
export function ProviderIdentity() {
  const [id, setId] = useState<{ organisation: string | null; capacity: "OWNER" | "ADMINISTRATOR" } | null>(null);
  useEffect(() => {
    api.get<{ organisation: string | null; capacity: "OWNER" | "ADMINISTRATOR" }>("/provider-org/identity")
      .then(setId).catch(() => setId(null));
  }, []);
  if (!id?.organisation) return null;
  return (
    <span className="flex h-[42px] min-w-[180px] max-w-[260px] flex-col justify-center border-l border-[#e4e6ed] pl-6 leading-tight">
      <span className="text-xs font-bold uppercase tracking-wider text-[#69707e]">Provider workspace</span>
      <span className="truncate text-sm font-semibold text-slate-900">
        {id.organisation}
        {id.capacity === "ADMINISTRATOR" && <span className="ml-1.5 text-xs font-normal text-slate-400">· Administrator</span>}
      </span>
    </span>
  );
}
