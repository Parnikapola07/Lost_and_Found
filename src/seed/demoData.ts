/**
 * Realistic campus seed data around NIAT Kapil Kavuri Hub (Hyderabad).
 * Includes 10+ lost/found items (covering all 8 required item types plus
 * near-miss decoys so matching and verification visibly discriminate).
 */

import crypto from 'node:crypto';
import type {
  FoundItem,
  GeoLocation,
  HoldingLocation,
  ItemCategory,
  LostReport,
} from '../models/types.js';
import type { Orchestrator } from '../orchestrator/orchestrator.js';
import { deterministicEmbed } from '../services/geminiClient.js';

export const CAMPUS_LOCATIONS: Record<string, GeoLocation> = {
  library: { lat: 17.4492, lng: 78.3914, label: 'Central Library, NIAT KKH' },
  canteen: { lat: 17.4483, lng: 78.3905, label: 'Student Canteen, NIAT KKH' },
  blockA: { lat: 17.4488, lng: 78.3921, label: 'Block A Academic Wing, NIAT KKH' },
  parking: { lat: 17.4478, lng: 78.3896, label: 'Main Gate Parking, NIAT KKH' },
  sportsGround: { lat: 17.4499, lng: 78.3928, label: 'Sports Ground, NIAT KKH' },
};

interface SeedLostDef {
  id: string;
  ownerUid: string;
  ownerDisplayName: string;
  title: string;
  description: string;
  category: ItemCategory;
  hoursAgo: number;
  location: GeoLocation;
  brand: string | null;
  color: string | null;
  distinctive_marks: string | null;
  public_attributes: string;
}

interface SeedFoundDef {
  id: string;
  finderUid: string;
  finderDisplayName: string;
  title: string;
  description: string;
  category: ItemCategory;
  hoursAgo: number;
  location: GeoLocation;
  currentHolding: HoldingLocation;
  brand: string | null;
  color: string | null;
  distinctive_marks: string | null;
  public_attributes: string;
  hiddenAttributes: string[];
}

function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
}

export async function loadDemoSeedData(
  orchestrator: Orchestrator,
  demoClaimantUid = 'demo_student',
): Promise<{
  lostCount: number;
  foundCount: number;
  matchesCreated: number;
}> {
  const lostDefs: SeedLostDef[] = [
    {
      id: 'seed_lost_wallet',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'Black Leather Bi-Fold Wallet',
      description:
        'Lost my black leather bi-fold wallet near the Student Canteen after lunch. Slightly worn corners with a silver zipper coin pocket.',
      category: 'wallet',
      hoursAgo: 18,
      location: CAMPUS_LOCATIONS.canteen,
      brand: 'Fossil',
      color: 'black',
      distinctive_marks: 'silver zipper pocket, worn corners',
      public_attributes: 'black leather bi-fold wallet, worn corners',
    },
    {
      id: 'seed_lost_idcard',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'NIAT Student ID Card with Blue Lanyard',
      description:
        'Dropped my student ID card on a blue lanyard near Central Library entrance.',
      category: 'id_card',
      hoursAgo: 26,
      location: CAMPUS_LOCATIONS.library,
      brand: 'NIAT',
      color: 'blue',
      distinctive_marks: 'blue woven lanyard, metal clip',
      public_attributes: 'student ID card on blue lanyard',
    },
    {
      id: 'seed_lost_iphone',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'iPhone 14 with Cracked Screen',
      description:
        'Space black iPhone 14 with a hairline crack across the bottom-left screen and clear matte case.',
      category: 'phone',
      hoursAgo: 10,
      location: CAMPUS_LOCATIONS.blockA,
      brand: 'Apple',
      color: 'black',
      distinctive_marks: 'hairline crack bottom-left screen, clear case',
      public_attributes: 'black Apple iPhone, cracked bottom-left screen, clear case',
    },
    {
      id: 'seed_lost_bottle',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'Blue Insulated Water Bottle',
      description:
        'Cobalt blue stainless steel water bottle left beside the Sports Ground bleachers.',
      category: 'accessory',
      hoursAgo: 30,
      location: CAMPUS_LOCATIONS.sportsGround,
      brand: 'Milton',
      color: 'blue',
      distinctive_marks: 'small dent near base',
      public_attributes: 'blue insulated stainless water bottle, dent near base',
    },
    {
      id: 'seed_lost_laptop',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'Silver Laptop with Stickers',
      description:
        '14-inch silver laptop in a dark sleeve covered with developer and robotics stickers on the lid.',
      category: 'laptop',
      hoursAgo: 14,
      location: CAMPUS_LOCATIONS.library,
      brand: 'Apple',
      color: 'silver',
      distinctive_marks: 'robotics and mountain stickers on lid',
      public_attributes: 'silver 14-inch laptop with stickers on lid',
    },
    {
      id: 'seed_lost_keys',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'Hostel Keys with Red Keychain',
      description:
        'Set of three brass and silver keys attached to a bright red silicone keychain tag.',
      category: 'keys',
      hoursAgo: 8,
      location: CAMPUS_LOCATIONS.parking,
      brand: null,
      color: 'red',
      distinctive_marks: 'red silicone keychain tag, 3 keys',
      public_attributes: 'set of 3 keys with red silicone keychain',
    },
    {
      id: 'seed_lost_book',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'Linear Algebra Math Textbook',
      description:
        'Hardcover math textbook with a handwritten name on the first page and yellow sticky tabs.',
      category: 'book',
      hoursAgo: 40,
      location: CAMPUS_LOCATIONS.blockA,
      brand: 'Pearson',
      color: 'white',
      distinctive_marks: 'handwritten name on first page, yellow sticky tabs',
      public_attributes: 'math textbook with yellow sticky tabs',
    },
    {
      id: 'seed_lost_airpods',
      ownerUid: demoClaimantUid,
      ownerDisplayName: 'Aarav Sharma',
      title: 'White Apple AirPods Pro Case',
      description:
        'White AirPods charging case dropped near the Canteen courtyard tables.',
      category: 'accessory',
      hoursAgo: 6,
      location: CAMPUS_LOCATIONS.canteen,
      brand: 'Apple',
      color: 'white',
      distinctive_marks: 'scuff mark on hinge',
      public_attributes: 'white Apple AirPods charging case, hinge scuff',
    },
  ];

  const foundDefs: SeedFoundDef[] = [
    {
      id: 'seed_found_wallet_match',
      finderUid: 'finder_priya',
      finderDisplayName: 'Priya Nair',
      title: 'Found Black Leather Wallet near Canteen',
      description:
        'Picked up a black leather wallet with worn edges and a coin zipper outside the Student Canteen.',
      category: 'wallet',
      hoursAgo: 15,
      location: CAMPUS_LOCATIONS.canteen,
      currentHolding: 'security_desk',
      brand: 'Fossil',
      color: 'black',
      distinctive_marks: 'silver zipper pocket, worn corners',
      public_attributes: 'black leather bi-fold wallet, worn corners',
      hiddenAttributes: [
        'Green Hyderabad Metro smart card inside front slot',
        'Folded library receipt and 200 rupee note inside',
        'Embossed initials A.S. on inner leather flap',
      ],
    },
    {
      id: 'seed_found_wallet_decoy',
      finderUid: 'finder_rohan',
      finderDisplayName: 'Rohan Verma',
      title: 'Brown Canvas Wallet Found at Sports Ground',
      description:
        'Brown canvas velcro wallet found near the cricket nets. No zipper pocket.',
      category: 'wallet',
      hoursAgo: 72,
      location: CAMPUS_LOCATIONS.sportsGround,
      currentHolding: 'with_finder',
      brand: 'Wildcraft',
      color: 'brown',
      distinctive_marks: 'velcro closure, canvas fabric',
      public_attributes: 'brown canvas velcro wallet',
      hiddenAttributes: [
        'Gym membership card inside',
        'Blue bus ticket stub',
        'Sticker of a soccer ball inside',
      ],
    },
    {
      id: 'seed_found_idcard_match',
      finderUid: 'finder_kavya',
      finderDisplayName: 'Kavya Reddy',
      title: 'Student ID Card on Blue Lanyard',
      description:
        'Found a student ID card with a blue woven lanyard near the Central Library steps.',
      category: 'id_card',
      hoursAgo: 22,
      location: CAMPUS_LOCATIONS.library,
      currentHolding: 'security_desk',
      brand: 'NIAT',
      color: 'blue',
      distinctive_marks: 'blue woven lanyard, metal clip',
      public_attributes: 'student ID card on blue lanyard',
      hiddenAttributes: [
        'Student wears dark-rimmed glasses in the ID photo',
        'Department listed on card is Computer Science AI',
        'Small yellow star sticker on the back of the plastic sleeve',
      ],
    },
    {
      id: 'seed_found_iphone_match',
      finderUid: 'finder_vikram',
      finderDisplayName: 'Vikram Joshi',
      title: 'Black iPhone with Cracked Corner in Block A',
      description:
        'Found a black iPhone in a clear matte case with a crack on the bottom-left corner of the display in Block A lecture hall.',
      category: 'phone',
      hoursAgo: 7,
      location: CAMPUS_LOCATIONS.blockA,
      currentHolding: 'security_desk',
      brand: 'Apple',
      color: 'black',
      distinctive_marks: 'hairline crack bottom-left screen, clear case',
      public_attributes: 'black Apple iPhone, cracked bottom-left screen, clear case',
      hiddenAttributes: [
        'Lock-screen wallpaper shows a golden retriever puppy on grass',
        'Paper metro ticket tucked inside back of clear case',
        'Emergency contact name on lock screen is Mom',
      ],
    },
    {
      id: 'seed_found_phone_decoy',
      finderUid: 'finder_ananya',
      finderDisplayName: 'Ananya Rao',
      title: 'Blue Android Phone Found at Parking',
      description:
        'Navy blue Samsung Galaxy phone with intact screen and black silicone cover.',
      category: 'phone',
      hoursAgo: 60,
      location: CAMPUS_LOCATIONS.parking,
      currentHolding: 'with_finder',
      brand: 'Samsung',
      color: 'blue',
      distinctive_marks: 'black silicone cover, intact screen',
      public_attributes: 'blue Samsung phone, black silicone case',
      hiddenAttributes: [
        'Abstract purple lock screen',
        'Dual SIM tray label',
        'Crack on rear camera ring',
      ],
    },
    {
      id: 'seed_found_bottle_match',
      finderUid: 'finder_rohan',
      finderDisplayName: 'Rohan Verma',
      title: 'Blue Metal Water Bottle by Sports Ground',
      description:
        'Cobalt blue stainless bottle with a slight dent near the bottom found by the Sports Ground bench.',
      category: 'accessory',
      hoursAgo: 25,
      location: CAMPUS_LOCATIONS.sportsGround,
      currentHolding: 'with_finder',
      brand: 'Milton',
      color: 'blue',
      distinctive_marks: 'small dent near base',
      public_attributes: 'blue insulated stainless water bottle, dent near base',
      hiddenAttributes: [
        'White vinyl lightning bolt sticker near the cap',
        'Black carabiner clip attached to lid loop',
        'Initials A.S. written in black marker on bottom',
      ],
    },
    {
      id: 'seed_found_laptop_match',
      finderUid: 'finder_kavya',
      finderDisplayName: 'Kavya Reddy',
      title: 'Silver Laptop with Stickers in Library',
      description:
        'Found a silver 14-inch laptop in a dark sleeve with robotics and mountain stickers on the lid at Library desk 12.',
      category: 'laptop',
      hoursAgo: 11,
      location: CAMPUS_LOCATIONS.library,
      currentHolding: 'security_desk',
      brand: 'Apple',
      color: 'silver',
      distinctive_marks: 'robotics and mountain stickers on lid',
      public_attributes: 'silver 14-inch laptop with stickers on lid',
      hiddenAttributes: [
        'Hexagonal blue Python sticker next to the Apple logo',
        'Red microfiber cloth kept inside the dark sleeve pocket',
        'Tiny scratch beside the USB-C charging port',
      ],
    },
    {
      id: 'seed_found_keys_match',
      finderUid: 'finder_priya',
      finderDisplayName: 'Priya Nair',
      title: 'Keys with Red Silicone Keychain at Parking',
      description:
        'Three keys on a silver ring with a bright red silicone keychain tag picked up near Main Gate Parking.',
      category: 'keys',
      hoursAgo: 5,
      location: CAMPUS_LOCATIONS.parking,
      currentHolding: 'security_desk',
      brand: null,
      color: 'red',
      distinctive_marks: 'red silicone keychain tag, 3 keys',
      public_attributes: 'set of 3 keys with red silicone keychain',
      hiddenAttributes: [
        'Room number 304 engraved on the brass key',
        'White barcode tag embossed on the back of red silicone fob',
        'Small mini flashlight charm missing its battery cap',
      ],
    },
    {
      id: 'seed_found_book_match',
      finderUid: 'finder_vikram',
      finderDisplayName: 'Vikram Joshi',
      title: 'Math Textbook with Sticky Tabs in Block A',
      description:
        'Pearson Linear Algebra textbook with yellow sticky tabs left in Block A Room 202.',
      category: 'book',
      hoursAgo: 35,
      location: CAMPUS_LOCATIONS.blockA,
      currentHolding: 'with_finder',
      brand: 'Pearson',
      color: 'white',
      distinctive_marks: 'handwritten name on first page, yellow sticky tabs',
      public_attributes: 'math textbook with yellow sticky tabs',
      hiddenAttributes: [
        'Name Aarav Sharma written in blue ink on top-right of first page',
        'Chapter 4 Eigenvalues formula sheet folded at page 182',
        'Coffee stain on the bottom edge of back cover',
      ],
    },
    {
      id: 'seed_found_airpods_match',
      finderUid: 'finder_ananya',
      finderDisplayName: 'Ananya Rao',
      title: 'Apple AirPods Pro Case near Canteen',
      description:
        'White Apple AirPods charging case with a small scuff mark on the rear hinge found near Canteen.',
      category: 'accessory',
      hoursAgo: 4,
      location: CAMPUS_LOCATIONS.canteen,
      currentHolding: 'security_desk',
      brand: 'Apple',
      color: 'white',
      distinctive_marks: 'scuff mark on hinge',
      public_attributes: 'white Apple AirPods charging case, hinge scuff',
      hiddenAttributes: [
        'Custom engraving A.S. 2026 inside the lid',
        'Right earbud has a medium black foam tip instead of white silicone',
        'Only left earbud inside the case when found',
      ],
    },
  ];

  // Ensure demo users exist
  await orchestrator.repo.upsertUser({
    uid: demoClaimantUid,
    displayName: 'Aarav Sharma (Demo)',
    email: 'demo.student@niat.edu.in',
    role: 'student',
    createdAt: new Date().toISOString(),
  });

  // Persist lost reports directly with precomputed deterministic embeddings for speed & reliability
  const savedLost: LostReport[] = [];
  for (const def of lostDefs) {
    const report: LostReport = {
      id: def.id,
      ownerUid: def.ownerUid,
      ownerDisplayName: def.ownerDisplayName,
      title: def.title,
      description: def.description,
      category: def.category,
      lostAt: isoHoursAgo(def.hoursAgo),
      location: def.location,
      attributes: {
        category: def.category,
        brand: def.brand,
        color: def.color,
        visible_text: null,
        condition: 'normal wear',
        distinctive_marks: def.distinctive_marks,
        public_attributes: def.public_attributes,
        confidence: 0.92,
      },
      embedding: deterministicEmbed(`${def.category} ${def.title} ${def.description}`),
      status: 'open',
      createdAt: isoHoursAgo(def.hoursAgo),
    };
    await orchestrator.repo.saveLostReport(report);
    savedLost.push(report);
  }

  // Persist found items and run Matching + Notification workflow for each
  let matchesCreated = 0;
  for (const def of foundDefs) {
    const start = Date.now();
    const item: FoundItem = {
      id: def.id,
      finderUid: def.finderUid,
      finderDisplayName: def.finderDisplayName,
      title: def.title,
      description: def.description,
      category: def.category,
      foundAt: isoHoursAgo(def.hoursAgo),
      location: def.location,
      publicAttributes: {
        category: def.category,
        brand: def.brand,
        color: def.color,
        visible_text: null,
        condition: 'normal wear',
        distinctive_marks: def.distinctive_marks,
        public_attributes: def.public_attributes,
        confidence: 0.94,
      },
      hiddenAttributes: def.hiddenAttributes,
      embedding: deterministicEmbed(`${def.category} ${def.title} ${def.description}`),
      currentHolding: def.currentHolding,
      status: 'open',
      createdAt: isoHoursAgo(def.hoursAgo),
    };
    await orchestrator.repo.saveFoundItem(item);

    await orchestrator.repo.appendAgentLog({
      id: `log_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      agent: 'Intake',
      action: 'seed_analyze_found_item',
      summary: `Cataloged "${item.title}" (${item.category}); isolated ${item.hiddenAttributes.length} hidden attributes server-side.`,
      status: 'success',
      relatedIds: [item.id],
      durationMs: Math.max(4, Date.now() - start),
      fallbackMode: true,
    });

    const matchStart = Date.now();
    const openLost = await orchestrator.repo.listLostReports();
    const outcome = await orchestrator.matching.findMatchesForFound(item, openLost, [], {
      skipAiRerank: true,
    });
    for (const m of outcome.matches) {
      await orchestrator.repo.saveMatch(m);
      await orchestrator.repo.updateLostReportStatus(m.lostId, 'matched');
      await orchestrator.repo.updateFoundItemStatus(item.id, 'matched');
      matchesCreated += 1;
    }

    await orchestrator.repo.appendAgentLog({
      id: `log_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      agent: 'Matching',
      action: 'match_found_against_lost',
      summary: `Evaluated ${outcome.candidatesEvaluated} pre-filtered candidates for "${item.title}" -> ${outcome.matches.length} match(es).`,
      status: outcome.matches.length > 0 ? 'success' : 'skipped',
      relatedIds: [item.id, ...outcome.matches.map((m) => m.id)],
      durationMs: Math.max(6, Date.now() - matchStart),
      fallbackMode: outcome.usedFallback,
    });

    if (outcome.matches.length > 0) {
      const top = outcome.matches[0];
      await orchestrator.notification.notify({
        toUid: top.claimantUid,
        type: 'match_found',
        message: `Possible match (${top.score}/100) for "${item.title}". Verify ownership to unlock pickup.`,
        relatedId: top.id,
      });
    }
  }

  await orchestrator.repo.appendAgentLog({
    id: `log_${crypto.randomBytes(5).toString('hex')}`,
    timestamp: new Date().toISOString(),
    agent: 'Orchestrator',
    action: 'seed_demo_dataset',
    summary: `Seeded ${savedLost.length} lost reports and ${foundDefs.length} found items (with decoys); identified ${matchesCreated} high-confidence matches.`,
    status: 'success',
    relatedIds: savedLost.slice(0, 3).map((l) => l.id),
    durationMs: 28,
    fallbackMode: true,
  });

  return {
    lostCount: savedLost.length,
    foundCount: foundDefs.length,
    matchesCreated,
  };
}
