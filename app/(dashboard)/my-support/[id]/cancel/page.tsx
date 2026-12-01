import { WorkerChangeForm } from "@/components/worker/WorkerSupportForms";

export default function WorkerCancelSupportPage({ params }: { params: { id: string } }) {
  return <WorkerChangeForm id={params.id} cancel />;
}
