"use client";

import { IpoTable } from "@/components/ipo-table";

export default function MainboardPage() {
  return (
    <IpoTable
      board="MAINBOARD"
      statuses={["OPEN", "UPCOMING", "CLOSED", "LISTED"]}
      title="Mainboard IPOs — NSE & BSE"
    />
  );
}
