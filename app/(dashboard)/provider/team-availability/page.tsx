import { redirect } from "next/navigation";

// Team availability requests were removed from the Provider app. Old links go to the Internal Team page.
export default function ProviderTeamAvailabilityRedirect() {
  redirect("/provider/workforce");
}
