import { TripBoardApp } from "../../../src/components/app/TripBoardApp";

export const metadata = { title: { absolute: "Detailed Travel Itinerary" } };
export default function DetailedPrintPage() {
  return <TripBoardApp screen="overview" printFormat="detailed"/>;
}
