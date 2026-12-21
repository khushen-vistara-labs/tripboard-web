import { TripBoardApp } from "../../../src/components/app/TripBoardApp";

export const metadata = { title: { absolute: "Visitor Travel Itinerary" } };
export default function VisitorPrintPage() {
  return <TripBoardApp screen="immigration" printFormat="visitor"/>;
}
