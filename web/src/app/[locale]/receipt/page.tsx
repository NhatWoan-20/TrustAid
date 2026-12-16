import { ReceiptClient } from "./ReceiptClient";

export default async function ReceiptPage({ params }: { params: Promise<{ locale: string }> }) {
  await params;

  return <ReceiptClient />;
}
