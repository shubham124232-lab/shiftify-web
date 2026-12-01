import { WorkerChangeForm } from "@/components/worker/WorkerSupportForms";

export default function WorkerChangeSupportPage({ params }: { params: { id: string } }) {
  return <WorkerChangeForm id={params.id} cancel={false} />;
}
