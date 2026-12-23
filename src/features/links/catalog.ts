// Shared destinations for this trip. Itinerary details store link IDs, never copies of these URLs.
export const hongKongTripId = "73c7883d-cff1-4abd-a0b0-ec8a5a543e1f";
export interface TripLink { title: string; url: string; aliases: string }
function link(title: string, url: string, aliases = ""): TripLink { return { title, url, aliases }; }

export const links = {
  harbour: link("Peak webcam · Victoria Harbour", "https://www.hko.gov.hk/en/wxinfo/ts/webcam/VPB_photo.htm", "live photo camera visibility skyline Central Kowloon HKO"),
  east: link("Peak webcam · East view", "https://www.hko.gov.hk/en/wxinfo/ts/webcam/VPA_photo.htm", "live photo camera visibility HKO"),
  peak: link("Peak Tram and Sky Terrace hours", "https://www.thepeak.com.hk/en/the-peak-experience/the-peak-tram", "Ruby opening closing"),
  projection: link("Peak illuminations · showtimes", "https://www.thepeak.com.hk/en/3D-Mapping", "HSBC Peak Road Garden"),
  snow: link("Lee Tung Avenue · snowfall", "https://www.leetungavenue.com.hk/en/happenings/detail/Starry-Presents", "Let It Snow Wan Chai"),
  tst: link("WinterFest · Tsim Sha Tsui", "https://www.discoverhongkong.com/eng/events/hong-kong-winterfest/winter-wonderland-in-tsim-sha-tsui.html", "Northern Lights Stars Christmas TST"),
  central: link("WinterFest · Central", "https://www.discoverhongkong.com/eng/events/hong-kong-winterfest/winter-wonderland-in-central.html", "Statue Square Christmas Town"),
  causeway: link("WinterFest · Causeway Bay", "https://www.discoverhongkong.com/eng/events/hong-kong-winterfest/winter-wonderland-in-causeway-bay.html", "Elf Village Lee Gardens"),
  countdown: link("Victoria Harbour · New Year countdown", "https://www.discoverhongkong.com/eng/events/new-year-countdown.html", "NYE midnight fireworks"),
  traffic: link("Hong Kong · traffic and access restrictions", "https://www.td.gov.hk/en/special_news/spnews.htm", "NYE Christmas diversions closures Transport Department"),
  turbo: link("TurboJET · sailing notices", "https://www2.turbojet.com.hk/notifications/", "ferry Macau Outer Harbour Sheung Wan"),
  cotai: link("Cotai Water Jet · service notices", "https://www.cotaiwaterjet.com/latest-news.html", "ferry Macau Taipa Sheung Wan"),
  bungy: link("Skypark · Bungy check-in", "https://www.skyparkmacau.com/activities/bungy", "Macau Tower AJ Hackett bungee"),
  skywalk: link("Skypark · Skywalk check-in", "https://www.skyparkmacau.com/activities/skywalk", "Macau Tower AJ Hackett"),
  galaxy: link("Galaxy · Diamond show", "https://www.galaxymacau.com/entertainment/galaxy-macau-diamond-show/", "Macau Fortune Diamond"),
  crystal: link("Galaxy · Crystal Lobby show", "https://www.galaxymacau.com/entertainment/crystal-lobby/"),
  parisian: link("Parisian · Eiffel Tower lights", "https://www.parisianmacao.com/amenities/eiffel-tower.html"),
  londoner: link("Londoner · guard and light shows", "https://www.londonermacao.com/macau-attractions", "Changing of the Guard Light and Sound Spectacular"),
  mgm: link("MGM Cotai · Christmas showtimes", "https://www.mgm.mo/en/entertainment/happening/spectacle-winter-performance-la-la-lights"),
  wynn: link("Wynn Palace · fountain schedule", "https://www.wynnresortsmacau.com/en/wynn-palace/experiences/entertainment/performance-lake-wp", "Performance Lake"),
  cable: link("Ngong Ping 360 · cable car operation", "https://www.np360.com.hk/en", "service status last cabin weather suspension"),
  bus21out: link("Bus 21 · Ngong Ping to Tai O", "https://www.nlb.com.hk/en/route/19", "New Lantao Bus NLB timetable"),
  bus21back: link("Bus 21 · Tai O to Ngong Ping", "https://www.nlb.com.hk/en/route/20", "New Lantao Bus NLB timetable return"),
  disney: link("Disneyland · park hours and shows", "https://www.hongkongdisneyland.com/en-hk/calendars/day/", "calendar Momentous Frozen early entry"),
  disneyFood: link("Disneyland · outside food policy", "https://www.hongkongdisneyland.com/en/guest-services/dietary-requests/", "packed sandwiches snacks"),
  water: link("Disneyland · water refill stations", "https://www.hongkongdisneyland.com/en/guest-services/bottle-filling-water-dispensers/", "bottles drinking water"),
  customs: link("Hong Kong Customs · what you can bring", "https://www.customs.gov.hk/en/service-enforcement-information/passenger-clearance/faqs/index.html", "food import India"),
  mtr: link("MTR · train service status", "https://www.mtr.com.hk/en/customer/main/service_status.html", "metro delays"),
  citybus: link("Citybus · live arrivals", "https://mobile.citybus.com.hk/nwp3/?f=1&l=1", "A21 15 bus ETA next bus"),
  ferry: link("Star Ferry · timetable", "https://www.starferry.com.hk/en/service", "Central Pier 7 TST crossing"),
  tram: link("Ding Ding · tram routes and schedules", "https://www.hktramways.com/en/schedules-fares/", "Hong Kong Tramways Kennedy Town"),
  mobility: link("HKeMobility · journey planner", "https://www.hkemobility.gov.hk/en/", "Hong Kong Transport Department"),
  macauBus: link("Macau bus tracker · Android", "https://play.google.com/store/apps/details?hl=en-US&id=mo.gov.dsat.bis", "Macau bus travelling system live arrivals"),
  macauBusIos: link("Macau bus tracker · iPhone", "https://apps.apple.com/mo/app/id1122920020?l=en-GB", "DSAT Macau bus travelling system live arrivals"),
  bridge: link("HZMB · Golden Bus service", "https://www.hzmb.gov.hk/en/cross-boundary.html", "shuttle bus bridge ferry contingency Macau"),
  hko: link("Hong Kong Observatory · local forecast", "https://www.hko.gov.hk/en/wxinfo/currwx/flw.htm", "weather HKO"),
  smg: link("Macau Meteorological Bureau · weather", "https://www.dsmg.gov.mo/en", "SMG DSMG forecast"),
  airportSim: link("SmarTone pickup · airport counter A16", "https://www.hongkongairport.com/en/passenger-guide/airport-facilities-services/hotel-travel-agent-counters", "Uroaming arrival hall A Trip.com"),
  smart: link("SmarTone · register SIM", "https://www.smartone.com/en/mobile_and_price_plans/prepaid/rnr_info/service.jsp", "real name SmartOne airport A16"),
  smartManage: link("SmarTone · prepaid account and top-up", "https://www.smartone.com/en/mobile_and_price_plans/prepaid/data_sim/top_up_methods.jsp", "balance account traveller"),
  csl: link("CSL · register SIM", "https://rnr.hkcsl.com/csl/", "real name Hankow Road 1O1O"),
  cslManage: link("CSL · prepaid account", "https://www.hkcsl.com/en/your-mobile-app-prepaid-sim/", "balance top up account"),
  flight: link("Vietnam Airlines · online check-in", "https://www.vietnamairlines.com/in/en/travel-information/check-in/online-check-in", "boarding pass Hanoi Bengaluru"),
  blrFlights: link("Bengaluru airport · flight status", "https://www.bengaluruairport.com/travellers/flights/flight-information", "BLR Kempegowda arrivals departures VN982 VN983"),
  arrivals: link("Hong Kong airport · arrivals", "https://www.hongkongairport.com/en/flights/arrivals/passenger.page", "HKIA flight status VN592"),
  departures: link("Hong Kong airport · departures", "https://www.hongkongairport.com/en/flights/departures/passenger.page", "HKIA flight status VN593"),
  blr: link("Priority Pass · Bengaluru T2", "https://www.prioritypass.com/en-GB/lounges/india/kempegowda-international/blr10-080-international-lounge", "BLR 080 lounge"),
  fti: link("FTI-TTP", "https://ftittp.mha.gov.in/", "biometrics immigration Bengaluru approval"),
  par: link("Hong Kong · PAR", "https://www.immd.gov.hk/eng/services/visas/pre-arrival_registration_for_indian_nationals.html", "Indian passports notification slip"),
  tfs: link("TFS · 080 Lounge", "https://loungeaccess.travelfoodservices.com/", "Bengaluru QR"),
  batteries: link("Vietnam Airlines · batteries", "https://www.vietnamairlines.com/in/en/travel-information/baggage/restricted-baggage/portable-electronic-devices", "power bank camera"),
  airSuvidha: link("Air Suvidha 2.0", "https://airsuvidha.civilaviation.gov.in/", "India health declaration VN983"),
  hkAirlines: link("Hong Kong · airline directory", "https://www.hongkongairport.com/en/flights/airlines-information/airlines.page", "HKIA T1 aisle D Vietnam Airlines"),
  noiBai: link("Hanoi · international transfer", "https://noibaiairport.vn/en/guide/transit", "HAN Noi Bai security"),
  loungeEase: link("LoungeEase · Hanoi", "https://loungeease.com/lounge/hanoi-noi-bai-international-airport-terminal-2-west-wing-sh-premium-lounge-ha-noi", "SH Premium Lounge 3"),
  loungePair: link("LoungePair · Hanoi", "https://www.loungepair.com/at/HAN/hanoi-noi-bai-international-airport-terminal-2-west-wing-sh-premium-lounge-ha-noi/", "SH Premium Lounge 3"),
  airportConnects: link("Airport Connects · Hanoi", "https://airportconnects.vn/en/lounge-rooms/sh-premium-lounge-ha-noi-3-1767685794789", "SH Premium Lounge 3"),
  hanWest: link("Priority Pass · Hanoi West", "https://www.prioritypass.com/en-GB/lounges/vietnam/noi-bai-international/han6-sh-premium-lounge-west-wing", "HAN SH Premium Lounge 3"),
  han: link("Priority Pass · Hanoi East", "https://www.prioritypass.com/en-GB/lounges/vietnam/noi-bai-international/han3-sh-premium-lounge-ha-noi", "HAN Noi Bai lounge"),
  hkLounge: link("Priority Pass · Hong Kong lounges", "https://www.prioritypass.com/en-GB/lounges/hong-kong/hong-kong-international-chek-lap-kok", "HKG airport lounge eligibility"),
  plaza: link("Plaza Premium · Hong Kong lounges", "https://www.plazapremiumlounge.com/en-uk/find/china-regions/hong-kong/hong-kong/hong-kong-international-airport", "airport HKG access booking"),
  rice: link("OpenRice · find a restaurant", "https://www.openrice.com/en/hongkong/restaurants", "food hours menu"),
  digit: link("Digit Insurance · travel assistance", "https://www.godigit.com/international-travel-insurance/file-a-claim", "Go Digit overseas assistance claims"),
};
export type LinkId = keyof typeof links;
export const cameras: LinkId[] = ["harbour", "east"];
export const cameraAdvice = "Check visibility before the morning visit and again before sunset. Photos refresh every five minutes.";

const scheduledChecks: Record<string, LinkId[]> = {
  "2026-12-24": ["flight", "blrFlights", "blr", "customs", "batteries", "par"],
  "2026-12-25": ["arrivals", "han", "citybus", "airportSim", "smart", "csl", "tst", "traffic"],
  "2026-12-26": ["peak", "central", "snow", "projection", "citybus", "ferry"],
  "2026-12-27": ["turbo", "bungy", "skywalk", "galaxy", "crystal", "parisian", "londoner", "mgm", "wynn"],
  "2026-12-28": ["cotai", "macauBus", "macauBusIos", "bridge"],
  "2026-12-29": ["cable", "bus21out", "bus21back", "disneyFood", "hanWest", "loungeEase", "loungePair", "airportConnects"],
  "2026-12-30": ["disney", "water", "disneyFood", "loungeEase", "loungePair", "airportConnects", "fti", "airSuvidha"],
  "2026-12-31": ["countdown", "traffic", "hko", "airSuvidha", "departures", "citybus"],
  "2027-01-01": ["tram", "causeway", "mtr", "flight", "batteries"],
  "2027-01-02": ["flight", "departures", "blrFlights", "hkLounge", "han"],
};
export const handyGroups: Record<string, LinkId[]> = {
  Transport: ["mtr", "citybus", "ferry", "tram", "mobility", "macauBus", "macauBusIos"],
  "Ferry contingency": ["bridge"],
  Weather: ["hko", "smg"],
  Connectivity: ["smart", "smartManage", "csl", "cslManage"],
  "Flights and lounges": ["flight", "blrFlights", "arrivals", "departures", "fti", "airSuvidha", "tfs", "blr", "noiBai", "hanWest", "han", "hkLounge", "plaza"],
  "Food and insurance": ["rice", "digit"],
};
export function isLinkId(value: string): value is LinkId { return Object.hasOwn(links, value); }

// Include an activity's links on its actual itinerary date, including after a move.
export function checksByDate(itinerary: { date: string; details?: { linkIds?: string[] } }[]) {
  const checks = Object.fromEntries(Object.entries(scheduledChecks).map(([date, ids]) => [date, new Set(ids)]));
  for (const item of itinerary) {
    for (const id of item.details?.linkIds ?? []) {
      if (isLinkId(id)) checks[item.date]?.add(id);
    }
  }
  return Object.fromEntries(Object.entries(checks).map(([date, ids]) => [date, [...ids]]));
}
