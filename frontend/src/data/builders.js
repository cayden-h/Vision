/** Invented builders, so the whole process can be tried without real companies. */
export const BUILDERS = [
  { id: 1, name: "Quillstone Homes", initials: "QH", specialty: "Custom homes", location: "Alamo Heights", distance: "4.2 mi", rating: 4.9, projectsCompleted: 84, description: "Custom homes with careful framing and weekly updates.", tags: ["Craftsman", "Modern"] },
  { id: 2, name: "Tandorra Urban", initials: "TU", specialty: "Small lots", location: "Southtown", distance: "2.1 mi", rating: 4.7, projectsCompleted: 156, description: "Narrow and corner lots close to the center of town.", tags: ["Urban", "Two-story"] },
  { id: 3, name: "Marrowick Build", initials: "MB", specialty: "Custom homes", location: "Stone Oak", distance: "15.8 mi", rating: 5, projectsCompleted: 31, description: "Larger homes with detailed interior work.", tags: ["Traditional", "Large"] },
  { id: 4, name: "Fennimark Homes", initials: "FH", specialty: "Starter homes", location: "Converse", distance: "13.4 mi", rating: 4.5, projectsCompleted: 420, description: "Simple plans built to a firm budget.", tags: ["Affordable", "Ranch"] },
  { id: 5, name: "Ostrella Design Build", initials: "OD", specialty: "Energy saving", location: "Monte Vista", distance: "3.0 mi", rating: 4.8, projectsCompleted: 48, description: "Tight, well-insulated homes with low energy bills.", tags: ["Modern", "Insulation"] },
  { id: 6, name: "Brackenworks", initials: "BW", specialty: "Commercial", location: "East Side", distance: "5.6 mi", rating: 4.6, projectsCompleted: 112, description: "Workshops, small warehouses and offices.", tags: ["Workshop", "Metal"] },
];
export const SPECIALTIES = ["All specialties", ...new Set(BUILDERS.map((b) => b.specialty))];
