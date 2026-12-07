"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface WorkerLink { id: string; workerUserId: string; branchId: string; worker: { id: string; name: string }; branch: { id: string; name: string } }
interface ManagedWorker { id: string; name: string; status: string }

// Branch authority for managed worker accounts: Branch Managers and Workforce may assign only the workers linked here.
// Everyone in the organisation can see the links; only the owner and Administrators can change them (the server enforces this too).
export function BranchWorkerLinks({ branchId }: { branchId: string }) {
  const [links, setLinks] = useState<WorkerLink[] | null>(null);
  const [workers, setWorkers] = useState<ManagedWorker[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.get<{ links: WorkerLink[] }>("/provider-org/worker-links")
      .then((r) => setLinks(r.links.filter((l) => l.branchId === branchId)))
      .catch((e) => { setLinks([]); setError(e instanceof ApiError ? e.message : "Could not load linked workers"); });
  }, [branchId]);

  useEffect(() => {
    load();
    api.get<{ capacity: "OWNER" | "ADMINISTRATOR"; rolePreset: string | null }>("/provider-org/identity")
      .then((r) => {
        const editor = r.capacity === "OWNER" || r.rolePreset === "ADMINISTRATOR";
        setCanEdit(editor);
        if (editor) {
          api.get<{ users: ManagedWorker[] }>("/linking/workers")
            .then((w) => setWorkers((w.users ?? []).filter((u) => u.status === "ACTIVE")))
            .catch(() => setWorkers([]));
        }
      })
      .catch(() => setCanEdit(false));
  }, [load]);

  async function add() {
    if (!selected) return;
    setBusy("add"); setError(null);
    try {
      await api.post("/provider-org/worker-links", { workerUserId: selected, branchId });
      setSelected("");
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not link this worker");
    } finally { setBusy(null); }
  }

  async function remove(link: WorkerLink) {
    if (!confirm(`Unlink ${link.worker.name} from this branch? Branch Managers and Workforce here will no longer be able to assign them.`)) return;
    setBusy(link.id); setError(null);
    try {
      await api.del(`/provider-org/worker-links/${link.id}`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not unlink this worker");
    } finally { setBusy(null); }
  }

  const linkedIds = new Set((links ?? []).map((l) => l.workerUserId));
  const available = workers.filter((w) => !linkedIds.has(w.id));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Linked worker accounts</CardTitle>
        <p className="m-0 mt-1 text-xs text-slate-500">
          Branch Managers and Workforce on this branch can assign only the worker accounts linked here. The owner and Administrators can assign any worker.
        </p>
      </CardHeader>
      <CardContent className="space-y-3 py-2">
        {error && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {links === null ? (
          <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ) : links.length === 0 ? (
          <p className="py-2 text-sm text-slate-500">No worker accounts are linked to this branch yet.</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-slate-100 p-0">
            {links.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                <p className="m-0 text-sm font-semibold text-slate-900">{l.worker.name}</p>
                {canEdit && (
                  <Button variant="outline" size="sm" disabled={busy === l.id} onClick={() => remove(l)}>
                    {busy === l.id ? "Unlinking…" : "Unlink"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <select
              className="h-9 min-w-[220px] rounded-md border border-slate-300 bg-white px-2 text-sm"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              aria-label="Worker account to link"
            >
              <option value="">{available.length ? "Choose a worker account" : "No unlinked active worker accounts"}</option>
              {available.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <Button size="sm" disabled={!selected || busy === "add"} onClick={add}>
              {busy === "add" ? "Linking…" : "Link to this branch"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
