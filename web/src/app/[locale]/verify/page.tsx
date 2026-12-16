import { VerifyClient } from "./VerifyClient";

export default async function VerifyPage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  return <VerifyClient />;
}
