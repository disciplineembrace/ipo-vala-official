"use client";

import { IpoTable } from "@/components/ipo-table";

export default function SmePage() {
  return (
    <IpoTable
      board="SME"
      statuses={["OPEN", "UPCOMING", "CLOSED", "LISTED"]}
      title="SME IPOs — NSE Emerge & BSE SME"
    />
  );
}
