import { redirect } from "next/navigation";

import { ReviewContainer } from "@/components/review/ReviewContainer";
import { createClient } from "@/utils/supabase/server";

export const metadata = {
  title: "Review Queue · Engram",
  description: "Operational human review queue for agent-proposed notes, questions, and links.",
};

export default async function ReviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return <ReviewContainer />;
}
