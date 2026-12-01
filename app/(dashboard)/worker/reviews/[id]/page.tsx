import { WorkerFeedbackForm } from "@/components/worker/WorkerSupportForms";

export default function WorkerFeedbackPage({ params }: { params: { id: string } }) {
  return <WorkerFeedbackForm id={params.id} />;
}
